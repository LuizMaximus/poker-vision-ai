# Auditoria de push/fold — baseline público CC BY 4.0

## Finalidade

Comparar **ações** do motor heurístico Poker Vision AI com uma referência pública. Isso não certifica precisão GTO, nem calcula diferenças de valor esperado (EV).

**Fonte:** RangeMyHand ([metodologia](https://www.rangemyhand.com/methodology), [espelho](https://github.com/hasuwini77/push-fold-ranges)).

**Atribuição:** RangeMyHand Nash push/fold ranges (www.rangemyhand.com), CC BY 4.0. Versão 0.3.0 (12/10/2026). Snapshot commit: c913a168742ee39743b4a9c1c0ec645480b533d7.

O conjunto se declara solução aproximada chip-EV Nash por fictitious play com 220 iterações e simulações de equidade. Não é prova matemática de GTO nem avaliação independente da fonte.

## Escopo preciso

- MTT 6-max, stacks iniciais iguais, antes de postar blinds; sem ante/ICM/rake
- Mão first-in, depois de folds prévios
- Posições UTG, CO, BTN, SB (5, 3, 2 e 1 jogador por agir)
- 5, 8, 10 e 12 BB, 169 classes por spot (16 spots, 2.704 classes)

As classes são mapeadas para um representante canônico porque a heurística usa apenas ranks e suited/offsuit. Não extrapolar para um solver sensível a naipes e efeitos de bloqueio.

**Não extrapolar** para Spin 3-handed, Cash, stacks 19/40/100BB, BTN com ante, heads-up BB call, raises, 3-bets, 9-max, ICM/bubble ou pós-flop.

Um solver de push/fold contempla apenas ALL-IN ou FOLD. Se a heurística indicar RAISE, CALL ou CHECK, contamos como **outOfTree**, não como divergência. Frequências mistas de mais de 5% até menos de 95% também são excluídas do índice binário.

A taxa de concordância considera apenas spots decisivos com frequência ≥95% de shove ou ≤5% de shove, e nos quais a heurística também retornou ALL-IN/FOLD. O grupo **5 e 8 BB** é exibido separadamente como a comparação mais homogênea.

**Concordância de ações não significa EV equivalente nem lucratividade.**

## Reproduzir

Execute:

    npm ci
    curl --fail --location -o push-fold-ranges-source.json \
      https://raw.githubusercontent.com/hasuwini77/push-fold-ranges/c913a168742ee39743b4a9c1c0ec645480b533d7/push-fold-ranges.json
    npm run audit:open-pushfold -- push-fold-ranges-source.json --output pushfold-audit-report.json

O relatório registra SHA-256 do arquivo local e os parâmetros da fonte. O workflow "Auditoria de ranges push-fold (fonte CC BY 4.0)" também gera artefato sem copiar o dataset inteiro para a aplicação.

## Próximas decisões

1. Quantificar divergências e identificar casos conservadores/agressivos que precisam de validação, sem substituir automaticamente ranges em produção.
2. Não aplicar dados 6-max first-in a situações 3-handed ou call vs shove.
3. Não afirmar estratégia ICM ou BBA calibrada antes de obter dados de referência sob premissas equivalentes.
4. Priorizar estudo fora das sessões, observando as regras de assistência em tempo real das salas de poker.
