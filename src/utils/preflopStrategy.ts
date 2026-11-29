import type { PokerDecision, TablePosition, ActionToHero } from './pokerTypes';
import type { GameMode, StackDepth } from './pokerEngine';
import { initialPotBB, pureStealRequiredFoldsPercent, validateTournamentAnte } from './tournamentContext';
import { defaultTableSize, heuristicPosition, validateTableContext, type TableSize } from './tableContext';
import { lookupLicensedFirstIn, LICENSED_RANGE_CREDIT, LICENSED_RANGE_URL, LICENSED_RANGE_LICENSE } from './licensedPushFoldRanges';
import { LICENSED_BBA_CREDIT, LICENSED_BBA_SOURCE_URL } from './licensedBbAnteRanges';
import { inferLegacyAnteStructure, validateAnteStructure, type AnteStructure } from './anteStructure';

/**
 * Conservative chip-EV teaching heuristics; NOT a GTO/Nash solver.
 * Uses exact effective BB when supplied; otherwise representative 12/40/100 BB.
 * Opponent position and total raise size affect defensive filters and sizing.
 * Reads a total-table ante as dead money for transparent pot/steal math.
 * Action ranges remain heuristics and are NOT recalculated using ante/ICM solver results.
 * Still does not model ICM-adjusted ranges, rake, payouts or opponents' hand ranges.
 */
export interface PreflopDecisionInput {
  heroHand: string[];
  position: TablePosition;
  stackDepth: StackDepth;
  actionToHero: ActionToHero;
  gameMode: GameMode;
  stackBB?: number;
  aggressorPosition?: TablePosition | null;
  facingSizeBB?: number | null;
  anteTotalBB?: number;
  anteStructure?: AnteStructure;
  tableSize?: TableSize;
  referenceEqualStacks?: boolean;
}

const RANKS = '23456789TJQKA';
const PREMIUM = new Set(['AA', 'KK', 'QQ', 'AKs', 'AKo']);
const VALUE = new Set(['JJ', 'TT', 'AQs', 'AQo', 'AJs', 'KQs']);
const DEFEND = new Set(['99', '88', '77', 'ATs', 'KJs', 'QJs', 'JTs', 'AJo', 'KQo']);

interface Hand { key: string; high: number; low: number; pair: boolean; suited: boolean }

function getHand(cards: string[]): Hand | null {
  if (cards.length !== 2 || cards[0] === cards[1]) return null;
  const parsed = cards.map((card) => {
    if (!/^[2-9TJQKA][shdc]$/.test(card)) return null;
    return { rank: card[0], value: RANKS.indexOf(card[0]) + 2, suit: card[1] };
  });
  if (!parsed[0] || !parsed[1]) return null;
  const [a, b] = parsed[0].value >= parsed[1].value ? parsed : [parsed[1], parsed[0]];
  const pair = a.value === b.value;
  const suited = a.suit === b.suit;
  return { key: a.rank + b.rank + (pair ? '' : suited ? 's' : 'o'), high: a.value, low: b.value, pair, suited };
}

function canOpen(hand: Hand, pos: TablePosition): boolean {
  const late = pos === 'BTN' || pos === 'SB';
  const cutoff = pos === 'CO' || late;
  if (hand.pair) return hand.high >= (pos === 'UTG' ? 7 : pos === 'MP' ? 6 : 2);
  if (PREMIUM.has(hand.key) || VALUE.has(hand.key)) return true;
  if (hand.high === 14) {
    if (hand.suited) return hand.low >= (pos === 'UTG' ? 10 : pos === 'MP' ? 8 : 2);
    return hand.low >= (pos === 'UTG' ? 12 : pos === 'MP' ? 11 : pos === 'CO' ? 9 : 7);
  }
  if (hand.high === 13) {
    if (hand.suited) return hand.low >= (pos === 'UTG' ? 11 : pos === 'MP' ? 10 : pos === 'CO' ? 8 : 6);
    return cutoff && hand.low >= (late ? 9 : 10);
  }
  if (hand.high === 12) {
    if (hand.suited) return hand.low >= (pos === 'UTG' ? 11 : pos === 'MP' ? 10 : pos === 'CO' ? 8 : 7);
    return cutoff && hand.low >= (late ? 10 : 11);
  }
  if (hand.high === 11) {
    if (hand.suited) return hand.low >= (pos === 'UTG' ? 10 : pos === 'MP' ? 9 : pos === 'CO' ? 8 : 7);
    return late && hand.low >= 10;
  }
  if (hand.suited && hand.high - hand.low <= 1) {
    return hand.high >= (pos === 'UTG' ? 10 : pos === 'MP' ? 9 : pos === 'CO' ? 7 : 6);
  }
  return late && hand.suited && hand.high - hand.low === 2 && hand.high >= 8;
}

/**
 * SB first-in short-stack proxy (one opponent remains).
 * Qualitative, conservative approximation of the blind-vs-blind shove family,
 * not a licensed solver chart or a copied Nash range.
 */
function canShoveSmallBlindShort(hand: Hand, stackBB: number): boolean {
  if (hand.pair || hand.high === 14) return true;
  if (hand.high === 13) return hand.suited || hand.low >= (stackBB <= 10 ? 2 : 4);
  if (hand.high === 12) return hand.suited || hand.low >= (stackBB <= 10 ? 7 : 9);
  if (hand.high === 11) return hand.suited || hand.low >= (stackBB <= 10 ? 8 : 10);
  if (hand.suited) {
    return (hand.high >= 10 && hand.low >= 6) ||
      (hand.high >= 8 && hand.high - hand.low <= 2);
  }
  return stackBB <= 8 && hand.high >= 10 && hand.high - hand.low <= 2;
}

function result(action: PokerDecision['action'], sizing: string, reason: string, stack: number): PokerDecision {
  return { action, sizing, rationale: reason + ' Referência heurística para stack efetivo de ' + stack + ' BB; sem cálculo GTO/ICM ou equidade contra o range rival.' };
}

export function calculatePreflopDecision(input: PreflopDecisionInput): PokerDecision {
  const { position: pos, stackDepth, actionToHero: facing, gameMode } = input;
  const hand = getHand(input.heroHand);
  if (!hand) return { action: 'ERRO', sizing: '-', rationale: 'Selecione duas cartas válidas e distintas.' };
  const stack = input.stackBB ?? (stackDepth === 'low' ? 12 : stackDepth === 'medium' ? 40 : 100);
  if (!Number.isFinite(stack) || stack < 1 || stack > 300) {
    return { action: 'ERRO', sizing: '-', rationale: 'Stack efetivo inválido (1 a 300 BB).' };
  }
  const anteTotalBB = input.anteTotalBB ?? 0;
  const anteError = validateTournamentAnte(anteTotalBB, gameMode);
  if (anteError) return { action: 'ERRO', sizing: '-', rationale: anteError };
  const anteStructure = input.anteStructure ?? inferLegacyAnteStructure(anteTotalBB);
  const anteStructureError = validateAnteStructure(gameMode, anteStructure, anteTotalBB);
  if (anteStructureError) return { action: 'ERRO', sizing: '-', rationale: anteStructureError };
  const tableSize = input.tableSize ?? defaultTableSize(gameMode);
  const tableError = validateTableContext(gameMode, tableSize, pos, input.aggressorPosition);
  if (tableError) return { action:'ERRO', sizing:'-', rationale:tableError };
  if (input.referenceEqualStacks) {
    const validAnte = (anteStructure === 'none' && anteTotalBB === 0) ||
      (anteStructure === 'bb-ante' && anteTotalBB === 1);
    const licensed = gameMode === 'MTT' && (tableSize === 6 || tableSize === 9) && facing === 'unopened' &&
      validAnte && Number.isInteger(stack) && stack >= 5 && stack <= 12
        ? lookupLicensedFirstIn(input.heroHand,pos,stack,tableSize,anteStructure) : null;
    if (!licensed) return { action:'AGUARDANDO', sizing:'-', rationale:
      'A consulta licenciada exige MTT 6/9-max, 5–12 BB inteiros antes dos blinds, todos os stacks iniciais iguais, mesa em fold e sem ante ou Big Blind Ante exatamente 1 BB. Posições: 6-max UTG/CO/BTN/SB; 9-max UTG/UTG+2/CO/BTN/SB (a fonte chama UTG+2 de MP). Outros antes não são suportados.' };
    const sourceCredit = anteStructure === 'bb-ante' ? LICENSED_BBA_CREDIT : LICENSED_RANGE_CREDIT;
    const sourceUrl = anteStructure === 'bb-ante' ? LICENSED_BBA_SOURCE_URL : LICENSED_RANGE_URL;
    const sourceAnte = anteStructure === 'bb-ante' ? 'big blind paga 1 BB de ante (pote morto 2,5 BB)' : 'sem ante (pote morto 1,5 BB)';
    const cite = sourceCredit + '. Fonte: ' + sourceUrl +
      ' · licença ' + LICENSED_RANGE_LICENSE + '. Recorte de estudo: ' + tableSize +
      ' jogadores com stacks iniciais iguais ANTES dos blinds e antes, chipEV, ' + sourceAnte +
      ', apenas first-in push/fold. Não incorpora ICM nem assegura EV ótimo. Em stacks de 9–12 BB, o modelo não contempla alternativas de min-raise ou limp.';
    if (stack >= 9) {
      const label = licensed.category === 'pure-shove' ? 'shove ≥95%' :
        licensed.category === 'pure-fold' ? 'fold ≥95%' : 'mistura de shove e fold';
      return {
        action:'ESTUDO', sizing:'Árvore push/fold: ' + label,
        rationale:licensed.handClass + ': classificação '+label+
          ' em uma árvore que SÓ oferece shove ou fold. Como min-raise e outras ações são possíveis nesta profundidade, isso NÃO é uma recomendação de all-in/fold na partida. '+cite,
      };
    }
    if (licensed.category === 'mixed') return {
      action:'ESTUDO', sizing:'Estratégia mista (5%–95%)',
      rationale:licensed.handClass + ': a referência alterna shove e fold; não há recomendação única. ' + cite,
    };
    return {
      action:licensed.category==='pure-shove' ? 'ALL-IN' : 'FOLD',
      sizing:licensed.category==='pure-shove' ? 'Shove ('+stack+' BB)' : '0 BB',
      rationale:licensed.handClass + ': ' +
        (licensed.category==='pure-shove' ? 'shove ≥95%' : 'fold ≥95%') +
        ' na referência licenciada (não é validação independente). ' + cite,
    };
  }
  const short = stack <= 20;
  const pushFold = stack <= 12;
  const deep = stack >= 50;
  const raiseBB = input.facingSizeBB ?? null;
  const tightAggressor = input.aggressorPosition === 'UTG' || input.aggressorPosition === 'UTG1' || input.aggressorPosition === 'UTG2' || input.aggressorPosition === 'MP';
  const expensiveToDefend = raiseBB !== null && raiseBB >= stack * 0.30;
  const numericRaise = (factor: number, label: string): string =>
    raiseBB === null ? label : Math.min(stack, Math.round(raiseBB * factor * 10) / 10).toLocaleString('pt-BR') + ' BB (total)';
  const allInPrice = raiseBB !== null && raiseBB >= stack;
  const callSizing = (label: string) => raiseBB === null ? label :
    'Pagar até ' + Math.min(stack, raiseBB).toLocaleString('pt-BR') +
    ' BB (valor total; descontar blinds/fichas já colocadas)';
  const aggressorNote = input.aggressorPosition ? ' Agressor em ' + input.aggressorPosition + '.' : ' Posição do agressor não informada.';
  const tournament = gameMode !== 'CASH';
  const late = pos === 'BTN' || pos === 'CO' || pos === 'SB';
  const premium = PREMIUM.has(hand.key);
  const value = VALUE.has(hand.key);
  const defend = DEFEND.has(hand.key);
  const prefix = hand.key + ':';
  const rangePosition = heuristicPosition(pos);
  const respond: typeof result = (action,sizing,reason,depth) => {
    if (tableSize === 9) reason += ' Mesa 9-max: UTG+1/UTG+2 usam proxy UTG; HJ usa proxy MP; range não calibrado com solver 9-max.';
    if (gameMode === 'CASH') return result(action,sizing,reason,depth);
    const startPot = initialPotBB(anteTotalBB);
    let note = ' Pote pré-flop antes de ações voluntárias: ' +
      startPot.toLocaleString('pt-BR') +
      ' BB (SB 0,5 + BB 1 + ante total ' + anteTotalBB.toLocaleString('pt-BR') + ').';
    if (facing === 'unopened' && action === 'RAISE' && !premium) {
      const open = gameMode === 'SPIN' ? 2 : 2.2;
      const foldReq = pureStealRequiredFoldsPercent(open,pos,anteTotalBB);
      if (foldReq !== null) {
        note += ' Modelo simplificado de roubo puro: exige ~' + foldReq.toLocaleString('pt-BR') +
          '% de folds se a mão sempre perdesse quando paga; NÃO representa o EV real desta mão.';
      }
    }
    if (anteTotalBB > 0) {
      note += ' O ante altera o dinheiro morto, mas a frequência de shove/defesa ainda não foi calibrada com solver específico.';
    }
    return result(action,sizing,reason+note,depth);
  };

  if (facing === '3bet') {
    if (premium) {
      if (allInPrice) return respond('CALL', 'Call all-in (até ' + stack + ' BB)', prefix + ' contra all-in não há novo raise possível.' + aggressorNote, stack);
      const jam = short || (stack <= 40 && ['AA', 'KK'].includes(hand.key)) ||
        (raiseBB !== null && raiseBB * 2.3 >= stack);
      return respond(jam ? 'ALL-IN' : 'RAISE', jam ? 'All-in (' + stack + ' BB)' :
        numericRaise(2.3, '4-bet ~2,2× a 2,5× a 3-bet'),
        prefix + ' mão premium para continuar por valor contra uma 3-bet.' + aggressorNote, stack);
    }
    if (short && hand.key === 'JJ' && !allInPrice)
      return respond('ALL-IN', 'All-in (' + stack + ' BB)', prefix + ' stack curto e mão forte; re-shove aproximado.', stack);
    if (!expensiveToDefend && !tightAggressor && ((value && !short) || (deep && defend && (pos === 'BTN' || pos === 'BB')))) {
      return respond('CALL', callSizing('Call (valor da 3-bet não informado)'),
        prefix + ' defesa seletiva possível; verificar posição do agressor e preço antes de pagar.', stack);
    }
    return respond('FOLD', '0 BB', prefix + ' contra 3-bet desconhecida, evite defender fora de um range conservador.', stack);
  }

  if (facing === 'raise') {
    if (premium || hand.key === 'JJ') {
      if (allInPrice) return respond('CALL', 'Call all-in (até ' + stack + ' BB)',
        prefix + ' o agressor já está all-in; apenas pagar ou desistir é possível.' + aggressorNote, stack);
      const factor = pos === 'SB' || pos === 'BB' ? 3.5 : 3;
      const jam = short || (raiseBB !== null && raiseBB * factor >= stack);
      return respond(jam ? 'ALL-IN' : 'RAISE', jam ? 'All-in (' + stack + ' BB)' :
        numericRaise(factor, pos === 'SB' || pos === 'BB' ? '3-bet ~3,5× a 4× o raise' : '3-bet ~3× o raise'),
        prefix + ' continuar por valor contra um raise.' + aggressorNote, stack);
    }
    if (short) {
      if (!tightAggressor && !expensiveToDefend && late && ['TT', 'AQs', 'AQo'].includes(hand.key)) {
        return respond('ALL-IN', 'All-in (~' + stack + ' BB)',
          prefix + ' re-shove possível em posição tardia com stack curto; depende do range do agressor.', stack);
      }
      return respond('FOLD', '0 BB', prefix + ' não comprometa stack curto com defesa marginal contra um raise sem dados do agressor.', stack);
    }
    if (!expensiveToDefend && (!tightAggressor || ['TT', 'AQs', 'AQo'].includes(hand.key)) &&
      (value || (deep && (defend || (hand.pair && hand.high >= 5))) ||
      ((pos === 'BTN' || pos === 'BB') && (defend || (hand.suited && hand.high >= 9 && hand.high - hand.low <= 1))))) {
      return respond('CALL', callSizing('Call (valor do raise não informado)'),
        prefix + ' defesa situacional, sujeita a pot odds, posição do agressor e rake/ICM.', stack);
    }
    return respond('FOLD', '0 BB', prefix + ' mão fora do range conservador de defesa contra raise não especificado.', stack);
  }

  if (facing === 'limp') {
    if (pos === 'BB' && !premium && !value && !(defend && hand.high >= 13)) {
      return respond('CHECK', 'Check', prefix + ' no big blind, pode ver o flop sem investir fichas adicionais quando só houve limp.', stack);
    }
    if (premium || value || (late && canOpen(hand, rangePosition))) {
      if (stack <= 8) return respond('ALL-IN', 'All-in (' + stack + ' BB)',
        prefix + ' stack curto: não sugerir isolamento convencional acima da pilha disponível.', stack);
      const base = gameMode === 'CASH' ? 4 : 3;
      return respond('RAISE', 'Iso-raise ~' + base + ' BB + 1 BB/limper (máximo ' + stack + ' BB)',
        prefix + ' isolar limper(s) com mão apta a jogar por valor ou iniciativa. Confirmar quantidade de limpers.', stack);
    }
    if (hand.pair || (hand.suited && hand.high >= 9 && hand.high - hand.low <= 2)) {
      return respond('CALL', 'Completar 1 BB (se aplicável)',
        prefix + ' mão especulativa para pote limped; confirmar se há blinds/limpers suficientes.', stack);
    }
    return respond('FOLD', '0 BB', prefix + ' evite entrar de limp com mão fraca sem posição ou plano.', stack);
  }

  if (pos === 'BB') return respond('CHECK', 'Check', 'Big blind sem aposta adicional a enfrentar: cheque sua opção.', stack);
  const sbShoveCandidate = tournament && pos === 'SB' && stack <= 12 && canShoveSmallBlindShort(hand, stack);
  if (!sbShoveCandidate && !canOpen(hand, rangePosition))
    return respond('FOLD', '0 BB', prefix + ' fora do range de abertura simplificado para ' + pos + '.', stack);

  if (sbShoveCandidate) {
    return respond('ALL-IN', 'Open shove (' + stack + ' BB)',
      prefix + ' oportunidade de blind-versus-blind em pilha curta, aproximada para estudo sem ante/ICM.', stack);
  }
  if (stack <= 8) {
    return respond('ALL-IN', 'Open shove (' + stack + ' BB)',
      prefix + ' pilha crítica: evitar open raise fixo superior ou muito próximo do stack.', stack);
  }

  if (pushFold && tournament) {
    if (premium && ['AA', 'KK'].includes(hand.key)) {
      return respond('RAISE', 'Open ~2 BB', prefix + ' mão premium; abertura pequena pode induzir ação, sem obrigar shove.', stack);
    }
    const lateShove = late && ((hand.pair && hand.high >= 5) ||
      (hand.high === 14 && hand.low >= (hand.suited ? 6 : 9)) ||
      (hand.suited && hand.high >= 12 && hand.low >= 10));
    const earlyShove = !late && ((hand.pair && hand.high >= 10) || ['AKs', 'AKo', 'AQs'].includes(hand.key));
    if (lateShove || earlyShove) {
      return respond('ALL-IN', 'Open shove (~' + stack + ' BB)',
        prefix + ' candidato a push/fold chip-EV no stack representativo; não contempla ICM/antes.', stack);
    }
    return respond('RAISE', 'Open ~2 BB', prefix + ' abertura pequena preferível ao shove automático em toda a faixa LOW.', stack);
  }
  const openBB = gameMode === 'CASH' ? 2.5 : gameMode === 'SPIN' ? 2 : 2.2;
  if (openBB >= stack) {
    return respond('ALL-IN', 'Open shove (' + stack + ' BB)',
      prefix + ' o stack é menor ou igual ao open-raise padrão; não recomendar aposta superior ao stack.', stack);
  }
  return respond('RAISE', 'Open ~' + openBB.toLocaleString('pt-BR') + ' BB',
    prefix + ' mão dentro da faixa aproximada de abertura de ' + pos + '.', stack);
}
