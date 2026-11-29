# Auditoria 5 — Resultado inicial vs RangeMyHand v0.3.0

**Data da execução:** 29/11/2026 (UTC).
**Referência:** [RangeMyHand](https://www.rangemyhand.com/methodology), CC BY 4.0; espelho [hasuwini77/push-fold-ranges](https://github.com/hasuwini77/push-fold-ranges); commit congelado `c913a168742ee39743b4a9c1c0ec645480b533d7`.
**Execução auditável:** [GitHub Actions](https://github.com/LuizMaximus/poker-vision-ai/actions/runs/46208500787).
**Versão da heurística analisada:** commit anterior ao PR de auditoria, `1ac971d9b3169d2000355f4631195c4290c72616`. Não houve alteração de ranges neste PR.

## Resultado geral

| Métrica | Valor |
| --- | ---: |
| Classes totais examinadas (4 posições × 4 stacks × 169) | 2.704 |
| Decisões puras comparáveis | 2.357 |
| Concordâncias de ações | 2.202 (93,42%) |
| Divergências de ações | 155 (6,58% das comparáveis) |
| Referência com frequência mista (5–95%) | 195 |
| Respostas em outra árvore de apostas (RAISE etc.) | 152 |
| Apenas 5 e 8 BB: concordâncias | 1.120 / 1.232 (90,91%) |
| Apenas 5 e 8 BB: divergências | 112 |
| Concordância ponderada por combinações (6 pares / 4 suited / 12 offsuit) | 93,40% (17.704 / 18.956 combos comparáveis) |
| Shoves perdidos (referência: shove; heurística: fold) | **154 classes** |
| Shoves excessivos (referência: fold; heurística: shove) | **1 classe** |
| Recall ponderado dos shoves da referência | **78,93%** |
| Precisão ponderada dos shoves sugeridos pela heurística | **99,91%** |

A diferença entre recall de 78,93% e precisão de 99,91% indica **viés conservador** neste conjunto de spots: o motor prefere fold em várias mãos que a referência empurra como shove, especialmente 5BB. Não extrapolar os percentuais para ICM, ante, Spin ou cash.

As métricas acima são uma **taxa condicional de concordância de ações** com um modelo público aproximado, **não** taxa de acerto GTO, lucro esperado, nem métrica geral de acerto em poker. A referência usa simulações Monte Carlo com 6.000 amostras por pareamento, fictitious play de 220 iterações, sem ICM ou ante. O nosso motor de 10/12 BB pode recomendar RAISE, que é legítimo em uma árvore mais completa, mas **não é comparável** com um jogo que só permite shove/fold.

## Diagnóstico por posição

| Spot | Concordância (apenas comparáveis) | Divergências | Mistas | Fora da árvore |
| --- | ---: | ---: | ---: | ---: |
| UTG 5 BB | 85,06% | 23 | 15 | 0 |
| CO 5 BB | 92,95% | 11 | 13 | 0 |
| BTN 5 BB | 91,03% | 14 | 13 | 0 |
| SB 5 BB | 83,54% | 26 | 11 | 0 |
| UTG 8 BB | 92,72% | 11 | 18 | 0 |
| CO 8 BB | 97,99% | 3 | 20 | 0 |
| BTN 8 BB | 96,67% | 5 | 19 | 0 |
| SB 8 BB | 87,97% | 19 | 11 | 0 |
| UTG 10 BB | 95,83% | 6 | 12 | 13 |
| CO 10 BB | 99,27% | 1 | 8 | 24 |
| BTN 10 BB | 96,85% | 4 | 5 | 37 |
| SB 10 BB | 89,24% | 17 | 9 | 2 |
| UTG 12 BB | 97,93% | 3 | 11 | 13 |
| CO 12 BB | 100,00% | 0 | 8 | 24 |
| BTN 12 BB | 98,44% | 2 | 4 | 37 |
| SB 12 BB | 93,29% | 10 | 18 | 2 |

### Casos de revisão prioritária

Exemplos dos erros de **FOLD da heurística** contra **ALL-IN com frequência de 100% na referência** no cenário 6-max, first-in, 5 BB, sem ante: BTN K5s/K4s/K3s/K2s; BTN A6o/A5o/A4o/A3o/A2o; BTN K8o/K7o/K6o; BTN Q6s e Q9o. Divergências de UTG e SB merecem revisão em seguida.

**Não corrigir os ranges apenas para maximizar percentual**: é necessário analisar legalidade do sizing, jogadores ativos, ante, estrutura ICM e diferença de EV da estratégia. A fonte é uma referência útil, não uma autoridade definitiva para todas as situações.

## Reproduzir

Ver [procedimento e premissas](./pushfold-audit.md) e os artefatos JSON/summary da execução na CI (retenção: 30 dias). O código de auditoria não altera as recomendações em produção.

## Etapa 6 — Comparação in-sample após adicionar lookup opt-in

Na CI do PR #6, o novo relatório possui duas saídas distintas: `baseline` (heurística original) e `optInSameSource` (consulta derivada do mesmo dataset RangeMyHand em 5/8BB). Não houve substituição automática dos ranges do motor padrão.

| Medida | Baseline | Opt-in derivado da mesma fonte |
| --- | ---: | ---: |
| Classes do benchmark | 2.704 | 2.704 |
| Casos comparáveis (puros, ações shove/fold) | 2.357 | 2.357 |
| Concordâncias de ação | 2.202 (93,42%) | 2.314 (98,18%) |
| Divergências | 155 | 43 |
| Concordância ponderada por combinações | 93,40% | 98,23% |
| Recall ponderado dos shoves puros | 78,93% | 94,40% |
| Spots comparáveis de 5/8 BB | 1.120/1.232 (90,91%) | 1.232/1.232 (100%) |

**Interpretação:** a melhora de 5/8BB para 100% é **tautológica e in-sample**, pois o lookup foi construído a partir das classificações da mesma fonte. Não constitui verificação independente, diferença de EV ou promessa de lucro. A fonte tem modelo de shove/fold chipEV com stacks iguais antes dos blinds. Não extrapolar para ICM, antes, 9-max ou Spin. A consulta é opcional, exige confirmação das premissas e mantém estratégias mistas como ESTUDO, sem forçar ação.

No relatório, casos mistos exibidos como `ESTUDO` pelo lookup entram em `outOfTree`; o total de casos puros comparáveis permanece idêntico em ambos os cálculos. As 43 divergências remanescentes dizem respeito a spots com 10/12BB, onde o lookup de 5–8BB não foi aplicado.
