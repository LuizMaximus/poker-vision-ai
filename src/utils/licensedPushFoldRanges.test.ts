import test from 'node:test';
import assert from 'node:assert/strict';
import { cardsToStartingHandClass, lookupLicensedFirstIn, LICENSED_RANGE_CREDIT } from './licensedPushFoldRanges.ts';
import { calculatePreflopDecision } from './preflopStrategy.ts';

test('mapeia mãos reais para classes de rank corretas',()=>{
  assert.equal(cardsToStartingHandClass(['5s','Ks']),'K5s');
  assert.equal(cardsToStartingHandClass(['2h','Ad']),'A2o');
  assert.equal(cardsToStartingHandClass(['Ah','As']),'AA');
  assert.equal(cardsToStartingHandClass(['Ah','Ah']),null);
  assert.equal(cardsToStartingHandClass(['As']),null);
});

test('snapshot de referência distingue shove, fold e mistura em 5BB BTN',()=>{
  assert.deepEqual(lookupLicensedFirstIn(['Ks','5s'],'BTN',5),{handClass:'K5s',category:'pure-shove'});
  assert.deepEqual(lookupLicensedFirstIn(['7s','2h'],'BTN',5),{handClass:'72o',category:'pure-fold'});
  assert.deepEqual(lookupLicensedFirstIn(['Qs','5s'],'BTN',5),{handClass:'Q5s',category:'mixed'});
  assert.equal(lookupLicensedFirstIn(['Ks','5s'],'BTN',9),null);
  assert.equal(lookupLicensedFirstIn(['Ks','5s'],'MP',5),null);
  assert.ok(LICENSED_RANGE_CREDIT.includes('CC BY 4.0'));
});

const base={
  gameMode:'MTT' as const,tableSize:6 as const,stackBB:5,stackDepth:'low' as const,
  position:'BTN' as const,heroHand:['Ks','5s'],anteTotalBB:0,
  actionToHero:'unopened' as const,referenceEqualStacks:true,
};
test('ativação consciente usa range licenciado e não a regra padrão',()=>{
  const ref=calculatePreflopDecision(base);
  const legacy=calculatePreflopDecision({...base,referenceEqualStacks:false});
  assert.equal(ref.action,'ALL-IN');
  assert.equal(legacy.action,'FOLD');
  assert.match(ref.rationale,/RangeMyHand/);
  assert.match(ref.rationale,/stacks iniciais iguais/);
});

test('frequência mista não vira shove categórico',()=>{
  const d=calculatePreflopDecision({...base,heroHand:['Qs','5s']});
  assert.equal(d.action,'ESTUDO');
  assert.match(d.rationale,/alterna shove e fold/);
});

test('consulta não usa fonte fora de MTT 6-max, stack 5-8, antes=0, first-in',()=>{
  const variants=[
    {tableSize:9 as const},
    {gameMode:'SPIN' as const,tableSize:3 as const},
    {anteTotalBB:1},
    {actionToHero:'raise' as const,aggressorPosition:'CO' as const},
    {stackBB:9},
    {position:'MP' as const},
  ];
  for(const variant of variants){
    const d=calculatePreflopDecision({...base,...variant});
    assert.ok(d.action==='AGUARDANDO'||d.action==='ERRO',JSON.stringify({variant,d}));
  }
});

test('9-max tem posições próprias sem chamar range de 6-max',()=>{
  const d=calculatePreflopDecision({...base,tableSize:9,position:'UTG1',referenceEqualStacks:false});
  assert.notEqual(d.action,'ERRO');
  assert.match(d.rationale,/9-max/);
});
