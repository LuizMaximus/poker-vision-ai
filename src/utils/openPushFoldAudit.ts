import { calculatePreflopDecision } from './preflopStrategy';
import { stackBandFromBB } from './studyContext';
import type { TablePosition } from './pokerTypes';

export const OPEN_PUSHFOLD_SOURCE = {
  url: 'https://github.com/hasuwini77/push-fold-ranges',
  method: 'https://www.rangemyhand.com/methodology',
  version: '0.3.0',
  license: 'CC BY 4.0',
  commit: 'c913a168742ee39743b4a9c1c0ec645480b533d7',
  attribution: 'RangeMyHand Nash push/fold ranges (www.rangemyhand.com), CC BY 4.0',
} as const;

type Seat = 'UTG' | 'CO' | 'BTN' | 'SB';
type Action = 'ALL-IN' | 'FOLD';
interface RawSpot {
  table: string;
  seat: string;
  playersBehind: number;
  stackBB: number;
  pushFreq: number[];
}
export interface OpenPushFoldReference {
  version: string;
  license: string;
  model: {
    type?: string;
    antes: number;
    deadMoneyBB: number;
    stackConvention: string;
    nashIterations?: number;
    equitySamplesPerMatchup?: number;
  };
  hands: string[];
  spots: RawSpot[];
}
export interface AuditBucket {
  seat: Seat;
  stackBB: number;
  total: number;
  compared: number;
  agreed: number;
  disagreed: number;
  referenceMixed: number;
  outOfTree: number;
  agreementPercent: number | null;
  missedShoves: number;
  overShoves: number;
  comparedCombos: number;
  agreedCombos: number;
  missedShoveCombos: number;
  overShoveCombos: number;
  referenceShoveCombos: number;
  correctShoveCombos: number;
  predictedShoveCombos: number;
  comboAgreementPercent: number | null;
}
export interface AuditMismatch {
  seat: Seat;
  stackBB: number;
  hand: string;
  referencePushFrequency: number;
  referenceDecision: Action;
  heuristicAction: string;
  severity: number;
}
export interface OpenPushFoldAuditReport {
  source: typeof OPEN_PUSHFOLD_SOURCE;
  scope: string;
  buckets: AuditBucket[];
  totals: {
    coveredHands: number;
    compared: number;
    agreed: number;
    disagreed: number;
    referenceMixed: number;
    outOfTree: number;
    agreementPercent: number | null;
    missedShoves: number;
    overShoves: number;
    comparedCombos: number;
    agreedCombos: number;
    comboWeightedAgreementPercent: number | null;
    weightedReferenceShoveRecallPercent: number | null;
    weightedPredictedShovePrecisionPercent: number | null;
    critical5to8: { compared: number; agreed: number; disagreed: number; percent: number | null };
  };
  strongestMismatches: AuditMismatch[];
}

const SEATS: Record<Seat, number> = {UTG:5, CO:3, BTN:2, SB:1};
const STACKS = [5, 8, 10, 12];
const HAND = /^(?:([2-9TJQKA])\1|([2-9TJQKA])([2-9TJQKA])([so]))$/;
const roundPercent = (numerator: number, denominator: number): number | null =>
  denominator > 0 ? Math.round(numerator / denominator * 10000) / 100 : null;

/**
 * Maps 169 rank classes to a canonical representative. Ranks and suit relation
 * are identical for all combinations; a single representative is enough for
 * this categorical heuristic but NOT for combo-sensitive solvers.
 */
export function handComboWeight(hand: string): number {
  if (!HAND.test(hand) || (hand.length === 3 && hand[0] === hand[1]))
    throw new Error('Classe de mão inválida: ' + hand);
  return hand.length === 2 ? 6 : hand.endsWith('s') ? 4 : 12;
}

export function handClassToCards(hand: string): [string, string] {
  if (!HAND.test(hand)) throw new Error('Classe de mão inválida: ' + hand);
  if (hand.length === 2) return [hand[0] + 's', hand[1] + 'h'];
  if (hand[0] === hand[1]) throw new Error('Par inválido com sufixo: ' + hand);
  return [hand[0] + 's', hand[1] + (hand[2] === 's' ? 's' : 'h')];
}

/**
 * A source-labelled, approximate push/fold baseline. It only evaluates chipEV,
 * no-ante, 6-max first-in, and treats raise/limp as outside the jam-or-fold tree.
 * Strong strategies and mixed frequencies are NOT merged into an "accuracy" metric.
 */
export function auditOpenPushFold(
  data: OpenPushFoldReference,
  decide: typeof calculatePreflopDecision = calculatePreflopDecision,
): OpenPushFoldAuditReport {
  if (!data || data.version !== OPEN_PUSHFOLD_SOURCE.version ||
      !data.license?.includes('creativecommons.org/licenses/by/4.0') ||
      !data.model || data.model.antes !== 0 || data.model.deadMoneyBB !== 1.5 ||
      !data.model.stackConvention?.includes('before posting blinds') ||
      !Array.isArray(data.hands) || data.hands.length !== 169 ||
      new Set(data.hands).size !== 169 || !Array.isArray(data.spots)) {
    throw new Error('Referência incompatível: exigir CC BY 4.0, v0.3.0, 169 classes, 6-max sem ante e stacks antes dos blinds.');
  }
  for (const hand of data.hands) handClassToCards(hand);

  const buckets: AuditBucket[] = [];
  const mismatches: AuditMismatch[] = [];
  for (const stackBB of STACKS) for (const seat of Object.keys(SEATS) as Seat[]) {
    const matches = data.spots.filter(
      s => s.table === '6max' && s.seat === seat && s.stackBB === stackBB,
    );
    if (matches.length !== 1 || matches[0].playersBehind !== SEATS[seat] ||
        !Array.isArray(matches[0].pushFreq) || matches[0].pushFreq.length !== data.hands.length ||
        matches[0].pushFreq.some(n => typeof n !== 'number' || !Number.isFinite(n) || n < 0 || n > 1)) {
      throw new Error('Spot ausente, duplicado ou inválido: 6max ' + seat + ' ' + stackBB + 'BB.');
    }
    const spot = matches[0];
    const bucket: AuditBucket = {
      seat, stackBB, total:data.hands.length, compared:0, agreed:0, disagreed:0,
      referenceMixed:0, outOfTree:0, agreementPercent:null,
      missedShoves:0, overShoves:0, comparedCombos:0, agreedCombos:0,
      missedShoveCombos:0, overShoveCombos:0, referenceShoveCombos:0,
      correctShoveCombos:0, predictedShoveCombos:0, comboAgreementPercent:null,
    };
    for(let index=0; index<data.hands.length;index++) {
      const hand = data.hands[index];
      const refFreq = spot.pushFreq[index];
      const decision = decide({
        heroHand:handClassToCards(hand), position:seat, stackDepth:stackBandFromBB(stackBB),
        stackBB, actionToHero:'unopened', gameMode:'MTT', anteTotalBB:0,
      });
      if (decision.action !== 'ALL-IN' && decision.action !== 'FOLD') {
        bucket.outOfTree++;
        continue;
      }
      if (refFreq > 0.05 && refFreq < 0.95) {
        bucket.referenceMixed++;
        continue;
      }
      bucket.compared++;
      const combos = handComboWeight(hand);
      bucket.comparedCombos += combos;
      const expected: Action = refFreq >= 0.95 ? 'ALL-IN' : 'FOLD';
      if (expected === 'ALL-IN') bucket.referenceShoveCombos += combos;
      if (decision.action === 'ALL-IN') bucket.predictedShoveCombos += combos;
      if (decision.action === expected) {
        bucket.agreed++;
        bucket.agreedCombos += combos;
        if (expected === 'ALL-IN') bucket.correctShoveCombos += combos;
      } else {
        bucket.disagreed++;
        if (expected === 'ALL-IN') {
          bucket.missedShoves++;
          bucket.missedShoveCombos += combos;
        } else {
          bucket.overShoves++;
          bucket.overShoveCombos += combos;
        }
        const severity = expected === 'ALL-IN' ? refFreq : 1-refFreq;
        mismatches.push({
          seat, stackBB, hand,
          referencePushFrequency:refFreq, referenceDecision:expected,
          heuristicAction:decision.action, severity,
        });
      }
    }
    bucket.agreementPercent = roundPercent(bucket.agreed,bucket.compared);
    bucket.comboAgreementPercent = roundPercent(bucket.agreedCombos,bucket.comparedCombos);
    buckets.push(bucket);
  }
  const sum = (key: 'total' | 'compared' | 'agreed' | 'disagreed' | 'referenceMixed' | 'outOfTree' |
    'missedShoves' | 'overShoves' | 'comparedCombos' | 'agreedCombos' |
    'referenceShoveCombos' | 'correctShoveCombos' | 'predictedShoveCombos') =>
    buckets.reduce((n,b)=>n+b[key],0);
  const critical = buckets.filter(b=>b.stackBB <=8);
  const criticalCompared=critical.reduce((s,b)=>s+b.compared,0);
  const criticalAgreed=critical.reduce((s,b)=>s+b.agreed,0);
  return {
    source:OPEN_PUSHFOLD_SOURCE,
    scope:'MTT 6-max chipEV, ante=0, stacks iguais antes dos blinds, first-in push/fold 5/8/10/12BB; nenhuma validação ICM ou Spin.',
    buckets,
    totals:{
      coveredHands:sum('total'),compared:sum('compared'),agreed:sum('agreed'),
      disagreed:sum('disagreed'),referenceMixed:sum('referenceMixed'),outOfTree:sum('outOfTree'),
      agreementPercent:roundPercent(sum('agreed'),sum('compared')),
      missedShoves:sum('missedShoves'),overShoves:sum('overShoves'),
      comparedCombos:sum('comparedCombos'),agreedCombos:sum('agreedCombos'),
      comboWeightedAgreementPercent:roundPercent(sum('agreedCombos'),sum('comparedCombos')),
      weightedReferenceShoveRecallPercent:roundPercent(sum('correctShoveCombos'),sum('referenceShoveCombos')),
      weightedPredictedShovePrecisionPercent:roundPercent(sum('correctShoveCombos'),sum('predictedShoveCombos')),
      critical5to8:{compared:criticalCompared,agreed:criticalAgreed,
        disagreed:critical.reduce((s,b)=>s+b.disagreed,0),percent:roundPercent(criticalAgreed,criticalCompared)},
    },
    strongestMismatches:mismatches.sort((a,b)=>b.severity-a.severity || a.stackBB-b.stackBB || a.seat.localeCompare(b.seat)).slice(0,30),
  };
}
