import test from 'node:test';
import assert from 'node:assert/strict';
import { auditOpenPushFold, handClassToCards, handComboWeight, type OpenPushFoldReference } from './openPushFoldAudit';
import type { PokerDecision } from './pokerTypes';

const rankOrder = 'AKQJT98765432';
const hands = [...rankOrder].flatMap((r,i) =>
  [...rankOrder].map((other,j) => i === j ? r+r : i<j ? r+other+'s' : other+r+'o'));
const positions = [{seat:'UTG',behind:5},{seat:'CO',behind:3},{seat:'BTN',behind:2},{seat:'SB',behind:1}];

function fixture(): OpenPushFoldReference {
  return {
    version:'0.3.0', license:'https://creativecommons.org/licenses/by/4.0/',
    model:{antes:0,deadMoneyBB:1.5,stackConvention:'total stack in big blinds before posting blinds'},
    hands:[...hands],
    spots:[5,8,10,12].flatMap(stackBB=>positions.map(p=>({
      table:'6max',seat:p.seat,playersBehind:p.behind,stackBB,
      pushFreq:hands.map(()=>1),
    }))),
  };
}
const alwaysShove=(): PokerDecision => ({action:'ALL-IN',sizing:'10BB',rationale:'synthetic test only'});

test('169 classes represent rank pairs, suited and offsuit without duplicates',()=>{
  assert.equal(hands.length,169);
  assert.equal(new Set(hands).size,169);
  assert.deepEqual(handClassToCards('AA'),['As','Ah']);
  assert.deepEqual(handClassToCards('AKs'),['As','Ks']);
  assert.deepEqual(handClassToCards('AKo'),['As','Kh']);
  assert.throws(()=>handClassToCards('AAs'));
  assert.throws(()=>handClassToCards('AS'));
});

test('a comparação sintética cobre 4 posições × 4 stacks × 169 classes',()=>{
  const r=auditOpenPushFold(fixture(),alwaysShove);
  assert.equal(r.totals.coveredHands,2704);
  assert.equal(r.totals.compared,2704);
  assert.equal(r.totals.agreed,2704);
  assert.equal(r.totals.disagreed,0);
  assert.equal(r.totals.agreementPercent,100);
  assert.equal(r.totals.critical5to8.compared,1352);
});

test('estratégia mista fica fora da taxa de concordância binária',()=>{
  const data=fixture();
  data.spots[0].pushFreq[0]=0.50;
  const r=auditOpenPushFold(data,alwaysShove);
  assert.equal(r.totals.referenceMixed,1);
  assert.equal(r.totals.compared,2703);
  assert.equal(r.totals.agreementPercent,100);
});

test('raise pertence a outra árvore: registrar como out-of-tree sem pontuar',()=>{
  const r=auditOpenPushFold(fixture(),()=>({action:'RAISE',sizing:'2BB',rationale:'synthetic'}));
  assert.equal(r.totals.outOfTree,2704);
  assert.equal(r.totals.compared,0);
  assert.equal(r.totals.agreementPercent,null);
});

test('mismatches são apresentados mesmo quando a frequência é zero',()=>{
  const data=fixture();
  data.spots[0].pushFreq[0]=0;
  const r=auditOpenPushFold(data,alwaysShove);
  assert.equal(r.totals.disagreed,1);
  assert.equal(r.strongestMismatches[0].referenceDecision,'FOLD');
  assert.equal(r.strongestMismatches[0].severity,1);
});

test('recusa premissas incompatíveis, mesmo com formato dos campos correto',()=>{
  for (const mutate of [
    (d:OpenPushFoldReference)=>{d.version='0.2.1'},
    (d:OpenPushFoldReference)=>{d.model.antes=1},
    (d:OpenPushFoldReference)=>{d.model.deadMoneyBB=2.5},
    (d:OpenPushFoldReference)=>{d.spots[0].playersBehind=2},
    (d:OpenPushFoldReference)=>{d.spots[0].pushFreq[0]=NaN},
    (d:OpenPushFoldReference)=>{d.hands[0]='INVALID'},
    (d:OpenPushFoldReference)=>{d.spots.pop()},
  ]) {
    const data=fixture();
    mutate(data);
    assert.throws(()=>auditOpenPushFold(data,alwaysShove));
  }
});

test('comportamento real da heurística no stack 5BB não é confundido com solver',()=>{
  const r=auditOpenPushFold(fixture());
  assert.equal(r.totals.coveredHands,2704);
  assert.equal(r.scope.includes('ICM'),true);
  assert.ok(r.totals.agreed < r.totals.compared);
});


test('169 classes equivalem a 1326 combinações de cartas',()=>{
  assert.equal(handComboWeight('AA'),6);
  assert.equal(handComboWeight('AKs'),4);
  assert.equal(handComboWeight('AKo'),12);
  assert.equal(hands.reduce((n,h)=>n+handComboWeight(h),0),1326);
});

test('métrica de combinações não trata uma offsuit como uma suited',()=>{
  const data=fixture();
  const offsuitIndex=data.hands.indexOf('AKo');
  const suitedIndex=data.hands.indexOf('AKs');
  data.spots[0].pushFreq[offsuitIndex]=0;
  data.spots[0].pushFreq[suitedIndex]=0;
  const r=auditOpenPushFold(data,alwaysShove);
  assert.equal(r.totals.compared,2704);
  assert.equal(r.totals.disagreed,2);
  assert.equal(r.totals.overShoves,2);
  assert.equal(r.totals.missedShoves,0);
  assert.equal(r.totals.comparedCombos,21216);
  assert.equal(r.totals.agreedCombos,21200);
  assert.equal(r.totals.comboWeightedAgreementPercent,99.92);
});

test('recall de shove e precision são calculados separadamente',()=>{
  const data=fixture();
  const r=auditOpenPushFold(data,alwaysShove);
  assert.equal(r.totals.weightedReferenceShoveRecallPercent,100);
  assert.equal(r.totals.weightedPredictedShovePrecisionPercent,100);
});
