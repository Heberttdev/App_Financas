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

  // "1 parcela", "2 parcelas", "0 parcelas"
  function plural(n, um, varios) {
    return `${n} ${n === 1 ? um : varios}`;
  }

  // Mês seguinte (AAAA-MM): "2026-12" vira "2027-01"
  function mesSeguinte(mes) {
    const [a, m] = String(mes).split("-").map(Number);
    return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, "0")}`;
  }

  function dataISO(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

  // Nome do mês por extenso, minúsculo: "2026-12" vira "dezembro"
  function nomeMes(mes) {
    return MESES[Number(String(mes).split("-")[1]) - 1] || "";
  }

  const r2 = (v) => Math.round(v * 100) / 100;

  // Números dos cards do Dashboard, cada um respondendo uma pergunta:
  // mes: quanto ainda pago este mês (contas a pagar, próxima, atraso)
  // proximo: quanto vem no mês que vem
  // falta: quanto falta no total e quando acaba
  // pago: quanto já paguei, sobre o total
  function resumoDashboard(dividas, hoje = new Date()) {
    const hojeISO = dataISO(hoje);
    const mesAtual = hojeISO.slice(0, 7);
    const mesProx = mesSeguinte(mesAtual);
    const mes = { mes: mesAtual, ...resumoDoMes(dividas, mesAtual), contas: 0, aVencer: 0, proxima: null };
    const proximo = { mes: mesProx, ...resumoDoMes(dividas, mesProx) };
    const atraso = { qtd: 0, valor: 0 };
    let falta = 0,
      pago = 0,
      ultimo = null;
    (dividas || []).forEach((d) =>
      (d.parcelas || []).forEach((p) => {
        const v = p.valor || 0;
        if (p.status === "pago") {
          pago += v;
          return;
        }
        if (p.status !== "pendente") return;
        falta += v;
        const venc = p.vencimento || "";
        if (venc && (!ultimo || venc > ultimo)) ultimo = venc;
        if (venc && venc < hojeISO) {
          atraso.qtd++;
          atraso.valor += v;
        }
        if (venc.slice(0, 7) === mesAtual) {
          mes.contas++;
          if (venc >= hojeISO) {
            mes.aVencer += v;
            if (!mes.proxima || venc < mes.proxima) mes.proxima = venc;
          }
        }
      }),
    );
    atraso.valor = r2(atraso.valor);
    mes.aVencer = r2(mes.aVencer);
    falta = r2(falta);
    pago = r2(pago);
    const total = r2(falta + pago);
    const pct = (v, t) => (t > 0 ? Math.floor((v / t) * 100) : 0);
    mes.pct = pct(mes.pago, mes.total);
    return {
      mes,
      proximo,
      atraso,
      falta: { valor: falta, ate: ultimo },
      pago: { valor: pago, total, pct: pct(pago, total) },
    };
  }

  // Nome para comparar: sem acento, minúsculo, sem espaço nas pontas
  function normalizarNome(s) {
    return String(s || "")
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "");
  }

  // A dívida tem parcela (paga ou não) no mês AAAA-MM? Vale o mês de
  // referência da parcela ou o mês do vencimento.
  function temParcelaNoMes(d, mes) {
    return (d.parcelas || []).some(
      (p) =>
        (p.status === "pago" || p.status === "pendente") &&
        (mesDaParcela(p) === mes || String(p.vencimento || "").slice(0, 7) === mes),
    );
  }

  // Dívida que já cobre esta despesa fixa no mês (por vínculo ou por nome).
  // Só conta dívida com parcela naquele mês: quando ela acaba, a despesa volta
  // a ser real. Sem isso, o mês em que a dívida termina conta tudo em dobro.
  function dividaDaDespesa(despesa, dividas, mes) {
    if (!despesa) return null;
    const doMes = (dividas || []).filter((d) => temParcelaNoMes(d, mes));
    if (despesa.dividaId) {
      const porId = doMes.find((d) => d.id === despesa.dividaId);
      if (porId) return porId;
      // vinculada a outra dívida que não tem parcela neste mês: despesa real
      if ((dividas || []).some((d) => d.id === despesa.dividaId)) return null;
    }
    const alvo = normalizarNome(despesa.nome);
    if (!alvo) return null;
    const exato = doMes.find((d) => normalizarNome(d.nome) === alvo);
    if (exato) return exato;
    if (alvo.length < 4) return null;
    return (
      doMes.find((d) => {
        const n = normalizarNome(d.nome);
        return n && n.length >= 4 && (n.includes(alvo) || alvo.includes(n));
      }) || null
    );
  }

  // Despesas fixas do mês, sem as que já entram como parcela de dívida.
  function despesasDoMes(despesas, dividas, mes) {
    const v = (despesas || []).reduce(
      (s, d) => s + (dividaDaDespesa(d, dividas, mes) ? 0 : d.valor || 0),
      0,
    );
    return r2(v);
  }

  // Botão + ao rolar: some descendo (para não cobrir o conteúdo), volta
  // subindo, perto do topo ou no fim da página (onde há espaço reservado).
  // Devolve true (mostrar), false (esconder) ou null (manter).
  function fabVisivelAoRolar(yAnterior, yAtual, alturaPagina, alturaJanela) {
    const LIMIAR = 8;
    if (yAtual <= 80) return true;
    if (yAtual + alturaJanela >= alturaPagina - 24) return true;
    if (yAtual > yAnterior + LIMIAR) return false;
    if (yAtual < yAnterior - LIMIAR) return true;
    return null;
  }

  const Regras = {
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
    normalizarNome,
    temParcelaNoMes,
    dividaDaDespesa,
    despesasDoMes,
    fabVisivelAoRolar,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = Regras;
  else raiz.Regras = Regras;
})(typeof window !== "undefined" ? window : globalThis);
