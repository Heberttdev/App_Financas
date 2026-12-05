# Gerenciador de Dívidas

App web em `web/` (HTML + JS puro, Firebase Auth + Realtime Database), publicado no Firebase Hosting e aberto pelo app Android (`app/`, WebView).

## Testes (obrigatório após mudar `web/`)

Depois de qualquer mudança em `web/`, rode `npm test` e só diga que a tarefa está pronta se tudo passar. Se algo falhar, conserte ou mostre ao usuário a falha exata.

- `npm run test:unit`: regras puras em `web/js/regras.js`, com `node --test` (segundos).
- `npm run test:e2e`: sobe o Firebase Emulator (Auth, Database com `web/database.rules.json`, Hosting em 127.0.0.1:5000) e roda o Playwright em `tests/e2e/`, simulando um celular Android.
- `npm test`: os dois.

Regras ao escrever testes e código:

- Lógica nova sem DOM (cálculos de datas, valores, meses) vai para `web/js/regras.js` e ganha teste em `tests/unit/`.
- Fluxo novo na tela ganha teste em `tests/e2e/`. Use os utilitários de `tests/e2e/ajuda.js` (usuário de teste, dados semeados, leitura do banco).
- O app usa o emulador só quando `location.hostname` é `localhost`/`127.0.0.1` (`web/js/app.js`, logo após `initializeApp`). Não mude essa condição.
- Os testes E2E bloqueiam chamadas ao Firebase de produção e falham se o app tentar fazê-las. Nunca rode testes contra dados reais.
- Ao mudar arquivos servidos pelo app, suba `CACHE_NAME` em `web/sw.js`.

Primeira vez numa máquina nova: `npm install` e `npx playwright install chromium`. Precisa de Firebase CLI e Java (emuladores).
