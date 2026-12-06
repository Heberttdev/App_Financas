const { test, expect } = require("@playwright/test");
const {
  limparEmulador,
  criarUsuario,
  gravarDividas,
  lerOrcamento,
  gravarOrcamento,
  bloquearProducao,
  entrar,
  dataLocal,
} = require("./ajuda");

let usuario;
let chamadasProducao;

test.beforeEach(async ({ page }) => {
  await limparEmulador();
  usuario = await criarUsuario();
  chamadasProducao = await bloquearProducao(page);
});

test.afterEach(() => {
  expect(chamadasProducao, "o app tentou falar com o Firebase de produção").toEqual([]);
});

const escola = {
  id: "escola1",
  nome: "Escola de Anthony",
  categoria: "educacao",
  valorTotal: 300,
  parcelada: true,
  numParcelas: 2,
  parcelas: [
    { id: "e1", numero: 1, vencimento: dataLocal(0, 10), valor: 150, status: "pendente", pagoEm: null },
    { id: "e2", numero: 2, vencimento: dataLocal(1, 10), valor: 150, status: "pendente", pagoEm: null },
  ],
};

// dívidas semeadas chegaram do banco (o card "Falta no total" mostra o valor)
async function esperarDividas(page) {
  await expect(page.locator("#kpiFaltaTotal .valor")).toHaveText(/300,00/, { timeout: 20000 });
}

async function abrirOrcamento(page) {
  await page.click('.nav-item[data-tela="assistente"]');
  await expect(page.locator("#assistenteScreen")).toHaveClass(/active/);
  await page.click("#tab-orcamento");
  await expect(page.locator("#painel-orcamento")).toBeVisible();
}

test("metas e renda ficam salvas no banco e voltam ao reabrir", async ({ page }) => {
  await entrar(page, usuario);
  await abrirOrcamento(page);
  await page.fill("#rendaMensal", "3000");
  await page.fill("#metaEconomia", "200");
  await page.fill("#metaReserva", "5000");
  await page.fill("#reservaAtual", "1200");

  await expect
    .poll(async () => await lerOrcamento(usuario.uid), { timeout: 10000 })
    .toMatchObject({ rendaMensal: 3000, metaEconomia: 200, metaReserva: 5000, reservaAtual: 1200 });

  await page.reload();
  await expect(page.locator("#mainScreen")).toHaveClass(/active/);
  await abrirOrcamento(page);
  await expect(page.locator("#metaEconomia")).toHaveValue("200");
  await expect(page.locator("#metaReserva")).toHaveValue("5000");
  await expect(page.locator("#reservaAtual")).toHaveValue("1200");
});

test("despesa fixa vinculada a uma dívida grava o vínculo", async ({ page }) => {
  await gravarDividas(usuario.uid, [escola]);
  await entrar(page, usuario);
  await esperarDividas(page);
  await abrirOrcamento(page);
  await page.click('button[onclick="adicionarDespesa()"]');
  await page.fill("#despesaNome", "Mensalidade");
  await page.fill("#despesaValor", "150");
  await page.selectOption("#despesaVinculo", "escola1");
  await page.click('button[onclick="confirmarDespesa()"]');

  await expect
    .poll(async () => (await lerOrcamento(usuario.uid))?.despesas?.[0], { timeout: 10000 })
    .toMatchObject({ nome: "Mensalidade", valor: 150, dividaId: "escola1" });
});

test("botão Vincular da sugestão por nome grava o vínculo", async ({ page }) => {
  await gravarDividas(usuario.uid, [escola]);
  await gravarOrcamento(usuario.uid, {
    rendaMensal: 3000,
    metaEconomia: 0,
    metaReserva: 0,
    reservaAtual: 0,
    despesas: [{ nome: "Escola", valor: 150, categoria: "educacao" }],
  });
  await entrar(page, usuario);
  await esperarDividas(page);
  await abrirOrcamento(page);
  await page.locator("#despesas-lista summary").click();
  await page.locator("#despesas-lista button", { hasText: "Vincular" }).click();

  await expect
    .poll(async () => (await lerOrcamento(usuario.uid))?.despesas?.[0]?.dividaId, { timeout: 10000 })
    .toBe("escola1");
  await expect(page.locator("#despesas-lista")).toContainText("Já cadastrada como dívida");
});

test("resumo: despesa paga como parcela no mês em que a dívida acaba não conta em dobro", async ({ page }) => {
  const hoje = dataLocal(0, 1);
  await gravarDividas(usuario.uid, [
    {
      id: "escola2",
      nome: "Escola de Anthony",
      categoria: "educacao",
      valorTotal: 520,
      parcelada: false,
      numParcelas: 1,
      parcelas: [{ id: "x1", numero: 1, vencimento: hoje, valor: 520, status: "pago", pagoEm: hoje }],
    },
  ]);
  await gravarOrcamento(usuario.uid, {
    rendaMensal: 2000,
    metaEconomia: 0,
    metaReserva: 0,
    reservaAtual: 0,
    despesas: [{ nome: "Escola", valor: 520, categoria: "educacao" }],
  });
  await entrar(page, usuario);
  await page.click('.nav-item[data-tela="assistente"]');
  // este mês: 2000 − 520 da parcela (a despesa "Escola" já é essa parcela)
  await expect(page.locator("#sobraMesCard")).toContainText("sobram", { timeout: 20000 });
  await expect(page.locator("#sobraMesCard .assistente-numero")).toHaveText(/1\.480,00/);
  // mês que vem: a dívida acabou, a despesa volta a contar (2000 − 520)
  await expect(page.locator("#visao-meses .mes-linha").nth(1)).toContainText(/sobram R\$\s*1\.480,00/);
  await expect(page.locator("#assistente-acoes")).not.toContainText("Reequilibre");
});

test("três abas em uma linha e sem os blocos repetidos", async ({ page }) => {
  await entrar(page, usuario);
  await page.click('.nav-item[data-tela="assistente"]');
  const abas = page.locator(".assistente-tab");
  await expect(abas).toHaveText(["Resumo", "Orçamento", "Chat"]);
  for (let i = 0; i < 3; i++) {
    const caixa = await abas.nth(i).evaluate((el) => ({ h: el.scrollHeight, lh: parseFloat(getComputedStyle(el).lineHeight) || 20 }));
    expect(caixa.h).toBeLessThan(caixa.lh * 2 + 20);
  }
  await expect(page.locator("#assistente-indicadores, #simulacao-ranking, #graficoProjecao")).toHaveCount(0);
});

test("chat: a página não rola e o campo de digitar fica à vista", async ({ page }) => {
  await entrar(page, usuario);
  await page.click('.nav-item[data-tela="assistente"]');
  await page.click("#tab-chat");
  await expect(page.locator("#chatSaudacao")).toContainText("Em que posso ajudar?");
  // 13 mensagens só na tela, nada é enviado à IA
  await page.evaluate(() => {
    const c = document.getElementById("chatMensagens");
    for (let i = 0; i < 13; i++) {
      const d = document.createElement("div");
      d.className = "chat-mensagem usuario";
      d.innerHTML = '<div class="chat-balao">mensagem de teste ' + i + " com algum texto para ocupar espaço</div>";
      c.appendChild(d);
    }
  });
  const m = await page.evaluate(() => {
    const campo = document.getElementById("chatInput").getBoundingClientRect();
    const nav = document.querySelector(".nav-bottom").getBoundingClientRect();
    const c = document.getElementById("chatMensagens");
    return {
      paginaRola: document.scrollingElement.scrollHeight - window.innerHeight,
      campoFim: campo.bottom,
      navTopo: nav.top,
      conversaRola: c.scrollHeight > c.clientHeight,
    };
  });
  expect(m.paginaRola).toBeLessThanOrEqual(1);
  expect(m.campoFim).toBeLessThanOrEqual(m.navTopo);
  expect(m.conversaRola).toBe(true);
});
