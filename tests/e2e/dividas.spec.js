const { test, expect } = require("@playwright/test");
const {
  limparEmulador,
  criarUsuario,
  gravarDividas,
  lerDividas,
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

async function abrirLista(page) {
  await page.click('.nav-item[data-tela="dividas"]');
  await expect(page.locator("#dividasScreen")).toHaveClass(/active/);
}

function cartao(page, nome) {
  return page.locator("#listaDividas .divida-card").filter({ hasText: nome });
}

async function cadastrar(page, { nome, tipo, valor, data, parcelas, terminaEm }) {
  await page.click("#fabNovaDivida");
  await expect(page.locator("#adicionarScreen")).toHaveClass(/active/);
  await page.fill("#nomeDivida", nome);
  await page.selectOption("#tipoDivida", tipo);
  await page.fill("#valorTotal", String(valor));
  if (parcelas) await page.fill("#numParcelas", String(parcelas));
  if (terminaEm !== undefined) await page.fill("#terminaEm", terminaEm);
  await page.fill("#dataVencimento", data);
  await page.click("#btnSalvarDivida");
}

test("cadastra recorrente: cria este mês e o próximo, com valor mensal", async ({ page }) => {
  await entrar(page, usuario);
  await cadastrar(page, { nome: "Conta de luz", tipo: "recorrente", valor: 150, data: dataLocal(0, 10) });

  await expect(page.locator("#mainScreen")).toHaveClass(/active/);
  await expect.poll(async () => (await lerDividas(usuario.uid)).length).toBe(1);
  const [d] = await lerDividas(usuario.uid);
  expect(d.recorrente).toBe(true);
  expect(d.inicio).toBe(dataLocal(0, 10));
  expect(d.parcelas.map((p) => p.vencimento)).toEqual([dataLocal(0, 10), dataLocal(1, 10)]);
  expect(d.parcelas.every((p) => p.valor === 150 && p.status === "pendente")).toBe(true);

  await abrirLista(page);
  const card = cartao(page, "Conta de luz");
  await expect(card.locator(".divida-meta-texto").first()).toHaveText("Mensal");
  await expect(card.locator(".valor-rotulo")).toHaveText("este mês");
});

test("ajusta o valor de um mês e paga", async ({ page }) => {
  await entrar(page, usuario);
  await cadastrar(page, { nome: "Água", tipo: "recorrente", valor: 80, data: dataLocal(0, 5) });
  await expect.poll(async () => (await lerDividas(usuario.uid)).length).toBe(1);

  await abrirLista(page);
  const card = cartao(page, "Água");
  await card.locator(".divida-cabecalho").click();
  const primeiroMes = card.locator(".parcela-linha").first();
  const campo = primeiroMes.locator(".parcela-valor-input");
  await campo.fill("93.47");
  await campo.press("Enter");
  await campo.blur();

  await expect
    .poll(async () => (await lerDividas(usuario.uid))[0].parcelas[0].valor)
    .toBe(93.47);
  // o mês seguinte continua no valor base
  expect((await lerDividas(usuario.uid))[0].parcelas[1].valor).toBe(80);

  await cartao(page, "Água").locator(".divida-cabecalho").click();
  await cartao(page, "Água").locator(".parcela-linha").first().locator(".parcela-acao").click();
  await expect
    .poll(async () => (await lerDividas(usuario.uid))[0].parcelas[0].status)
    .toBe("pago");
});

test("ao abrir o app, recorrente antiga ganha os meses que faltam", async ({ page }) => {
  const inicio = dataLocal(-3, 15);
  await gravarDividas(usuario.uid, [
    {
      id: "aluguel1",
      nome: "Aluguel",
      categoria: "moradia",
      valorTotal: 1200,
      recorrente: true,
      inicio,
      parcelada: false,
      numParcelas: 1,
      parcelas: [{ id: "aluguel1_r1", numero: 1, vencimento: inicio, valor: 1200, status: "pago", pagoEm: "2026-01-01T00:00:00.000Z" }],
    },
  ]);

  await entrar(page, usuario);
  // 3 meses atrás .. mês que vem = 5 meses
  await expect.poll(async () => (await lerDividas(usuario.uid))[0].parcelas.length).toBe(5);
  const [d] = await lerDividas(usuario.uid);
  expect(d.parcelas[0].status).toBe("pago");
  expect(d.parcelas.at(-1).vencimento).toBe(dataLocal(1, 15));
});

test("data de fim antes do início mostra erro e não salva", async ({ page }) => {
  await entrar(page, usuario);
  const inicio = dataLocal(0, 10);
  const mesAnterior = dataLocal(-1, 1).slice(0, 7);
  await cadastrar(page, { nome: "Internet", tipo: "recorrente", valor: 99.9, data: inicio, terminaEm: mesAnterior });

  await expect(page.locator("#grupoTerminaEm")).toHaveClass(/com-erro/);
  await expect(page.locator("#adicionarScreen")).toHaveClass(/active/);
  expect(await lerDividas(usuario.uid)).toEqual([]);
});

test("parcelada continua funcionando (regressão)", async ({ page }) => {
  await entrar(page, usuario);
  await cadastrar(page, { nome: "Celular", tipo: "parcelada", valor: 300, parcelas: 3, data: dataLocal(0, 20) });

  await expect.poll(async () => (await lerDividas(usuario.uid)).length).toBe(1);
  const [d] = await lerDividas(usuario.uid);
  expect(d.recorrente).toBeFalsy();
  expect(d.parcelada).toBe(true);
  expect(d.parcelas.map((p) => p.valor)).toEqual([100, 100, 100]);

  await abrirLista(page);
  await expect(cartao(page, "Celular").locator(".divida-meta-texto").first()).toHaveText("0/3 pagas");
});

test("única continua funcionando (regressão)", async ({ page }) => {
  await entrar(page, usuario);
  await cadastrar(page, { nome: "IPVA", tipo: "unica", valor: 850, data: dataLocal(1, 5) });

  await expect.poll(async () => (await lerDividas(usuario.uid)).length).toBe(1);
  const [d] = await lerDividas(usuario.uid);
  expect(d.parcelas).toHaveLength(1);
  expect(d.parcelas[0].valor).toBe(850);
});

test("card do mês mostra quanto falta pagar e vira quitado quando tudo é pago", async ({ page }) => {
  const hoje = dataLocal(0, 10);
  await gravarDividas(usuario.uid, [
    {
      id: "luz1", nome: "Luz", categoria: "moradia", valorTotal: 150, recorrente: true, inicio: hoje,
      parcelada: false, numParcelas: 2,
      parcelas: [
        { id: "luz1_r1", numero: 1, vencimento: hoje, valor: 150, status: "pendente", pagoEm: null },
        { id: "luz1_r2", numero: 2, vencimento: dataLocal(1, 10), valor: 150, status: "pendente", pagoEm: null },
      ],
    },
    {
      id: "cel1", nome: "Celular", categoria: "outros", valorTotal: 300, parcelada: true, numParcelas: 3,
      parcelas: [
        { id: "c1", numero: 1, vencimento: dataLocal(-1, 20), valor: 100, status: "pago", pagoEm: new Date(Date.now() - 40 * 864e5).toISOString() },
        { id: "c2", numero: 2, vencimento: dataLocal(0, 20), valor: 100, status: "pago", pagoEm: new Date().toISOString() },
        { id: "c3", numero: 3, vencimento: dataLocal(1, 20), valor: 100, status: "pendente", pagoEm: null },
      ],
    },
  ]);

  await entrar(page, usuario);
  const card = page.locator("#kpiEsteMes");
  // este mês: luz 150 (pendente) + celular 100 (pago hoje) = 250; o número grande é o que falta
  // (depois do dia 10 a luz está atrasada; o valor é o mesmo)
  await expect(card.locator(".valor")).toHaveText(/R\$\s*150,00/);
  await expect(card).toContainText(/R\$\s*100,00 de R\$\s*250,00 já pagos/);
  await expect(page.locator("#resumoCards")).not.toContainText("pend.");

  // paga a luz pela lista: card passa a "tudo pago"
  await page.click('.nav-item[data-tela="dividas"]');
  const luz = page.locator("#listaDividas .divida-card").filter({ hasText: "Luz" });
  await luz.locator(".divida-cabecalho").click();
  await luz.locator(".parcela-linha").first().locator(".parcela-acao").click();
  await page.click('.nav-item[data-tela="dashboard"]');
  await expect(card).toHaveClass(/kpi-quitado/);
  await expect(card).toContainText("quitado");
  await expect(card.locator(".valor")).toHaveText(/R\$\s*250,00/);
});

test("dashboard: cards respondem o mês, o próximo, o que falta e o pago", async ({ page }) => {
  const hoje = new Date();
  const amanha = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + 1);
  // se hoje é o último dia do mês, "amanhã" cai no mês seguinte; usa hoje
  const venceEsteMes = amanha.getMonth() === hoje.getMonth() ? amanha : hoje;
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const dia = iso(venceEsteMes);
  const pagoHoje = iso(hoje);
  await gravarDividas(usuario.uid, [
    {
      id: "cartao1",
      nome: "Cartão",
      categoria: "cartao",
      valorTotal: 300,
      parcelada: true,
      numParcelas: 3,
      parcelas: [
        { id: "c1", numero: 1, vencimento: pagoHoje, valor: 100, status: "pago", pagoEm: pagoHoje },
        { id: "c2", numero: 2, vencimento: dia, valor: 60, status: "pendente", pagoEm: null },
        { id: "c3", numero: 3, vencimento: dataLocal(1, 10), valor: 140, status: "pendente", pagoEm: null },
      ],
    },
  ]);

  await entrar(page, usuario);
  const mes = page.locator("#kpiEsteMes");
  await expect(mes).toContainText("Falta pagar em");
  await expect(mes.locator(".valor")).toHaveText("R$ 60,00");
  await expect(mes).toContainText("1 conta · próxima em");
  await expect(mes).toContainText("R$ 100,00 de R$ 160,00 já pagos");
  await expect(page.locator("#kpiProximoMes .valor")).toHaveText("R$ 140,00");
  await expect(page.locator("#kpiProximoMes")).toContainText("1 parcela");
  await expect(page.locator("#kpiFaltaTotal .valor")).toHaveText("R$ 200,00");
  await expect(page.locator("#kpiFaltaTotal")).toContainText("até " + dataLocal(1, 10).split("-").reverse().join("/"));
  await expect(page.locator("#kpiJaPago")).toContainText("33% de R$ 300,00");
  // sem atraso: nada em vermelho, e o Total saiu
  await expect(mes).not.toHaveClass(/kpi-atrasado/);
  await expect(page.locator("#resumoCards")).not.toContainText("Total");
  await expect(page.locator("#resumoAnual")).not.toContainText("(s)");

  // tocar no card do mês abre Relatórios nesse mês
  await mes.click();
  await expect(page.locator("#relatoriosScreen")).toHaveClass(/active/);
  await expect(page.locator("#mesLabel")).not.toHaveText("Tudo");
});

test("dashboard: parcela vencida deixa o card do mês em Atrasado", async ({ page }) => {
  await gravarDividas(usuario.uid, [
    {
      id: "luz1",
      nome: "Luz",
      categoria: "moradia",
      valorTotal: 75,
      parcelada: false,
      numParcelas: 1,
      parcelas: [{ id: "l1", numero: 1, vencimento: dataLocal(-1, 5), valor: 75, status: "pendente", pagoEm: null }],
    },
  ]);
  await entrar(page, usuario);
  const mes = page.locator("#kpiEsteMes");
  await expect(mes).toHaveClass(/kpi-atrasado/);
  await expect(mes).toContainText("Atrasado");
  await expect(mes.locator(".valor")).toHaveText("R$ 75,00");
  await expect(mes).toContainText("1 conta vencida");
});
