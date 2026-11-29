<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/793ba251-4d91-43de-9fe6-7e09d150bfc3

## Run Locally

**Requisito:** Node.js 22 ou superior.


1. Rode `npm ci`.
2. Copie `.env.example` para `.env.local` e preencha as integrações que deseja testar.
3. Rode `npm run dev` e abra `http://localhost:10000`.
4. Rode `npm run lint`, `npm test` e `npm run build` para validar.

Em produção, rode `npm run build` e inicie com `NODE_ENV=production` e `npm start`.

- **Firebase.** Habilite e-mail/senha e Google, e autorize os domínios do app no Firebase Authentication. Configure credenciais de servidor via Application Default Credentials. O cliente precisa ler somente o próprio perfil em `users/{email}`. Restrinja gravações de benefícios PRO e acesso a `processedPayments`, `trialAccounts` e `trialMailboxes` ao servidor. Verifique o modelo de e-mail de confirmação e a entrega antes de publicar.
- **Mercado Pago.** Revogue a credencial antiga e configure `MERCADO_PAGO_ACCESS_TOKEN` com uma nova credencial. Informe o endereço público em `PUBLIC_APP_URL` e valide o fluxo de checkout e a entrega do webhook `/api/webhook` em ambiente de teste. Configure `MERCADO_PAGO_SANDBOX=false` e a credencial de produção para pagamentos reais.
- **Teste PRO.** O primeiro acesso com e-mail confirmado ativa 72 horas de PRO. O servidor registra o uso por conta Firebase e por caixa de e-mail, tratando aliases do Gmail como uma caixa. A conta volta ao pré-flop gratuito ao fim do prazo. Ativar um plano pago exige checkout separado.

## Limitações e validação do motor de estratégia

- O sistema utiliza **heurísticas de estudo (chip-EV aproximado)**, não um solver GTO/Nash. Não apresentar as ações como soluções exatas.
- Stack efetivo pode ser informado **explicitamente em BB (1–300)**. Os presets LOW/MEDIUM/DEEP usam **12/40/100 BB**, respectivamente. A menor pilha envolvida na mão deve ser informada.
- Raise pré-flop: o usuário pode informar a posição do agressor e o **valor total da aposta**, não apenas quanto falta pagar. Sem esses dados, os ranges permanecem estimativas conservadoras.
- No pós-flop, o pote atual e o valor a pagar podem ser informados: a matemática calcula **equidade mínima = valor a pagar / (pote atual + valor a pagar)**. O pote atual já inclui a aposta adversária, mas não o call. A ferramenta deliberadamente **não** transforma essa porcentagem em CALL/FOLD sem calcular a equidade contra o range.
- O ante total e uma calculadora **independente** de ICM agora estão disponíveis. Ainda faltam **rake, ICM aplicado aos ranges, field com mais de 9 jogadores, payouts por bounties e range do vilão**. Posição do agressor e sizing influenciam filtros heurísticos, mas não reproduzem um solver. Não confiar nas ações para obter lucro nem utilizar onde a sala proíbe assistência em tempo real.
- No pós-flop, quando o usuário informar quanto precisa pagar, a resposta será apenas **ESTUDO** e mostrará o preço matemático do call. Quando não houver aposta a pagar, a saída continua heurística (BET/CHECK), sem range adversário.
- As combinações de cinco cartas são ordenadas por um avaliador de showdown, incluindo straight flush, quads, full house, flush, sequência e empates com board compartilhado.

### Regressões

Execute `npm ci && npm run lint && npm test && npm run build`. A suíte cobre AA enfrentando raise/3-bet, mãos fracas, stacks e formatos, 47.736 cenários de pré-flop e o desempate das combinações de showdown. Esses testes verificam consistência de software e erros óbvios, mas **não demonstram EV ótimo/GTO nem lucro esperado**. A validação estratégica requer comparação com bases de solver e contexto completo (posição do raiser, valor de aposta, ICM e antes).

### Etapa 2 — Critérios de aceite e exemplos

- MTT, BTN, AJo, **12 BB**: fase de short stack com ação de shove aproximada; com **19 BB**: abertura menor (não generalizar LOW).
- MTT, BTN, AA, raise prévio **2,5 BB**: 3-bet aproximada **7,5 BB total**; oponente já all-in (valor >= stack efetivo): não é permitido re-aumentar.
- Preflop frente a raise de UTG recebe filtro de defesa mais conservador do que frente a CO. Não equivale a range de solver.
- Pós-flop com pote atual de **9 BB** (aposta rival já incluída) e call de **3 BB**: equidade mínima de **25%**. Sem estimativa do range rival, **não recomendar CALL/FOLD**.
- Rodar `npm ci && npm run lint && npm test && npm run build`. A CI executa essas etapas em PRs e `main`.

Referências conceituais: [PokerStars — Pot Odds](https://www.pokerstars.com/poker/learn/lesson/pot-odds/), [PokerStars — Stacks efetivos](https://www.pokerstars.com/poker/learn/strategies/how-to-play-against-short-stacks-in-poker-tournaments/).

## Etapa 3 — Auditoria de push/fold e benchmark externo

**Não há ranges de solver comerciais incluídos no repositório.** A aplicação ainda produz heurísticas e não pode ser anunciada como GTO validado. Regras como `canShoveSmallBlindShort` são aproximações pedagógicas, não uma cópia de frequências de Nash.

### Correções de segurança estratégica

- Com stack de **1 a 8 BB** no pré-flop first-in, o motor não indica abertura fixa superior ou quase equivalente à pilha; utiliza shove para mãos selecionadas ou fold.
- **Small blind first-in com até 12 BB** considera uma família de shove distinta daquela usada em UTG, sem aplicar um range idêntico em todas as posições. Essa decisão permanece aproximada.
- Em pote com limper, **até 8 BB**, mãos fortes deixam de receber um iso-raise fixo que possa exceder o stack.
- Quando uma aposta anterior tem valor definido, respostas de **CALL pré-flop** mostram o total a igualar e avisam que é preciso descontar os blinds/fichas já investidos, em vez de afirmar que o tamanho não foi informado.

### Como comparar com solver autorizado

1. Exporte legalmente uma solução do seu solver. **Não copie ranges sujeitos a licença incompatível com o uso no produto.**
2. Preencha uma cópia local do arquivo `docs/solver-benchmark.template.json`. Depois de verificar seus direitos, altere `rights` para `user-owned` ou `licensed-for-benchmark`.
3. Para cada `spot`, informe `id`, `input` (os campos de `PreflopDecisionInput`, incluindo `stackBB`) e as `frequencies` das ações, de 0 a 1, somando exatamente 1. Exemplo de formato **sintético, não extraído de solver**:

```json
{
  "id": "exemplo-apenas-de-schema",
  "input": {
    "heroHand": ["As", "Jd"],
    "position": "BTN",
    "stackDepth": "low",
    "stackBB": 10,
    "actionToHero": "unopened",
    "gameMode": "MTT"
  },
  "frequencies": { "FOLD": 0.2, "ALL-IN": 0.8 }
}
```

4. Execute `npm run benchmark:solver -- caminho/arquivo-autorizado.json`. O relatório lista quantidade de spots comparados, divergências, estratégias mistas e casos ignorados por contexto incompatível.

O comparador **não aceita** como equivalentes bases 8-max contra o motor 6-max, com antes contra sem antes, com rake contra sem rake, nem soluções ICM contra chipEV. Ele também ignora casos enfrentando raise/3-bet sem posição e sizing do agressor. Mesmo que a taxa de concordância seja alta, ela indica semelhança de ações, **não** diferenças de EV nem lucratividade.

### Fontes de referência e licenciamento

- [PokerStars Learn — Facing 3-Bets](https://www.pokerstars.com/poker/learn/lesson/facing-3-bets/): fundamentos de defesa conforme posição, stack e sizing.
- [GTO Mentor — Heads-Up Push/Fold](https://www.gtomentor.com/insights/turbo-tournament-strategy-push-fold-guide): exemplos de equilíbrio heads-up por stack; não representam automaticamente MTT full-ring ou Spin 3-handed.
- [GTO Wizard — ICM Preflop Ranges](https://blog.gtowizard.com/how-to-review-icm-preflop-ranges/): critérios para distinguir chipEV de ICM.
- [ART/GTO — MTT Ranges](https://artgto.com/mtt-ranges/): demonstração de gráficos com premissas diferentes; **proíbe uso em produtos comerciais sem autorização escrita**, portanto não integrar essas tabelas ao código.

**Próxima dependência:** para validação GTO efetiva, precisamos de exportações autorizadas com exatamente as mesmas premissas e, depois, implementar modelo de antes, rake e ICM antes de comparar contextos em que essas variáveis sejam relevantes.

## Etapa 4 — Ante total e ICM (estudo separado)

### Antes de torneio

- O campo **Ante total na mesa (BB)** representa a contribuição de antes acumulada no pote antes da mão: **não** é valor por jogador. Ex.: Big Blind Ante (BBA) = 1 BB em um nível com SB de 0,5 BB e BB de 1 BB significa **pote inicial = 2,5 BB**.
- Faixa permitida: 0 a 10 BB de ante total por mão, apenas em MTT/SNG/Spin; o campo é ocultado em Cash e o backend recusa um ante de torneio em Cash.
- Para um roubo puro first-in contra blinds (sem calls e sem nenhuma equity quando pago), `pureStealRequiredFoldsPercent` calcula o mínimo matemático de folds do oponente. Ex.: BTN open 2,2 BB sem ante exige 59,46% folds; com BBA 1 BB exige 46,81%. **Esta conta não é um range de solver nem uma recomendação de steal**.
- O cálculo do roubo pressupõe que o ante total seja pago pelo BB (ou esteja inteiramente em dead money de outros jogadores). No formato de **ante individual**, o herói pode já ter contribuído parte do ante e esse limiar de folds não deve ser interpretado como EV exato sem especificar as contribuições individuais.
- O valor do ante é acrescentado à justificativa pré-flop e ao pote inicial; no modo heurístico, **não altera automaticamente os ranges de push/fold/call**. Há um recorte de estudo licenciado separado para Big Blind Ante de exatamente 1 BB, com confirmação explícita. Ajustá-los de forma confiável exige simulações compatíveis.

### Calculadora independente de ICM

- A aplicação exibe uma seção recolhível de **Estudo ICM** apenas em MTT/SNG e Spin & Go.
- Informe os stacks de **todos os jogadores restantes**, 2–9 no total, em BB, e a premiação ordenada (1º, 2º, ...). Para posições não pagas, a calculadora preenche zero automaticamente. Se o torneio ainda tem **mais de 9 jogadores ativos**, não insira apenas uma mesa parcial e não confunda com ICM do field completo.
- O algoritmo usa o modelo probabilístico **Malmuth–Harville / Independent Chip Model**. Ele calcula probabilidades por posição e equidade esperada de premiação. As equidades somadas devem conservar o total dos pagamentos.
- Uma simulação opcional de **all-in heads-up** transfere a menor pilha entre herói e um adversário, calcula a equidade de premiação nos cenários de vitória/derrota e apresenta `(ICM antes - ICM se perder) / (ICM se ganhar - ICM se perder)`.
- No exemplo **100/100/100 fichas**, premiação **50/30/20**, a equidade inicial de cada jogador é 33,33 unidades; o limiar de vitória de um all-in hipotético entre dois jogadores é aproximadamente **57,14%**.
- **A calculadora ICM não altera as decisões pré-flop**, não estima equidade de mãos ou ranges, não contempla dead money, future-game simulation, side pots, rake, bounties ou fold equity no cenário all-in. Portanto, o limiar de all-in **não é um push/call/fold recomendado**.
- O mesmo ante **não deve ser somado novamente ao pote pós-flop** se já estiver contabilizado no valor informado.

### Testes e bibliografia

Execute `npm ci && npm run lint && npm test && npm run build`. O pacote inclui testes de conservação de ICM, 2–9 jogadores, payout zerado para não-premiados, simulação contra adversário único, rejeição de dados inválidos e matemática do ante.

- [David Harville e modelo ICM, explicação matemática](https://shadepoker.com/en/articles/icm-from-first-principles).
- [Artigo acadêmico: Gambler's Ruin and the ICM](https://projecteuclid.org/journals/statistical-science/volume-37/issue-3/Gamblers-Ruin-and-the-ICM/10.1214/21-STS826).
- [Big Blind Ante, BARGE Rulebook](https://www.barge.org/rulebook/big-blind-ante.html).


## Etapa 6 — Formato da mesa explícito e ranges licenciados first-in

- Interface e API aceitam **mesa com 3, 6 ou 9 jogadores**, com posições próprias. O Spin & Go utiliza 3-handed. A seleção inicial de MTT/Cash é 6-max e pode ser alterada.
- Posições 9-max: UTG, UTG+1 (UTG1), UTG+2 (UTG2), MP, HJ, CO, BTN, SB, BB. Como o motor original era 6-max, **UTG1/UTG2 usam uma proxy UTG e HJ uma proxy MP** nas heurísticas: as heurísticas gerais não foram validadas por solver 9-max. A resposta informa a aproximação. No estudo licenciado 9-max, UTG2 corresponde ao assento MP da fonte (seis jogadores por agir); o MP local tem cinco e não possui range específico.
- Fonte de referência adaptada: **RangeMyHand Nash push/fold ranges (www.rangemyhand.com), versão 0.3.0**, licença **[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)**, [fonte e metodologia](https://github.com/hasuwini77/push-fold-ranges). Commit da fonte: c913a168742ee39743b4a9c1c0ec645480b533d7. Alteração aplicada ao conteúdo: cada frequência é convertida em P (≥95% shove), F (≤5% shove) ou M (entre esses limiares). Essa compressão perde as frequências exatas e **não configura certificação GTO**.
- A fonte integrada é somente de **MTT 6-max chipEV, 5/6/7/8 BB inteiros, ante zero, posição UTG/CO/BTN/SB, first-in**, com **todos os 6 jogadores tendo stacks iniciais iguais antes dos blinds**. Não usar a tabela se alguém tiver stack diferente, se houve limp/raise/3-bet, ou se for Spin, 9-max, pós-flop, mesa com ante, bubble/ICM ou cash. As posições MP/BB não estão disponíveis para first-in na tabela licenciada.
- **Consulta opt-in:** a interface pede confirmação explícita dessas premissas; sem confirmação, o motor mantém a heurística anterior. No modo licenciado a resposta de estratégia mista é apenas **ESTUDO**, sem um shove/fold categórico. Quando se tenta usar o modo licenciado fora do escopo, a API recusa em vez de extrapolar.
- No benchmark a comparação de **baseline vs consulta licenciada** é **in-sample** (mesma fonte usada para criar o lookup e avaliá-lo). Melhora na concordância desse recorte é esperada, **não equivale a desempenho real, EV superior ou generalização para outros spots**.
- O uso do material CC BY exige preservar atribuição, licença e indicação de modificações. Não confundir esse dataset público com tabelas proprietárias de outros serviços.

### Testes

Execute \`npm ci && npm run lint && npm test && npm run build\`.
Há testes adicionais para mesas 3/6/9, mapeamento de posições 9-max, bloqueio da fonte fora do escopo, mãos suited/offsuit, shove/fold/mix da amostra licenciada e regressões das regras anteriores. O workflow \`Auditoria de ranges push-fold\` gera um relatório que diferencia baseline e aderência in-sample.

## Etapa 7 — 9-max real e Big Blind Ante 1 BB, com fontes separadas

**Mudança importante de nomenclatura:** o arquivo RangeMyHand 9-max usa o assento **MP com seis jogadores por agir**. Na interface do nosso 9-max, este assento equivale a **UTG+2 (UTG2)**. O MP local tem cinco jogadores por agir; portanto **não** recebe o range MP da fonte. UTG+1, MP local, HJ e BB não são cobertos por esse conjunto de abertura first-in. O sistema usa o número de jogadores por agir como critério de compatibilidade.

**Fontes e licenças:** RangeMyHand Nash push/fold ranges (www.rangemyhand.com), licença [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), incluindo utilização comercial com atribuição e indicação de adaptação.

- **Sem ante:** [dataset v0.3.0](https://github.com/hasuwini77/push-fold-ranges), commit fixado `c913a168742ee39743b4a9c1c0ec645480b533d7`. 1,5 BB de dinheiro morto (blinds), stacks antes de postar blinds.
- **BBA 1 BB:** [dataset v0.2.0](https://www.rangemyhand.com/data/push-fold-ranges-bb-ante.json), em que o big blind paga **sozinho 1 BB de ante**, formando 2,5 BB de dinheiro morto. Stacks iguais **antes de postar blinds e ante**. **Não usar para antes individuais**, mesmo quando o total no pote é 1 BB.
- Adaptação nas duas fontes: frequências de shove de pelo menos 95% tornam-se classificação *shove*; até 5%, classificação *fold*; as demais são **mistas**. As frequências exatas não foram copiadas e uma classificação mista não gera recomendação categórica.

**Escopo opt-in:** MTT chip-EV, mesas exatamente 6-max ou 9-max, *todos os stacks iniciais iguais*, 5–8 BB inteiros, first-in (todos os jogadores anteriores desistiram), sem ação prévia e posições publicadas na fonte. A UI pede confirmação; a API recusa contextos incompatíveis. **Não há aplicação automática de ranges licenciados ao motor heurístico padrão.**

**Impedimentos:** ICM, PKO, bounty, stacks desiguais, 3-handed, >8 BB, ante individual, 9-max com cinco jogadores por agir na posição MP local, raise/3-bet/limp e pós-flop permanecem fora dessa consulta. Dados usados são aproximações por fictitious play e não demonstram lucratividade, EV exato ou validação solver independente.

**Auditoria de integridade:** o workflow baixa os dois arquivos originais e verifica **12.168 decisões categóricas** (36 spots × 169 classes × duas fontes) contra os snapshots embarcados, com SHA-256 dos arquivos originais e falha automática diante de diferenças. O benchmark baseline 6-max sem ante continua independente. Execute localmente com `npm run audit:licensed-snapshots -- noante.json bba.json`.

**Transição:** o antigo campo de ante numérico não permite inferir BB Ante a partir de um valor 1. Entradas legadas com ante positivo são tratadas como "Outro ante" e não acessam o range BBA.

## Etapa 8 — Diagnóstico de deploy no Render

A aprovação de `npm run build` no GitHub **não confirma** que o Render publicou o código. Para resolver:

- `GET /api/health` responde sem consultar Firebase/Mercado Pago: `service`, `status`, `revision` e identificadores públicos de features. `revision` é o SHA provido pelo Render por `RENDER_GIT_COMMIT` (nulo fora do Render). Nenhum segredo ou dado de usuários é exposto.
- O workflow `.github/workflows/render-smoke.yml` executa ao integrar código na `main`, aguardando por até 4 minutos o mesmo SHA publicado pelo Render. Ele testa HTML inicial, uma consulta preflop 6-max sem ante, outra 9-max com Big Blind Ante, dois bloqueios de uso incorreto, autenticação obrigatória de pós-flop e rejeição de Spin 9-max.
- Se o workflow falhar, consulte a mensagem e os logs em **GitHub Actions → Verificar versão pública Render e API**. Uma falha no endpoint de saúde pode indicar versão antiga, erro de domínio, serviço desativado ou deploy incompleto; **não equivale automaticamente a bug do motor**.
- Render Free pode ficar suspenso após período sem tráfego; a ferramenta usa timeouts e aguarda recuperação. A política do Render pode alterar essas condições.
- No painel do Render, confira **Deploys**, serviço publicado **Live**, vínculo com GitHub `LuizMaximus/poker-vision-ai`, branch `main`, auto-deploy habilitado, comandos `npm ci && npm run build` e `npm start`, `NODE_ENV=production`, porta `PORT` e variáveis Firebase/Mercado Pago sem compartilhá-las publicamente.
- O smoke **não** realiza pagamentos nem grava dados na conta. Um resultado verde não substitui testes manuais de Firebase, fluxo de compra, webhook e uso em Android. Se `RENDER_GIT_COMMIT` estiver ausente ou não corresponder à `main`, a versão é considerada não verificada.

É possível executar a auditoria localmente com `TARGET_URL=https://poker-vision-ai.onrender.com EXPECTED_SHA=<SHA-40> npx tsx scripts/smokeDeployedApp.ts` no Node.js 22, após `npm ci`. Os testes públicos devem ser executados **fora das sessões reais de poker**.

## Etapa 9 — Estudo push/fold estendido a 9–12 BB

O modo de referência licenciado aceita agora **5–12 BB inteiros** para torneios MTT de **6 ou 9 jogadores**, sem ante ou com BBA exatamente 1 BB, apenas nas posições fornecidas pela RangeMyHand e com **stacks iniciais iguais antes dos blinds e ante**. Mantém as fontes CC BY 4.0 e a correspondência 9-max UTG2 = MP da fonte (seis jogadores restantes por agir).

- **Em 5–8 BB**, a referência continua indicando shove/fold quando a probabilidade da ação correspondente supera 95%; uma frequência mista retorna ESTUDO. São indicações condicionais ao modelo simplificado, não estratégias ICM validadas.
- **Em 9–12 BB**, **todas** as respostas do modo licenciado são `ESTUDO`, mesmo quando a fonte classifica a mão como shove ou fold puro. O texto informa a classificação da árvore *push/fold*, que **não compara min-raise, limp ou linhas pós-flop**. Uma classificação de shove não deve ser interpretada como ordem de all-in na partida.
- Os ranges não entram automaticamente no motor padrão: exigem confirmação explícita e nenhum ante individual ou stack desigual pode acionar essa consulta.
- A auditoria da CI baixa os dois datasets originais e compara **24.336 classificações**: 2 fontes × (4 spots 6-max + 5 spots 9-max) × 8 stacks (5–12 BB) × 169 classes. O relatório é verificado contra checksums SHA-256 e resulta em falha se qualquer classificação diferir.
- O smoke test de produção inclui novos cenários: 10 BB 6-max sem ante e 12 BB 9-max com BBA **devem retornar ESTUDO**, preservando a barreira entre análise didática e recomendação.
- **Aderência à própria fonte não é validação estratégica independente nem previsão de lucro.** Permanecem fora do escopo ICM, antes individuais, Spin 3-handed, ranges enfrentando raise/3-bet e stacks assimétricos.

Atribuição preservada: **RangeMyHand Nash push/fold ranges (www.rangemyhand.com), CC BY 4.0**, versão 0.3.0 sem ante e versão 0.2.0 com BBA. Adaptação: frequências convertidas em P/F/M usando limites 95%/5%.

## Etapa 10 — Medição consentida do funil comercial (Firebase Analytics / GA4)

**Objetivo:** descobrir se o gargalo está na visita, teste gratuito, registro, primeira análise ou intenção de pagamento. O app web já tinha o `measurementId` público do Firebase configurado; agora os eventos são instrumentados por `firebase/analytics` **exclusivamente após opt-in**. Não há Pixel Meta nem cookies de marketing implementados nesta etapa.

### Privacidade e consentimento

- Antes de escolher **Permitir métricas**, o SDK do Analytics não é importado e o app não envia eventos personalizados. A pessoa pode escolher **Não permitir** e continuar usando o serviço.
- A escolha fica em `localStorage` sob a chave `pva_analytics_consent_v1`; a configuração é reaberta pelo botão **Preferências de métricas** no rodapé da landing e no aplicativo. A recusa desativa a coleta; a revogação desativa novas medições, não apaga eventos históricos já enviados.
- Cada evento permite **somente** parâmetros enumerados pela taxonomia em `src/utils/funnelEvents.ts`: entrada (header/hero/free_app/pricing/study/auth), método (email/google), plano (mensal/semestral/anual) e contexto (preflop/postflop). Não enviamos e-mail, UID, cartas, stack, estratégia, apostas, nome, pagamento, dados de cartão nem query strings como parâmetros personalizados.
- Como GA4 pode utilizar identificadores analíticos e cookies depois da autorização, a política foi atualizada e deve receber revisão jurídica antes de expansão comercial. Sem consentimento, esses visitantes não aparecem nesses eventos: **o funil de GA4 será uma amostra opt-in, não necessariamente representativa do tráfego total**.
- O estado de consentimento GA4 é definido explicitamente com `analytics_storage=granted` somente após permissão. `ad_storage`, `ad_user_data` e `ad_personalization` ficam sempre `denied`, inclusive após aceitar métricas. Ao revogar, `analytics_storage=denied` e a coleta é desabilitada. Não há Pixel Meta nesta etapa.

### Taxonomia e interpretação (eventos customizados)

| Evento | Disparo | Leitura correta |
|---|---|---|
| `pva_landing_view` | Exibição da landing sob consentimento | Exibição consentida da landing, não visitante único |
| `pva_free_open` | Clique para abrir pré-flop gratuito | Intenção de uso sem conta |
| `pva_first_analysis` | Primeira resposta útil da API na sessão da página | Uso do motor observado, não conclusão de aula |
| `pva_signup_intent` | Clique em CTA para cadastrar | Interesse declarado |
| `pva_signup_view` | Formulário de registro exibido | Exposição ao formulário |
| `pva_signup_success` | Firebase criou conta via email ou Google novo | Cadastro criado; pode precisar verificar email |
| `pva_email_verified` | Confirmação de email no app ou Google novo verificado | Confirmação observada; pode faltar cobertura de retornos |
| `pva_trial_access` | Backend retornou `trial` pela primeira vez na sessão da página | **Acesso trial observado**, não necessariamente primeira ativação da conta |
| `pva_upgrade_view` | Modal de upgrade apareceu | Oferta visualizada |
| `pva_checkout_click` | Botão de pagamento clicado com conta autenticada | Tentativa, **não** compra |
| `pva_checkout_redirect` | Backend retornou URL de checkout | Redirecionamento, **não** pagamento confirmado |
| `pva_checkout_error` | Falha do backend na tentativa de checkout | Fricção sem armazenar mensagem de erro |

A **compra paga** só é confirmada pelo webhook do Mercado Pago e registrada no Firestore `processedPayments` / perfil `users`; redirecionamento, tela de sucesso ou clique NÃO contam como compra. Os planos atuais são pagamentos antecipados por período e não garantem renovação automática; portanto não chamar pagamento único de MRR.

### Consultar os dados

1. Confirme no **Firebase Console → Analytics → Dashboard** que o projeto está vinculado a uma propriedade do Google Analytics 4. O código contém um `measurementId`, mas isso por si só **não comprova que os relatórios estão ativos**.
2. No Google Analytics 4 da propriedade correta, use **Relatórios → Engajamento → Eventos** para visualizar `pva_...` depois das primeiras interações autorizadas. **Administração → Eventos principais** pode marcar objetivos de negócio (não marcar um clique como compra).
3. Durante teste de instrumentação, abra **DebugView** do GA4 num navegador de desenvolvimento configurado para depuração e autorize métricas. Faça testes separados: recusar, aceitar, abrir pré-flop, analisar, abrir registro, criar conta nova de teste, verificar email, tentar checkout em sandbox. **Não executar compra real para testar o evento**.
4. Crie uma exploração de funil com os eventos na ordem `pva_landing_view` → `pva_signup_intent` → `pva_signup_success` → `pva_first_analysis` → `pva_checkout_click`. Como o produto permite uso sem cadastro, mantenha **outro funil**: `pva_landing_view` → `pva_free_open` → `pva_first_analysis` → `pva_signup_intent`. A ordem dos eventos pode variar e deve ser interpretada conforme a jornada real.
5. Compare o painel Meta Ads (visualizações da página de destino) ao GA4 com cuidado: Metas, janelas de atribuição, bloqueadores e consentimento geram valores diferentes. O gasto histórico de R$ 28,94 e as 81 visualizações **não serão reconstruídos retroativamente** pelo Analytics.

Os testes automatizados validam a taxonomia e a desativação sem consentimento; a entrega de eventos ao dashboard GA4 precisa ser confirmada manualmente no console vinculado ao projeto.
