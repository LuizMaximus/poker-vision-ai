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
- Ainda faltam **antes, rake, ICM, payouts, stacks da mesa e range do vilão**. Posição do agressor e sizing influenciam filtros heurísticos, mas não reproduzem um solver. Não confiar nas ações para obter lucro nem utilizar onde a sala proíbe assistência em tempo real.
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
