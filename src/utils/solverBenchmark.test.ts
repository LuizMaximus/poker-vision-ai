import test from 'node:test';
import assert from 'node:assert/strict';
import { compareAgainstSolver, type SolverReferenceSet } from './solverBenchmark';
import type { PreflopDecisionInput } from './preflopStrategy';

const input: PreflopDecisionInput = {
  heroHand: ['As', 'Jd'], position: 'BTN', stackDepth: 'low',
  stackBB: 10, actionToHero: 'unopened', gameMode: 'MTT',
};
function dataset(spots: SolverReferenceSet['spots']): SolverReferenceSet {
  return { metadata: {
    provider: 'fixture-sintetico-para-testar-o-comparador',
    sourceVersion: 'teste-1', rights: 'user-owned', gameMode: 'MTT',
    playerCount: 6, anteBB: 0, rakeBB: 0, objective: 'chipEV',
  }, spots };
}

test('benchmark reproduz concordância entre ações de solução e heurística', () => {
  const report = compareAgainstSolver(dataset([{id:'amostra-caso',input,
    frequencies: {'ALL-IN':1}}]));
  assert.equal(report.total,1);
  assert.equal(report.compared,1);
  assert.equal(report.matched,1);
  assert.equal(report.matchRatePercent,100);
  assert.deepEqual(report.mismatched,[]);
});

test('benchmark respeita estratégia mista, não obriga exato 100%', () => {
  const report = compareAgainstSolver(dataset([{id:'misto',input:{
    ...input,heroHand:['As','Ad'],stackBB:12},
    frequencies: { RAISE:0.65, 'ALL-IN':0.35 }}]));
  assert.equal(report.matched,1);
});

test('benchmark detecta divergência sem fingir que heurística é solver', () => {
  const report = compareAgainstSolver(dataset([{id:'divergencia',input,
    frequencies: {FOLD:1}}]));
  assert.equal(report.compared,1);
  assert.equal(report.matched,0);
  assert.equal(report.matchRatePercent,0);
  assert.equal(report.mismatched[0].actual,'ALL-IN');
  assert.deepEqual(report.mismatched[0].accepted,['FOLD']);
});

test('não compara ranges 8-max, antes divergentes ou ICM com motor de ação chipEV', () => {
  for (const change of [{playerCount:8},{anteBB:1},{objective:'ICM' as const},{rakeBB:0.4}]) {
    const data=dataset([{id:'incompativel',input,frequencies:{'ALL-IN':1}}]);
    Object.assign(data.metadata,change);
    const report=compareAgainstSolver(data);
    assert.equal(report.compared,0);
    assert.equal(report.skipped.length,1);
    assert.equal(report.matchRatePercent,null);
  }
});

test('sem position/size do raiser, benchmark defensivo é ignorado', () => {
  const data=dataset([{id:'sem-sizing',input:{...input,actionToHero:'raise',position:'BB'},
    frequencies:{FOLD:1}}]);
  const report=compareAgainstSolver(data);
  assert.equal(report.compared,0);
  assert.match(report.skipped[0].reason,/sizing exato/);
});

test('não aceita dataset sem permissão explícita', () => {
  const data=dataset([{id:'sem-licenca',input,frequencies:{FOLD:1}}]);
  data.metadata.rights='pending-permission';
  assert.throws(()=>compareAgainstSolver(data),/direitos/);
});

test('não aceita frequências quebradas ou IDs duplicados', () => {
  assert.throws(()=>compareAgainstSolver(dataset([{id:'invalid',input,frequencies:{RAISE:0.6}}])),/Frequências/);
  assert.throws(()=>compareAgainstSolver(dataset([
    {id:'duplicado',input,frequencies:{RAISE:1}},
    {id:'duplicado',input,frequencies:{RAISE:1}},
  ])),/duplicado/);
});

test('benchmark compara apenas ante total compatível com metadados e entrada', () => {
  const correct = dataset([{id:'com-ante',input:{...input,anteTotalBB:1},frequencies:{'ALL-IN':1}}]);
  correct.metadata.anteBB = 1;
  const ok = compareAgainstSolver(correct);
  assert.equal(ok.compared,1);
  assert.equal(ok.matched,1);
  correct.spots[0].input.anteTotalBB = 0;
  const wrong = compareAgainstSolver(correct);
  assert.equal(wrong.compared,0);
  assert.match(wrong.skipped[0].reason,/ante total/);
});
