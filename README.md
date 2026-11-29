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
- LOW, MEDIUM e DEEP correspondem a **12, 40 e 100 BB representativos** no motor. A faixa visual não equivale a um stack exato.
- A posição do agressor, o valor da aposta, os antes, o rake e o ICM não são informados. Logo, as recomendações de defesa e sizing são condicionais, não definitivas.
- No pós-flop, a aplicação **não recebe o valor da aposta adversária nem o tamanho do pote**. Para não fabricar pot odds, a API restringe as saídas a BET/CHECK em estudo da textura e da mão, sem sugerir CALL contra apostas desconhecidas.
- As combinações de cinco cartas são ordenadas por um avaliador de showdown, incluindo straight flush, quads, full house, flush, sequência e empates com board compartilhado.

### Regressões

Execute `npm ci && npm run lint && npm test && npm run build`. A suíte cobre AA enfrentando raise/3-bet, mãos fracas, stacks e formatos, 47.736 cenários de pré-flop e o desempate das combinações de showdown. Esses testes verificam consistência de software e erros óbvios, mas **não demonstram EV ótimo/GTO nem lucro esperado**. A validação estratégica requer comparação com bases de solver e contexto completo (posição do raiser, valor de aposta, ICM e antes).
