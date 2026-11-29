import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAnteStructure, inferLegacyAnteStructure } from './anteStructure.ts';

test('sem ante e BB Ante 1 BB possuem premissas diferentes',()=>{
  assert.equal(validateAnteStructure('MTT','none',0),null);
  assert.equal(validateAnteStructure('MTT','bb-ante',1),null);
  assert.match(validateAnteStructure('MTT','bb-ante',0.5)??'',/exatamente 1 BB/);
  assert.match(validateAnteStructure('MTT','none',1)??'',/0 BB/);
  assert.match(validateAnteStructure('MTT','other',0)??'',/positivo/);
});

test('não inferir estrutura BBA a partir do total 1BB',()=>{
  assert.equal(inferLegacyAnteStructure(0),'none');
  assert.equal(inferLegacyAnteStructure(1),'other');
  assert.equal(inferLegacyAnteStructure(0.5),'other');
});

test('não permitir ante customizado em CASH e entradas inválidas',()=>{
  assert.match(validateAnteStructure('CASH','bb-ante',1)??'',/Cash/);
  assert.match(validateAnteStructure('MTT','bb-ante',NaN)??'',/inválido/);
  assert.match(validateAnteStructure('MTT','invalid',1)??'',/Tipo/);
  assert.equal(validateAnteStructure('MTT','other',0.5),null);
});
