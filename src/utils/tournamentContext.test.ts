import test from 'node:test';
import assert from 'node:assert/strict';
import {initialPotBB, pureStealRequiredFoldsPercent, validateTournamentAnte} from './tournamentContext.ts';

test('big blind ante de 1BB total: pote inicial 2,5BB, não 1,5BB por jogador',()=>{
  assert.equal(initialPotBB(0),1.5);
  assert.equal(initialPotBB(1),2.5);
  assert.equal(initialPotBB(0.5),2);
});

test('validação não permite cash com ante de torneio nem valores malformados',()=>{
  assert.equal(validateTournamentAnte(0,'CASH'),null);
  assert.equal(validateTournamentAnte(1,'MTT'),null);
  assert.equal(validateTournamentAnte(1,'SPIN'),null);
  assert.match(validateTournamentAnte(1,'CASH')??'',/Cash Game/);
  for(const bad of [-1,11,NaN,Infinity,'1'])
    assert.match(validateTournamentAnte(bad,'MTT')??'',/inválido/);
});

test('ante torna menor o limiar de folds de um steal BTN que perde sempre quando pago',()=>{
  assert.equal(pureStealRequiredFoldsPercent(2.2,'BTN',0),59.46);
  assert.equal(pureStealRequiredFoldsPercent(2.2,'BTN',1),46.81);
});

test('steal SB considera 0,5BB já postado e exclui entrada sem sentido',()=>{
  assert.equal(pureStealRequiredFoldsPercent(2.5,'SB',1),50);
  assert.equal(pureStealRequiredFoldsPercent(2.5,'UTG',1),null);
  assert.equal(pureStealRequiredFoldsPercent(0.4,'SB',1),null);
  assert.equal(pureStealRequiredFoldsPercent(2.5,'BTN',NaN),null);
});
