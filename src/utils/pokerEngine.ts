import { PokerDecision, TablePosition, Suit } from './pokerTypes';
import type { TableSize } from './tableContext';
import type { AnteStructure } from './anteStructure';

export type StackDepth = 'low' | 'medium' | 'deep';
export type GameMode = 'CASH' | 'MTT' | 'SPIN';

export interface FastDecisionInput {
  heroHand: string[];
  board?: string[];
  position: TablePosition;
  tableSize: TableSize;
  referenceEqualStacks?: boolean; // Confirmação de 6/9-max 5–8 BB, stacks iguais e tipo exato de ante
  stackDepth: StackDepth;
  stackBB: number; // Stack efetivo exato (menor stack envolvido)
  anteTotalBB?: number; // Ante TOTAL no pote, não o valor por jogador
  anteStructure?: AnteStructure; // BBA 1BB não se confunde com outros antes
  actionToHero: 'unopened' | 'limp' | 'raise' | '3bet';
  aggressorPosition?: TablePosition | null;
  facingSizeBB?: number | null; // Aposta total do agressor pré-flop, em BB
  potBB?: number | null; // Pote atual, incluindo aposta rival, antes do call
  callBB?: number | null; // Quantia para pagar no pós-flop
  gameMode: GameMode;
}

export const RANKS = ['A', 'K', 'Q', 'J', 'T', '9', '8', '7', '6', '5', '4', '3', '2'] as const;
export const SUITS: Suit[] = ['s', 'h', 'd', 'c'];

export const SUIT_INFO: Record<Suit, { symbol: string; name: string; color: string; bg: string }> = {
  s: { symbol: '♠', name: 'Espadas', color: 'text-slate-200', bg: 'bg-slate-800' },
  h: { symbol: '♥', name: 'Copas', color: 'text-red-500', bg: 'bg-red-950/40' },
  d: { symbol: '♦', name: 'Ouros', color: 'text-blue-400', bg: 'bg-blue-950/40' },
  c: { symbol: '♣', name: 'Paus', color: 'text-emerald-400', bg: 'bg-emerald-950/40' },
};

// --- CLIENTE DE COMUNICAÇÃO SEGURO ---
export async function fetchFastDecision(input: FastDecisionInput, user?: { getIdToken(): Promise<string> }): Promise<PokerDecision> {
  try {
    const response = await fetch('/api/poker/calculate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(user ? { Authorization: 'Bearer ' + await user.getIdToken() } : {}) },
      body: JSON.stringify(input),
    });

    if (!response.ok) {
      if (response.status === 400 || response.status === 403) {
        const { error } = await response.json();
        return { action: 'AGUARDANDO', sizing: '-', rationale: String(error || 'Verifique os dados da mão.') };
      }
      if (response.status === 401) {
        return { action: 'AGUARDANDO', sizing: '-', rationale: 'Entre na sua conta para analisar esta situação.' };
      }
      throw new Error('Falha de permissão ou servidor.');
    }

    return await response.json();
  } catch (error) {
    return {
      action: 'ERRO',
      sizing: '-',
      rationale: 'Falha na conexão com o motor estratégico.',
    };
  }
}
