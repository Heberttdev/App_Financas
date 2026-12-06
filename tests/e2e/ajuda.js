// Utilitários dos testes E2E: falam só com o Firebase Emulator (127.0.0.1).
// "Bearer owner" é a credencial de administrador do emulador; não existe em produção.
const { expect } = require("@playwright/test");

const PROJETO = "financas-f371a";
const NS = "financas-f371a-default-rtdb";
const AUTH = "http://127.0.0.1:9099";
const DB = "http://127.0.0.1:9000";
const ADMIN = { Authorization: "Bearer owner", "Content-Type": "application/json" };
// chave fictícia: o emulador de Auth aceita qualquer valor
const CHAVE = "chave-do-emulador";

async function pedir(url, opcoes = {}) {
  const r = await fetch(url, { ...opcoes, headers: { ...ADMIN, ...(opcoes.headers || {}) } });
  if (!r.ok) throw new Error(`${opcoes.method || "GET"} ${url} -> ${r.status} ${await r.text()}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

async function limparEmulador() {
  await pedir(`${AUTH}/emulator/v1/projects/${PROJETO}/accounts`, { method: "DELETE" });
  await pedir(`${DB}/.json?ns=${NS}`, { method: "DELETE" });
}

// Cria usuário já com email verificado (as regras do RTDB exigem isso).
async function criarUsuario(email = "teste@exemplo.com", senha = "senha123") {
  const conta = await pedir(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=${CHAVE}`, {
    method: "POST",
    body: JSON.stringify({ email, password: senha, returnSecureToken: true }),
  });
  await pedir(`${AUTH}/identitytoolkit.googleapis.com/v1/projects/${PROJETO}/accounts:update`, {
    method: "POST",
    body: JSON.stringify({ localId: conta.localId, emailVerified: true, displayName: "Teste" }),
  });
  return { uid: conta.localId, email, senha };
}

async function gravarDividas(uid, dividas) {
  const mapa = Object.fromEntries(dividas.map((d) => [d.id, d]));
  await pedir(`${DB}/usuarios/${uid}/dividas.json?ns=${NS}`, { method: "PUT", body: JSON.stringify(mapa) });
}

async function lerDividas(uid) {
  const v = await pedir(`${DB}/usuarios/${uid}/dividas.json?ns=${NS}`);
  return v ? Object.values(v) : [];
}

async function lerOrcamento(uid) {
  return pedir(`${DB}/usuarios/${uid}/orcamento.json?ns=${NS}`);
}

async function gravarOrcamento(uid, orcamento) {
  await pedir(`${DB}/usuarios/${uid}/orcamento.json?ns=${NS}`, { method: "PUT", body: JSON.stringify(orcamento) });
}

// Bloqueia qualquer chamada ao Firebase de produção: se o app escapar do
// emulador, o teste falha em vez de mexer em dados reais.
async function bloquearProducao(page) {
  const chamadasProducao = [];
  await page.route(
    (url) =>
      /(^|\.)firebaseio\.com$|(^|\.)firebasedatabase\.app$|^identitytoolkit\.googleapis\.com$|^securetoken\.googleapis\.com$/.test(
        url.hostname,
      ),
    (route) => {
      chamadasProducao.push(route.request().url());
      return route.abort();
    },
  );
  return chamadasProducao;
}

async function entrar(page, usuario) {
  await page.addInitScript(() => localStorage.setItem("onboardingVisto", "1"));
  await page.goto("/");
  await page.fill("#loginEmail", usuario.email);
  await page.fill("#loginSenha", usuario.senha);
  await page.click("#btnLogin");
  await expect(page.locator("#mainScreen")).toHaveClass(/active/);
}

// Datas no fuso local, no formato dos inputs (AAAA-MM-DD / AAAA-MM)
function dataLocal(desvioMeses = 0, dia = 10) {
  const h = new Date();
  const d = new Date(h.getFullYear(), h.getMonth() + desvioMeses, dia);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

module.exports = {
  limparEmulador,
  criarUsuario,
  gravarDividas,
  lerDividas,
  lerOrcamento,
  gravarOrcamento,
  bloquearProducao,
  entrar,
  dataLocal,
};
