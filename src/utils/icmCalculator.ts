/**
 * Independent Chip Model (Malmuth–Harville):
 * probability of each finish is the product of proportional chip shares
 * conditional on all earlier finishers having been removed.
 *
 * This is tournament prize equity, not card equity, strategy or a GTO solver.
 * Inputs: ALL remaining players at this final-table/short-handed stage.
 * Max nine players to keep the client calculator bounded.
 */
export interface IcmResult {
  payouts: number[];
  stacks: number[];
  prizeEquities: number[];
  finishProbabilities: number[][]; // [player][finishing place], both 0-based
  totalPayout: number;
}

const MIN_PLAYERS = 2;
const MAX_PLAYERS = 9;

export function calculateICM(stacks: number[], prizes: number[]): IcmResult {
  if (!Array.isArray(stacks) || !Array.isArray(prizes) ||
      stacks.length < MIN_PLAYERS || stacks.length > MAX_PLAYERS) {
    throw new Error('ICM exige stacks de todos os 2 a 9 jogadores restantes.');
  }
  if (stacks.some(s => typeof s !== 'number' || !Number.isFinite(s) || s <= 0)) {
    throw new Error('Informe stacks finitos e positivos para todos os jogadores.');
  }
  if (!prizes.length || prizes.length > stacks.length ||
      prizes.some(p => typeof p !== 'number' || !Number.isFinite(p) || p < 0)) {
    throw new Error('Informe prêmios numéricos não negativos, até o total de jogadores.');
  }
  if (prizes.every(p => p === 0)) throw new Error('Informe ao menos um prêmio maior que zero.');
  const n = stacks.length;
  const payouts = Array.from({length:n}, (_,i)=>prizes[i] ?? 0);
  if (payouts.some((p,i)=> i>0 && p>payouts[i-1])) {
    throw new Error('Os prêmios devem estar ordenados do 1º ao último lugar, sem aumentar.');
  }
  const totalChips = stacks.reduce((a,b)=>a+b,0);
  if (!Number.isFinite(totalChips) || totalChips <= 0) throw new Error('Total de stacks inválido.');
  const size = 1 << n;
  const subsetStack = new Float64Array(size);
  const count = new Uint8Array(size);
  for (let mask=1;mask<size;mask++) {
    const bit = mask & -mask;
    const idx = 31 - Math.clz32(bit);
    const prev = mask ^ bit;
    subsetStack[mask] = subsetStack[prev] + stacks[idx];
    count[mask] = count[prev] + 1;
  }
  const probabilities = new Float64Array(size);
  const positions = Array.from({length:n}, ()=>new Array<number>(n).fill(0));
  probabilities[0] = 1;
  for (let mask=0; mask<size-1;mask++) {
    const weight = probabilities[mask];
    if (weight === 0) continue;
    const remaining = totalChips - subsetStack[mask];
    if (remaining <= 0) throw new Error('Total de fichas inválido em uma transição ICM.');
    const place = count[mask];
    for (let i=0;i<n;i++) {
      const bit = 1 << i;
      if (mask & bit) continue;
      const chance = weight * stacks[i] / remaining;
      positions[i][place] += chance;
      probabilities[mask | bit] += chance;
    }
  }
  const prizeEquities = positions.map(row=>row.reduce((sum,p,place)=>sum+p*payouts[place],0));
  return {stacks:[...stacks],payouts,prizeEquities,finishProbabilities:positions,totalPayout:payouts.reduce((a,b)=>a+b,0)};
}

export interface AllInIcmStudy {
  beforeEquity: number;
  afterWinEquity: number;
  afterLoseEquity: number;
  /** Minimum showdown win probability for the specified heads-up all-in under ICM. */
  breakEvenWinPercent: number;
  transferBB: number;
  assumptions: string;
}

/**
 * Simple heads-up, no side pots, no dead money: shifts min(hero, opponent)
 * from loser to winner. An eliminated player earns the last-place payout.
 * This is NOT a shove/call recommendation: fold equity, hand/range equity,
 * antes, blind contributions and future betting are excluded.
 */
export function studyHeadsUpAllInICM(
  stacks: number[], prizes: number[], heroIndex: number, villainIndex: number,
): AllInIcmStudy {
  const original = calculateICM(stacks,prizes);
  if (!Number.isInteger(heroIndex) || !Number.isInteger(villainIndex) ||
      heroIndex < 0 || villainIndex < 0 ||
      heroIndex >= stacks.length || villainIndex >= stacks.length || heroIndex === villainIndex) {
    throw new Error('Selecione índices válidos e distintos de herói e oponente.');
  }
  const transfer = Math.min(stacks[heroIndex],stacks[villainIndex]);
  const adjustedEquity = (winner: number, loser: number): number => {
    const next = [...stacks];
    next[winner] += transfer;
    next[loser] -= transfer;
    // Exactly one eliminated player in an equal or shorter effective-stack all-in.
    if (next[loser] === 0) {
      const activeIndices = next.map((s,i)=>s>0?i:-1).filter(i=>i>=0);
      if (activeIndices.length < 2) {
        // Only two original players; sole survivor collects first-place payout.
        return heroIndex === winner ? original.payouts[0] : original.payouts[1];
      }
      if (loser === heroIndex) return original.payouts[stacks.length-1];
      const newStacks = activeIndices.map(i=>next[i]);
      const newPayouts = original.payouts.slice(0,activeIndices.length);
      const adjusted = calculateICM(newStacks,newPayouts);
      return adjusted.prizeEquities[activeIndices.indexOf(heroIndex)];
    }
    return calculateICM(next, original.payouts).prizeEquities[heroIndex];
  };
  const win = adjustedEquity(heroIndex,villainIndex);
  const lose = adjustedEquity(villainIndex,heroIndex);
  const before = original.prizeEquities[heroIndex];
  if (win <= lose || !Number.isFinite(win) || !Number.isFinite(lose)) {
    throw new Error('Não foi possível calcular o cenário de risco ICM.');
  }
  const threshold = Math.max(0,Math.min(1,(before-lose)/(win-lose)));
  return {
    beforeEquity:before,afterWinEquity:win,afterLoseEquity:lose,
    breakEvenWinPercent: Math.round(threshold*10000)/100,
    transferBB: transfer,
    assumptions: 'All-in contra um único oponente, sem dead money, folds, side pots, antes, rake ou ações futuras. Não é indicação de push/call/fold.',
  };
}
