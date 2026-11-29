import { createHash } from 'node:crypto';
import express, { Request, Response } from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { MercadoPagoConfig, Preference, Payment } from 'mercadopago';
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { calculateDecision, normalizeCard } from './src/utils/pokerHeuristics';
import { calculatePreflopDecision } from './src/utils/preflopStrategy';
import { validateTournamentAnte } from './src/utils/tournamentContext';
import { inferLegacyAnteStructure, validateAnteStructure } from './src/utils/anteStructure';
import { defaultTableSize, validateTableContext, type TableSize } from './src/utils/tableContext';
import { calculateRequiredEquity, validateStudyContext } from './src/utils/studyContext';
import { resolveAccess, trialEmailKey } from './accountAccess';
import type { Stage } from './src/utils/pokerTypes';

dotenv.config({ path: '.env.local' });
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 10000;

app.use(express.json({ limit: '15mb' }));

/**
 * Public liveness and release identity. No DB, payment or auth checks here:
 * Render can respond while external providers are temporarily unavailable.
 * RENDER_GIT_COMMIT is a documented Render-provided, public-source revision.
 */
app.get('/api/health', (_req: Request, res: Response) => {
  res.set('Cache-Control', 'no-store');
  return res.status(200).json({
    service: 'poker-vision-ai',
    status: 'ok',
    revision: process.env.RENDER_GIT_COMMIT ?? null,
    features: ['table-3-6-9', 'ante-structure', 'licensed-pushfold-5-8', 'licensed-pushfold-9-12-study', 'icm-study'],
  });
});

const firebaseCredential = applicationDefault();
const firebaseApp = initializeApp({ credential: firebaseCredential, projectId: 'poker-vision-ai' });
const auth = getAuth(firebaseApp);
const db = getFirestore(firebaseApp);
const token = process.env.MERCADO_PAGO_ACCESS_TOKEN;
const paymentClient = token ? new MercadoPagoConfig({ accessToken: token }) : null;
const plans = {
  mensal: { name: 'Mensal', price: 29.90, days: 30 },
  semestral: { name: 'Semestral', price: 149.90, days: 180 },
  anual: { name: 'Anual', price: 249.90, days: 365 },
};

function getPlan(key: unknown) {
  return typeof key === 'string' && Object.hasOwn(plans, key) ? plans[key as keyof typeof plans] : undefined;
}

async function authenticatedUser(req: Request) {
  const token = req.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return null;
  try {
    return await auth.verifyIdToken(token);
  } catch (error) {
    console.warn('Firebase ID token verification failed', { code: (error as { code?: unknown })?.code });
    return null;
  }
}

async function proAccess(user: { uid: string; email?: string; email_verified?: boolean }) {
  const email = user.email;
  if (!email || !user.email_verified) return { plan: 'unverified', endsAt: null };

  const profile = (await db.collection('users').doc(email).get()).data();
  const paid = resolveAccess(null, profile);
  if (paid.plan === 'paid') return paid;

  const key = createHash('sha256').update(trialEmailKey(email)).digest('hex');
  const mailbox = db.collection('trialMailboxes').doc(key);
  const account = db.collection('trialAccounts').doc(user.uid);
  const expiry = await db.runTransaction(async (tx) => {
    const previous = (await tx.get(account)).data();
    if (previous) return previous.mailbox === key ? Number(previous.endsAt) : null;
    if ((await tx.get(mailbox)).exists) return null;

    const endsAt = Date.now() + 3 * 86400000;
    tx.create(account, { mailbox: key, endsAt });
    tx.create(mailbox, { endsAt });
    return endsAt;
  });
  return resolveAccess(expiry, profile);
}

app.post('/api/account/access', async (req: Request, res: Response) => {
  res.set('Cache-Control', 'no-store');
  const user = await authenticatedUser(req);
  if (!user) return res.sendStatus(401);
  let stage = 'firebase_credentials';
  try {
    await firebaseCredential.getAccessToken();
    stage = 'firestore_pro_access';
    return res.json(await proAccess(user));
  } catch (error) {
    const failure = error as { code?: unknown; message?: unknown } | null;
    const message = typeof failure?.message === 'string' ? failure.message : '';
    const code = failure?.code;
    const reason = /could not load the default credentials/i.test(message) ? 'credentials_missing'
      : /file at .*does not exist|ENOENT|EACCES|is not readable/i.test(message) ? 'credentials_file_unavailable'
      : /invalid_grant|invalid jwt signature/i.test(message) ? 'credentials_rejected'
      : code === 7 || code === 'PERMISSION_DENIED' ? 'permission_denied'
      : code === 5 || code === 'NOT_FOUND' ? 'firestore_resource_not_found'
      : 'unclassified';
    console.error('Firebase PRO access lookup failed', {
      stage,
      reason,
      code: typeof code === 'number' || (typeof code === 'string' && /^[a-z0-9_/-]{1,64}$/i.test(code)) ? code : null,
      credentialsPathConfigured: Boolean(process.env.GOOGLE_APPLICATION_CREDENTIALS),
    });
    return res.sendStatus(503);
  }
});

app.post('/api/checkout', async (req: Request, res: Response) => {
  const account = await authenticatedUser(req);
  const email = account?.email;
  if (!email) return res.status(401).json({ error: 'Entre novamente para continuar.' });
  if (!account?.email_verified) return res.status(403).json({ error: 'Confirme seu e-mail antes de assinar.' });
  const { planType } = req.body;
  const plan = getPlan(planType);
  if (!plan) return res.status(400).json({ error: 'Selecione um plano válido.' });
  const origin = process.env.PUBLIC_APP_URL;
  if (!paymentClient || !origin) return res.status(503).json({ error: 'Checkout temporariamente indisponível.' });

  try {
    const backUrl = (status: string) => new URL('/?status=' + status, origin).href;
    const result = await new Preference(paymentClient).create({
      body: {
        items: [{ id: planType, title: 'Poker Vision AI - PRO (' + plan.name + ')', quantity: 1, unit_price: plan.price, currency_id: 'BRL' }],
        back_urls: { success: backUrl('success'), failure: backUrl('failure'), pending: backUrl('pending') },
        notification_url: new URL('/api/webhook', origin).href,
        auto_return: 'approved',
        metadata: { plan_type: planType, user_email: email },
      },
    });
    const url = process.env.MERCADO_PAGO_SANDBOX === 'true' ? result.sandbox_init_point : result.init_point;
    if (!url) return res.status(502).json({ error: 'O provedor não retornou o endereço do checkout.' });
    return res.json({ init_point: url });
  } catch {
    return res.status(502).json({ error: 'Não foi possível iniciar o checkout. Tente novamente.' });
  }
});

app.post('/api/webhook', async (req: Request, res: Response) => {
  const action = req.body.action ?? req.query.topic ?? req.body.type;
  const paymentId = String(req.body.data?.id ?? req.query.id ?? '');
  if (typeof action !== 'string' || (action !== 'payment' && !action.startsWith('payment.')) || !/^\d+$/.test(paymentId)) {
    return res.sendStatus(200);
  }
  if (!paymentClient) return res.sendStatus(503);
  try {
    const payment = await new Payment(paymentClient).get({ id: paymentId });
    const { plan_type, user_email } = payment.metadata ?? {};
    const plan = getPlan(plan_type);
    if (payment.status !== 'approved' || !plan || typeof user_email !== 'string' ||
        payment.currency_id !== 'BRL' || payment.transaction_amount !== plan.price ||
        payment.live_mode !== (process.env.MERCADO_PAGO_SANDBOX !== 'true')) return res.sendStatus(200);

    const receipt = db.collection('processedPayments').doc(paymentId);
    const profile = db.collection('users').doc(user_email);
    await db.runTransaction(async (transaction) => {
      if ((await transaction.get(receipt)).exists) return;
      const current = (await transaction.get(profile)).data();
      const currentExpiry = current?.isPro === true ? Date.parse(current.expiresAt ?? '') : NaN;
      const approvedAt = Date.parse(payment.date_approved ?? '');
      const startsAt = Math.max(currentExpiry || 0, approvedAt || Date.now());
      transaction.set(profile, { isPro: true, expiresAt: new Date(startsAt + plan.days * 86400000).toISOString() }, { merge: true });
      transaction.create(receipt, { processedAt: new Date().toISOString() });
    });
    return res.sendStatus(200);
  } catch {
    return res.sendStatus(500);
  }
});

function parseCardList(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const cards = value.map((item) => typeof item === 'string' ? normalizeCard(item) : null);
  return cards.every((card): card is string => card !== null) ? cards : null;
}

// --- DECISÕES HEURÍSTICAS DOCUMENTADAS (NÃO SOLVER GTO) ---
app.post('/api/poker/calculate', async (req: Request, res: Response) => {
  try {
    const { position, stackDepth, actionToHero, gameMode, stackBB, aggressorPosition, facingSizeBB, potBB, callBB, anteTotalBB, anteStructure, tableSize, referenceEqualStacks } = req.body;
    const heroHand = parseCardList(req.body.heroHand);
    const board = parseCardList(req.body.board ?? []);
    if (!heroHand || heroHand.length !== 2 || !board || ![0, 3, 4, 5].includes(board.length) ||
        new Set([...heroHand, ...board]).size !== heroHand.length + board.length ||
        !['UTG', 'UTG1', 'UTG2', 'MP', 'HJ', 'CO', 'BTN', 'SB', 'BB'].includes(position) ||
        !['low', 'medium', 'deep'].includes(stackDepth) ||
        !['unopened', 'limp', 'raise', '3bet'].includes(actionToHero) ||
        !['CASH', 'MTT', 'SPIN'].includes(gameMode) ||
        (referenceEqualStacks !== undefined && typeof referenceEqualStacks !== 'boolean')) {
      return res.status(400).json({ error: 'Confira as cartas e as opções da mão.' });
    }
    const actualTableSize: TableSize = tableSize === undefined ? defaultTableSize(gameMode) : tableSize;
    const tableError = validateTableContext(gameMode, actualTableSize, position, aggressorPosition);
    if (tableError) return res.status(400).json({ error: tableError });
    if (board.length > 0 && referenceEqualStacks) return res.status(400).json({ error: 'A consulta first-in é exclusiva do pré-flop.' });
    const contextError = validateStudyContext({ stackBB, aggressorPosition, facingSizeBB, potBB, callBB }, position, actionToHero, board.length);
    if (contextError) return res.status(400).json({ error: contextError });
    const anteError = validateTournamentAnte(anteTotalBB, gameMode);
    if (anteError) return res.status(400).json({ error: anteError });
    const effectiveAnte = anteTotalBB ?? 0;
    const effectiveAnteStructure = anteStructure ?? inferLegacyAnteStructure(effectiveAnte);
    const anteStructureError = validateAnteStructure(gameMode, effectiveAnteStructure, effectiveAnte);
    if (anteStructureError) return res.status(400).json({ error: anteStructureError });
    const effectiveBB = typeof stackBB === 'number' ? stackBB : stackDepth === 'low' ? 12 : stackDepth === 'deep' ? 100 : 40;
    if (board.length) {
      const user = await authenticatedUser(req);
      if (!user) return res.sendStatus(401);
      if (!user.email_verified) return res.status(403).json({ error: 'Confirme seu e-mail antes de analisar o pós-flop.' });
      const access = await proAccess(user);
      if (access.plan !== 'paid' && access.plan !== 'trial') return res.status(403).json({ error: 'O pós-flop está disponível durante o teste ou com um plano PRO.' });
      const stage: Stage = board.length === 3 ? 'flop' : board.length === 4 ? 'turn' : 'river';
      const result = calculateDecision({
        heroCardsRaw: heroHand, boardCardsRaw: board, stage, position,
        effectiveStackBB: effectiveBB,
        // A opção de ação é PRÉ-FLOP: não é informação de aposta pós-flop.
        activeVillains: null, actionToHero: 'unopened',
      });
      if (typeof callBB === 'number' && callBB > 0) {
        const required = calculateRequiredEquity(potBB, callBB);
        if (required === null) return res.status(400).json({ error: 'Verifique o valor a pagar e o pote atual.' });
        return res.json({
          action: 'ESTUDO',
          sizing: required.toLocaleString('pt-BR') + '% de equidade mínima',
          rationale: 'Pote atual: ' + potBB + ' BB (incluindo a aposta rival); pagar: ' + callBB +
            ' BB. A equidade mínima matemática para um call é ' + required.toLocaleString('pt-BR') +
            '%, sem considerar rake, ICM ou ações futuras. Mão observada: ' + result.handCategory +
            '. Não há estimativa confiável de equidade contra o range rival; portanto o sistema não recomenda CALL ou FOLD automaticamente.',
        });
      }
      const rawAction = result.primaryAction;
      // Sem tamanho de aposta e pote, não apresentar CALL ou pot odds inventadas.
      const action = rawAction === 'RAISE' ? 'BET' : rawAction === 'CALL' ? 'CHECK' : rawAction.replace('_', '-');
      const sizing = action === 'CHECK' ? 'Check' : result.recommendedBetSize;
      const explanation = rawAction === 'CALL'
        ? 'Com draw sem aposta adversária pós-flop informada, a opção conservadora é CHECK. O preço de um call não pode ser avaliado.'
        : result.tacticalJustification.replace('C-bet padrão', 'Aposta orientativa');
      const rationale = 'Estudo pós-flop sem tamanho do pote, aposta rival ou range adversário; não é solução GTO. ' + explanation;
      return res.json({ action, sizing, rationale });
    }

    const decision = calculatePreflopDecision({
      heroHand, position, stackDepth, stackBB: effectiveBB, actionToHero, gameMode,
      aggressorPosition, facingSizeBB, anteTotalBB: effectiveAnte,
      anteStructure: effectiveAnteStructure,
      tableSize: actualTableSize, referenceEqualStacks,
    });
    return res.json(decision);

  } catch (error) {
    return res.status(500).json({ action: 'ERRO', sizing: '-', rationale: 'Erro interno.' });
  }
});

async function setupServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  } else {
    // Serve os ficheiros compilados do React corretamente no Render
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req, res) => res.sendFile(path.resolve(__dirname, 'dist', 'index.html')));
  }
  
  app.listen(PORT, '0.0.0.0', () => console.log(`Poker Backend Seguro na PORTA ${PORT}`));
}
setupServer();
