const { test, expect } = require("@playwright/test");
const {
  limparEmulador,
  criarUsuario,
  gravarDividas,
  lerDividas,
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

const PAGINAS = [
  ["/sobre.html", "Sobre o app"],
  ["/como-usar.html", "Como usar o app"],
  ["/termos.html", "Termos de uso"],
  ["/privacidade.html", "Política de privacidade"],
  ["/cookies.html", "Uso de cookies e armazenamento local"],
];

test("páginas de informação abrem sem login e se ligam entre si", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".auth-legal")).toContainText("Termos de uso");
  await page.locator(".auth-legal a", { hasText: "Termos de uso" }).click();
  await expect(page).toHaveURL(/\/termos\.html$/);

  for (const [url, titulo] of PAGINAS) {
    await page.goto(url);
    await expect(page.locator("h1")).toHaveText(titulo);
    await expect(page.locator(".rodape a")).toHaveCount(5);
    await expect(page.locator(".rodape a[aria-current=page]")).toHaveAttribute("href", url);
    await expect(page.locator("a.voltar")).toHaveAttribute("href", "/");
  }
  // privacidade explica o que vai para a IA
  await page.goto("/privacidade.html#ia");
  await expect(page.locator("#ia")).toBeVisible();
});

test("Configurações mostram os links de informação", async ({ page }) => {
  await entrar(page, usuario);
  await page.click('button[aria-label="Abrir configurações"]');
  const links = page.locator(".configuracao-links a");
  await expect(links).toHaveCount(5);
  await links.filter({ hasText: "Política de privacidade" }).click();
  await expect(page).toHaveURL(/\/privacidade\.html$/);
});

test("excluir minha conta apaga dívidas, orçamento e login", async ({ page }) => {
  await gravarDividas(usuario.uid, [
    {
      id: "d1",
      nome: "Cartão",
      categoria: "outros",
      valorTotal: 300,
      parcelada: false,
      numParcelas: 1,
      parcelas: [{ id: "p1", numero: 1, vencimento: dataLocal(0, 10), valor: 300, status: "pendente", pagoEm: null }],
    },
  ]);
  await gravarOrcamento(usuario.uid, { rendaMensal: 3000, metaEconomia: 100, metaReserva: 1000, reservaAtual: 0 });

  await entrar(page, usuario);
  await expect(page.locator("#kpiFaltaTotal .valor")).toHaveText(/300,00/, { timeout: 20000 });
  await page.click('button[aria-label="Abrir configurações"]');
  await page.click("#btnAbrirExcluirConta");
  const modal = page.locator("#modalExcluirConta");
  await expect(modal).toBeVisible();
  await expect(page.locator("#excluirSenha")).toBeVisible();

  // sem a palavra de confirmação nada acontece
  await page.fill("#excluirSenha", usuario.senha);
  await page.click("#btnExcluirConta");
  await expect(page.locator("#excluirErro")).toHaveText("Digite EXCLUIR para confirmar.");

  // senha errada não apaga nada
  await page.fill("#excluirConfirmacao", "excluir");
  await page.fill("#excluirSenha", "senha-errada");
  await page.click("#btnExcluirConta");
  await expect(page.locator("#excluirErro")).toHaveText("Senha incorreta.");
  expect(await lerDividas(usuario.uid)).toHaveLength(1);

  // cancelar fecha sem apagar
  await page.click('#modalExcluirConta button:has-text("Cancelar")');
  await expect(modal).toBeHidden();

  await page.click('button[aria-label="Abrir configurações"]');
  await page.click("#btnAbrirExcluirConta");
  await page.fill("#excluirSenha", usuario.senha);
  await page.fill("#excluirConfirmacao", "EXCLUIR");
  await page.click("#btnExcluirConta");

  await expect(page.locator("#authScreen")).toHaveClass(/active/, { timeout: 15000 });
  await expect(page.locator(".toast-container")).toContainText("Sua conta e seus dados foram excluídos.");
  expect(await lerDividas(usuario.uid)).toHaveLength(0);
  expect(await lerOrcamento(usuario.uid)).toBeNull();
  const cache = await page.evaluate((uid) => localStorage.getItem(`cacheDividas_${uid}`), usuario.uid);
  expect(cache).toBeNull();

  // a conta não existe mais: o login falha
  await page.fill("#loginEmail", usuario.email);
  await page.fill("#loginSenha", usuario.senha);
  await page.click("#btnLogin");
  await expect(page.locator("#loginErro")).not.toBeEmpty();
  await expect(page.locator("#mainScreen")).not.toHaveClass(/active/);
});
