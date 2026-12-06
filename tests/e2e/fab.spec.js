const { test, expect } = require("@playwright/test");
const {
  limparEmulador,
  criarUsuario,
  gravarDividas,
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

// 12 dívidas: lista maior que a tela
const dividas = Array.from({ length: 12 }, (_, i) => ({
  id: `d${i}`,
  nome: `Conta ${i + 1}`,
  categoria: "outros",
  valorTotal: 100,
  parcelada: false,
  numParcelas: 1,
  parcelas: [
    { id: `p${i}`, numero: 1, vencimento: dataLocal(0, 10), valor: 100, status: "pendente", pagoEm: null },
  ],
}));

test("botão + some ao rolar para baixo e volta ao subir", async ({ page }) => {
  await gravarDividas(usuario.uid, dividas);
  await entrar(page, usuario);
  await expect(page.locator("#kpiFaltaTotal .valor")).toHaveText(/1\.200,00/, { timeout: 20000 });
  await page.click('.nav-item[data-tela="dividas"]');
  await expect(page.locator(".divida-card")).toHaveCount(12);

  const fab = page.locator("#fabNovaDivida");
  await expect(fab).toBeVisible();
  await expect(fab).not.toHaveClass(/recolhido/);

  await page.mouse.move(200, 400);
  await page.mouse.wheel(0, 400);
  await expect(fab).toHaveClass(/recolhido/);
  // escondido não recebe toque (não atrapalha o card embaixo)
  await expect(fab).toHaveCSS("pointer-events", "none");

  await page.mouse.wheel(0, -200);
  await expect(fab).not.toHaveClass(/recolhido/);

  // trocar de tela sempre traz o botão de volta
  await page.mouse.wheel(0, 400);
  await expect(fab).toHaveClass(/recolhido/);
  await page.click('.nav-item[data-tela="dashboard"]');
  await expect(fab).not.toHaveClass(/recolhido/);
});
