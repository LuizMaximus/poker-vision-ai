import type { CardObject } from './pokerTypes';

export type MadeHandCategory = 'high' | 'pair' | 'twoPair' | 'trips' | 'straight' | 'flush' | 'fullHouse' | 'quads' | 'straightFlush';
export interface MadeHand { category: MadeHandCategory; values: number[] }

function straightHigh(ranks: number[]): number {
  const distinct = new Set(ranks);
  if (distinct.has(14)) distinct.add(1);
  for (let high = 14; high >= 5; high--)
    if ([0, 1, 2, 3, 4].every(offset => distinct.has(high - offset))) return high;
  return 0;
}

function rankFive(cards: CardObject[]): MadeHand {
  const values = cards.map(c => '23456789TJQKA'.indexOf(c.rank) + 2);
  const counts = new Map<number, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const sorted = [...values].sort((a, b) => b - a);
  const flush = cards.every(c => c.suit === cards[0].suit);
  const straight = straightHigh(values);
  if (flush && straight) return { category: 'straightFlush', values: [8, straight] };
  if (groups[0][1] === 4) return { category: 'quads', values: [7, groups[0][0], groups[1][0]] };
  if (groups[0][1] === 3 && groups[1][1] === 2) return { category: 'fullHouse', values: [6, groups[0][0], groups[1][0]] };
  if (flush) return { category: 'flush', values: [5, ...sorted] };
  if (straight) return { category: 'straight', values: [4, straight] };
  if (groups[0][1] === 3) return { category: 'trips', values: [3, groups[0][0], ...groups.slice(1).map(g => g[0]).sort((a, b) => b - a)] };
  if (groups[0][1] === 2 && groups[1][1] === 2) {
    const pairs = [groups[0][0], groups[1][0]].sort((a, b) => b - a);
    return { category: 'twoPair', values: [2, ...pairs, groups[2][0]] };
  }
  if (groups[0][1] === 2) return { category: 'pair', values: [1, groups[0][0], ...groups.slice(1).map(g => g[0]).sort((a, b) => b - a)] };
  return { category: 'high', values: [0, ...sorted] };
}

export function compareMadeHands(a: MadeHand, b: MadeHand): number {
  for (let i = 0; i < Math.max(a.values.length, b.values.length); i++) {
    const diff = (a.values[i] ?? 0) - (b.values[i] ?? 0);
    if (diff) return Math.sign(diff);
  }
  return 0;
}

export function bestMadeHand(cards: CardObject[]): MadeHand | null {
  if (cards.length < 5 || cards.length > 7) return null;
  let best: MadeHand | null = null;
  for (let a = 0; a < cards.length - 4; a++)
  for (let b = a + 1; b < cards.length - 3; b++)
  for (let c = b + 1; c < cards.length - 2; c++)
  for (let d = c + 1; d < cards.length - 1; d++)
  for (let e = d + 1; e < cards.length; e++) {
    const current = rankFive([cards[a], cards[b], cards[c], cards[d], cards[e]]);
    if (!best || compareMadeHands(current, best) > 0) best = current;
  }
  return best;
}
