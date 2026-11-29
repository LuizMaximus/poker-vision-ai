import test from 'node:test';
import assert from 'node:assert/strict';
import { stackBandFromBB, validateStudyContext, calculateRequiredEquity } from './studyContext.ts';

test('classificação de stack não tem sobreposição em 20/21/49/50 BB', () => {
  assert.equal(stackBandFromBB(12), 'low');
  assert.equal(stackBandFromBB(20), 'low');
  assert.equal(stackBandFromBB(21), 'medium');
  assert.equal(stackBandFromBB(49), 'medium');
  assert.equal(stackBandFromBB(50), 'deep');
  assert.equal(stackBandFromBB(100), 'deep');
});

test('stack inválido: negativo, infinito, NaN, string ou fora do intervalo', () => {
  for (const stackBB of [-3, 0, 301, Infinity, NaN, '40'])
    assert.match(validateStudyContext({ stackBB }, 'BTN', 'unopened', 0) ?? '', /Stack efetivo inválido/);
  assert.equal(validateStudyContext({stackBB:40},'BTN','unopened',0),null);
});

test('não aceita agressor igual ao herói ou em mesa unopened', () => {
  assert.ok(validateStudyContext({aggressorPosition:'BTN'},'BTN','raise',0));
  assert.ok(validateStudyContext({aggressorPosition:'CO'},'BTN','unopened',0));
  assert.ok(validateStudyContext({aggressorPosition:'INVALID'},'BTN','raise',0));
  assert.equal(validateStudyContext({aggressorPosition:'UTG'},'BTN','raise',0),null);
});

test('valor de raise precisa representar a aposta total pré-flop', () => {
  assert.ok(validateStudyContext({facingSizeBB:1},'BTN','raise',0));
  assert.ok(validateStudyContext({facingSizeBB:2.5},'BTN','limp',0));
  assert.ok(validateStudyContext({facingSizeBB:2.5},'BTN','raise',3));
  assert.equal(validateStudyContext({facingSizeBB:2.5},'BTN','raise',0),null);
});

test('pote e valor a pagar exigem um board e contexto válido', () => {
  assert.ok(validateStudyContext({potBB:9,callBB:3},'BTN','unopened',0));
  assert.ok(validateStudyContext({callBB:3},'BTN','unopened',3));
  assert.ok(validateStudyContext({potBB:0,callBB:3},'BTN','unopened',3));
  assert.equal(validateStudyContext({potBB:9,callBB:3},'BTN','unopened',3),null);
});

test('equidade requerida: pote atual inclui a aposta adversária', () => {
  assert.equal(calculateRequiredEquity(9,3),25);
  assert.equal(calculateRequiredEquity(200,100),33.33);
  assert.equal(calculateRequiredEquity(6.5,3.2),32.99);
  assert.equal(calculateRequiredEquity(0,1),null);
  assert.equal(calculateRequiredEquity(4,0),null);
  assert.equal(calculateRequiredEquity(NaN,1),null);
});

test('o valor a pagar não pode ultrapassar o stack efetivo informado', () => {
  assert.match(validateStudyContext({stackBB:12,potBB:30,callBB:15},'BTN','unopened',3) ?? '', /stack efetivo/);
  assert.equal(validateStudyContext({stackBB:12,potBB:30,callBB:12},'BTN','unopened',3),null);
});
