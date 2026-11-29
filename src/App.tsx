import React, { useState, useEffect } from 'react';
import { TablePosition, PokerDecision } from './utils/pokerTypes';
import { fetchFastDecision, StackDepth, GameMode } from './utils/pokerEngine';
import { stackBandFromBB } from './utils/studyContext';
import { TABLE_POSITIONS, defaultTableSize, type TableSize } from './utils/tableContext';
import type { AnteStructure } from './utils/anteStructure';
import { TournamentICMPanel } from './components/TournamentICMPanel';
import { CardPickerModal } from './components/CardPickerModal';
import { DecisionDisplay } from './components/DecisionDisplay';
import { Zap, RotateCcw, Swords, Coins, Trophy, Lock, Crown, LogOut, Mail, KeyRound, Loader2, AlertCircle, Clock, ShieldCheck, Sparkles, CheckCircle2, MessageSquare, Menu, X, FileText, ChevronDown, ArrowRight, Send, Instagram, Youtube } from 'lucide-react';
import { auth, googleProvider } from './firebase';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, sendEmailVerification, reload, signInWithPopup, onAuthStateChanged, signOut, getAdditionalUserInfo, User } from 'firebase/auth';
import { trackFunnelEvent, trackFunnelEventOnce, openAnalyticsConsentSettings } from './utils/funnelAnalytics';

export const App: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [showFreeApp, setShowFreeApp] = useState(false);
  const [showLoginScreen, setShowLoginScreen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');

  const [emailVerified, setEmailVerified] = useState(false);
  const [verificationMessage, setVerificationMessage] = useState('');
  const [verificationBusy, setVerificationBusy] = useState(false);
  const [access, setAccess] = useState<{plan: 'free' | 'trial' | 'paid' | 'unverified'; endsAt: number | null} | null>(null);
  const [accessError, setAccessError] = useState(false);
  const isProUser = access?.plan === 'trial' || access?.plan === 'paid';
  const daysRemaining = access?.endsAt ? Math.max(1, Math.ceil((access.endsAt - Date.now()) / 86400000)) : null;
  const [selectedPlan, setSelectedPlan] = useState<'mensal' | 'semestral' | 'anual'>('mensal');
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [isCheckoutLoading, setIsCheckoutLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');

  // Estados da Landing Page
  const [activeFaq, setActiveFaq] = useState<number | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeModal, setActiveModal] = useState<'terms' | 'privacy' | null>(null);

  const [gameMode, setGameMode] = useState<GameMode>('MTT');
  const [tableSize, setTableSize] = useState<TableSize>(6);
  const [referenceEqualStacks, setReferenceEqualStacks] = useState(false);
  const [heroHand, setHeroHand] = useState<string[]>([]);
  const [boardCards, setBoardCards] = useState<string[]>([]);
  const [position, setPosition] = useState<TablePosition>('BTN');
  const [stackDepth, setStackDepth] = useState<StackDepth>('medium');
  const [stackBB, setStackBB] = useState<number>(40);
  const [anteTotalBB, setAnteTotalBB] = useState<number>(0);
  const [anteStructure, setAnteStructure] = useState<AnteStructure>('none');
  const [aggressorPosition, setAggressorPosition] = useState<TablePosition | null>(null);
  const [facingSizeBB, setFacingSizeBB] = useState<number | null>(null);
  const [potBB, setPotBB] = useState<number | null>(null);
  const [callBB, setCallBB] = useState<number | null>(null);
  const [actionToHero, setActionToHero] = useState<'unopened' | 'limp' | 'raise' | '3bet'>('unopened');
  const [pickerTarget, setPickerTarget] = useState<'hero' | 'board' | null>(null);
  const [decision, setDecision] = useState<PokerDecision | null>(null);
  const [isCalculating, setIsCalculating] = useState(false);

  // Link do WhatsApp com mensagem automática
  const whatsappUrl = "https://wa.me/5511944870124?text=Ol%C3%A1%2C%20vim%20pelo%20Poker%20Vision%20AI%20e%20quero%20tirar%20uma%20d%C3%BAvida.";
  // Convite exclusivo para mensurar entradas originadas pelo site.
  const telegramCommunityUrl = "https://t.me/+9fNz-rH3sWc5ZDIx";
  const instagramUrl = "https://www.instagram.com/poker.visionai/";
  const youtubeUrl = "https://www.youtube.com/@pokervisionai";

  // --- DETETAR RETORNO DO PAGAMENTO ---
  useEffect(() => {
    const queryParams = new URLSearchParams(window.location.search);
    const status = queryParams.get('status');

    if (status === 'success') {
      queryParams.delete('status');
      const query = queryParams.toString();
      window.history.replaceState({}, document.title, window.location.pathname + (query ? '?' + query : '') + window.location.hash);
    }
  }, []);

  useEffect(() => onAuthStateChanged(auth, (currentUser) => {
    setUser(currentUser);
    setEmailVerified(currentUser?.emailVerified === true);
    setAccess(null);
    setAccessError(false);
    setBoardCards([]);
    setPickerTarget(null);
    setIsAuthLoading(false);
  }), []);

  useEffect(() => {
    if (!isAuthLoading && !user && !showFreeApp && !showLoginScreen) {
      trackFunnelEventOnce('pva_landing_view');
    }
  }, [isAuthLoading,user,showFreeApp,showLoginScreen]);

  useEffect(() => {
    if (!user && showLoginScreen && authMode === 'register') trackFunnelEvent('pva_signup_view');
  }, [user,showLoginScreen,authMode]);

  useEffect(() => {
    if (showUpgradeModal) trackFunnelEvent('pva_upgrade_view');
  }, [showUpgradeModal]);

  useEffect(() => {
    if (!user || !emailVerified) return;
    let active = true;
    let expiry: ReturnType<typeof setTimeout>;
    const refresh = async () => {
      try {
        const response = await fetch('/api/account/access', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + await user.getIdToken() },
        });
        if (!response.ok) throw new Error('Falha ao consultar plano');
        const next = await response.json();
        if (!active) return;
        setAccess(next);
        if (next.plan === 'trial') trackFunnelEventOnce('pva_trial_access');
        setAccessError(false);
        clearTimeout(expiry);
        if (next.endsAt) {
          expiry = setTimeout(() => {
            setAccess(null);
            setBoardCards([]);
            setPickerTarget(null);
            void refresh();
          }, Math.min(Math.max(0, next.endsAt - Date.now()) + 100, 2147483647));
        }
      } catch {
        if (active) setAccessError(true);
      }
    };
    void refresh();
    const interval = setInterval(refresh, 60000);
    return () => {
      active = false;
      clearInterval(interval);
      clearTimeout(expiry);
    };
  }, [user, emailVerified]);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    try {
      if (authMode === 'login') await signInWithEmailAndPassword(auth, email, password);
      else {
        const { user: account } = await createUserWithEmailAndPassword(auth, email.trim(), password);
        trackFunnelEvent('pva_signup_success', { auth_method:'email' });
        await sendVerification(account);
      }
    } catch (err: any) {
      const errors: Record<string, string> = {
        'auth/invalid-credential': 'Dados incorretos. Tente novamente.',
        'auth/email-already-in-use': 'Já existe uma conta com esse e-mail. Entre na sua conta.',
        'auth/weak-password': 'Escolha uma senha que atenda aos requisitos da conta.',
        'auth/network-request-failed': 'Falha de conexão. Tente novamente.',
      };
      setAuthError(errors[err.code] ?? 'Erro ao autenticar. Tente novamente.');
    }
  };

  const sendVerification = async (account: User) => {
    setVerificationBusy(true);
    try {
      auth.languageCode = 'pt-BR';
      await sendEmailVerification(account);
      setVerificationMessage('Link enviado. Confira a caixa de entrada e o spam.');
    } catch {
      setVerificationMessage('Não foi possível enviar agora. Aguarde um pouco e tente novamente.');
    } finally {
      setVerificationBusy(false);
    }
  };

  const checkVerification = async (account: User) => {
    setVerificationBusy(true);
    try {
      await reload(account);
      if (!account.emailVerified) {
        setVerificationMessage('O e-mail ainda não foi confirmado. Abra o link que enviamos.');
        return;
      }
      await account.getIdToken(true);
      if (auth.currentUser?.uid === account.uid) {
        setEmailVerified(true);
        trackFunnelEventOnce('pva_email_verified');
      }
    } catch {
      setVerificationMessage('Não foi possível consultar a confirmação. Tente novamente.');
    } finally {
      setVerificationBusy(false);
    }
  };

  const handleGoogleAuth = async () => {
    setAuthError('');
    try {
      const result = await signInWithPopup(auth, googleProvider);
      if (getAdditionalUserInfo(result)?.isNewUser) {
        trackFunnelEvent('pva_signup_success', { auth_method:'google' });
        if (result.user.emailVerified) trackFunnelEventOnce('pva_email_verified');
      }
    } catch (err: any) {
      if (err.code !== 'auth/popup-closed-by-user') {
        setAuthError('Erro ao iniciar sessão com o Google.');
      }
    }
  };

  const handlePayment = async (plan: 'mensal' | 'semestral' | 'anual' = selectedPlan) => {
    if (!user) {
      // Um visitante clicando em assinar precisa ver CADASTRO, não apenas LOGIN.
      trackFunnelEvent('pva_signup_intent', { entry_point:'pricing' });
      setAuthMode('register');
      setShowUpgradeModal(false);
      setShowLoginScreen(true);
      return;
    }
    trackFunnelEvent('pva_checkout_click', { plan });
    setIsCheckoutLoading(true);
    setCheckoutError('');
    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await user.getIdToken()}` },
        body: JSON.stringify({ planType: plan })
      });
      const data = await res.json();
      if (res.ok && data.init_point) {
        trackFunnelEvent('pva_checkout_redirect', { plan });
        window.location.href = data.init_point;
      } else {
        trackFunnelEvent('pva_checkout_error');
        setCheckoutError(data.error || "Ocorreu um erro ao conectar com o banco. Tente novamente.");
      }
    } catch (error) {
      trackFunnelEvent('pva_checkout_error');
      setCheckoutError("Falha na comunicação. Verifique a sua internet.");
    }
    setIsCheckoutLoading(false);
  };

  useEffect(() => {
    if (user ? !emailVerified : !showFreeApp || showLoginScreen) return;
    let isMounted = true;
    const getDecision = async () => {
      if (!Number.isFinite(stackBB) || stackBB < 1 || stackBB > 300 ||
          !Number.isFinite(anteTotalBB) || anteTotalBB < 0 || anteTotalBB > 10 ||
          (facingSizeBB !== null && (!Number.isFinite(facingSizeBB) || facingSizeBB < 2 || facingSizeBB > 300)) ||
          (potBB !== null && (!Number.isFinite(potBB) || potBB <= 0)) ||
          (callBB !== null && (!Number.isFinite(callBB) || callBB < 0 || callBB > 300)) ||
          (boardCards.length > 0 && callBB !== null && callBB > 0 && potBB === null)) {
        setIsCalculating(false);
        setDecision({ action: 'AGUARDANDO', sizing: '-', rationale: 'Confira os valores informados: stack entre 1 e 300 BB; raise a partir de 2 BB; para pagar uma aposta pós-flop, informe também o pote atual.' });
        return;
      }
      if (heroHand.length < 2 || boardCards.length === 1 || boardCards.length === 2) {
        setIsCalculating(false);
        setDecision({ action: 'AGUARDANDO', sizing: '-', rationale: heroHand.length < 2 ? 'Selecione as suas 2 cartas para começar.' : 'Selecione ao menos 3 cartas da mesa para analisar o pós-flop.' });
        return;
      }
      setIsCalculating(true);
      const result = await fetchFastDecision({
        heroHand, board: boardCards, position, stackDepth, stackBB, anteTotalBB, anteStructure, actionToHero, gameMode,
        tableSize, referenceEqualStacks: boardCards.length === 0 && referenceEqualStacks,
        aggressorPosition: boardCards.length ? null : aggressorPosition,
        facingSizeBB: boardCards.length ? null : facingSizeBB,
        potBB: boardCards.length ? potBB : null,
        callBB: boardCards.length ? callBB : null,
      }, boardCards.length ? user ?? undefined : undefined);
      if (isMounted) {
        setDecision(result);
        setIsCalculating(false);
        if (result.action !== 'AGUARDANDO' && result.action !== 'ERRO') {
          trackFunnelEventOnce('pva_first_analysis', { analysis_mode:boardCards.length ? 'postflop' : 'preflop' });
        }
      }
    };
    getDecision();
    return () => { isMounted = false; };
  }, [heroHand, boardCards, position, stackDepth, stackBB, anteTotalBB, anteStructure, tableSize, referenceEqualStacks, aggressorPosition, facingSizeBB, potBB, callBB, actionToHero, gameMode, user, emailVerified, showFreeApp, showLoginScreen]);

  const openPro = () => {
    if (user) {
      setShowUpgradeModal(true);
      return;
    }
    trackFunnelEvent('pva_signup_intent', { entry_point:'study' });
    setAuthMode('register');
    setAuthError('');
    setShowLoginScreen(true);
  };

  const handleStackChange = (bb: number) => {
    setReferenceEqualStacks(false);
    setStackBB(bb);
    if (Number.isFinite(bb) && bb >= 1 && bb <= 300) setStackDepth(stackBandFromBB(bb));
  };
  const resetTable = () => {
    setHeroHand([]); setBoardCards([]); setActionToHero('unopened');
    setAggressorPosition(null); setFacingSizeBB(null); setPotBB(null); setCallBB(null);
    setReferenceEqualStacks(false);
  };
  const handlePositionChange = (pos: TablePosition) => {
    setReferenceEqualStacks(false);
    setPosition(pos);
    if (pos === aggressorPosition) setAggressorPosition(null);
    if (pos === 'BB' && actionToHero === 'unopened') setActionToHero('limp');
  };
  const handleActionChange = (act: 'unopened' | 'limp' | 'raise' | '3bet') => {
    setReferenceEqualStacks(false);
    setActionToHero(act);
    setAggressorPosition(null); setFacingSizeBB(null);
    if (act === 'unopened' && position === 'BB') setPosition('SB');
  };
  const handleModeChange = (mode: GameMode) => {
    setReferenceEqualStacks(false);
    setTableSize(defaultTableSize(mode));
    setGameMode(mode); setHeroHand([]); setBoardCards([]); setAggressorPosition(null);
    setAnteTotalBB(0);
    setAnteStructure('none');
    setFacingSizeBB(null); setPotBB(null); setCallBB(null);
    setPosition('BTN');
    handleStackChange(mode === 'SPIN' ? 12 : mode === 'CASH' ? 100 : 40);
  };
  const handleTableSizeChange = (size: TableSize) => {
    if (gameMode === 'SPIN' && size !== 3) return;
    setTableSize(size);
    setPosition('BTN');
    setActionToHero('unopened');
    setAggressorPosition(null);
    setFacingSizeBB(null);
    setReferenceEqualStacks(false);
  };
  const activePositions: readonly TablePosition[] = TABLE_POSITIONS[tableSize];
  const sourceAnteEligible = (anteStructure === 'none' && anteTotalBB === 0) ||
    (anteStructure === 'bb-ante' && anteTotalBB === 1);
  const sourcePositionEligible = tableSize === 6
    ? ['UTG','CO','BTN','SB'].includes(position)
    : tableSize === 9 && ['UTG','UTG2','CO','BTN','SB'].includes(position);
  const referenceEligible = gameMode === 'MTT' && [6,9].includes(tableSize) &&
    sourceAnteEligible && Number.isInteger(stackBB) && stackBB >= 5 && stackBB <= 12 &&
    boardCards.length === 0 && actionToHero === 'unopened' && sourcePositionEligible;

  if (user && !emailVerified) {
    return (
      <main className="min-h-screen grid place-items-center bg-[#020806] p-5 text-slate-100">
        <section className="w-full max-w-md rounded-2xl border border-emerald-800 bg-[#05140e] p-6">
          <h1 className="text-xl font-bold text-amber-300">Confirme seu e-mail</h1>
          <p className="mt-3 text-sm">Abra o link enviado para {user.email}. Após a confirmação, o teste de 3 dias do PRO será ativado automaticamente se esta caixa de e-mail ainda não tiver utilizado o benefício. Sem cartão e sem cobrança automática.</p>
          <p role="status" className="my-3 text-sm text-emerald-200">{verificationMessage}</p>
          <div className="flex flex-wrap gap-3">
            <button disabled={verificationBusy} onClick={() => void checkVerification(user)} className="rounded-lg bg-amber-400 px-3 py-2 font-bold text-black">Já confirmei</button>
            <button disabled={verificationBusy} onClick={() => void sendVerification(user)} className="rounded-lg border border-emerald-800 px-3 py-2">Reenviar link</button>
            <button disabled={verificationBusy} onClick={() => void signOut(auth)} className="px-3 py-2">Trocar de conta</button>
          </div>
        </section>
      </main>
    );
  }

  if (isAuthLoading) return <div className="min-h-screen bg-slate-950 flex items-center justify-center"><Zap className="w-10 h-10 text-amber-400 animate-pulse drop-shadow-[0_0_15px_rgba(251,191,36,0.6)]" /></div>;

  // --- SE O UTILIZADOR NÃO ESTIVER LOGADO: EXIBE A LANDING PAGE OU TELA DE LOGIN ---
  if (!user && (!showFreeApp || showLoginScreen)) {
    if (showLoginScreen) {
      return (
        <div className="min-h-screen bg-[#020806] flex flex-col items-center justify-center p-4 select-none relative overflow-hidden">
          <div className="absolute top-[-10%] left-[-10%] w-96 h-96 bg-emerald-900/20 rounded-full blur-[100px] pointer-events-none"></div>
          <div className="absolute bottom-[-10%] right-[-10%] w-96 h-96 bg-amber-900/10 rounded-full blur-[100px] pointer-events-none"></div>

          <div className="w-full max-w-md bg-[#0c2419]/90 backdrop-blur-xl border border-emerald-800/50 rounded-3xl p-8 shadow-2xl z-10">
            <div className="flex justify-between items-center mb-6">
              <button onClick={() => setShowLoginScreen(false)} className="text-xs text-emerald-400 hover:text-white font-bold flex items-center gap-1">← {showFreeApp ? 'Voltar ao app' : 'Voltar à apresentação'}</button>
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400/20 to-amber-600/10 border border-amber-400/50 flex items-center justify-center"><Zap className="w-5 h-5 text-amber-400" /></div>
            </div>

            <h1 className="text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-200 to-amber-500 text-center font-serif mb-1 tracking-tight">POKER VISION AI</h1>
            <p className="text-xs text-emerald-400/80 text-center mb-6 font-medium">Seu assistente de estratégia de poker</p>

            {authMode === 'register' && (
              <div className="mb-5 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-center">
                <p className="text-lg font-black text-amber-300">3 DIAS DE PRO GRÁTIS</p>
                <p className="mt-2 text-xs leading-relaxed text-emerald-100">Crie sua conta e confirme o e-mail para ativar seu primeiro teste elegível. Sem cartão, sem cobrança automática. Após 72 horas, você pode continuar usando o pré-flop gratuito.</p>
              </div>
            )}
            {authError && <div className="mb-4 bg-red-950/50 border border-red-900/50 text-red-400 text-xs font-bold text-center py-2 rounded-lg flex items-center justify-center gap-1.5"><AlertCircle className="w-3.5 h-3.5" />{authError}</div>}

            <form onSubmit={handleAuth} className="flex flex-col gap-4">
              <div className="relative group">
                <Mail className="w-5 h-5 text-emerald-600 absolute left-3 top-3.5 transition-colors group-focus-within:text-amber-400" />
                <input type="email" aria-label="E-mail" autoComplete="email" placeholder="E-mail" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full bg-[#05140e] border border-emerald-800/60 rounded-xl py-3 pl-10 pr-4 text-white focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400/50 transition-all shadow-inner text-sm" required />
              </div>
              <div className="relative group">
                <KeyRound className="w-5 h-5 text-emerald-600 absolute left-3 top-3.5 transition-colors group-focus-within:text-amber-400" />
                <input type="password" aria-label="Senha" autoComplete={authMode === 'register' ? 'new-password' : 'current-password'} placeholder="Senha (mín. 6 caracteres)" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full bg-[#05140e] border border-emerald-800/60 rounded-xl py-3 pl-10 pr-4 text-white focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400/50 transition-all shadow-inner text-sm" required minLength={6} />
              </div>
              <button type="submit" className="w-full py-3.5 mt-2 rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-700 text-white font-black uppercase tracking-widest text-xs shadow-[0_4px_14px_0_rgba(5,150,105,0.39)] hover:bg-gradient-to-r hover:from-emerald-500 hover:to-emerald-600 active:scale-[0.97] transition-all duration-200">
                {authMode === 'login' ? 'Entrar na Mesa' : 'Criar conta e testar PRO'}
              </button>
            </form>

            <div className="relative flex items-center py-4">
              <div className="flex-grow border-t border-emerald-800/60"></div>
              <span className="flex-shrink-0 mx-4 text-emerald-600/80 text-[10px] font-bold uppercase tracking-wider">Ou</span>
              <div className="flex-grow border-t border-emerald-800/60"></div>
            </div>

            <button
              type="button"
              onClick={handleGoogleAuth}
              className="w-full py-3 bg-white text-slate-700 font-bold text-xs rounded-xl flex items-center justify-center gap-3 shadow-[0_4px_14px_0_rgba(255,255,255,0.1)] hover:bg-slate-50 active:scale-[0.97] transition-all duration-200"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
              </svg>
              Continuar com o Google
            </button>

            <div className="mt-5 text-center">
              <button onClick={() => { setAuthMode(authMode === 'login' ? 'register' : 'login'); setAuthError(''); }} className="text-xs text-slate-400 hover:text-amber-400 transition-colors font-medium">
                {authMode === 'login' ? 'Novo por aqui? Registe-se' : 'Já tem conta? Inicie sessão'}
              </button>
            </div>
          </div>
        </div>
      );
    }

    // --- LANDING PAGE DE ALTA CONVERSÃO ---
    return (
      <div id="pva-landing" className="min-h-screen bg-[#020806] text-slate-100 font-sans selection:bg-amber-400 selection:text-slate-950 relative overflow-x-hidden">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[400px] bg-emerald-600/10 blur-[140px] pointer-events-none rounded-full"></div>
        <div className="absolute top-[40%] right-[-10%] w-[500px] h-[500px] bg-amber-500/5 blur-[160px] pointer-events-none rounded-full"></div>

        {/* HEADER / NAVBAR */}
        <header className="sticky top-0 z-50 bg-[#0c2419]/90 backdrop-blur-md border-b border-emerald-800/40">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400/20 to-amber-600/10 border border-amber-400/50 flex items-center justify-center shadow-[0_0_15px_rgba(251,191,36,0.3)]">
                <Zap className="w-5 h-5 text-amber-400" />
              </div>
              <span className="font-serif text-lg sm:text-xl font-black tracking-wider text-transparent bg-clip-text bg-gradient-to-r from-amber-200 to-amber-500">
                POKER VISION AI
              </span>
            </div>

            <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-300">
              <a href="#recursos" className="hover:text-amber-400 transition-colors">Recursos</a>
              <a href="#como-funciona" className="hover:text-amber-400 transition-colors">Como Funciona</a>
              <a href="#precos" className="hover:text-amber-400 transition-colors">Planos</a>
              <a href="#faq" className="hover:text-amber-400 transition-colors">FAQ</a>
              <a href={telegramCommunityUrl} target="_blank" rel="noopener noreferrer" className="text-cyan-300 hover:text-cyan-100 transition-colors" aria-label="Entrar na comunidade Poker Vision Academy no Telegram">Comunidade</a>
            </nav>

            <div className="hidden md:flex items-center gap-4">
              <button
                onClick={() => { setAuthMode('login'); setShowLoginScreen(true); }}
                className="text-xs font-bold text-emerald-400 hover:text-white px-4 py-2 transition-colors uppercase tracking-wider"
              >
                Entrar
              </button>
              <button
                onClick={() => { trackFunnelEvent('pva_signup_intent', { entry_point:'header' }); setAuthMode('register'); setShowLoginScreen(true); }}
                className="bg-gradient-to-r from-amber-500 to-amber-400 text-slate-950 text-xs font-black px-5 py-2.5 rounded-xl shadow-[0_0_20px_rgba(245,158,11,0.3)] hover:scale-105 active:scale-95 transition-all uppercase tracking-wider"
              >
                Testar PRO por 3 dias
              </button>
            </div>

            <button onClick={() => setMobileMenuOpen(!mobileMenuOpen)} className="md:hidden p-2 text-emerald-400">
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>

          {/* Menu Mobile */}
          {mobileMenuOpen && (
            <div className="md:hidden bg-[#0a1f15] border-b border-emerald-800/50 px-4 py-5 flex flex-col gap-4 animate-in slide-in-from-top duration-200">
              <a href="#recursos" onClick={() => setMobileMenuOpen(false)} className="text-sm font-medium text-slate-300">Recursos</a>
              <a href="#como-funciona" onClick={() => setMobileMenuOpen(false)} className="text-sm font-medium text-slate-300">Como Funciona</a>
              <a href="#precos" onClick={() => setMobileMenuOpen(false)} className="text-sm font-medium text-slate-300">Planos</a>
              <a href="#faq" onClick={() => setMobileMenuOpen(false)} className="text-sm font-medium text-slate-300">FAQ</a>
              <a href={telegramCommunityUrl} target="_blank" rel="noopener noreferrer" onClick={() => setMobileMenuOpen(false)} className="text-sm font-semibold text-cyan-300">Comunidade no Telegram</a>
              <div className="pt-3 border-t border-emerald-900/60 flex flex-col gap-3">
                <button onClick={() => { setAuthMode('login'); setShowLoginScreen(true); }} className="w-full py-2.5 text-center text-xs font-bold text-emerald-400 bg-emerald-950/40 rounded-xl">Entrar</button>
                <button onClick={() => { trackFunnelEvent('pva_signup_intent', { entry_point:'header' }); setAuthMode('register'); setShowLoginScreen(true); }} className="w-full py-2.5 text-center text-xs font-black text-slate-950 bg-gradient-to-r from-amber-500 to-amber-400 rounded-xl shadow-md">Testar PRO por 3 dias</button>
              </div>
            </div>
          )}
        </header>

        {/* HERO SECTION */}
        <section className="relative pt-16 pb-24 md:pt-24 md:pb-32 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-400/10 border border-amber-400/40 text-amber-300 text-xs font-black mb-6 shadow-inner">
            <Sparkles className="w-3.5 h-3.5" /> TESTE PRO PARA NOVOS USUÁRIOS ELEGÍVEIS
          </div>

          <h1 className="text-4xl sm:text-6xl lg:text-7xl font-black font-serif tracking-tight text-white mb-6 leading-[1.1]">
            Teste o Poker Vision PRO <br className="hidden sm:inline" />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-amber-400 to-amber-500">
              Grátis por 3 dias
            </span>
          </h1>

          <p className="max-w-2xl mx-auto text-base sm:text-lg text-slate-300 mb-5 leading-relaxed font-normal">
            Explore análises de pré-flop e pós-flop com o PRO. Crie sua conta, confirme o e-mail e ative o teste de 72 horas, se elegível. Sem cartão e sem cobrança automática.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 mb-8 text-xs sm:text-sm text-emerald-200">
            <span className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-amber-400" /> 3 dias de PRO</span>
            <span className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-amber-400" /> Sem cartão</span>
            <span className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-amber-400" /> Sem cobrança automática</span>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 max-w-2xl mx-auto mb-3">
            <button
              onClick={() => { trackFunnelEvent('pva_signup_intent', { entry_point:'hero' }); setAuthMode('register'); setAuthError(''); setShowLoginScreen(true); }}
              className="w-full sm:w-auto px-8 py-4 bg-gradient-to-r from-amber-500 to-amber-400 text-slate-950 font-black rounded-2xl shadow-[0_0_30px_rgba(245,158,11,0.4)] hover:scale-105 active:scale-95 transition-all text-sm uppercase tracking-wider flex items-center justify-center gap-2"
            >
              Criar conta e testar PRO <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => { trackFunnelEvent('pva_free_open'); setShowFreeApp(true); window.scrollTo(0, 0); }}
              className="w-full sm:w-auto px-8 py-4 bg-[#0c2419] border border-emerald-800/80 text-emerald-300 font-bold rounded-2xl hover:bg-emerald-950/50 hover:text-white transition-all text-sm uppercase tracking-wider"
            >
              Testar pré-flop sem cadastro
            </button>
          </div>
          <p className="mb-10 text-xs text-slate-400">
            Teste disponível uma vez por caixa de e-mail elegível. Após 72 horas, continue no pré-flop gratuito ou <a href="#precos" className="text-amber-300 underline underline-offset-2 hover:text-amber-200">veja os planos PRO</a>.
          </p>

          <div className="max-w-xl mx-auto mb-16 rounded-2xl border border-cyan-800/50 bg-cyan-950/20 px-5 py-4 text-left sm:flex sm:items-center sm:justify-between gap-4">
            <div className="mb-3 sm:mb-0">
              <p className="text-sm font-bold text-white">Participe da Poker Vision Academy</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">Comunidade gratuita com quizzes, dicas e análises educativas de poker no Telegram.</p>
            </div>
            <a
              href={telegramCommunityUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-4 py-3 text-xs font-bold text-cyan-200 hover:bg-cyan-500/20 hover:text-white transition-colors"
              aria-label="Entrar na comunidade gratuita Poker Vision Academy pelo Telegram"
            >
              <Send className="h-4 w-4" /> Entrar no Telegram
            </a>
          </div>

          <div className="mb-16 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-slate-400" aria-label="Redes sociais da Poker Vision Academy">
            <span>Assista aos nossos desafios:</span>
            <a href={youtubeUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 font-semibold text-slate-200 hover:text-white transition-colors">
              <Youtube className="h-4 w-4 text-red-400" /> YouTube
            </a>
            <a href={instagramUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 font-semibold text-slate-200 hover:text-white transition-colors">
              <Instagram className="h-4 w-4 text-pink-400" /> Instagram
            </a>
          </div>

          <div className="relative max-w-4xl mx-auto rounded-3xl p-3 bg-gradient-to-b from-emerald-800/30 to-black/60 border border-emerald-700/40 shadow-[0_0_50px_rgba(5,150,105,0.2)]">
            <div className="bg-[#05140e] rounded-2xl p-6 sm:p-10 border border-emerald-900/60 flex flex-col items-center">
              <div className="flex items-center gap-2 mb-6 bg-amber-500/10 border border-amber-500/30 px-3 py-1 rounded-lg text-amber-400 text-xs font-bold">
                <Crown className="w-3.5 h-3.5" /> Exemplo pré-flop
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 w-full max-w-2xl mb-6">
                <div className="bg-[#0c2419] border border-emerald-800/50 p-4 rounded-xl text-center">
                  <span className="text-[10px] text-slate-400 uppercase tracking-widest block mb-1">Sua mão</span>
                  <span className="text-lg font-black text-emerald-400">A♠ A♥</span>
                </div>
                <div className="bg-[#0c2419] border border-emerald-800/50 p-4 rounded-xl text-center">
                  <span className="text-[10px] text-slate-400 uppercase tracking-widest block mb-1">Posição</span>
                  <span className="text-lg font-black text-amber-400">BTN</span>
                </div>
                <div className="bg-[#0c2419] border border-emerald-800/50 p-4 rounded-xl text-center">
                  <span className="text-[10px] text-slate-400 uppercase tracking-widest block mb-1">Ação sugerida</span>
                  <span className="text-lg font-black text-emerald-400">RAISE</span>
                </div>
                <div className="bg-[#0c2419] border border-emerald-800/50 p-4 rounded-xl text-center">
                  <span className="text-[10px] text-slate-400 uppercase tracking-widest block mb-1">Tamanho</span>
                  <span className="text-lg font-black text-amber-400">2,2 BB</span>
                </div>
              </div>
              <p className="text-xs text-slate-400">MTT, mesa em fold até o botão. Abra por valor com par de ases.</p>
            </div>
          </div>
        </section>

        {/* RECURSOS / BENEFÍCIOS */}
        <section id="recursos" className="py-20 bg-[#05140e]/50 border-t border-emerald-900/30">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-3xl mx-auto mb-16">
              <h2 className="text-3xl sm:text-4xl font-black font-serif text-white mb-4">Por que os melhores jogadores escolhem o Poker Vision AI?</h2>
              <p className="text-sm sm:text-base text-slate-400">Ferramentas de desktop pesadas exigem configurações complexas. O nosso assistente entrega a resposta certa em segundos.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <div className="bg-[#0c2419]/80 border border-emerald-800/50 rounded-3xl p-8 shadow-xl hover:border-amber-400/50 transition-all group">
                <div className="w-12 h-12 rounded-2xl bg-amber-400/10 border border-amber-400/40 flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                  <Zap className="w-6 h-6 text-amber-400" />
                </div>
                <h3 className="text-xl font-bold text-white mb-3">Respostas Instantâneas</h3>
                <p className="text-sm text-slate-400 leading-relaxed">Insira as suas cartas, selecione a posição e stack em segundos para ver a ação sugerida e a justificativa.</p>
              </div>

              <div className="bg-[#0c2419]/80 border border-emerald-800/50 rounded-3xl p-8 shadow-xl hover:border-amber-400/50 transition-all group">
                <div className="w-12 h-12 rounded-2xl bg-amber-400/10 border border-amber-400/40 flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                  <Crown className="w-6 h-6 text-amber-400" />
                </div>
                <h3 className="text-xl font-bold text-white mb-3">Motor Pós-Flop PRO</h3>
                <p className="text-sm text-slate-400 leading-relaxed">Desbloqueie análises completas de texturas de board (Flop, Turn e River) para extrair valor máximo dos seus oponentes.</p>
              </div>

              <div className="bg-[#0c2419]/80 border border-emerald-800/50 rounded-3xl p-8 shadow-xl hover:border-amber-400/50 transition-all group">
                <div className="w-12 h-12 rounded-2xl bg-amber-400/10 border border-amber-400/40 flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                  <ShieldCheck className="w-6 h-6 text-amber-400" />
                </div>
                <h3 className="text-xl font-bold text-white mb-3">100% Otimizado p/ Celular</h3>
                <p className="text-sm text-slate-400 leading-relaxed">Projetado para estudar e revisar situações de poker pelo navegador do celular, fora das partidas. Não é uma ferramenta de assistência em tempo real.</p>
              </div>
            </div>
          </div>
        </section>

        {/* COMO FUNCIONA */}
        <section id="como-funciona" className="py-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <h2 className="text-3xl sm:text-4xl font-black font-serif text-white mb-4">Como Funciona em 3 Passos Simples</h2>
            <p className="text-sm sm:text-base text-slate-400">Sem complicações técnicas. Comece a melhorar o seu jogo imediatamente.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="bg-[#0c2419]/50 border border-emerald-800/40 rounded-3xl p-8 relative">
              <span className="absolute -top-4 left-8 w-10 h-10 rounded-xl bg-amber-500 text-slate-950 font-black flex items-center justify-center text-lg shadow-lg">1</span>
              <h3 className="text-lg font-bold text-white mb-3 mt-2">Escolha o Modo de Jogo</h3>
              <p className="text-sm text-slate-400">Selecione se está a jogar Cash Game, MTT / SNG ou Spin & Go com o stack efetivo correspondente.</p>
            </div>

            <div className="bg-[#0c2419]/50 border border-emerald-800/40 rounded-3xl p-8 relative">
              <span className="absolute -top-4 left-8 w-10 h-10 rounded-xl bg-amber-500 text-slate-950 font-black flex items-center justify-center text-lg shadow-lg">2</span>
              <h3 className="text-lg font-bold text-white mb-3 mt-2">Selecione as Cartas</h3>
              <p className="text-sm text-slate-400">Insira as suas 2 cartas de mão e, no plano PRO, adicione opcionalmente as cartas comunitárias do board.</p>
            </div>

            <div className="bg-[#0c2419]/50 border border-emerald-800/40 rounded-3xl p-8 relative">
              <span className="absolute -top-4 left-8 w-10 h-10 rounded-xl bg-amber-500 text-slate-950 font-black flex items-center justify-center text-lg shadow-lg">3</span>
              <h3 className="text-lg font-bold text-white mb-3 mt-2">Revise a recomendação</h3>
              <p className="text-sm text-slate-400">Veja a ação sugerida, o tamanho indicativo da aposta e a justificativa.</p>
            </div>
          </div>
        </section>

        {/* PLANOS E PREÇOS */}
        <section id="precos" className="py-20 bg-[#05140e]/50 border-t border-emerald-900/30">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-3xl mx-auto mb-16">
              <h2 className="text-3xl sm:text-4xl font-black font-serif text-white mb-4">Planos Acessíveis para Todos os Jogadores</h2>
              <p className="text-sm sm:text-base text-slate-400">Novos usuários elegíveis podem testar o PRO por 3 dias, sem cartão e sem cobrança automática, antes de escolher um plano.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-5xl mx-auto">
              {/* Mensal */}
              <div className="bg-[#0c2419] border border-emerald-800/60 rounded-3xl p-8 flex flex-col justify-between shadow-xl">
                <div>
                  <h3 className="text-lg font-bold text-white mb-2">Plano Mensal</h3>
                  <p className="text-xs text-slate-400 mb-6">Flexibilidade total para testar e lucrar.</p>
                  <div className="text-3xl font-black text-amber-400 mb-6">R$ 29,90 <span className="text-xs font-normal text-slate-400">/mês</span></div>
                  <ul className="flex flex-col gap-3 text-xs text-slate-300 mb-8">
                    <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-400" /> Acesso a todos os modos (MTT, Cash, Spin)</li>
                    <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-400" /> Motor PRO de Pós-Flop desbloqueado</li>
                  </ul>
                </div>
                <button
                  onClick={() => { setSelectedPlan('mensal'); setShowUpgradeModal(true); }}
                  className="w-full py-3.5 bg-emerald-800/40 hover:bg-emerald-700 text-white font-black rounded-xl text-xs uppercase tracking-wider transition-all border border-emerald-700/60"
                >
                  Assinar Mensal
                </button>
              </div>

              {/* Semestral */}
              <div className="bg-[#0c2419] border border-emerald-800/60 rounded-3xl p-8 flex flex-col justify-between shadow-xl">
                <div>
                  <h3 className="text-lg font-bold text-white mb-2">Plano Semestral</h3>
                  <p className="text-xs text-slate-400 mb-6">Ideal para grind consistente de 6 meses.</p>
                  <div className="text-3xl font-black text-amber-400 mb-6">R$ 149,90 <span className="text-xs font-normal text-slate-400">/semestre</span></div>
                  <ul className="flex flex-col gap-3 text-xs text-slate-300 mb-8">
                    <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-400" /> Todos os benefícios do PRO</li>
                    <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-400" /> Economia em relação ao mensal</li>
                    <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-400" /> Suporte prioritário via WhatsApp</li>
                  </ul>
                </div>
                <button
                  onClick={() => { setSelectedPlan('semestral'); setShowUpgradeModal(true); }}
                  className="w-full py-3.5 bg-emerald-800/40 hover:bg-emerald-700 text-white font-black rounded-xl text-xs uppercase tracking-wider transition-all border border-emerald-700/60"
                >
                  Assinar Semestral
                </button>
              </div>

              {/* Anual (Destaque) */}
              <div className="bg-gradient-to-b from-[#0c2419] to-[#05140e] border-2 border-amber-500/50 rounded-3xl p-8 flex flex-col justify-between shadow-[0_0_30px_rgba(245,158,11,0.15)] relative transform md:-translate-y-2">
                <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 bg-amber-500 text-slate-950 font-black text-[10px] px-3 py-1 rounded-full uppercase tracking-widest shadow-md">
                  Mais Popular (-30%)
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white mb-2 mt-1">Plano Anual</h3>
                  <p className="text-xs text-slate-400 mb-6">Para profissionais e regs focados em longo prazo.</p>
                  <div className="text-3xl font-black text-amber-400 mb-6">R$ 249,90 <span className="text-xs font-normal text-slate-400">/ano</span></div>
                  <ul className="flex flex-col gap-3 text-xs text-slate-300 mb-8">
                    <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-amber-400" /> Acesso total por 365 dias</li>
                    <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-amber-400" /> Maior desconto da plataforma</li>
                    <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-amber-400" /> Acesso antecipado a novos recursos</li>
                  </ul>
                </div>
                <button
                  onClick={() => { setSelectedPlan('anual'); setShowUpgradeModal(true); }}
                  className="w-full py-3.5 bg-gradient-to-r from-amber-500 to-amber-400 hover:scale-[1.02] text-slate-950 font-black rounded-xl text-xs uppercase tracking-wider transition-all shadow-[0_0_20px_rgba(245,158,11,0.4)]"
                >
                  Assinar Anual PRO
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ (DÚVIDAS FREQUENTES) */}
        <section id="faq" className="py-20 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-black font-serif text-white mb-4">Dúvidas Frequentes (FAQ)</h2>
            <p className="text-sm text-slate-400">Tudo o que precisa de saber antes de começar.</p>
          </div>

          <div className="flex flex-col gap-4">
            {[
              {
                q: "Como funcionam os 3 dias grátis do PRO?",
                a: "Crie uma conta e confirme seu e-mail. Se essa caixa de e-mail ainda não utilizou o benefício, o teste PRO de 72 horas é ativado automaticamente. Não é necessário cartão e não existe cobrança automática. Ao terminar o período, você continua com o pré-flop gratuito ou pode escolher um plano PRO."
              },
              {
                q: "Como recebo o acesso PRO após o pagamento?",
                a: "A liberação é 100% automática e instantânea logo após a confirmação do pagamento via Mercado Pago (Pix ou Cartão). A coroa dourada acende na hora no seu app."
              },
              {
                q: "Funciona em celulares e computadores?",
                a: "Sim! O Poker Vision AI foi totalmente otimizado para rodar perfeitamente tanto no navegador do seu celular quanto no computador."
              },
              {
                q: "Posso cancelar a assinatura quando quiser?",
                a: "Sim, no plano mensal você tem total liberdade de gerenciar ou cancelar a sua assinatura de forma simples a qualquer momento."
              },
              {
                q: "As decisões são baseadas em GTO real?",
                a: "As recomendações usam regras de estratégia que consideram a mão e o contexto informado. Use-as como apoio ao estudo."
              }
            ].map((faq, idx) => (
              <div key={idx} className="bg-[#0c2419]/70 border border-emerald-800/50 rounded-2xl overflow-hidden transition-all">
                <button
                  onClick={() => setActiveFaq(activeFaq === idx ? null : idx)}
                  className="w-full p-5 text-left font-bold text-sm sm:text-base text-white flex items-center justify-between gap-4"
                >
                  <span>{faq.q}</span>
                  <ChevronDown className={`w-5 h-5 text-amber-400 transition-transform ${activeFaq === idx ? 'rotate-180' : ''}`} />
                </button>
                {activeFaq === idx && (
                  <div className="px-5 pb-5 text-xs sm:text-sm text-slate-300 leading-relaxed border-t border-emerald-900/40 pt-3">
                    {faq.a}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* FOOTER */}
        <footer className="bg-[#020806] border-t border-emerald-900/40 py-12 px-4 sm:px-6 lg:px-8 text-center text-xs text-slate-400">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-6">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber-400" />
              <span className="font-serif font-bold text-white">Poker Vision AI</span>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6">
              <button onClick={() => setActiveModal('terms')} className="hover:text-amber-400 transition-colors">Termos de Uso</button>
              <button onClick={() => setActiveModal('privacy')} className="hover:text-amber-400 transition-colors">Política de Privacidade</button>
              <button onClick={openAnalyticsConsentSettings} className="hover:text-amber-400 transition-colors">Preferências de métricas</button>
              <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="hover:text-emerald-400 transition-colors flex items-center gap-1 font-bold text-emerald-400">
                <MessageSquare className="w-3.5 h-3.5" /> Suporte WhatsApp
              </a>
              <a href={telegramCommunityUrl} target="_blank" rel="noopener noreferrer" className="hover:text-cyan-200 transition-colors flex items-center gap-1 font-bold text-cyan-300">
                <Send className="w-3.5 h-3.5" /> Comunidade Telegram
              </a>
              <a href={youtubeUrl} target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors flex items-center gap-1 font-bold text-slate-300" aria-label="Visitar canal do Poker Vision AI no YouTube">
                <Youtube className="w-3.5 h-3.5" /> YouTube
              </a>
              <a href={instagramUrl} target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors flex items-center gap-1 font-bold text-slate-300" aria-label="Visitar Poker Vision AI no Instagram">
                <Instagram className="w-3.5 h-3.5" /> Instagram
              </a>
            </div>
            <div>
              © 2026 Poker Vision AI. Todos os direitos reservados.
            </div>
          </div>
        </footer>

        {/* MODAL DE UPGRADE / PLANOS (DA LANDING PAGE) */}
        {showUpgradeModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm transition-all">
            <div className="bg-[#0a1f15] border border-amber-500/30 w-full max-w-sm rounded-[2rem] p-6 shadow-[0_0_40px_rgba(5,20,14,0.9)] text-center relative overflow-hidden animate-in fade-in zoom-in-95 duration-200">
              <div className="absolute top-[-50px] left-1/2 -translate-x-1/2 w-32 h-32 bg-amber-500/20 rounded-full blur-[40px]"></div>
              <Crown className="w-12 h-12 text-amber-400 mx-auto mb-3 drop-shadow-[0_0_10px_rgba(251,191,36,0.6)] relative z-10" />
              <h2 className="text-xl font-black text-transparent bg-clip-text bg-gradient-to-r from-white to-slate-300 mb-2 relative z-10">Desbloqueie o Motor PRO</h2>
              <p className="text-slate-400 text-xs mb-5 leading-relaxed relative z-10">
                Estude o Pós-Flop com avaliação de combinações, contexto de stack e cálculo de pot odds. As ações continuam heurísticas.
              </p>

              <div className="grid grid-cols-3 gap-2 mb-5 relative z-10">
                {[
                  { id: 'mensal', name: 'Mensal', price: 'R$ 29,90' },
                  { id: 'semestral', name: 'Semestral', price: 'R$ 149,90' },
                  { id: 'anual', name: 'Anual', price: 'R$ 249,90', badge: '-30%' }
                ].map(p => (
                  <button
                    key={p.id}
                    onClick={() => setSelectedPlan(p.id as any)}
                    className={`p-2.5 rounded-xl border flex flex-col items-center justify-center transition-all relative ${selectedPlan === p.id ? 'bg-amber-400/20 border-amber-400 text-white shadow-[0_0_15px_rgba(245,158,11,0.2)]' : 'bg-[#05140e] border-emerald-800/60 text-slate-400 hover:border-emerald-600'}`}
                  >
                    {p.badge && <span className="absolute -top-2 bg-amber-500 text-slate-950 text-[8px] font-black px-1.5 py-0.2 rounded-full">{p.badge}</span>}
                    <span className="text-[11px] font-bold">{p.name}</span>
                    <span className="text-xs font-black text-amber-400 mt-0.5">{p.price}</span>
                  </button>
                ))}
              </div>

              <div className="flex flex-col gap-3 relative z-10">
                {checkoutError && (
                  <div className="bg-red-950/40 text-red-400 text-xs py-2 px-3 rounded-lg border border-red-900/50 flex items-center justify-center gap-1.5">
                    <AlertCircle className="w-4 h-4" /> {checkoutError}
                  </div>
                )}

                <button
                  onClick={() => handlePayment(selectedPlan)}
                  disabled={isCheckoutLoading}
                  className="w-full py-3.5 bg-gradient-to-r from-amber-500 to-amber-400 text-slate-950 font-black rounded-xl shadow-[0_0_20px_rgba(245,158,11,0.3)] hover:scale-[1.02] active:scale-[0.98] transition-all flex items-center justify-center gap-2 text-sm uppercase tracking-wider"
                >
                  {isCheckoutLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : `Assinar Plano ${selectedPlan}`}
                </button>
                <button onClick={() => setShowUpgradeModal(false)} className="text-xs font-bold text-slate-500 hover:text-white py-1 transition-colors">
                  Fechar
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAIS LEGAIS (TERMOS E PRIVACIDADE) */}
        {activeModal && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
            <div className="bg-[#0a1f15] border border-emerald-800 w-full max-w-lg rounded-3xl p-6 sm:p-8 max-h-[80vh] overflow-y-auto relative">
              <button onClick={() => setActiveModal(null)} className="absolute top-5 right-5 text-slate-400 hover:text-white"><X className="w-5 h-5" /></button>
              <h3 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
                <FileText className="w-5 h-5 text-amber-400" />
                {activeModal === 'terms' ? 'Termos de Uso' : 'Política de Privacidade'}
              </h3>
              <div className="text-xs sm:text-sm text-slate-300 leading-relaxed flex flex-col gap-3">
                {activeModal === 'terms' ? (
                  <>
                    <p>Bem-vindo ao Poker Vision AI. Ao utilizar a nossa aplicação, concorda com os presentes termos de serviço e condições de utilização.</p>
                    <p><strong>1. Utilização do Serviço:</strong> O Poker Vision AI é uma ferramenta de estudo que usa heurísticas para sugerir ações em mãos de poker.</p>
                    <p><strong>2. Pagamentos e Assinaturas:</strong> Os planos são cobrados antecipadamente através do Mercado Pago. As renovações e acessos seguem o período contratado (mensal, semestral ou anual).</p>
                    <p><strong>3. Responsabilidade:</strong> O utilizador é o único responsável pelas decisões tomadas nas mesas de jogo reais ou virtuais.</p>
                  </>
                ) : (
                  <>
                    <p>A sua privacidade é fundamental para nós. Esta política descreve como recolhemos e tratamos as suas informações.</p>
                    <p><strong>1. Dados Recolhidos:</strong> Recolhemos o seu endereço de e-mail através do processo de autenticação (Firebase) estritamente para gerir o seu acesso e status de utilizador PRO.</p>
                    <p><strong>2. Pagamentos seguros:</strong> Todos os pagamentos são processados diretamente pelo Mercado Pago, não armazenamos dados de cartões de crédito no nosso servidor.</p>
                    <p><strong>3. Segurança:</strong> Utilizamos protocolos criptografados e Firebase Firestore para proteger os seus dados, conforme as configurações de acesso.</p>
                    <p><strong>4. Métricas opcionais:</strong> Com seu consentimento, usamos Google Analytics para medir visitas e etapas do uso do aplicativo. O serviço pode utilizar identificadores e cookies analíticos. Não enviamos e-mails, cartas nem análises individuais nos eventos. Você pode recusar ou revogar a permissão em “Preferências de métricas”.</p>
                    <button type="button" onClick={openAnalyticsConsentSettings} className="text-amber-300 text-left underline">Alterar preferência de métricas</button>
                  </>
                )}
              </div>
              <button onClick={() => setActiveModal(null)} className="mt-6 w-full py-3 bg-emerald-800 text-white font-bold rounded-xl text-xs uppercase">Entendido</button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // --- APLICAÇÃO DE ESTUDO DE TEXAS HOLD'EM (MOTOR HEURÍSTICO) ---
  return (
    <div className="min-h-screen bg-[#020806] text-slate-100 flex flex-col font-sans select-none pb-12 relative">
      <header className="px-4 pt-3 pb-2 bg-[#0c2419]/95 backdrop-blur-md border-b border-emerald-800/60 shadow-lg sticky top-0 z-20">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center border transition-all duration-300 ${isCalculating ? 'bg-amber-400 border-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.6)] scale-105' : 'bg-amber-400/10 border-amber-400/50'}`}>
              <Zap className={`w-5 h-5 ${isCalculating ? 'text-slate-900 animate-pulse' : 'text-amber-400'}`} />
            </div>
            <div>
              <h1 className="text-base font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-200 to-amber-500 font-serif leading-none flex items-center gap-1.5">
                POKER VISION {isProUser ? <Crown className="w-4 h-4 text-amber-400 drop-shadow-[0_0_5px_rgba(251,191,36,0.8)]" /> : <span className="px-1.5 py-0.5 bg-slate-800 border border-slate-700 text-[9px] rounded text-slate-400 font-bold">FREE</span>}
              </h1>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="text-[10px] text-emerald-400/70 font-medium truncate max-w-[130px] block">{user?.email ?? 'Modo visitante'}</span>
                {isProUser && daysRemaining !== null && (
                  <span className="text-[9px] bg-amber-500/20 text-amber-400 px-1.5 py-0.2 rounded border border-amber-500/30 font-bold flex items-center gap-1">
                    <Clock className="w-2.5 h-2.5" /> {access?.plan === 'trial' ? 'Teste PRO · ' : ''}{daysRemaining}d restantes
                  </span>
                )}
              </div>
            </div>
          </div>
          <div className="flex gap-2">
            {!isProUser && (
              <button onClick={openPro} className="px-3 py-1.5 bg-gradient-to-r from-amber-500 to-amber-400 text-slate-950 font-black text-xs rounded-xl shadow-md flex items-center gap-1">
                <Crown className="w-3.5 h-3.5" /> PRO
              </button>
            )}
            <button onClick={resetTable} className="p-2 rounded-xl bg-emerald-950/50 border border-emerald-800 text-emerald-400 hover:bg-emerald-900 hover:text-white active:scale-90 transition-all"><RotateCcw className="w-4 h-4" /></button>
            {user ? <button aria-label="Sair da conta" onClick={() => { setShowLoginScreen(false); void signOut(auth); }} className="p-2 rounded-xl bg-red-950/30 border border-red-900/40 text-red-400 hover:bg-red-900/60 hover:text-white active:scale-90 transition-all"><LogOut className="w-4 h-4" /></button> : <button type="button" onClick={() => { setAuthMode('login'); setShowLoginScreen(true); }} className="text-xs font-bold text-emerald-300">Entrar</button>}
          </div>
        </div>
        <div className="flex p-1 bg-black/40 rounded-xl border border-emerald-900/40 shadow-inner">
          {[{ id: 'CASH', label: 'CASH', icon: <Coins className="w-3.5 h-3.5" /> }, { id: 'MTT', label: 'MTT / SNG', icon: <Trophy className="w-3.5 h-3.5" /> }, { id: 'SPIN', label: 'SPIN & GO', icon: <Swords className="w-3.5 h-3.5" /> }].map(m => (
            <button key={m.id} onClick={() => handleModeChange(m.id as GameMode)} className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-bold rounded-lg transition-all duration-200 ${gameMode === m.id ? 'bg-gradient-to-t from-emerald-700 to-emerald-600 text-white shadow-md' : 'text-emerald-500/60 hover:text-emerald-300 hover:bg-emerald-900/30'}`}>{m.icon} {m.label}</button>
          ))}
        </div>
      </header>

      <main className="flex-1 p-3 max-w-md mx-auto w-full flex flex-col gap-3">
        <section className="bg-[#0c2419] border border-emerald-800/50 rounded-2xl p-3">
          <span className="text-[11px] font-bold text-amber-400/80 uppercase tracking-widest block mb-2">Formato da mesa</span>
          <div className="grid grid-cols-3 gap-2">
            {([3,6,9] as const).map(size => (
              <button key={size} type="button" disabled={gameMode==='SPIN' && size!==3}
                onClick={()=>handleTableSizeChange(size)}
                aria-pressed={tableSize===size}
                className={`px-2 py-2 rounded-xl text-xs font-bold border ${tableSize===size
                  ?'bg-amber-400 text-slate-950 border-amber-300'
                  :'bg-[#05140e] border-emerald-800 text-emerald-300'} disabled:opacity-30`}>
                {size}-max
              </button>
            ))}
          </div>
          <p className="text-[10px] text-emerald-200/60 mt-2">
            Selecione o número de jogadores na mão. 9-max usa posições completas e ranges heurísticos conservadores; a referência licenciada é somente 6-max.
          </p>
        </section>
        <div className="bg-[#0c2419] border border-emerald-800/50 rounded-2xl p-3 shadow-lg transition-all hover:border-emerald-700/60">
          <span className="text-[11px] font-bold text-amber-400/80 uppercase tracking-widest block mb-2">1. Suas Cartas</span>
          <div onClick={() => { setHeroHand([]); setPickerTarget('hero'); }} className="flex justify-center gap-3 p-4 bg-[#05140e] rounded-xl border border-dashed border-emerald-800/80 cursor-pointer hover:bg-emerald-950/30 transition-colors group">
            {heroHand.length === 2 ? heroHand.map((c, i) => (
              <div key={i} className="w-16 h-22 bg-white text-slate-900 rounded-lg flex flex-col items-center justify-between p-1.5 shadow-[0_4px_10px_rgba(0,0,0,0.3)] font-black text-lg transform transition-transform group-hover:scale-105">
                <span className={c.includes('h') || c.includes('d') ? 'text-red-600' : 'text-slate-900'}>{c[0]}</span>
                <span className={`text-2xl ${c.includes('h') || c.includes('d') ? 'text-red-600' : 'text-slate-900'}`}>{c.includes('s') ? '♠' : c.includes('h') ? '♥' : c.includes('d') ? '♦' : '♣'}</span>
              </div>
            )) : <div className="py-4 text-emerald-600 font-bold text-sm group-hover:text-amber-400 transition-colors flex items-center gap-2">Toque para selecionar <span className="animate-bounce">👇</span></div>}
          </div>
        </div>

        <div className="relative bg-[#0c2419] border border-emerald-800/50 rounded-2xl p-3 shadow-lg overflow-hidden transition-all hover:border-emerald-700/60">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold text-amber-400/80 uppercase tracking-widest">2. Board (Pós-Flop)</span>
            {!isProUser && <span className="bg-amber-500/20 text-amber-400 text-[9px] px-2 py-0.5 rounded border border-amber-500/30 font-bold flex gap-1 items-center shadow-[0_0_8px_rgba(245,158,11,0.2)]"><Lock className="w-3 h-3" /> PRO</span>}
          </div>
          <div onClick={() => { if (user && !access) return; if (!isProUser) { openPro(); return; } setPickerTarget('board'); }} className={`flex justify-center gap-1.5 p-4 rounded-xl border border-dashed cursor-pointer transition-all ${isProUser ? 'bg-[#05140e] border-emerald-800/80 hover:bg-emerald-950/30 group' : 'bg-[#020806]/80 border-emerald-900/50 blur-[3px] scale-[0.98]'}`}>
            {[1, 2, 3, 4, 5].map((_, i) => {
              const c = boardCards[i];
              return c ? (
                <div key={i} className={`w-11 h-16 bg-white rounded-md flex flex-col items-center justify-between p-1 shadow-md font-black text-sm ${isProUser && 'transform transition-transform group-hover:scale-105'}`}>
                  <span className={c.includes('h') || c.includes('d') ? 'text-red-600' : 'text-slate-900'}>{c[0]}</span>
                  <span className={c.includes('h') || c.includes('d') ? 'text-red-600' : 'text-slate-900'}>{c.includes('s') ? '♠' : c.includes('h') ? '♥' : c.includes('d') ? '♦' : '♣'}</span>
                </div>
              ) : <div key={i} className="w-11 h-16 bg-[#0c2419] rounded-md border border-emerald-800/50 flex items-center justify-center text-emerald-700 text-xs font-bold">{i < 3 ? 'F' : i === 3 ? 'T' : 'R'}</div>;
            })}
          </div>
          {!isProUser && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/50 backdrop-blur-[1px]">
              <button onClick={openPro} className="bg-gradient-to-r from-amber-500 to-amber-400 text-slate-950 text-xs font-black px-5 py-2.5 rounded-full flex items-center gap-2 shadow-[0_0_15px_rgba(245,158,11,0.4)] hover:scale-105 active:scale-95 transition-all">
                <Lock className="w-3.5 h-3.5" /> Desbloquear Board
              </button>
            </div>
          )}
        </div>

        {boardCards.length >= 3 && isProUser && (
          <div className="bg-[#0c2419] border border-emerald-800/50 rounded-2xl p-3 shadow-lg flex flex-col gap-2">
            <span className="text-[11px] font-bold text-amber-400/80 uppercase">Pote e preço do call (pós-flop)</span>
            <div className="grid grid-cols-2 gap-3">
              <label htmlFor="pote-bb" className="flex flex-col gap-1 text-xs text-emerald-200">
                Pote atual (BB)
                <input id="pote-bb" type="number" min="0.01" step="0.5" inputMode="decimal"
                  value={potBB ?? ''} placeholder="Ex.: 9"
                  onChange={(e) => setPotBB(e.target.value === '' ? null : Number(e.target.value))}
                  className="rounded-lg bg-[#05140e] border border-emerald-700 px-2 py-2 text-white"
                />
              </label>
              <label htmlFor="call-bb" className="flex flex-col gap-1 text-xs text-emerald-200">
                Valor a pagar (BB)
                <input id="call-bb" type="number" min="0" max="300" step="0.5" inputMode="decimal"
                  value={callBB ?? ''} placeholder="Ex.: 3"
                  onChange={(e) => setCallBB(e.target.value === '' ? null : Number(e.target.value))}
                  className="rounded-lg bg-[#05140e] border border-emerald-700 px-2 py-2 text-white"
                />
              </label>
            </div>
            <span className="text-[10px] text-emerald-200/60">Pote atual inclui a aposta rival, antes do seu call. O cálculo mostra a equidade exigida, sem recomendar pagar automaticamente.</span>
          </div>
        )}

        <div className="bg-[#07180f] text-emerald-200/70 border border-emerald-900/40 rounded-xl px-3 py-2 text-[10px] leading-relaxed">
          Motor padrão: heurísticas não calibradas por solver/ICM. O modo de consulta licenciada exige stacks iguais, formato correto e ante exatamente correspondente à fonte. Pot odds calculam apenas o preço do call.
        </div>

        {gameMode !== 'CASH' && (
          <div className="bg-[#0c2419] border border-emerald-800/50 rounded-2xl p-3 shadow-lg">
            <div className="flex items-center justify-between gap-2 mb-2">
              <label htmlFor="ante-total-bb" className="text-[11px] font-bold text-amber-400/80 uppercase tracking-widest">
                Ante total na mesa
              </label>
              <div className="flex items-center gap-1.5 text-xs text-emerald-200">
                <input id="ante-total-bb" type="number" min="0" max="10" step="0.5" inputMode="decimal"
                  value={Number.isFinite(anteTotalBB) ? anteTotalBB : ''}
                  onChange={e=>{const bb=e.target.value === '' ? 0 : Number(e.target.value);setReferenceEqualStacks(false);setAnteTotalBB(bb);setAnteStructure(bb===0?'none':'other');}}
                  className="w-16 rounded-lg bg-[#05140e] border border-emerald-700 px-2 py-1.5 text-right text-white font-bold" />
                BB
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 mb-2">
              {([
                {id:'none',label:'Sem ante',bb:0},
                {id:'bb-ante',label:'BB Ante 1',bb:1},
                {id:'other',label:'Outro ante',bb:anteTotalBB>0?anteTotalBB:0.5},
              ] as const).map(option=>(
                <button type="button" key={option.id} onClick={()=>{
                    setReferenceEqualStacks(false);setAnteStructure(option.id);setAnteTotalBB(option.bb);
                  }}
                  aria-pressed={anteStructure===option.id}
                  className={`rounded-lg px-1 py-2 text-[11px] font-bold ${anteStructure===option.id ?
                    'bg-amber-400 text-slate-950' : 'bg-[#05140e] border border-emerald-800 text-emerald-300'}`}>
                  {option.label}
                </button>
              ))}
            </div>
            <p className="text-[10px] text-emerald-200/60 leading-relaxed">
              BB Ante 1 = 1 BB pago pelo big blind; pote inicial de 2,5 BB. Em Outro ante, informe o TOTAL dos antes.
              Um total de 1 BB vindo de antes individuais NÃO é equivalente à fonte BB Ante.
              Se o pote pós-flop já inclui os antes, não some novamente.
            </p>
          </div>
        )}

        <div className="bg-[#0c2419] border border-emerald-800/50 rounded-2xl p-3 shadow-lg">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-[11px] font-bold text-amber-400/80 uppercase tracking-widest">3. Stack Efetivo</span>
            <label className="flex items-center gap-2 text-xs text-emerald-200" htmlFor="stack-exato">
              <input id="stack-exato" type="number" min="1" max="300" step="1" inputMode="numeric"
                value={Number.isFinite(stackBB) ? stackBB : ''}
                onChange={(e) => handleStackChange(e.target.value === '' ? 0 : Number(e.target.value))}
                className="w-16 rounded-lg bg-[#05140e] border border-emerald-700 px-2 py-1.5 text-right text-white font-bold"
              /> BB
            </label>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'low', label: 'LOW', range: '1–20 BB' },
              { id: 'medium', label: 'MEDIUM', range: '21–49 BB' },
              { id: 'deep', label: 'DEEP', range: '50+ BB' },
            ].map(s => (
              <button
                key={s.id}
                type="button"
                onClick={() => handleStackChange(s.id === 'low' ? 12 : s.id === 'medium' ? 40 : 100)}
                aria-label={`${s.label}: ${s.range}`}
                className={`min-h-[54px] px-1 py-2 rounded-xl flex flex-col items-center justify-center gap-1 text-center font-bold transition-all active:scale-95 ${stackDepth === s.id ? 'bg-amber-400 text-slate-950 shadow-[0_2px_10px_rgba(251,191,36,0.3)] border-amber-300' : 'bg-[#05140e] border border-emerald-800/60 text-emerald-400 hover:border-emerald-600'}`}
              >
                <span className="text-xs">{s.label}</span>
                <span className="text-[10px] leading-none font-semibold">{s.range}</span>
              </button>
            ))}
          </div>
          <p className="mt-2 text-[10px] text-emerald-200/60 leading-relaxed">
            Digite o stack efetivo (menor stack envolvido) ou selecione uma faixa. Presets: 12 / 40 / 100 BB.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="bg-[#0c2419] border border-emerald-800/50 rounded-2xl p-3 shadow-lg">
            <span className="text-[11px] font-bold text-amber-400/80 uppercase tracking-widest block mb-2">4. Posição</span>
            <div className="grid grid-cols-2 gap-1.5">
              {activePositions.map(pos => <button key={pos} onClick={() => handlePositionChange(pos)} className={`py-2 rounded-lg text-xs font-black transition-all active:scale-95 ${position === pos ? 'bg-emerald-500 text-slate-950 shadow-[0_2px_8px_rgba(16,185,129,0.4)] border-emerald-400' : 'bg-[#05140e] border border-emerald-800/60 text-emerald-500 hover:border-emerald-600'}`}>{pos}</button>)}
            </div>
          </div>
          <div className="bg-[#0c2419] border border-emerald-800/50 rounded-2xl p-3 shadow-lg">
            <span className="text-[11px] font-bold text-amber-400/80 uppercase tracking-widest block mb-2">5. Ação Pré-Flop</span>
            <div className="flex flex-col gap-1.5">
              {[{ id: 'unopened', label: 'Mesa em Fold' }, { id: 'limp', label: 'Limpers' }, { id: 'raise', label: 'Raise Prévio' }, { id: '3bet', label: '3-Bet Prévia' }].map(act => (
                <button key={act.id} onClick={() => handleActionChange(act.id as any)} className={`py-2 px-1 rounded-lg font-bold text-xs transition-all active:scale-95 ${actionToHero === act.id ? 'bg-amber-400 text-slate-950 shadow-[0_2px_8px_rgba(251,191,36,0.3)] border-amber-300' : 'bg-[#05140e] border border-emerald-800/60 text-emerald-500 hover:border-emerald-600'}`}>{act.label}</button>
              ))}
            </div>
          </div>
        </div>

        {(actionToHero === 'raise' || actionToHero === '3bet') && boardCards.length === 0 && (
          <div className="bg-[#0c2419] border border-emerald-800/50 rounded-2xl p-3 shadow-lg flex flex-col gap-2">
            <span className="text-[11px] font-bold text-amber-400/80 uppercase">6. Contexto do Agressor (opcional)</span>
            <div className="grid grid-cols-6 gap-1">
              {activePositions.filter(p => p !== position).map(p => (
                <button key={p} type="button" onClick={() => setAggressorPosition(aggressorPosition === p ? null : p)}
                  className={`rounded-lg px-0.5 py-2 text-[11px] font-bold ${aggressorPosition === p ? 'bg-amber-400 text-slate-950' : 'bg-[#05140e] border border-emerald-800/70 text-emerald-300'}`}>{p}</button>
              ))}
            </div>
            <label htmlFor="valor-raise" className="flex items-center justify-between gap-2 text-xs text-emerald-200">
              Total do {actionToHero === '3bet' ? '3-bet' : 'raise'} (BB)
              <input id="valor-raise" type="number" min="2" max="300" step="0.5" inputMode="decimal"
                placeholder="Ex.: 2.5" value={facingSizeBB ?? ''}
                onChange={(e) => setFacingSizeBB(e.target.value === '' ? null : Number(e.target.value))}
                className="w-24 rounded-lg bg-[#05140e] border border-emerald-700 px-2 py-2 text-right text-white"
              />
            </label>
            <span className="text-[10px] text-emerald-200/60">Informe o total apostado pelo adversário, não apenas o incremento. Sem valores, a análise permanece aproximada.</span>
          </div>
        )}

        {referenceEligible && (
          <label className="flex items-start gap-3 border border-amber-500/30 bg-[#0c2419] rounded-xl p-3 cursor-pointer">
            <input type="checkbox" checked={referenceEqualStacks}
              onChange={e=>setReferenceEqualStacks(e.target.checked)}
              className="mt-1 accent-amber-400" />
            <span className="text-xs text-emerald-200 leading-relaxed">
              <strong className="text-amber-300 block mb-1">Usar range licenciado de estudo (opcional)</strong>
              Confirmo cenário MTT {tableSize}-max, todos os {tableSize} jogadores com stacks iguais ANTES dos blinds{anteStructure==='bb-ante'?' e BB ante':''}, 5–12 BB e mesa em fold. O modelo é {anteStructure==='bb-ante'?'BB Ante 1 BB (v0.2.0)':'sem ante (v0.3.0)'}, RangeMyHand CC BY 4.0, chipEV push/fold. Na mesa 9-max, UTG+2 corresponde ao MP da fonte (6 jogadores por agir); MP local não é coberto. Em 9–12 BB, TODAS as classificações são apenas ESTUDO da árvore push/fold: min-raise e limp não foram avaliados. Estratégias mistas não recebem ação única.
            </span>
          </label>
        )}
        <div className={`mt-2 mb-8 transition-opacity duration-300 ${isCalculating ? 'opacity-40 scale-[0.98]' : 'opacity-100 scale-100'}`}>
          <DecisionDisplay decision={decision} />
        </div>
        {gameMode !== 'CASH' && <TournamentICMPanel mode={gameMode} />}
        <button type="button" onClick={openAnalyticsConsentSettings}
          className="text-xs text-slate-400 underline underline-offset-2 self-center mt-3">
          Preferências de métricas
        </button>
      </main>

      {showUpgradeModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm transition-all duration-300">
          <div className="bg-[#0a1f15] border border-amber-500/30 w-full max-w-sm rounded-[2rem] p-6 shadow-[0_0_40px_rgba(5,20,14,0.9)] text-center relative overflow-hidden transform animate-in fade-in zoom-in-95 duration-200">
            <div className="absolute top-[-50px] left-1/2 transform -translate-x-1/2 w-32 h-32 bg-amber-500/20 rounded-full blur-[40px]"></div>
            <Crown className="w-12 h-12 text-amber-400 mx-auto mb-3 drop-shadow-[0_0_10px_rgba(251,191,36,0.6)] relative z-10" />
            <h2 className="text-xl font-black text-transparent bg-clip-text bg-gradient-to-r from-white to-slate-300 mb-2 relative z-10">Desbloqueie o Motor PRO</h2>
            <p className="text-slate-400 text-xs mb-5 leading-relaxed relative z-10">
              Estude o Pós-Flop com avaliação de combinações, contexto de stack e cálculo de pot odds. As ações continuam heurísticas.
            </p>

            <div className="grid grid-cols-3 gap-2 mb-5 relative z-10">
              {[
                { id: 'mensal', name: 'Mensal', price: 'R$ 29,90' },
                { id: 'semestral', name: 'Semestral', price: 'R$ 149,90' },
                { id: 'anual', name: 'Anual', price: 'R$ 249,90', badge: '-30%' }
              ].map(p => (
                <button
                  key={p.id}
                  onClick={() => setSelectedPlan(p.id as any)}
                  className={`p-2.5 rounded-xl border flex flex-col items-center justify-center transition-all relative ${selectedPlan === p.id ? 'bg-amber-400/20 border-amber-400 text-white shadow-[0_0_15px_rgba(245,158,11,0.2)]' : 'bg-[#05140e] border-emerald-800/60 text-slate-400 hover:border-emerald-600'}`}
                >
                  {p.badge && <span className="absolute -top-2 bg-amber-500 text-slate-950 text-[8px] font-black px-1.5 py-0.2 rounded-full">{p.badge}</span>}
                  <span className="text-[11px] font-bold">{p.name}</span>
                  <span className="text-xs font-black text-amber-400 mt-0.5">{p.price}</span>
                </button>
              ))}
            </div>

            <div className="flex flex-col gap-3 relative z-10">
              {checkoutError && (
                <div className="bg-red-950/40 text-red-400 text-xs py-2 px-3 rounded-lg border border-red-900/50 flex items-center justify-center gap-1.5">
                  <AlertCircle className="w-4 h-4" /> {checkoutError}
                </div>
              )}

              <button
                onClick={() => handlePayment(selectedPlan)}
                disabled={isCheckoutLoading}
                className="w-full py-3.5 bg-gradient-to-r from-amber-500 to-amber-400 text-slate-950 font-black rounded-xl shadow-[0_0_20px_rgba(245,158,11,0.3)] hover:scale-[1.02] active:scale-[0.98] transition-all flex items-center justify-center gap-2 text-sm uppercase tracking-wider"
              >
                {isCheckoutLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : `Assinar Plano ${selectedPlan}`}
              </button>
              <button onClick={() => setShowUpgradeModal(false)} className="text-xs font-bold text-slate-500 hover:text-white py-1 transition-colors">
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {accessError && <p role="status" className="p-3 text-center text-amber-200">Não foi possível consultar seu acesso PRO. Vamos tentar novamente.</p>}
      <CardPickerModal
        isOpen={pickerTarget !== null}
        onClose={() => setPickerTarget(null)}
        selectedCards={pickerTarget === 'hero' ? heroHand : boardCards}
        usedCards={pickerTarget === 'hero' ? boardCards : heroHand}
        onSelectCard={(c) => {
          if (pickerTarget === 'hero') {
            if (heroHand.includes(c)) {
              setHeroHand(heroHand.filter(x => x !== c));
            } else {
              const u = [...heroHand, c];
              if (u.length > 2) return;
              setHeroHand(u);
              if (u.length === 2) setPickerTarget(null);
            }
          } else {
            if (boardCards.includes(c)) {
              setBoardCards(boardCards.filter(x => x !== c));
            } else {
              const u = [...boardCards, c];
              if (u.length <= 5) setBoardCards(u);
            }
          }
        }}
        maxCards={pickerTarget === 'hero' ? 2 : 5}
        title={pickerTarget === 'hero' ? "Cartas da Mão" : "Cartas da Mesa"}
      />
    </div>
  );
};

export default App;
