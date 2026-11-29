import React, { useState } from 'react';
import { calculateICM, studyHeadsUpAllInICM } from '../utils/icmCalculator';
import type { GameMode } from '../utils/pokerEngine';
import type { AllInIcmStudy, IcmResult } from '../utils/icmCalculator';

interface Props { mode: GameMode }
const parseNumbers = (text: string) => {
  const tokens = text.trim().split(/[\s;,]+/).filter(Boolean);
  if (!tokens.length || tokens.some(t => !/^\d+(?:\.\d+)?$/.test(t))) {
    throw new Error('Use números separados por ponto e vírgula. Para decimais, use ponto, como 12.5.');
  }
  return tokens.map(Number);
};
const fmt = (n:number) => n.toLocaleString('pt-BR',{maximumFractionDigits:2,minimumFractionDigits:2});

export const TournamentICMPanel: React.FC<Props> = ({mode}) => {
  const [stacksText,setStacksText] = useState('');
  const [prizesText,setPrizesText] = useState('');
  const [heroIndex,setHeroIndex] = useState(0);
  const [villainIndex,setVillainIndex] = useState(1);
  const [result,setResult] = useState<IcmResult | null>(null);
  const [risk,setRisk] = useState<AllInIcmStudy | null>(null);
  const [error,setError] = useState('');
  const parsedPlayerCount = stacksText.trim() ? stacksText.trim().split(/[\s;,]+/).filter(Boolean).length : 0;
  const selectCount = Math.max(2,Math.min(9,parsedPlayerCount));

  const handleCalculate = () => {
    setResult(null);setRisk(null);setError('');
    try {
      const stacks = parseNumbers(stacksText);
      const prizes = parseNumbers(prizesText);
      if (mode === 'SPIN' && stacks.length > 3) {
        throw new Error('Spin & Go: informe apenas os 2 ou 3 jogadores restantes.');
      }
      const next = calculateICM(stacks,prizes);
      const duel = studyHeadsUpAllInICM(stacks,prizes,heroIndex,villainIndex);
      setResult(next);
      setRisk(duel);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível calcular o ICM.');
    }
  };
  const fillExample = () => {
    setStacksText('100; 100; 100');setPrizesText('50; 30; 20');
    setHeroIndex(0);setVillainIndex(1);
    setResult(null);setRisk(null);setError('');
  };
  return (
    <details className="bg-[#0c2419] border border-emerald-800/50 rounded-2xl p-3 shadow-lg">
      <summary className="cursor-pointer text-xs font-bold text-amber-300 uppercase tracking-wide">
        Estudo ICM — Equidade da premiação
      </summary>
      <div className="mt-3 flex flex-col gap-3">
        <p className="text-xs text-emerald-100/70 leading-relaxed">
          Informe <strong>todos</strong> os jogadores que ainda disputam este torneio (2–9) e a premiação do 1º ao último.
          A primeira pilha representa você. Valores de prêmios podem ser percentuais ou dinheiro, mas use a mesma unidade.
        </p>
        <p className="text-[10px] text-amber-200/80">
          {mode==='SPIN' ? 'Spin & Go: preencha as 3 pilhas restantes (ou 2 no heads-up), e a premiação real.' :
            'MTT/SNG: use apenas quando TODOS os jogadores restantes estiverem representados (máximo de 9).'}
          {' '}Não usa os stacks selecionados na análise da mão automaticamente.
        </p>
        <label htmlFor="icm-stacks" className="flex flex-col gap-1 text-xs text-emerald-200">
          Stacks de todos os jogadores (BB)
          <textarea id="icm-stacks" rows={2} value={stacksText} placeholder="Ex.: 100; 100; 100"
            onChange={e=>{setStacksText(e.target.value);setResult(null);setRisk(null);}}
            className="bg-[#05140e] border border-emerald-700 rounded-lg px-3 py-2 text-white resize-y"/>
        </label>
        <label htmlFor="icm-payouts" className="flex flex-col gap-1 text-xs text-emerald-200">
          Prêmios por colocação (1º, 2º, 3º…)
          <textarea id="icm-payouts" rows={2} value={prizesText} placeholder="Ex.: 50; 30; 20"
            onChange={e=>{setPrizesText(e.target.value);setResult(null);setRisk(null);}}
            className="bg-[#05140e] border border-emerald-700 rounded-lg px-3 py-2 text-white resize-y"/>
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label htmlFor="icm-hero" className="flex flex-col gap-1 text-xs text-emerald-200">
            Sua posição na lista
            <select id="icm-hero" value={heroIndex}
              onChange={e=>{setHeroIndex(Number(e.target.value));setRisk(null);setResult(null);}}
              className="bg-[#05140e] border border-emerald-700 rounded-lg p-2 text-white">
              {Array.from({length:selectCount},(_,i)=>
                <option key={i} value={i}>{i===0?'Jogador 1 (Você)':'Jogador '+(i+1)}</option>)}
            </select>
          </label>
          <label htmlFor="icm-villain" className="flex flex-col gap-1 text-xs text-emerald-200">
            Adversário do all-in
            <select id="icm-villain" value={villainIndex}
              onChange={e=>{setVillainIndex(Number(e.target.value));setRisk(null);setResult(null);}}
              className="bg-[#05140e] border border-emerald-700 rounded-lg p-2 text-white">
              {Array.from({length:selectCount},(_,i)=>
                <option key={i} value={i}>{i===0?'Jogador 1':'Jogador '+(i+1)}</option>)}
            </select>
          </label>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={handleCalculate}
            className="flex-1 rounded-lg bg-amber-400 px-3 py-2.5 text-xs font-black text-slate-950">
            Calcular ICM
          </button>
          <button type="button" onClick={fillExample}
            className="rounded-lg border border-emerald-700 text-xs text-emerald-200 px-3 py-2">
            Exemplo
          </button>
        </div>
        {error && <p role="alert" className="text-xs text-red-300">{error}</p>}
        {result && risk && (
          <div className="flex flex-col gap-3 border-t border-emerald-800/60 pt-3">
            <span className="text-xs font-bold text-amber-300">Equidade de premiação (ICM)</span>
            <div className="flex flex-col gap-1">
              {result.prizeEquities.map((equity,i)=>(
                <div key={i} className="flex items-center justify-between rounded bg-[#05140e] p-2 text-xs">
                  <span className="text-emerald-200">{i===heroIndex?'Você':'Jogador '+(i+1)} · {result.stacks[i]} BB</span>
                  <strong className="text-amber-300">{fmt(equity)} unidades</strong>
                </div>
              ))}
            </div>
            <div className="border border-emerald-800 rounded-lg p-3 flex flex-col gap-1">
              <span className="text-xs text-emerald-200 font-bold">All-in hipotético vs. jogador {villainIndex+1}</span>
              <span className="text-[11px] text-emerald-100/80">
                Equidade atual {fmt(risk.beforeEquity)} · Ganhar {fmt(risk.afterWinEquity)} · Perder {fmt(risk.afterLoseEquity)}
              </span>
              <span className="text-base font-black text-amber-300">
                {fmt(risk.breakEvenWinPercent)}% de chance de vencer para igualar o ICM inicial
              </span>
              <p className="text-[10px] text-emerald-200/60 leading-relaxed">{risk.assumptions}</p>
            </div>
            <p className="text-[10px] text-amber-200/80">
              O cálculo ICM é de premiação, não de força da mão. Ele não altera automaticamente as recomendações de pré-flop nem prevê a chance de vencer o confronto. Sem os ranges, não equivale a solver.
            </p>
          </div>
        )}
      </div>
    </details>
  );
};
