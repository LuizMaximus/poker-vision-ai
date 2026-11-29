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
