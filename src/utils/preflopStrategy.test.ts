import test from 'node:test';
import assert from 'node:assert/strict';
import { calculatePreflopDecision } from './preflopStrategy.ts';
import type { PreflopDecisionInput } from './preflopStrategy.ts';

const base: PreflopDecisionInput = {
  heroHand: ['As', 'Ad'], position: 'BTN', stackDepth: 'medium', actionToHero: 'unopened', gameMode: 'MTT'
};
const decide = (changes: Partial<PreflopDecisionInput>) => calculatePreflopDecision({ ...base, ...changes });

for (const gameMode of ['MTT', 'CASH', 'SPIN'] as const) {
  for (const stackDepth of ['low', 'medium', 'deep'] as const) {
    for (const actionToHero of ['unopened', 'limp', 'raise', '3bet'] as const) {
      test(gameMode + ' ' + stackDepth + ' AA ' + actionToHero + ' is never folded', () => {
        assert.notEqual(decide({ gameMode, stackDepth, actionToHero }).action, 'FOLD');
      });
    }
  }
}
test('MTT premium hand facing raise is 3-bet, not fold', () => {
  const d = decide({ heroHand: ['As', 'Ac'], actionToHero: 'raise' });
  assert.equal(d.action, 'RAISE');
  assert.match(d.sizing, /3-bet/i);
});
test('MTT low AA facing 3-bet continues with all-in', () => {
  assert.equal(decide({ actionToHero: '3bet', stackDepth: 'low' }).action, 'ALL-IN');
});
test('cash deep premium hand facing raise does not fold', () => {
  assert.equal(decide({ gameMode: 'CASH', stackDepth: 'deep', actionToHero: 'raise', heroHand: ['Ks', 'Kd'] }).action, 'RAISE');
});
test('weak hand folds to raise and 3-bet', () => {
  for (const actionToHero of ['raise', '3bet'] as const)
    assert.equal(decide({ heroHand: ['7d', '2c'], actionToHero }).action, 'FOLD');
});
test('late position unopened suited ace may open, UTG garbage folds', () => {
  assert.equal(decide({ heroHand: ['As', '2s'], position: 'BTN' }).action, 'RAISE');
  assert.equal(decide({ heroHand: ['7s', '2c'], position: 'UTG' }).action, 'FOLD');
});
test('big blind facing limpers can check unplayable hand', () => {
  assert.equal(decide({ heroHand: ['7s', '2d'], position: 'BB', actionToHero: 'limp' }).action, 'CHECK');
});
test('no cash game unopened shove', () => {
  assert.equal(decide({ gameMode: 'CASH', stackDepth: 'low' }).action, 'RAISE');
});
test('returns explicit approximation and no false GTO claim', () => {
  const d = decide({ actionToHero:'raise' });
  assert.match(d.rationale, /heurística/i);
  assert.match(d.rationale, /sem cálculo GTO\/ICM/);
});
test('rejects malformed and duplicate hole cards', () => {
  for (const heroHand of [['As','As'], ['XX','Ks'], ['As'], []]) assert.equal(decide({ heroHand }).action, 'ERRO');
});
test('all combinations and contexts return valid, nonblank actions and explanations', () => {
  const ranks = '23456789TJQKA';
  const suits = 'shdc';
  const deck = [...ranks].flatMap(rank => [...suits].map(suit => rank + suit));
  const legal = new Set(['ALL-IN', 'RAISE', 'CALL', 'CHECK', 'FOLD']);
  let count = 0;
  for (let i=0;i<deck.length;i++) for (let j=i+1;j<deck.length;j++) {
    const heroHand = [deck[i],deck[j]];
    for (const stackDepth of ['low','medium','deep'] as const)
    for (const actionToHero of ['unopened','limp','raise','3bet'] as const)
    for (const gameMode of ['MTT','CASH','SPIN'] as const) {
      const d = decide({ heroHand, stackDepth, actionToHero, gameMode });
      assert.ok(legal.has(d.action), 'Invalid action for ' + heroHand + ' ' + stackDepth + ' ' + actionToHero + ' ' + gameMode);
      assert.ok(d.sizing.length && d.rationale.length);
      if (actionToHero === 'unopened') assert.notEqual(d.action, 'CALL');
      count++;
    }
  }
  assert.equal(count, 47736);
});
