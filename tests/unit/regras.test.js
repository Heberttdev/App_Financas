const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  vencimentoRecorrente,
  qtdMesesRecorrente,
  completarRecorrente,
  mesCurto,
  mesDaParcela,
  resumoDoMes,
} = require("../../web/js/regras.js");

// "hoje" fixo: 10/12/2026 (mês que vem = jan/2027)
const HOJE = new Date(2026, 11, 10);

test("vencimento mantém o dia e encurta em meses menores", () => {
  assert.equal(vencimentoRecorrente("2026-01-31", 1), "2026-02-28");
  assert.equal(vencimentoRecorrente("2028-01-31", 1), "2028-02-29"); // bissexto
  assert.equal(vencimentoRecorrente("2026-01-31", 2), "2026-03-31");
  assert.equal(vencimentoRecorrente("2026-03-15", 0), "2026-03-15");
});

test("vencimento vira o ano", () => {
  assert.equal(vencimentoRecorrente("2026-12-10", 1), "2027-01-10");
  assert.equal(vencimentoRecorrente("2026-11-05", 14), "2028-01-05");
});

test("quantidade vai até o mês que vem", () => {
  assert.equal(qtdMesesRecorrente("2026-12-05", "", HOJE), 2); // dez + jan
  assert.equal(qtdMesesRecorrente("2026-10-05", "", HOJE), 4); // out..jan
});

test("quantidade respeita data de fim", () => {
  assert.equal(qtdMesesRecorrente("2026-10-05", "2026-11", HOJE), 2);
  assert.equal(qtdMesesRecorrente("2026-10-05", "2030-01", HOJE), 4);
});

test("quantidade mínima é 1 (início no futuro ou fim antes do início)", () => {
  assert.equal(qtdMesesRecorrente("2027-06-05", "", HOJE), 1);
  assert.equal(qtdMesesRecorrente("2026-10-05", "2026-01", HOJE), 1);
});

test("completar cria meses com ids estáveis e valor base", () => {
  const d = { id: "abc", recorrente: true, inicio: "2026-11-20", valorTotal: 150, parcelas: [] };
  assert.equal(completarRecorrente(d, HOJE), true);
  assert.deepEqual(
    d.parcelas.map((p) => [p.id, p.vencimento, p.valor, p.status]),
    [
      ["abc_r1", "2026-11-20", 150, "pendente"],
      ["abc_r2", "2026-12-20", 150, "pendente"],
      ["abc_r3", "2027-01-20", 150, "pendente"],
    ],
  );
  assert.equal(d.numParcelas, 3);
});

test("completar é idempotente e preserva ajustes", () => {
  const d = { id: "x", recorrente: true, inicio: "2026-11-20", valorTotal: 150, parcelas: [] };
  completarRecorrente(d, HOJE);
  d.parcelas[0].status = "pago";
  d.parcelas[1].valor = 187.4;
  assert.equal(completarRecorrente(d, HOJE), false);
  assert.equal(d.parcelas[1].valor, 187.4);
  assert.equal(d.parcelas[0].status, "pago");
});

test("completar com fim tira pendentes além do fim, mas mantém pagas", () => {
  const d = { id: "x", recorrente: true, inicio: "2026-10-20", valorTotal: 100, parcelas: [] };
  completarRecorrente(d, HOJE); // out, nov, dez, jan
  d.parcelas[3].status = "pago"; // jan pago adiantado
  d.terminaEm = "2026-11";
  assert.equal(completarRecorrente(d, HOJE), true);
  assert.deepEqual(
    d.parcelas.map((p) => p.vencimento),
    ["2026-10-20", "2026-11-20", "2027-01-20"],
  );
});

test("completar ignora dívida que não é recorrente", () => {
  const d = { id: "p", parcelada: true, parcelas: [{ numero: 1, vencimento: "2026-01-01" }] };
  assert.equal(completarRecorrente(d, HOJE), false);
  assert.equal(d.parcelas.length, 1);
});

test("completar usa a 1ª parcela quando falta 'inicio'", () => {
  const d = {
    id: "v",
    recorrente: true,
    valorTotal: 80,
    parcelas: [{ id: "v_r1", numero: 1, vencimento: "2026-12-01", valor: 80, status: "pendente" }],
  };
  assert.equal(completarRecorrente(d, HOJE), true);
  assert.equal(d.parcelas.length, 2);
  assert.equal(d.parcelas[1].vencimento, "2027-01-01");
});

test("mesCurto", () => {
  assert.equal(mesCurto("2026-12-10"), "dez/2026");
  assert.equal(mesCurto("2027-01"), "jan/2027");
  assert.equal(mesCurto(""), "-");
});

test("mesDaParcela: paga pelo mês do pagamento, pendente pelo vencimento", () => {
  assert.equal(mesDaParcela({ status: "pendente", vencimento: "2026-12-05" }), "2026-12");
  assert.equal(mesDaParcela({ status: "pago", vencimento: "2026-12-05", pagoEm: "2026-11-28T15:00:00.000Z" }), "2026-11");
  assert.equal(mesDaParcela({ status: "pago", vencimento: "2026-12-05", pagoEm: null }), "2026-12");
});

test("resumoDoMes soma só o mês pedido, separando pago e pendente", () => {
  const dividas = [
    { parcelas: [
      { status: "pago", vencimento: "2026-12-05", pagoEm: "2026-12-04T12:00:00.000Z", valor: 0.1 },
      { status: "pendente", vencimento: "2026-12-20", valor: 0.2 },
      { status: "pendente", vencimento: "2027-01-20", valor: 999 },
    ] },
    { parcelas: [{ status: "pago", vencimento: "2026-12-10", pagoEm: "2026-11-30T12:00:00.000Z", valor: 50 }] },
    { parcelas: [{ status: "cancelada", vencimento: "2026-12-10", valor: 70 }] },
    {},
  ];
  assert.deepEqual(resumoDoMes(dividas, "2026-12"), { total: 0.3, pago: 0.1, pendente: 0.2, qtd: 2 });
  assert.deepEqual(resumoDoMes(dividas, "2026-11"), { total: 50, pago: 50, pendente: 0, qtd: 1 });
  assert.deepEqual(resumoDoMes([], "2026-12"), { total: 0, pago: 0, pendente: 0, qtd: 0 });
});
