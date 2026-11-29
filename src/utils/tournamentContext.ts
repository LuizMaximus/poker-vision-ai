import type { GameMode } from './pokerEngine';
import type { TablePosition } from './pokerTypes';

/**
 * anteTotalBB = dead money added to the pot by antes for the whole table.
 * Example: standard 1 BB big-blind ante => anteTotalBB = 1,
 * NOT 1 per player. No ante from the hero is assumed for steal math.
 */
export function validateTournamentAnte(anteTotalBB: unknown, gameMode: GameMode): string | null {
  if (anteTotalBB === undefined || anteTotalBB === null) return null;
  if (typeof anteTotalBB !== 'number' || !Number.isFinite(anteTotalBB) ||
      anteTotalBB < 0 || anteTotalBB > 10) {
    return 'Ante total inválido: informe entre 0 e 10 BB para toda a mesa.';
  }
  if (gameMode === 'CASH' && anteTotalBB > 0) {
    return 'O modo Cash Game não utiliza o campo de ante total de torneio.';
  }
  return null;
}

export function initialPotBB(anteTotalBB: number): number {
  if (validateTournamentAnte(anteTotalBB, 'MTT')) throw new Error('Ante total inválido.');
  return 1.5 + anteTotalBB;
}

/**
 * Theoretical fold frequency for a PURE STEAL that has zero equity when called.
 * Available only before an unopened steal from SB, CO or BTN.
 * Assumes SB=0.5BB, BB=1BB, a BB-ante fully posted by BB (or dead money
 * from other players), no rake and no calls / future betting.
 *
 * Incremental risk: openBB - posted blind.
 * Net chips won on folds: initial pot - posted blind.
 */
export function pureStealRequiredFoldsPercent(
  openBB: number,
  heroPosition: TablePosition,
  anteTotalBB: number,
): number | null {
  if (!['SB','CO','BTN'].includes(heroPosition) ||
      !Number.isFinite(openBB) || openBB <= 0 ||
      validateTournamentAnte(anteTotalBB, 'MTT')) return null;
  const alreadyPosted = heroPosition === 'SB' ? 0.5 : 0;
  const risk = openBB - alreadyPosted;
  const reward = initialPotBB(anteTotalBB) - alreadyPosted;
  if (risk <= 0 || reward <= 0) return null;
  return Math.round(10000 * risk/(risk+reward))/100;
}
