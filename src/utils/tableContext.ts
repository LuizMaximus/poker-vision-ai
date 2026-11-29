import type { GameMode } from './pokerEngine';
import type { TablePosition } from './pokerTypes';
export type TableSize = 3 | 6 | 9;
export const TABLE_POSITIONS: Record<TableSize, readonly TablePosition[]> = {
  3: ['BTN','SB','BB'],
  6: ['UTG','MP','CO','BTN','SB','BB'],
  9: ['UTG','UTG1','UTG2','MP','HJ','CO','BTN','SB','BB'],
};
export function defaultTableSize(mode: GameMode): TableSize {
  return mode === 'SPIN' ? 3 : 6;
}
export function validateTableContext(
  mode: GameMode,
  tableSize: unknown,
  heroPosition: unknown,
  aggressorPosition?: unknown,
): string | null {
  if (tableSize !== 3 && tableSize !== 6 && tableSize !== 9)
    return 'Formato de mesa inválido: escolha 3, 6 ou 9 jogadores.';
  if (mode === 'SPIN' && tableSize !== 3)
    return 'Spin & Go utiliza mesa de 3 jogadores neste modo.';
  const positions = TABLE_POSITIONS[tableSize];
  if (!positions.includes(heroPosition as TablePosition))
    return 'Posição do herói incompatível com a mesa de ' + tableSize + ' jogadores.';
  if (aggressorPosition != null &&
    (!positions.includes(aggressorPosition as TablePosition) || aggressorPosition === heroPosition))
    return 'Posição do agressor incompatível com o formato da mesa.';
  return null;
}
/** Preserve existing heuristic behavior for positions outside 6-max. */
export function heuristicPosition(position: TablePosition): 'UTG'|'MP'|'CO'|'BTN'|'SB'|'BB' {
  return position === 'UTG1' || position === 'UTG2' ? 'UTG' :
    position === 'HJ' ? 'MP' : position;
}
