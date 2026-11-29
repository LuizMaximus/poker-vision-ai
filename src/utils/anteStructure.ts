import type { GameMode } from './pokerEngine';
export type AnteStructure = 'none' | 'bb-ante' | 'other';
/** The data set with a BB ante assumes the BB posts 1 extra BB, not any ante totaling 1 BB. */
export function validateAnteStructure(
  mode: GameMode, structure: unknown, anteTotalBB: unknown,
): string | null {
  if (!['none','bb-ante','other'].includes(structure as string))
    return 'Tipo de ante inválido: escolha sem ante, Big Blind Ante ou outro ante.';
  if (typeof anteTotalBB !== 'number' || !Number.isFinite(anteTotalBB) || anteTotalBB < 0 || anteTotalBB > 10)
    return 'Ante total inválido: informe de 0 a 10 BB.';
  if (structure === 'none' && anteTotalBB !== 0)
    return 'Sem ante exige 0 BB no pote de antes.';
  if (structure === 'bb-ante' && anteTotalBB !== 1)
    return 'O modelo Big Blind Ante disponível assume exatamente 1 BB pago pelo big blind.';
  if (structure === 'other' && anteTotalBB <= 0)
    return 'Outro ante exige o total positivo dos antes na mesa.';
  if (mode === 'CASH' && structure !== 'none')
    return 'A calculadora não modela antes no modo Cash.';
  return null;
}
export function inferLegacyAnteStructure(anteTotalBB: number): AnteStructure {
  // O campo legado era apenas o total do pote; nunca inferir BB-ante do número 1.
  return anteTotalBB > 0 ? 'other' : 'none';
}
