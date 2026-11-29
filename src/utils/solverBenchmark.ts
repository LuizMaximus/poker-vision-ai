import type { GameMode } from './pokerEngine';
import type { PokerDecision } from './pokerTypes';
import { calculatePreflopDecision, type PreflopDecisionInput } from './preflopStrategy';

export type BenchmarkAction = 'FOLD' | 'CHECK' | 'CALL' | 'RAISE' | 'ALL-IN';
export interface SolverReferenceSpot {
  id: string;
  input: PreflopDecisionInput;
  /** Probabilidades de todas as ações da solução, de 0 a 1; devem somar 1. */
  frequencies: Partial<Record<BenchmarkAction, number>>;
}
export interface SolverReferenceSet {
  metadata: {
    provider: string;
    sourceVersion: string;
    rights: 'user-owned' | 'licensed-for-benchmark' | 'pending-permission';
    gameMode: GameMode;
    playerCount: number;
    anteBB: number;
    rakeBB: number;
    objective: 'chipEV' | 'ICM';
    notes?: string;
  };
  spots: SolverReferenceSpot[];
}
export interface SolverBenchmarkReport {
  total: number;
  compared: number;
  matched: number;
  mismatched: Array<{ id: string; actual: string; accepted: string[] }>;
  skipped: Array<{ id: string; reason: string }>;
  matchRatePercent: number | null;
}

/**
 * Offline comparison against a solver export lawfully obtained by the user.
 * Does NOT contain or download any ranges, nor claim EV-equivalence to a solver.
 */
export function compareAgainstSolver(
  data: SolverReferenceSet,
  decisionFn: (input: PreflopDecisionInput) => PokerDecision = calculatePreflopDecision,
): SolverBenchmarkReport {
  if (!data || !data.metadata || !Array.isArray(data.spots)) {
    throw new Error('Dataset inválido: metadata e spots são obrigatórios.');
  }
  const meta = data.metadata;
  if (meta.rights !== 'user-owned' && meta.rights !== 'licensed-for-benchmark') {
    throw new Error('Confirme que possui direitos para utilizar o dataset no benchmark. Não incluir ranges de terceiros sem licença.');
  }
  if (!meta.provider?.trim() || !meta.sourceVersion?.trim()) {
    throw new Error('Identifique o provedor e a versão da solução de referência.');
  }
  const expectedPlayers = meta.gameMode === 'SPIN' ? 3 : 6;
  const incompatible: string[] = [];
  if (meta.playerCount !== expectedPlayers) incompatible.push('quantidade de jogadores diferente de ' + expectedPlayers);
  if (!Number.isFinite(meta.anteBB) || meta.anteBB < 0 || meta.anteBB > 10) incompatible.push('ante total fora de 0–10 BB');
  if (meta.gameMode === 'CASH' && meta.anteBB > 0) incompatible.push('ante de torneio incompatível com Cash');
  if (meta.objective !== 'chipEV') incompatible.push('ICM não modelado pelo motor');
  if (meta.rakeBB !== 0) incompatible.push('rake não modelado pelo motor');

  const legalActions: BenchmarkAction[] = ['FOLD', 'CHECK', 'CALL', 'RAISE', 'ALL-IN'];
  const report: SolverBenchmarkReport = {
    total: data.spots.length, compared: 0, matched: 0, mismatched: [], skipped: [], matchRatePercent: null,
  };
  const ids = new Set<string>();
  for (const spot of data.spots) {
    if (!spot?.id?.trim() || ids.has(spot.id)) throw new Error('Spot sem ID ou ID duplicado: ' + spot?.id);
    ids.add(spot.id);
    if (!spot.input) throw new Error('Spot sem entrada: ' + spot.id);
    const frequencyValues = Object.values(spot.frequencies ?? {}) as unknown[];
    const frequencySum = frequencyValues.reduce<number>((sum, v) => sum + (typeof v === 'number' ? v : 0), 0);
    if (frequencyValues.length === 0 ||
      Object.keys(spot.frequencies).some(k => !legalActions.includes(k as BenchmarkAction)) ||
      frequencyValues.some(v => typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 1) ||
      Math.abs(frequencySum - 1) > 0.001) {
      throw new Error('Frequências inválidas no spot ' + spot.id + '. A soma precisa ser 1.');
    }
    const contextErrors = [...incompatible];
    if (spot.input.gameMode !== meta.gameMode) contextErrors.push('modalidade do spot diferente da referência');
    if ((spot.input.anteTotalBB ?? 0) !== meta.anteBB)
      contextErrors.push('ante total do spot não corresponde ao da solução');
    const stack = spot.input.stackBB;
    if (typeof stack !== 'number' || !Number.isFinite(stack) || stack < 1 || stack > 300)
      contextErrors.push('stack exato ausente ou inválido');
    if (spot.input.actionToHero === 'raise' || spot.input.actionToHero === '3bet') {
      if (!spot.input.aggressorPosition || !Number.isFinite(spot.input.facingSizeBB)) {
        contextErrors.push('raise/3-bet sem posição do agressor e sizing exato');
      }
    }
    if (contextErrors.length) {
      report.skipped.push({ id: spot.id, reason: contextErrors.join('; ') });
      continue;
    }
    const decision = decisionFn(spot.input);
    const accepted = legalActions.filter(action => (spot.frequencies[action] ?? 0) >= 0.05);
    report.compared++;
    if (accepted.includes(decision.action as BenchmarkAction)) report.matched++;
    else report.mismatched.push({ id: spot.id, actual: decision.action, accepted });
  }
  if (report.compared) report.matchRatePercent = Math.round((report.matched / report.compared) * 10000) / 100;
  return report;
}
