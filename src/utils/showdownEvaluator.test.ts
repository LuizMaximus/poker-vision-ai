import test from 'node:test';
import assert from 'node:assert/strict';
import { bestMadeHand, compareMadeHands } from './showdownEvaluator.ts';
import type { CardObject, Rank, Suit } from './pokerTypes';
function cards(...raw: string[]): CardObject[] {
  return raw.map(c => ({ raw: c, rank: c[0] as Rank, suit: c[1] as Suit }));
}
const rank = (...xs: string[]) => bestMadeHand(cards(...xs))!;

test('straight flush outranks quads and ordinary flush', () => {
  const sf = rank('As','Ks','Qs','Js','Ts','2d','2c');
  const quads = rank('Ah','Ad','As','Ac','Kh','4h','5h');
  assert.equal(sf.category,'straightFlush');
  assert.equal(quads.category,'quads');
  assert.equal(compareMadeHands(sf,quads),1);
});
test('full house beats flush and ordinary straight', () => {
  const fh = rank('As','Ah','Ad','Ks','Kh','7h','2c');
  const flush = rank('2s','4s','6s','8s','Js','Ah','Kd');
  assert.equal(fh.category,'fullHouse');
  assert.equal(flush.category,'flush');
  assert.equal(compareMadeHands(fh,flush),1);
});
test('ace-low wheel straight and ordinary six-high straight', () => {
  const wheel=rank('As','2c','3h','4s','5d');
  const six=rank('2h','3s','4d','5c','6s');
  assert.equal(wheel.category,'straight');
  assert.equal(wheel.values[1],5);
  assert.equal(compareMadeHands(wheel,six),-1);
});
test('board-only flush ties without suited hero improvement', () => {
  const board=rank('As','Ks','Qs','Js','8s');
  const heroNoBetter=rank('As','Ks','Qs','Js','8s','2h','3d');
  const heroBetter=rank('As','Ks','Qs','Js','8s','Ts','3d');
  assert.equal(compareMadeHands(heroNoBetter,board),0);
  assert.equal(compareMadeHands(heroBetter,board),1);
});
test('board-only straight ties without better hand', () => {
  const board=rank('Ts','Jc','Qh','Kd','As');
  const hero=rank('Ts','Jc','Qh','Kd','As','2s','4d');
  assert.equal(compareMadeHands(hero,board),0);
});
test('five, six and seven cards use best five', () => {
  assert.equal(rank('2s','2h','4c','5d','6c').category,'pair');
  assert.equal(rank('2s','2h','4c','5d','6c','4d').category,'twoPair');
  assert.equal(rank('2s','2h','4c','5d','6c','4d','2d').category,'fullHouse');
});
