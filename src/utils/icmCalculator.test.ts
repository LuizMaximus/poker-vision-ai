import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateICM, studyHeadsUpAllInICM } from './icmCalculator.ts';

function near(actual: number,expected: number,epsilon=1e-8) {
  assert.ok(Math.abs(actual-expected)<epsilon, actual+' !== '+expected);
}

test('3 stacks iguais: equidade de premiação igual e probabilidade 1/3 em cada posição', () => {
  const r=calculateICM([100,100,100],[50,30,20]);
  for(const eq of r.prizeEquities) near(eq,100/3);
  for(const probs of r.finishProbabilities) {
    for(const p of probs) near(p,1/3);
    near(probs.reduce((a,b)=>a+b,0),1);
  }
  near(r.prizeEquities.reduce((a,b)=>a+b,0),100);
});

test('winner-take-all: ICM é proporcional ao share de fichas',()=>{
  const r=calculateICM([100,200,700],[100,0,0]);
  near(r.prizeEquities[0],10);
  near(r.prizeEquities[1],20);
  near(r.prizeEquities[2],70);
  near(r.finishProbabilities[2][0],0.7);
});

test('heads-up com prêmio 70/30, a equidade é linear ao share de fichas',()=>{
  const r=calculateICM([3,1],[70,30]);
  near(r.prizeEquities[0],60);
  near(r.prizeEquities[1],40);
  const risk=studyHeadsUpAllInICM([3,1],[70,30],0,1);
  near(risk.breakEvenWinPercent,50);
});

test('ICM em 3-handed exige mais de 50% para arriscar stack igual quando existem pay jumps',()=>{
  const r=studyHeadsUpAllInICM([100,100,100],[50,30,20],0,1);
  near(r.beforeEquity,100/3);
  near(r.afterWinEquity,130/3);
  near(r.afterLoseEquity,20);
  near(r.breakEvenWinPercent,57.14,0.001);
  near(r.transferBB,100);
  assert.match(r.assumptions,/Não é indicação/);
});

test('permutar stacks permuta somente as equidades dos jogadores',()=>{
  const a=calculateICM([50,30,20],[80,20,0]);
  const b=calculateICM([20,50,30],[80,20,0]);
  near(a.prizeEquities[0],b.prizeEquities[1]);
  near(a.prizeEquities[1],b.prizeEquities[2]);
  near(a.prizeEquities[2],b.prizeEquities[0]);
});

test('payouts zeros preenchidos para lugares fora da premiação',()=>{
  const r=calculateICM([20,20,20,20],[70,30]);
  assert.deepEqual(r.payouts,[70,30,0,0]);
  near(r.prizeEquities.reduce((a,b)=>a+b,0),100);
});

test('ICM suporta 9 jogadores e conserva o total da premiação',()=>{
  const stacks=[8,11,13,17,19,23,29,31,37];
  const prizes=[90,60,45,30,20,10];
  const r=calculateICM(stacks,prizes);
  near(r.prizeEquities.reduce((a,b)=>a+b,0),255,1e-6);
  for(const probs of r.finishProbabilities) near(probs.reduce((a,b)=>a+b,0),1,1e-7);
  for(let i=0;i<stacks.length;i++)near(r.finishProbabilities[i][0],stacks[i]/stacks.reduce((a,b)=>a+b,0));
});

test('payouts de primeiro a último precisam ser não crescentes e válidos',()=>{
  for(const [stacks,prizes] of [
    [[100],[100]],[[1,2,3,4,5,6,7,8,9,10],[100]],
    [[100,0],[100,0]],[[100,NaN],[100,0]],
    [[100,-5],[100,0]],[[100,50],[0,0]],
    [[100,50],[20,40]],[[100,50],[70,100]],
    [[100,50],[100,50,20]],
  ]) assert.throws(()=>calculateICM(stacks,prizes));
});

test('não permite calcular cenário contra o próprio jogador ou índice inválido',()=>{
  assert.throws(()=>studyHeadsUpAllInICM([100,50,20],[50,30,20],0,0));
  assert.throws(()=>studyHeadsUpAllInICM([100,50,20],[50,30,20],0,3));
});

test('cenário short vs deep preserva equity e payout ao eliminar o mais curto',()=>{
  const r=studyHeadsUpAllInICM([30,100,50],[60,30,10],0,1);
  assert.ok(r.afterWinEquity > r.beforeEquity);
  assert.ok(r.afterLoseEquity < r.beforeEquity);
  near(r.afterLoseEquity,10);
  near(r.transferBB,30);
});

test('premiação decrescente 100/70 é válida',()=>{
  const r=calculateICM([100,50],[100,70]);
  near(r.prizeEquities.reduce((a,b)=>a+b,0),170);
});
