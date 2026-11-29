import test from 'node:test';
import assert from 'node:assert/strict';
import {TABLE_POSITIONS, validateTableContext, heuristicPosition} from './tableContext.ts';

test('mesas têm 3, 6 e 9 posições distintas e completas',()=>{
  for(const n of [3,6,9] as const){
    assert.equal(TABLE_POSITIONS[n].length,n);
    assert.equal(new Set(TABLE_POSITIONS[n]).size,n);
  }
  assert.deepEqual(TABLE_POSITIONS[3],['BTN','SB','BB']);
  assert.deepEqual(TABLE_POSITIONS[9],['UTG','UTG1','UTG2','MP','HJ','CO','BTN','SB','BB']);
});

test('valida posição e bloqueia Spin com tamanho incompatível',()=>{
  assert.equal(validateTableContext('MTT',9,'UTG2'),null);
  assert.equal(validateTableContext('MTT',6,'UTG2')!==null,true);
  assert.equal(validateTableContext('SPIN',3,'BTN'),null);
  assert.match(validateTableContext('SPIN',6,'BTN')??'',/Spin/);
  assert.match(validateTableContext('MTT',9,'BTN','BTN')??'',/agressor/);
  assert.match(validateTableContext('CASH',4,'BTN')??'',/inválido/);
});

test('posições extras 9-max mapeiam apenas em heurísticas conservadoras',()=>{
  assert.equal(heuristicPosition('UTG1'),'UTG');
  assert.equal(heuristicPosition('UTG2'),'UTG');
  assert.equal(heuristicPosition('HJ'),'MP');
  assert.equal(heuristicPosition('BTN'),'BTN');
});
