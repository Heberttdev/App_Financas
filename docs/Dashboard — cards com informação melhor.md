# Dashboard — cards com informação melhor

Dec 6, 2026 · @Gatinhos da T.I

Os quatro cards mostram números certos, mas o mais útil ("falta R$ 89,97 este mês") está em letra de 11 px no último card, e o maior destaque vai para o Total, que é só a soma dos outros dois. A proposta troca o Total por "próximo mês" e faz cada card responder uma pergunta.

## O que os cards mostram hoje

Conferi o Dashboard em 06/12/2026, em tela de celular (386 px), com 35 dívidas cadastradas, 9 ainda com parcelas a pagar.

| Card | Valor grande | Linha de apoio | De onde vem |
| --- | --- | --- | --- |
| Total | R$ 11.546,46 | — | Soma de todas as parcelas, pagas e pendentes, desde junho |
| Pendente | R$ 1.034,41 (em vermelho) | — | Dezembro R$ 89,97 + janeiro a abril de 2027 R$ 944,44 |
| Pago | R$ 10.512,05 (em verde) | — | Tudo o que já foi marcado como pago |
| Este mês | R$ 1.893,33 | falta R$ 89,97 (11 px) | 19 parcelas de dezembro, 17 já pagas |

O que isso causa:

- **O maior número é o menos útil.** Total = Pendente + Pago (1.034,41 + 10.512,05 = 11.546,46). Ocupa o primeiro lugar da tela sem dizer nada novo.
- **O número que pede ação está escondido.** Em dezembro faltam R$ 89,97 em 2 contas (Cartão de Keno R$ 59,97 em 08/12 e Internet R$ 30,00 em 10/12). Esse valor aparece em 11 px, embaixo de R$ 1.893,33, que são majoritariamente contas já pagas.
- **Vermelho sem atraso.** "Pendente" usa `color: var(--danger)` fixo. Hoje nenhuma parcela está atrasada; o vermelho sinaliza um problema que não existe.
- **Nenhum card olha para a frente.** Janeiro tem R$ 571,47 em 8 parcelas, o maior valor dos próximos meses, e não aparece em lugar nenhum do Dashboard. A última parcela vence em 10/04/2027 e também não aparece.
- **O mesmo número em dois lugares.** "falta R$ 1.034,41" se repete logo abaixo, na barra "91% do valor pago" de Próximos vencimentos.
- **Os cards não levam a lugar nenhum.** São `div` sem ação (`cursor: default`); tocar em "Este mês" não abre as contas do mês.

Dois problemas fora dos cards, vistos no caminho:

- **O botão "+" voltou a cobrir a Próxima conta.** Ele fica por cima do valor "R$ 59,97" numa área de 37 × 21 px (achado 08 da auditoria de outubro).
- **Resumo por ano.** "93 parcela(s) · 2 pendente(s)" usa o plural com parênteses e, no celular, o "+" corta o fim da linha.

## A pergunta de cada card

Quem abre o Dashboard quer saber, nesta ordem: quanto ainda pago este mês, o que vem no mês seguinte, quanto falta no total e quando acaba, e quanto já paguei.

| Hoje | Decisão | Pergunta que passa a responder |
| --- | --- | --- |
| Este mês (último) | Sobe para o primeiro lugar e inverte o destaque | Quanto ainda pago este mês? |
| Total | Sai; vira a linha de apoio de "Já pago" | — |
| — | Entra | Quanto vem no mês que vem? |
| Pendente | Muda de nome e de cor; ganha a data final | Quanto falta no total e quando acaba? |
| Pago | Ganha porcentagem e o total como referência | Quanto já paguei? |

Três regras valem para os quatro:

1. **O número grande é o que pede atenção.** No card do mês, o grande é o que falta (R$ 89,97), não o total do mês.
2. **Cor só com significado.** Vermelho apenas quando houver parcela atrasada; o resto fica neutro, e verde só no "Já pago".
3. **Todo card leva a algum lugar.** Este mês e Mês que vem abrem Relatórios no mês certo; Falta no total abre Dívidas; Já pago abre Relatórios em "Tudo".

## Proposta card a card

O primeiro card ocupa a largura toda; os outros três ficam em linha embaixo, menores. Valores de hoje, 06/12/2026.

1. **Dezembro (largo, em destaque).** Título "Falta pagar em dezembro", número grande R$ 89,97, linha "2 contas · próxima em 08/12" e uma barra com "R$ 1.803,36 de R$ 1.893,33 já pagos" (95%). Quando o mês estiver quitado, vira "Dezembro quitado" com um check. Se houver atraso, o título muda para "Atrasado" com o valor em vermelho.
2. **Janeiro.** "R$ 571,47" e "8 parcelas". É o maior valor dos próximos meses e hoje não aparece no Dashboard.
3. **Falta no total.** "R$ 1.034,41" em cor neutra e "até 10/04/2027". Substitui o "Pendente" vermelho.
4. **Já pago.** "R$ 10.512,05" em verde e "91% de R$ 11.546,46". O total continua visível, mas como referência.

&#91;embedded content: Dashboard no celular · cards hoje × proposta\]

As barras usam os valores reais de hoje: 95% de dezembro pago e 91% do total.

Com isso, a barra "91% do valor pago · falta R$ 1.034,41" de Próximos vencimentos sai: ela repete os cards 3 e 4.

## Texto dos cards

| Hoje | Proposta |
| --- | --- |
| Este mês · R$ 1.893,33 · falta R$ 89,97 | Falta pagar em dezembro · R$ 89,97 · 2 contas · próxima em 08/12 |
| (não existe) | Janeiro · R$ 571,47 · 8 parcelas |
| Pendente · R$ 1.034,41 | Falta no total · R$ 1.034,41 · até 10/04/2027 |
| Pago · R$ 10.512,05 | Já pago · R$ 10.512,05 · 91% de R$ 11.546,46 |
| Total · R$ 11.546,46 | (sai; vira a referência de "Já pago") |
| 91% do valor pago · falta R$ 1.034,41 | (sai; está nos cards) |
| 93 parcela(s) · 2 pendente(s) | 93 parcelas · 2 a pagar |

Para o plural, uma função simples resolve todos os "(s)" do app: `plural(n, 'parcela', 'parcelas')`, devolvendo "1 parcela" ou "2 parcelas".

## Onde mexer no código

Linhas de `js/app.js` (2.719 linhas) na versão de 06/12/2026. Todos os cards são montados em `atualizarDashboard`, num único `innerHTML` de `#resumoCards`.

1. **Dados do mês e do próximo.** A linha 1961 já chama `window.Regras.resumoDoMes(dividas, mesAtualLocal())`. Chamar de novo com o mês seguinte para o card de janeiro, e usar a contagem de pendentes e o vencimento mais próximo para "2 contas · próxima em 08/12".
2. **Reordenar e reescrever os cards (1964–2000).** Card do mês primeiro, com o que falta como valor grande e a barra de pago; tirar o card Total (1964–1970); "Pendente" (1972–1980) vira "Falta no total" sem o `style="color:var(--danger)"`, com a data da última parcela pendente; "Pago" (1982) ganha a linha "91% de R$ 11.546,46".
3. **Vermelho só com atraso.** Contar parcelas pendentes com vencimento antes de hoje; se houver, o card do mês mostra "Atrasado" com o valor em `var(--danger)`.
4. **Cards clicáveis.** Trocar `div` por `button` (ou `role="button"` com `tabindex="0"`) e chamar `navegar('relatorios')` com o mês certo, ou `navegar('dividas')`.
5. **Tirar a barra repetida.** Linha 1936 (`do valor pago`) em Próximos vencimentos.
6. **Plural.** Linhas 1739 e 1858 usam "parcela(s)", "pendente(s)" e "vencida(s)".
7. **Espaço para o "+".** O conteúdo do Dashboard precisa de espaço embaixo igual à altura do botão flutuante, para ele não cobrir o valor da Próxima conta nem o Resumo por ano.
