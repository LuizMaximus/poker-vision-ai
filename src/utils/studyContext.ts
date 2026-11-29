import type { ActionToHero, TablePosition } from './pokerTypes';

export const STACK_MIN_BB = 1;
export const STACK_MAX_BB = 300;
const positions = ['UTG', 'UTG1', 'UTG2', 'MP', 'HJ', 'CO', 'BTN', 'SB', 'BB'] as const;

export function stackBandFromBB(stackBB: number): 'low' | 'medium' | 'deep' {
  return stackBB <= 20 ? 'low' : stackBB < 50 ? 'medium' : 'deep';
}

export interface StudyContext {
  stackBB?: unknown;
  aggressorPosition?: unknown;
  facingSizeBB?: unknown;
  potBB?: unknown;
  callBB?: unknown;
}

export function validateStudyContext(
  input: StudyContext,
  position: TablePosition,
  action: ActionToHero,
  boardLength: number,
): string | null {
  const isBB = (value: unknown, min: number, max: number): value is number =>
    typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;

  if (input.stackBB !== undefined && !isBB(input.stackBB, STACK_MIN_BB, STACK_MAX_BB)) {
    return 'Stack efetivo inválido: informe um valor entre 1 e 300 BB.';
  }
  if (input.aggressorPosition !== undefined && input.aggressorPosition !== null) {
    if (!positions.includes(input.aggressorPosition as TablePosition) ||
        input.aggressorPosition === position ||
        (action !== 'raise' && action !== '3bet')) {
      return 'Posição do agressor inválida para esta situação.';
    }
  }
  if (input.facingSizeBB !== undefined && input.facingSizeBB !== null) {
    if (boardLength > 0 || !['raise', '3bet'].includes(action) ||
      !isBB(input.facingSizeBB, 2, STACK_MAX_BB)) {
      return 'Valor do raise inválido: informe o total da aposta pré-flop em BB (mínimo 2).';
    }
  }
  if (input.potBB !== undefined && input.potBB !== null) {
    if (boardLength === 0 || !isBB(input.potBB, 0.01, 10000)) {
      return 'Pote inválido: informe o pote atual em BB no pós-flop.';
    }
  }
  if (input.callBB !== undefined && input.callBB !== null) {
    if (boardLength === 0 || !isBB(input.callBB, 0, STACK_MAX_BB)) {
      return 'Valor a pagar inválido.';
    }
    if (typeof input.stackBB === 'number' && input.callBB > input.stackBB) {
      return 'O valor a pagar não pode superar seu stack efetivo: informe o valor efetivamente comprometido no all-in.';
    }
    if (input.callBB > 0 && (input.potBB === undefined || input.potBB === null)) {
      return 'Informe o pote atual (incluindo a aposta rival) para calcular pot odds.';
    }
  }
  return null;
}

/** Pote ATUAL inclui o valor apostado pelo adversário, mas não o call do herói. */
export function calculateRequiredEquity(potBB: number, callBB: number): number | null {
  if (!Number.isFinite(potBB) || !Number.isFinite(callBB) || potBB <= 0 || callBB <= 0) return null;
  return Math.round((10000 * callBB) / (potBB + callBB)) / 100;
}
