# Assistente — versão enxuta

Dec 6, 2026 · @Gatinhos da T.I

O Assistente pode cair de 9,5 para cerca de 4,5 telas de rolagem somando as quatro abas, com três abas em vez de quatro e um card por pergunta. Antes do visual há uma conta errada: em dezembro, R$ 831 de despesas fixas são descontadas duas vezes, e a tela diz "faltam R$ 568,33" quando sobram R$ 262,67.

## O que o Assistente mostra hoje

Conferido em 06/12/2026, em tela de celular (386 px de largura, 578 px de altura visível).

| Aba | Rolagem | Caixas com borda | Tamanhos de fonte | O que pesa |
| --- | --- | --- | --- | --- |
| Visão Geral | 1,9 telas | 17 | 7 (11 a 28 px) | Composição da sobra em 4 cores e 3 linhas; "Até R$ 0,00 por dia"; "Ver as contas" repete os cards do Dashboard |
| Orçamento | 2,5 telas | 14 | 4 | Formulário longo; despesas em vermelho como se fossem dívida; "2156" sem formato de moeda |
| Próximos meses | 3,7 telas | 13 | 6 | 7 meses em lista, gráfico, controle e "Suas dívidas" com 9 cards que repetem a aba Dívidas |
| Chat IA | 1,4 telas | 5 | 3 | Já está enxuto |

No topo, os rótulos "Visão Geral" e "Próximos meses" quebram em duas linhas nas abas, e 9 títulos da Visão Geral estão em caixa alta.

**A conta de dezembro.** Escola, Reforço, Aluguel e Luz foram pagas como parcelas em dezembro e, como essas dívidas acabaram, voltaram a contar como despesas fixas no mesmo mês. `dividaVinculadaDespesa` só procura vínculo em dívidas com parcela pendente.

```
Parcelas de dezembro (pagas):  Escola de Anthony 520,00 · Aluguel 200,00 · Reforço 85,00 · Luz 25,00
Despesas fixas cobradas de novo: Escola 520,00 · Aluguel 200,00 · Reforço 85,00 · Luz 26,00 = 831,00
O app mostra:   2.156,00 − 1.893,33 parcelas − 831,00 despesas = −568,33
Sem a duplicação: 2.156,00 − 1.893,33 parcelas = 262,67
```

De janeiro em diante a conta está certa: as parcelas acabaram e essas despesas passam a ser reais. O erro aparece em três lugares: "Em dezembro faltam R$ 568,33", o próximo passo "Reequilibre o orçamento" e "Dezembro 2026 · sobra −R$ 568,33" em Próximos meses.

## O que fica, o que sai

A regra: cada bloco responde uma pergunta que nenhuma outra tela responde. Quatro abas viram três: **Resumo**, **Orçamento** e **Chat**. Próximos meses se junta ao Resumo.

| Bloco hoje | Aba hoje | Decisão |
| --- | --- | --- |
| Sobra do mês (4 cores, 3 linhas de legenda) | Visão Geral | Fica, mais simples: um número, uma frase e uma barra de 2 cores (gasto e sobra) |
| Suas parcelas terminam em… (4 meses + "+2") | Visão Geral | Junta com o Mês a mês: uma lista de 3 meses com "Ver todos" |
| Mês a mês (7 meses) | Próximos meses | Junta (acima) |
| Próximo passo | Visão Geral | Fica |
| Até R$ X por dia | Visão Geral | Vira uma linha dentro da sobra; some quando for R$ 0,00 |
| Reserva de emergência | Visão Geral | Junta com "Se guardar toda a sobra" e "E se eu guardar mais?" num card só |
| Ver as contas (6 cards) | Visão Geral | Sai; repete o Dashboard |
| Suas dívidas (9 cards) | Próximos meses | Sai; é a aba Dívidas |
| Gráfico "Se guardar toda a sobra" | Próximos meses | Sai; a reserva mostra a data em que fica completa, em texto |
| Renda, Despesas, Metas | Orçamento | Ficam, mais compactos (abaixo) |
| Chat | Chat IA | Fica como está; rótulo da aba vira "Chat" |

Três regras visuais para todas as abas:

1. **Uma caixa por bloco.** Hoje há caixas dentro de caixas (17 na Visão Geral). Os itens dentro de um bloco se separam por linhas finas, não por novas bordas.
2. **Três tamanhos de texto.** Número principal (24 px), texto (14 px) e apoio (12 px). Hoje são 7 tamanhos na Visão Geral.
3. **Títulos em caixa normal e cor só com sentido.** "Próximo passo" em vez de "PRÓXIMO PASSO"; vermelho só para sobra negativa, verde só para meta atingida, despesas em cor neutra.

## A versão enxuta

Valores de dezembro já sem a despesa duplicada. Abas: **Resumo · Orçamento · Chat**, cada rótulo em uma linha.

**Resumo** (cerca de 1,3 tela, contra 1,9 + 3,7 hoje):

1. **Sobra do mês.** "Em dezembro sobram R$ 262,67". Uma linha: "Renda R$ 2.156 − parcelas R$ 1.893 − meta R$ 200 = R$ 62,67 livre". Barra de duas cores: comprometido e livre. Quando o mês fechar negativo, o título vira "Em dezembro faltam" e o número fica vermelho.
2. **Próximos meses.** Três linhas com a sobra de cada mês (dezembro R$ 262,67, janeiro R$ 753,53, fevereiro R$ 1.136,03), a data da última parcela (10/04/2027) e "Ver todos".
3. **Próximo passo.** Um card com ação, como hoje.
4. **Reserva.** "R$ 400 de R$ 300 · meta atingida" e, embaixo, o controle "Guardar por mês" com a resposta em texto (quanto a reserva terá em 6 meses). Substitui o gráfico e o bloco "E se eu guardar mais?".

&#91;embedded content: Assistente no celular · Visão Geral hoje × Resumo proposto\]

As barras usam os valores de dezembro: hoje, parcelas, despesas e meta somam mais que a renda; na proposta, R$ 62,67 ficam livres.

**Orçamento** (cerca de 1,8 tela, contra 2,5):

- Resumo fixo no topo, como hoje.
- Renda e renda extra no mesmo card, valor em reais ("R$ 2.156,00").
- Despesas em cor neutra, uma por linha, com o × menor; "+ Despesa" dentro do card, no fim da lista.
- Metas num card só: meta mensal e reserva desejada lado a lado; reserva atual embaixo.

**Chat:** o conteúdo fica; a rolagem muda (seção abaixo).

## Onde mexer no código

Linhas de `js/assistente.js` (1.356 linhas) na versão de 06/12/2026. A conta vem primeiro: sem ela, o Resumo enxuto mostraria o número errado com mais destaque.

1. **Despesa duplicada no mês em que a dívida termina.** `dividaVinculadaDespesa` (118–136) procura só em `dividasAtivas()` (110). Passar o mês como parâmetro e considerar vinculada a dívida que tem parcela naquele mês, paga ou não. `totalDespesasFixas` (143) e `sobraDoMes` (232) passam o mês adiante.
2. **Juntar Visão Geral e Próximos meses.** `renderSobraMes` (282) simplificado; `renderFimParcelas` (327) e `calendarioProximosMeses` (237) viram a lista de 3 meses; `renderGastoDia` (361) vira uma linha dentro da sobra e não aparece com R$ 0,00.
3. **Tirar blocos repetidos.** "Ver as contas" (`renderIndicadores`, 376), "Suas dívidas" (`renderRanking`, 735) e o gráfico de projeção (`renderGraficoProjecao`, 612).
4. **Reserva com controle.** `renderReserva` (484) recebe o controle de `renderSimulacaoExtra` (787) e mostra o resultado em texto.
5. **Abas.** Em `index.html`, a aba `tab-simulacao` e seu painel saem; os rótulos viram "Resumo", "Orçamento" e "Chat".
6. **Estilo.** No CSS, tirar a borda das caixas internas dos painéis, limitar a 3 tamanhos de fonte e tirar `text-transform: uppercase` dos títulos de seção do Assistente; despesas com a cor de texto normal.

Depois do item 1, conferir em dezembro: a sobra deve ser R$ 262,67 e o próximo passo não deve pedir para reequilibrar o orçamento.

## Chat: só a conversa rola

Hoje a tela do Chat tem duas rolagens, uma dentro da outra, e o campo de digitar fica fora da vista. Testei com 13 mensagens colocadas só na tela (nada foi enviado à IA), em celular com 574 px de altura.

```
Página:     1.027 px de altura numa tela de 574 → rola 453 px
Conversa:   caixa de 380 px (max-height) com 963 px dentro → rola por dentro, com barra branca
Campo:      começa em 750 px, abaixo da barra de navegação (505–574) → invisível ao abrir a aba
Rolando até o fim: título, abas e perguntas prontas somem; sobram ~160 px vazios entre o aviso e a barra
```

O que causa: a conversa (`#chatMensagens`, `index.html` 747) tem altura entre 160 e 380 px com rolagem própria, e o resto da aba rola junto com a página. O campo (`form.chat-input-row`, 756) usa `position: sticky`, que só gruda depois que a página já rolou até ele. Sem `overscroll-behavior`, quando a conversa chega ao fim a rolagem passa para a página.

Como deve ficar:

1. **A página não rola na aba Chat.** O painel ocupa a altura que sobra entre as abas e a barra de navegação (`height: calc(100dvh - <cabeçalho + abas> - var(--nav-h))`), em coluna.
2. **Só a conversa rola.** `#chatMensagens` com `flex: 1`, `overflow-y: auto` e `overscroll-behavior: contain`, sem `min-height` nem `max-height` fixos.
3. **Campo sempre visível.** O formulário fica no fim da coluna, sem `sticky`; o aviso "Seus valores são enviados…" fica numa linha só, menor, logo abaixo.
4. **Perguntas prontas somem depois da primeira mensagem.** Antes disso, ficam numa fileira que rola para o lado, ocupando uma linha em vez de três.
5. **Barra de rolagem discreta.** Fina e na cor da borda (`scrollbar-width: thin` e `scrollbar-color`), em vez da barra branca do sistema.
6. **Ir para a última mensagem.** `rolarChatParaFim` (`assistente.js` 1218) já faz isso; chamar também ao abrir a aba.

No `index.html`, as linhas 747 e 756 têm o estilo escrito direto no elemento (`style="min-height:160px; max-height:380px…"` e `style="position: sticky…"`); levar para o CSS e trocar pelas regras acima.
