const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  vencimentoRecorrente,
  qtdMesesRecorrente,
  completarRecorrente,
  mesCurto,
  mesDaParcela,
  resumoDoMes,
  plural,
  mesSeguinte,
  nomeMes,
  resumoDashboard,
  dividaDaDespesa,
  despesasDoMes,
  fabVisivelAoRolar,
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

test("plural sem parênteses", () => {
  assert.equal(plural(1, "parcela", "parcelas"), "1 parcela");
  assert.equal(plural(2, "parcela", "parcelas"), "2 parcelas");
  assert.equal(plural(0, "parcela", "parcelas"), "0 parcelas");
});

test("mês seguinte vira o ano e nome por extenso", () => {
  assert.equal(mesSeguinte("2026-12"), "2027-01");
  assert.equal(mesSeguinte("2026-03"), "2026-04");
  assert.equal(nomeMes("2026-12"), "dezembro");
  assert.equal(nomeMes("2027-03"), "março");
});

// hoje = 06/12/2026
const DIA6 = new Date(2026, 11, 6);
const par = (vencimento, valor, status = "pendente", pagoEm = null) => ({ vencimento, valor, status, pagoEm });

test("dashboard: falta no mês, próxima conta, mês que vem, total e pago", () => {
  const dividas = [
    { parcelas: [par("2026-12-02", 100, "pago", "2026-12-02"), par("2026-12-08", 59.97), par("2027-01-08", 59.97)] },
    { parcelas: [par("2026-12-10", 30), par("2027-01-10", 30), par("2027-04-10", 30)] },
    { parcelas: [par("2026-11-10", 200, "pago", "2026-11-09")] },
  ];
  const r = resumoDashboard(dividas, DIA6);
  assert.equal(r.mes.mes, "2026-12");
  assert.equal(r.mes.pendente, 89.97);
  assert.equal(r.mes.pago, 100);
  assert.equal(r.mes.total, 189.97);
  assert.equal(r.mes.contas, 2);
  assert.equal(r.mes.proxima, "2026-12-08");
  assert.equal(r.mes.pct, 52);
  assert.equal(r.proximo.mes, "2027-01");
  assert.equal(r.proximo.total, 89.97);
  assert.equal(r.proximo.qtd, 2);
  assert.deepEqual(r.atraso, { qtd: 0, valor: 0 });
  assert.deepEqual(r.falta, { valor: 209.94, ate: "2027-04-10" });
  assert.deepEqual(r.pago, { valor: 300, total: 509.94, pct: 58 });
});

test("dashboard: atraso conta pendentes vencidas antes de hoje, de qualquer mês", () => {
  const dividas = [
    { parcelas: [par("2026-11-20", 50), par("2026-12-03", 25), par("2026-12-06", 10)] },
  ];
  const r = resumoDashboard(dividas, DIA6);
  assert.deepEqual(r.atraso, { qtd: 2, valor: 75 });
  assert.equal(r.mes.aVencer, 10); // vence hoje: ainda não está atrasada
  assert.equal(r.mes.proxima, "2026-12-06");
});

test("dashboard: porcentagem não arredonda para 100% antes de quitar", () => {
  const dividas = [{ parcelas: [par("2026-12-01", 999.5, "pago", "2026-12-01"), par("2026-12-20", 0.5)] }];
  const r = resumoDashboard(dividas, DIA6);
  assert.equal(r.mes.pct, 99);
  assert.equal(r.pago.pct, 99);
});

test("dashboard: sem dívidas", () => {
  const r = resumoDashboard([], DIA6);
  assert.equal(r.mes.total, 0);
  assert.equal(r.falta.ate, null);
  assert.equal(r.pago.pct, 0);
});

// Caso real de 06/12/2026: dívidas pagas em dezembro que acabam no mês
const divEscola = { id: "esc", nome: "Escola de Anthony", parcelas: [par("2026-12-05", 520, "pago", "2026-12-05")] };
const divAluguel = { id: "alu", nome: "Aluguel", parcelas: [par("2026-12-05", 200, "pago", "2026-12-04")] };
const divCartao = { id: "car", nome: "Cartão", parcelas: [par("2026-12-08", 59.97), par("2027-01-08", 59.97)] };
const despesas = [
  { nome: "Escola", valor: 520 },
  { nome: "Aluguel", valor: 200, dividaId: "alu" },
  { nome: "Mercado", valor: 300 },
];

test("despesa não conta em dobro no mês em que a dívida termina, mesmo paga", () => {
  const dividas = [divEscola, divAluguel, divCartao];
  assert.equal(dividaDaDespesa(despesas[0], dividas, "2026-12")?.id, "esc"); // por nome
  assert.equal(dividaDaDespesa(despesas[1], dividas, "2026-12")?.id, "alu"); // por vínculo
  assert.equal(dividaDaDespesa(despesas[2], dividas, "2026-12"), null);
  assert.equal(despesasDoMes(despesas, dividas, "2026-12"), 300);
});

test("depois que a dívida acaba, a despesa fixa volta a contar", () => {
  const dividas = [divEscola, divAluguel, divCartao];
  assert.equal(dividaDaDespesa(despesas[0], dividas, "2027-01"), null);
  assert.equal(dividaDaDespesa(despesas[1], dividas, "2027-01"), null);
  assert.equal(despesasDoMes(despesas, dividas, "2027-01"), 1020);
});

test("parcela paga antes do mês do vencimento ainda cobre a despesa daquele mês", () => {
  const luz = { id: "luz", nome: "Luz", parcelas: [par("2026-12-10", 25, "pago", "2026-11-28")] };
  assert.equal(dividaDaDespesa({ nome: "Luz", valor: 26 }, [luz], "2026-12")?.id, "luz");
});

test("botão + some ao descer e volta ao subir, no topo e no fim", () => {
  // página de 3000px, janela de 800px
  assert.equal(fabVisivelAoRolar(0, 40, 3000, 800), true); // perto do topo
  assert.equal(fabVisivelAoRolar(300, 400, 3000, 800), false); // descendo
  assert.equal(fabVisivelAoRolar(400, 300, 3000, 800), true); // subindo
  assert.equal(fabVisivelAoRolar(400, 404, 3000, 800), null); // tremida
  assert.equal(fabVisivelAoRolar(2100, 2195, 3000, 800), true); // fim
});
