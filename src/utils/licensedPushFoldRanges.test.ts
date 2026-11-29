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
  assert.equal(lookupLicensedFirstIn(['Ks','5s'],'BTN',13),null);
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

test('consulta não usa fonte fora de MTT 6/9-max, stack 5–12, ante compatível, first-in',()=>{
  const variants=[
    {tableSize:3 as const},
    {gameMode:'SPIN' as const,tableSize:3 as const},
    {anteTotalBB:1}, // legado: outro ante, nunca inferir BB ante
    {anteTotalBB:1,anteStructure:'other' as const},
    {anteTotalBB:0.5,anteStructure:'bb-ante' as const},
    {actionToHero:'raise' as const,aggressorPosition:'CO' as const},
    {stackBB:13},
    {position:'MP' as const},
    {tableSize:9 as const,position:'UTG1' as const},
    {tableSize:9 as const,position:'MP' as const},
    {tableSize:9 as const,position:'HJ' as const},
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

test('9-max MP possui tabela própria e posições não publicadas continuam bloqueadas',()=>{
  const enabled=calculatePreflopDecision({...base,tableSize:9,position:'UTG2',heroHand:['Ks','5s']});
  const unsupported=calculatePreflopDecision({...base,tableSize:9,position:'HJ'});
  assert.equal(enabled.action,'FOLD');
  assert.match(enabled.rationale,/9 jogadores/);
  assert.equal(unsupported.action,'AGUARDANDO');
  assert.equal(lookupLicensedFirstIn(['Ks','5s'],'UTG2',5,9)?.category,'pure-fold');
  assert.equal(lookupLicensedFirstIn(['Ks','5s'],'UTG2',5,6),null);
});

test('BB Ante 1 BB abre mãos que a referência sem ante ainda manda fold',()=>{
  const noAnte=calculatePreflopDecision({...base,stackBB:8,heroHand:['Ks','3s'],anteTotalBB:0,anteStructure:'none'});
  const bba=calculatePreflopDecision({...base,stackBB:8,heroHand:['Ks','3s'],anteTotalBB:1,anteStructure:'bb-ante'});
  assert.equal(noAnte.action,'FOLD');
  assert.equal(bba.action,'ALL-IN');
  assert.match(bba.rationale,/v0\.2\.0/);
  assert.match(bba.rationale,/big blind paga 1 BB/);
  assert.match(noAnte.rationale,/v0\.3\.0/);
});

test('9-max com BB Ante difere do cenário sem ante e não reutiliza ranges de 6-max',()=>{
  const input={...base,tableSize:9 as const,position:'UTG2' as const,heroHand:['Ks','5s']};
  assert.equal(calculatePreflopDecision({...input,anteTotalBB:0,anteStructure:'none'}).action,'FOLD');
  assert.equal(calculatePreflopDecision({...input,anteTotalBB:1,anteStructure:'bb-ante'}).action,'ALL-IN');
  assert.equal(lookupLicensedFirstIn(['Ks','5s'],'UTG2',5,9,'bb-ante')?.category,'pure-shove');
  assert.equal(lookupLicensedFirstIn(['Ks','5s'],'UTG2',5,6,'bb-ante'),null);
});

test('BB Ante não é acionado só por anteTotalBB=1 de entrada legada',()=>{
  const legacy=calculatePreflopDecision({...base,anteTotalBB:1});
  assert.equal(legacy.action,'AGUARDANDO');
  const incompatible=calculatePreflopDecision({...base,anteTotalBB:1,anteStructure:'other'});
  assert.equal(incompatible.action,'AGUARDANDO');
});

test('MP local 9-max tem cinco por agir e não deve usar MP da fonte com seis',()=>{
  assert.equal(lookupLicensedFirstIn(['As','Kh'],'MP',5,9),null);
  assert.equal(lookupLicensedFirstIn(['As','Kh'],'MP',5,9,'bb-ante'),null);
  assert.notEqual(lookupLicensedFirstIn(['As','Kh'],'UTG2',5,9),null);
  assert.notEqual(lookupLicensedFirstIn(['As','Kh'],'UTG2',5,9,'bb-ante'),null);
});

test('5–12 BB são lookup válido nas duas fontes, mas acima disso não',()=>{
  for(const stackBB of [9,10,11,12]){
    for(const tableSize of [6,9] as const){
      for(const anteStructure of ['none','bb-ante'] as const){
        const position=tableSize===6?'BTN':'UTG2';
        const found=lookupLicensedFirstIn(['As','Ad'],position,stackBB,tableSize,anteStructure);
        assert.equal(found?.handClass,'AA',String(tableSize)+' '+anteStructure+' '+stackBB);
      }
    }
  }
  assert.equal(lookupLicensedFirstIn(['As','Ad'],'BTN',13,6,'none'),null);
  assert.equal(lookupLicensedFirstIn(['As','Ad'],'BTN',9,3,'none'),null);
  assert.equal(lookupLicensedFirstIn(['As','Ad'],'BTN',9,6,'other'),null);
});

test('9–12BB retorna ESTUDO para shove puro, fold puro e mistura; nunca ordem real de shove',()=>{
  const common={...base,stackBB:10,anteTotalBB:0,anteStructure:'none' as const};
  const aa=calculatePreflopDecision({...common,heroHand:['As','Ad']});
  const weak=calculatePreflopDecision({...common,heroHand:['7s','2h']});
  assert.equal(aa.action,'ESTUDO');
  assert.equal(weak.action,'ESTUDO');
  assert.match(aa.sizing,/Árvore push\/fold/);
  assert.match(aa.rationale,/min-raise/);
  assert.match(aa.rationale,/NÃO é uma recomendação/);
  assert.match(weak.rationale,/NÃO é uma recomendação/);
});

test('9–12BB BBA e 9-max também são somente ESTUDO',()=>{
  for(const stackBB of [9,10,11,12]){
    const d=calculatePreflopDecision({...base,stackBB,tableSize:9,position:'UTG2',
      heroHand:['As','Ad'],anteTotalBB:1,anteStructure:'bb-ante'});
    assert.equal(d.action,'ESTUDO');
    assert.match(d.rationale,/v0\.2\.0/);
  }
});

test('9–12BB fora de posições publicadas ou com outros antes falha fechado',()=>{
  for(const fields of [
    {tableSize:9 as const,position:'MP' as const},
    {tableSize:9 as const,position:'UTG1' as const},
    {tableSize:3 as const,gameMode:'SPIN' as const},
    {anteTotalBB:1,anteStructure:'other' as const},
    {actionToHero:'raise' as const,aggressorPosition:'CO' as const},
  ]){
    const d=calculatePreflopDecision({...base,stackBB:10,...fields});
    assert.ok(['AGUARDANDO','ERRO'].includes(d.action),JSON.stringify({fields,d}));
  }
});
