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

test('stack exato distingue 12 BB de 19 BB dentro da faixa LOW', () => {
  const input = {heroHand: ['As','Jd'], position: 'BTN' as const, actionToHero: 'unopened' as const};
  assert.equal(decide({...input,stackBB:12}).action,'ALL-IN');
  assert.equal(decide({...input,stackBB:19}).action,'RAISE');
});

test('raise contra AA usa sizing real e posição do hero', () => {
  const ip = decide({heroHand:['As','Ah'],stackBB:40,position:'BTN',actionToHero:'raise',
    aggressorPosition:'CO',facingSizeBB:2.5});
  assert.equal(ip.action,'RAISE');
  assert.match(ip.sizing,/7,5 BB/);
  const oop = decide({heroHand:['As','Ah'],stackBB:40,position:'BB',actionToHero:'raise',
    aggressorPosition:'BTN',facingSizeBB:3});
  assert.match(oop.sizing,/10,5 BB/);
});

test('3-bet numérica ajustada ao sizing anterior com 100 BB deep', () => {
  const d = decide({heroHand:['As','Ah'],stackBB:100,stackDepth:'deep',actionToHero:'3bet',
    aggressorPosition:'BB',facingSizeBB:8});
  assert.equal(d.action,'RAISE');
  assert.match(d.sizing,/18,4 BB/);
});

test('não tenta raisar uma aposta que já cobre todo o stack efetivo', () => {
  const d = decide({heroHand:['As','Ad'],stackBB:40,actionToHero:'raise',facingSizeBB:40});
  assert.equal(d.action,'CALL');
});

test('range de defesa conservador contra agressor UTG, comparado a CO', () => {
  const baseInput = {heroHand:['Ks','Js'],stackBB:40,position:'BTN' as const,actionToHero:'raise' as const,facingSizeBB:2.5};
  assert.equal(decide({...baseInput,aggressorPosition:'UTG'}).action,'FOLD');
  assert.equal(decide({...baseInput,aggressorPosition:'CO'}).action,'CALL');
});

test('defesa marginal recua diante de sizing que compromete mais de 30% do stack', () => {
  const input = {heroHand:['Ks','Js'],stackBB:40,position:'BTN' as const,actionToHero:'raise' as const,aggressorPosition:'CO' as const};
  assert.equal(decide({...input,facingSizeBB:2.5}).action,'CALL');
  assert.equal(decide({...input,facingSizeBB:18}).action,'FOLD');
});

test('stack fora da faixa válida não entra no motor', () => {
  assert.equal(decide({stackBB:0}).action,'ERRO');
  assert.equal(decide({stackBB:Infinity}).action,'ERRO');
});

test('1 a 8 BB não recomenda minraise acima do stack com AA first-in', () => {
  for (const stackBB of [1, 2, 4, 8]) {
    const d=decide({stackBB,position:'BTN',heroHand:['As','Ah'],actionToHero:'unopened'});
    assert.equal(d.action,'ALL-IN','stack '+stackBB);
    assert.match(d.sizing,/All-in|shove/i);
  }
});

test('short stack SB first-in amplia candidatas a shove (não é solver GTO)', () => {
  const hands: Array<[string,string]>=[['As','2d'],['Ks','8d'],['Js','8d'],['Ts','7s'],['Qs','7d']];
  for (const heroHand of hands) {
    const d=decide({heroHand,position:'SB',stackBB:10,actionToHero:'unopened'});
    assert.equal(d.action,'ALL-IN',heroHand.join(''));
    assert.match(d.rationale,/heurística/);
  }
  assert.equal(decide({heroHand:['Qs','7d'],position:'SB',stackBB:12}).action,'FOLD');
  assert.equal(decide({heroHand:['Ks','4d'],position:'SB',stackBB:12}).action,'ALL-IN');
  assert.equal(decide({heroHand:['Ks','4d'],position:'SB',stackBB:15}).action,'FOLD');
});

test('short stack com limper e mão premium não gera sizing superior à pilha', () => {
  const d=decide({heroHand:['As','Ah'],position:'BB',stackBB:4,actionToHero:'limp'});
  assert.equal(d.action,'ALL-IN');
  assert.match(d.sizing,/4 BB/);
});

test('call pré-flop com sizing informado não afirma ausência do valor', () => {
  const d=decide({heroHand:['Ks','Js'],position:'BTN',stackBB:40,actionToHero:'raise',
    aggressorPosition:'CO',facingSizeBB:2.5});
  assert.equal(d.action,'CALL');
  assert.match(d.sizing,/2,5 BB/);
  assert.doesNotMatch(d.sizing,/não informado/);
});

test('cash com stack menor que open normal não sugere aposta maior que stack', () => {
  const d=decide({gameMode:'CASH',heroHand:['As','Ah'],position:'BTN',stackBB:1});
  assert.equal(d.action,'ALL-IN');
  assert.match(d.sizing,/1 BB/);
});

test('pré-flop nunca gera raise numérico acima do stack efetivo (cenários de borda)', () => {
  for (const stackBB of [1,2,4,8,10,12,19,40,100]) {
    for (const gameMode of ['CASH','MTT','SPIN'] as const) {
      for (const actionToHero of ['unopened','limp','raise','3bet'] as const) {
        const position=gameMode==='SPIN'?'SB':'BTN';
        const d=decide({gameMode,stackBB,position,heroHand:['As','Ah'],actionToHero,
          facingSizeBB: actionToHero==='raise'||actionToHero==='3bet'?2.5:null});
        const match=d.sizing.match(/^([\\d.,]+) BB \\(total\\)$/);
        if (match) assert.ok(Number(match[1].replace(',','.')) <= stackBB,
          'Sizings não podem exceder o stack: '+JSON.stringify(d));
      }
    }
  }
});

test('ante total altera pote e limiar teórico de steal BTN, não fabrica range GTO', () => {
  const hand = {heroHand:['Ts','9s'],position:'BTN' as const,stackBB:40,actionToHero:'unopened' as const};
  const noAnte=decide({...hand,anteTotalBB:0});
  const withAnte=decide({...hand,anteTotalBB:1});
  assert.equal(noAnte.action,'RAISE');
  assert.equal(withAnte.action,'RAISE');
  assert.match(noAnte.rationale,/1,5 BB/);
  assert.match(withAnte.rationale,/2,5 BB/);
  assert.match(noAnte.rationale,/59,46%/);
  assert.match(withAnte.rationale,/46,81%/);
  assert.match(withAnte.rationale,/não foi calibrada com solver específico/);
});

test('cash não aceita ante de torneio e valores malformados são rejeitados',()=>{
  const cash=decide({gameMode:'CASH',anteTotalBB:1});
  assert.equal(cash.action,'ERRO');
  assert.match(cash.rationale,/Cash Game/);
  assert.equal(decide({anteTotalBB:NaN}).action,'ERRO');
  assert.equal(decide({anteTotalBB:11}).action,'ERRO');
});
