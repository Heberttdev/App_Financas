// Regras puras das dívidas (sem DOM, sem Firebase).
// No navegador ficam em window.Regras; no Node, em module.exports (testes).
(function (raiz) {
  "use strict";

  // Vencimento do mês i a partir da data base (AAAA-MM-DD), mantendo o dia:
  // dia 31 vira o último dia em meses curtos, sem pular de mês.
  function vencimentoRecorrente(base, i) {
    const [a, m, dia] = String(base).split("-").map(Number);
    const total = m - 1 + i;
    const ano = a + Math.floor(total / 12);
    const mes = ((total % 12) + 12) % 12;
    const ultimo = new Date(ano, mes + 1, 0).getDate();
    return `${ano}-${String(mes + 1).padStart(2, "0")}-${String(Math.min(dia, ultimo)).padStart(2, "0")}`;
  }

  // Quantos meses a recorrente deve ter: do 1º vencimento até o mês que vem,
  // ou até "terminaEm" (AAAA-MM) se vier antes. Mínimo 1.
  function qtdMesesRecorrente(base, terminaEm, hoje = new Date()) {
    let limite = hoje.getFullYear() * 12 + hoje.getMonth() + 1;
    if (terminaEm) {
      const [ta, tm] = String(terminaEm).split("-").map(Number);
      limite = Math.min(limite, ta * 12 + tm - 1);
    }
    const [a, m] = String(base).split("-").map(Number);
    return Math.max(1, limite - (a * 12 + m - 1) + 1);
  }

  // Cria os meses que faltam e tira pendentes além do fim.
  // Pagas nunca são removidas. Retorna true se mudou algo.
  function completarRecorrente(d, hoje = new Date()) {
    if (!d || !d.recorrente) return false;
    const base = d.inicio || (d.parcelas || []).find((p) => p.numero === 1)?.vencimento;
    if (!base) return false;
    const qtd = qtdMesesRecorrente(base, d.terminaEm, hoje);
    const antes = d.parcelas || [];
    const ps = antes.filter((p) => p.numero <= qtd || p.status === "pago");
    let mudou = ps.length !== antes.length;
    for (let n = 1; n <= qtd; n++) {
      if (ps.some((p) => p.numero === n)) continue;
      ps.push({
        id: `${d.id}_r${n}`,
        numero: n,
        vencimento: vencimentoRecorrente(base, n - 1),
        valor: d.valorTotal,
        status: "pendente",
        pagoEm: null,
      });
      mudou = true;
    }
    ps.sort((x, y) => x.numero - y.numero);
    d.parcelas = ps;
    d.numParcelas = ps.length;
    return mudou;
  }

  const NOMES_MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

  // Rótulo curto do mês: "2026-12-10" ou "2026-12" vira "dez/2026"
  function mesCurto(venc) {
    if (!venc) return "-";
    const [a, m] = String(venc).split("-");
    return `${NOMES_MES[Number(m) - 1] || m}/${a}`;
  }

  // Mês de referência da parcela (mesma regra em Dashboard, Relatórios e Assistente):
  // paga conta no mês do pagamento (ou do vencimento, se faltar a data);
  // pendente conta no mês do vencimento.
  function mesDaParcela(p) {
    const base = p.status === "pago" ? p.pagoEm || p.vencimento : p.vencimento;
    return base ? String(base).substring(0, 7) : null;
  }

  // Total de um mês (AAAA-MM): soma, quanto já foi pago e quanto falta.
  function resumoDoMes(dividas, mes) {
    const r = { total: 0, pago: 0, pendente: 0, qtd: 0 };
    (dividas || []).forEach((d) =>
      (d.parcelas || []).forEach((p) => {
        if (p.status !== "pago" && p.status !== "pendente") return;
        if (mesDaParcela(p) !== mes) return;
        const v = p.valor || 0;
        r.total += v;
        r.qtd++;
        if (p.status === "pago") r.pago += v;
        else r.pendente += v;
      }),
    );
    // evita 0.30000000000000004 nas somas
    for (const k of ["total", "pago", "pendente"]) r[k] = Math.round(r[k] * 100) / 100;
    return r;
  }

  const Regras = {
    vencimentoRecorrente,
    qtdMesesRecorrente,
    completarRecorrente,
    mesCurto,
    mesDaParcela,
    resumoDoMes,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = Regras;
  else raiz.Regras = Regras;
})(typeof window !== "undefined" ? window : globalThis);
