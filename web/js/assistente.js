// Assistente Financeiro Inteligente
// Depende de: firebase (db, currentUser), dividas, formatarMoeda definidos em app.js

(function () {
  function escapeHtml(str) {
    if (!str) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  let orcamento = {
    rendaMensal: 0,
    rendasExtras: [],
    despesas: [],
    metaEconomia: 0,
    metaReserva: 0,
    reservaAtual: 0,
  };


  let debounceSalvarTimer = null;
  function debounceSalvar() {
    clearTimeout(debounceSalvarTimer);
    debounceSalvarTimer = setTimeout(async () => {
      renderTudo();
      renderOrcamentoUI();
      if (await persistirOrcamento()) mostrarToastSalvo();
    }, 800);
  }

  function mostrarToastSalvo() {
    let toast = document.getElementById("toastOrcamento");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "toastOrcamento";
      toast.className = "toast sucesso";
      toast.textContent = "Salvo!";
      document.querySelector(".toast-container")?.appendChild(toast);
    }
    toast.style.opacity = "1";
    toast.style.display = "block";
    clearTimeout(toast._hideTimer);
    toast._hideTimer = setTimeout(() => {
      toast.style.opacity = "0";
      setTimeout(() => { toast.style.display = "none"; }, 300);
    }, 1500);
  }

  // ─── Firebase ──────────────────────────────────────────────────────────────

  async function carregarOrcamento() {
    const _cu1 = window.getCurrentUser && window.getCurrentUser();
    if (!_cu1) return;
    const snap = await firebase
      .database()
      .ref("usuarios/" + _cu1.uid + "/orcamento")
      .get();
    if (snap.exists()) {
      orcamento = Object.assign(orcamento, snap.val());
    }
    preencherFormulario();
    renderizarDespesas();
    renderizarRendasExtras();
    renderOrcamentoUI();
  }

  // Grava o orçamento. Listas vazias não existem no banco (o Firebase não guarda
  // array vazio). Devolve true se gravou; se falhar, avisa em vez de fingir que salvou.
  async function persistirOrcamento() {
    const _cu2 = window.getCurrentUser && window.getCurrentUser();
    if (!_cu2) return false;
    try {
      await firebase
        .database()
        .ref("usuarios/" + _cu2.uid + "/orcamento")
        .set(orcamento);
      return true;
    } catch (e) {
      console.error("Erro ao salvar orçamento:", e);
      if (window.mostrarToast) window.mostrarToast("Não foi possível salvar. Tente de novo.", "erro");
      return false;
    }
  }

  // ─── Calculos ──────────────────────────────────────────────────────────────

  function totalRenda() {
    const extras = (orcamento.rendasExtras || []).reduce(
      (s, r) => s + (r.valor || 0),
      0
    );
    return (orcamento.rendaMensal || 0) + extras;
  }

  // dividas ativas = tem ao menos uma parcela pendente
  function dividasAtivas() {
    const _d = window.getDividas ? window.getDividas() : [];
    return _d.filter((d) =>
      (d.parcelas || []).some((p) => p.status === "pendente"),
    );
  }

  function chaveMes(ano, mes) {
    return `${ano}-${String(mes + 1).padStart(2, "0")}`;
  }

  function mesAtualChave() {
    const h = new Date();
    return chaveMes(h.getFullYear(), h.getMonth());
  }

  // dívida que já cobre a despesa fixa no mês (AAAA-MM; padrão: mês atual).
  // Regra em Regras.dividaDaDespesa: só vale dívida com parcela naquele mês.
  function dividaVinculadaDespesa(despesa, mes = mesAtualChave()) {
    const _d = window.getDividas ? window.getDividas() : [];
    return window.Regras.dividaDaDespesa(despesa, _d, mes);
  }

  function despesaDuplicada(despesa, mes) {
    return !!dividaVinculadaDespesa(despesa, mes);
  }

  // despesas fixas do mês, sem as que já entram como parcela
  function totalDespesasFixas(mes = mesAtualChave()) {
    const _d = window.getDividas ? window.getDividas() : [];
    return window.Regras.despesasDoMes(orcamento.despesas, _d, mes);
  }

  function totalDividasPendentes() {
    const _div1 = window.getDividas ? window.getDividas() : [];
    return _div1.reduce((s, d) => {
      const pendentes = (d.parcelas || []).filter((p) => p.status === "pendente");
      return s + pendentes.reduce((ps, p) => ps + (p.valor || 0), 0);
    }, 0);
  }

  function totalParcelas() {
    const _div2 = window.getDividas ? window.getDividas() : [];
    return _div2.reduce(
      (s, d) =>
        s + (d.parcelas || []).filter((p) => p.status === "pendente").length,
      0
    );
  }

  // parcelas do mes atual (pagas e pendentes): o que o mes compromete da renda
  function parcelaMensalTotal() {
    const hoje = new Date();
    return parcelasDoMes(hoje.getFullYear(), hoje.getMonth());
  }

  function saldoDisponivel() {
    return totalRenda() - totalDespesasFixas() - parcelaMensalTotal();
  }

  function saldoAposEconomia() {
    return saldoDisponivel() - (orcamento.metaEconomia || 0);
  }

  function gastoHoje() {
    const hoje = new Date();
    const diasNoMes = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0).getDate();
    const diasRestantes = diasNoMes - hoje.getDate() + 1;
    const livre = Math.max(0, saldoAposEconomia());
    return livre / diasRestantes;
  }

  function percentualReserva() {
    if (!orcamento.metaReserva || orcamento.metaReserva <= 0) return 0;
    return Math.min(100, ((orcamento.reservaAtual || 0) / orcamento.metaReserva) * 100);
  }

  // data de vencimento da ultima parcela pendente = fim real das parcelas
  function ultimaParcelaPendente() {
    const divs = window.getDividas ? window.getDividas() : [];
    let max = null;
    // recorrentes (aluguel, luz...) nao "terminam": ficam fora desta data
    divs.filter((d) => !d.recorrente).forEach((d) =>
      (d.parcelas || []).forEach((p) => {
        if (p.status !== "pendente" || !p.vencimento) return;
        const dt = new Date(p.vencimento + "T00:00:00");
        if (!max || dt > max) max = dt;
      }),
    );
    return max;
  }

  // soma das parcelas de um mes especifico, com a mesma regra de Relatorios:
  // paga entra no mes do pagamento (ou do vencimento, se faltar a data);
  // pendente entra no mes do vencimento.
  function mesDaParcela(p) {
    const base = p.status === "pago" ? (p.pagoEm || p.vencimento) : p.vencimento;
    return base ? String(base).substring(0, 7) : null;
  }

  function parcelasDoMes(ano, mes) {
    const divs = window.getDividas ? window.getDividas() : [];
    const alvo = `${ano}-${String(mes + 1).padStart(2, "0")}`;
    let soma = 0;
    divs.forEach((d) =>
      (d.parcelas || []).forEach((p) => {
        if (p.status !== "pendente" && p.status !== "pago") return;
        if (mesDaParcela(p) === alvo) soma += p.valor || 0;
      }),
    );
    return soma;
  }

  // sobra real de um mes especifico = renda - despesas fixas - parcelas do mes - meta
  function sobraDoMes(ano, mes) {
    return totalRenda() - totalDespesasFixas(chaveMes(ano, mes)) - parcelasDoMes(ano, mes) - (orcamento.metaEconomia || 0);
  }

  // lista dos proximos meses ate a ultima parcela (+ 1 mes de folga)
  function calendarioProximosMeses() {
    const hoje = new Date();
    const fim = ultimaParcelaPendente();
    const limite = fim
      ? new Date(fim.getFullYear(), fim.getMonth() + 1, 1)
      : new Date(hoje.getFullYear(), hoje.getMonth() + 2, 1);
    const meses = [];
    const cur = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
    let guard = 0;
    while (cur <= limite && guard < 36) {
      const ano = cur.getFullYear();
      const mes = cur.getMonth();
      meses.push({
        data: new Date(ano, mes, 1),
        parcelas: parcelasDoMes(ano, mes),
        sobra: totalRenda() - totalDespesasFixas(chaveMes(ano, mes)) - parcelasDoMes(ano, mes),
      });
      cur.setMonth(cur.getMonth() + 1);
      guard++;
    }
    return meses;
  }

  // ─── Resumo: uma caixa por pergunta ─────────────────────────────────────────

  function nomeMes(d) {
    return d.toLocaleDateString("pt-BR", { month: "long" });
  }

  // 1. Quanto sobra este mês: um número, uma frase e uma barra de 2 cores
  function renderSobraMes() {
    const el = document.getElementById("visao-sobra");
    if (!el) return;
    const renda = totalRenda();
    const desp = totalDespesasFixas();
    const parc = parcelaMensalTotal();
    const meta = orcamento.metaEconomia || 0;
    const sobra = renda - desp - parc; // saldo disponivel do mes
    const livre = sobra - meta;
    const mes = nomeMes(new Date());

    if (renda <= 0) {
      el.innerHTML = `
        <div class="card assistente-caixa">
          <div class="assistente-titulo">Vamos começar pela sua renda</div>
          <div class="assistente-apoio">Informe sua renda mensal na aba Orçamento para ver quanto sobra.</div>
        </div>`;
      return;
    }

    const comprometido = Math.min(100, ((desp + parc + Math.max(0, meta)) / renda) * 100);
    const moeda0 = (v) => "R$ " + Math.round(v).toLocaleString("pt-BR");
    const partes = [`Renda ${moeda0(renda)}`];
    if (parc > 0) partes.push(`parcelas ${moeda0(parc)}`);
    if (desp > 0) partes.push(`despesas ${moeda0(desp)}`);
    if (meta > 0) partes.push(`meta ${moeda0(meta)}`);
    const dia = gastoHoje();

    el.innerHTML = `
      <div class="card assistente-caixa" id="sobraMesCard">
        <div class="assistente-texto">Em ${mes} ${sobra >= 0 ? "sobram" : "faltam"}</div>
        <div class="assistente-numero${sobra < 0 ? " negativo" : ""}">${formatarMoeda(Math.abs(sobra))}</div>
        <div class="assistente-apoio">${partes.join(" − ")} = <b>${formatarMoeda(livre)}</b> livre</div>
        <div class="barra-sobra" role="img" aria-label="${Math.round(comprometido)}% da renda comprometida">
          <div class="barra-sobra-gasto" style="width:${comprometido}%"></div>
        </div>
        ${dia > 0 ? `<div class="assistente-apoio">Até <b>${formatarMoeda(dia)}</b> por dia sem mexer na meta</div>` : ""}
      </div>`;
  }

  // 2. Próximos meses: sobra de cada mês, 3 de início e "Ver todos"
  let mesesExpandidos = false;
  window.alternarMesesAssistente = () => {
    mesesExpandidos = !mesesExpandidos;
    renderProximosMeses();
  };

  function renderProximosMeses() {
    const el = document.getElementById("visao-meses");
    if (!el) return;
    if (totalRenda() <= 0) {
      el.innerHTML = `<div class="assistente-apoio">Informe sua renda na aba Orçamento para ver os próximos meses.</div>`;
      return;
    }
    const meses = calendarioProximosMeses();
    const visiveis = mesesExpandidos ? meses : meses.slice(0, 3);
    const anoAtual = new Date().getFullYear();
    const fim = ultimaParcelaPendente();
    el.innerHTML = `
      ${visiveis
        .map((m) => {
          const nome = nomeMes(m.data) + (m.data.getFullYear() !== anoAtual ? ` ${m.data.getFullYear()}` : "");
          return `
        <div class="mes-linha">
          <div>
            <div class="mes-nome">${nome}</div>
            <div class="assistente-apoio">${m.parcelas > 0 ? "parcelas " + formatarMoeda(m.parcelas) : "sem parcelas"}</div>
          </div>
          <div class="mes-sobra${m.sobra < 0 ? " negativo" : ""}">${m.sobra < 0 ? "faltam" : "sobram"} ${formatarMoeda(Math.abs(m.sobra))}</div>
        </div>`;
        })
        .join("")}
      <div class="mes-rodape">
        <span class="assistente-apoio">${fim ? `Última parcela em ${fim.toLocaleDateString("pt-BR")}` : "Sem parcelas pendentes"}</span>
        ${meses.length > 3 ? `<button type="button" class="btn-text" onclick="alternarMesesAssistente()">${mesesExpandidos ? "Ver menos" : "Ver todos"}</button>` : ""}
      </div>`;
  }

  function gerarPlanoAcao() {
    const acoes = [];
    const divs = window.getDividas ? window.getDividas() : [];
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    const atrasadas = divs.flatMap((d) => (d.parcelas || []).map((p) => ({ ...p, nome: d.nome })))
      .filter((p) => p.status === "pendente" && new Date(p.vencimento) < hoje);
    const saldo = saldoDisponivel();
    const renda = totalRenda();
    const reservaAtual = orcamento.reservaAtual || 0;
    const metaReserva = orcamento.metaReserva || 0;

    if (!renda) {
      acoes.push({ icone: "wallet", titulo: "Informe sua renda mensal", texto: "Com esse dado o Assistente calcula sua margem real e evita recomendações genéricas.", urgente: false });
    }
    if (atrasadas.length) {
      const total = atrasadas.reduce((s, p) => s + (p.valor || 0), 0);
      acoes.push({ icone: "alert-triangle", titulo: `Regularize ${window.Regras.plural(atrasadas.length, "parcela atrasada", "parcelas atrasadas")}`, texto: `${formatarMoeda(total)} em atraso. Priorize negociar juros antes de investir qualquer sobra.`, urgente: true });
    }
    if (saldo < 0) {
      acoes.push({ icone: "scissors", titulo: "Reequilibre o orçamento", texto: `Faltam ${formatarMoeda(Math.abs(saldo))} para fechar o mês. Pause gastos não essenciais e revise despesas fixas.`, urgente: true });
    } else if (saldo > 0 && metaReserva > reservaAtual) {
      const aporte = Math.min(saldo, Math.max(50, (metaReserva - reservaAtual) / 6));
      acoes.push({ icone: "shield-check", titulo: "Faça um aporte para a reserva", texto: `Separe cerca de ${formatarMoeda(aporte)} este mês para a reserva.`, urgente: false });
    }
    if (saldo > 0 && !atrasadas.length && metaReserva <= reservaAtual) {
      acoes.push({ icone: "trending-up", titulo: "Faça o dinheiro parado trabalhar", texto: "Depois da reserva e das dívidas caras, compare opções de baixo risco, liquidez e rentabilidade líquida.", urgente: false });
    }
    if (!acoes.length) {
      acoes.push({ icone: "check-circle", titulo: "Continue no ritmo atual", texto: "Não há alertas críticos. Revise o orçamento semanalmente e mantenha seus vencimentos em dia.", urgente: false });
    }
    return acoes.slice(0, 3);
  }

  function renderPlanoAcao() {
    const el = document.getElementById("assistente-acoes");
    if (!el) return;
    // um proximo passo so: o primeiro (mais urgente) da lista
    el.innerHTML = gerarPlanoAcao().slice(0, 1).map((acao) => `
      <div class="acao-financeira ${acao.urgente ? "urgente" : ""}">
        <div class="acao-financeira-icone"><i data-lucide="${escapeHtml(acao.icone)}" class="icon icon-sm"></i></div>
        <div><strong>${escapeHtml(acao.titulo)}</strong><span>${escapeHtml(acao.texto)}</span></div>
      </div>`).join("");
    if (window.lucide) lucide.createIcons();
  }

  // 4. Reserva: quanto tem, quanto falta e o controle "Guardar por mês"
  function renderReserva() {
    const el = document.getElementById("assistente-reserva");
    if (!el) return;
    const pct = percentualReserva();
    const atual = orcamento.reservaAtual || 0;
    const meta = orcamento.metaReserva || 0;
    if (meta <= 0) {
      el.innerHTML = `
        <div class="assistente-texto"><b>${formatarMoeda(atual)}</b> guardados</div>
        <div class="assistente-apoio">Defina a reserva desejada na aba Orçamento.</div>`;
      return;
    }
    const falta = Math.max(0, meta - atual);
    el.innerHTML = `
      <div class="assistente-texto"><b>${formatarMoeda(atual)}</b> de ${formatarMoeda(meta)} ·
        ${falta > 0 ? `faltam ${formatarMoeda(falta)}` : `<span class="meta-atingida">meta atingida</span>`}</div>
      <div class="progresso-barra" role="progressbar" aria-label="Reserva" aria-valuenow="${Math.round(pct)}" aria-valuemin="0" aria-valuemax="100">
        <div class="progresso-preenchimento" style="width:${pct}%"></div>
      </div>`;
  }

  window.recalcularSimulacao = (extra = 0) => {
    renderSimulacaoExtra(parseFloat(extra) || 0);
  };

  function atualizarSliderMax() {
    const slider = document.getElementById("extraQuitacaoSlider");
    if (!slider) return;
    // o teto do controle e a sobra real do mes, nao um valor fixo
    slider.max = Math.max(50, Math.ceil(Math.max(0, saldoDisponivel()) / 50) * 50);
  }

  // resposta do controle em texto: quanto a reserva terá em 6 meses e quando completa
  function renderSimulacaoExtra(extra) {
    const el = document.getElementById("simulacao-extra");
    if (!el) return;
    if (!extra || extra <= 0) {
      el.textContent = "Mova o controle para ver quanto a reserva terá em 6 meses.";
      return;
    }
    const atual = orcamento.reservaAtual || 0;
    const meta = orcamento.metaReserva || 0;
    const falta = Math.max(0, meta - atual);
    let texto = `Em 6 meses a reserva terá <b>${formatarMoeda(atual + extra * 6)}</b>.`;
    if (falta > 0) {
      const n = Math.ceil(falta / extra);
      const alvo = new Date();
      alvo.setMonth(alvo.getMonth() + n);
      texto += ` Completa em ${alvo.toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}.`;
    }
    el.innerHTML = texto;
  }

  // ─── Orcamento form ────────────────────────────────────────────────────────

  function preencherFormulario() {
    const rm = document.getElementById("rendaMensal");
    const me = document.getElementById("metaEconomia");
    const mr = document.getElementById("metaReserva");
    const ra = document.getElementById("reservaAtual");
    if (rm) rm.value = orcamento.rendaMensal || "";
    if (me) me.value = orcamento.metaEconomia || "";
    if (mr) mr.value = orcamento.metaReserva || "";
    if (ra) ra.value = orcamento.reservaAtual || "";
  }

  function carregarPreferenciaNotificacao() {
    const select = document.getElementById("antecedenciaNotificacao");
    let valor = localStorage.getItem("antecedenciaNotificacao") || "1";
    if (window.Android && typeof window.Android.getAntecedenciaNotificacao === "function") {
      valor = String(window.Android.getAntecedenciaNotificacao());
    }
    valor = ["0", "1", "3", "7"].includes(valor) ? valor : "1";
    if (select) select.value = valor;
    const configSelect = document.getElementById("configAntecedenciaNotificacao");
    if (configSelect) configSelect.value = valor;
  }

  window.salvarPreferenciaNotificacao = (valor) => {
    const dias = [0, 1, 3, 7].includes(Number(valor)) ? Number(valor) : 1;
    localStorage.setItem("antecedenciaNotificacao", String(dias));
    const assistenteSelect = document.getElementById("antecedenciaNotificacao");
    const configSelect = document.getElementById("configAntecedenciaNotificacao");
    if (assistenteSelect) assistenteSelect.value = String(dias);
    if (configSelect) configSelect.value = String(dias);
    if (window.Android && typeof window.Android.salvarAntecedenciaNotificacao === "function") {
      window.Android.salvarAntecedenciaNotificacao(dias);
    }
    if (window.mostrarToast) window.mostrarToast("Preferência de lembrete salva", "sucesso");
  };

  window.carregarPreferenciaNotificacao = carregarPreferenciaNotificacao;

  window.salvarOrcamento = () => {
    orcamento.rendaMensal = parseFloat(document.getElementById("rendaMensal")?.value) || 0;
    orcamento.metaEconomia = parseFloat(document.getElementById("metaEconomia")?.value) || 0;
    orcamento.metaReserva = parseFloat(document.getElementById("metaReserva")?.value) || 0;
    orcamento.reservaAtual = parseFloat(document.getElementById("reservaAtual")?.value) || 0;
    renderOrcamentoUI(); // resumo atualiza na hora; persistencia vai no debounce
    debounceSalvar();
  };

  // resumo que acompanha a rolagem da aba Orcamento e atualiza ao digitar
  function renderResumoOrcamento() {
    const el = document.getElementById("orcamento-resumo");
    if (!el) return;
    const renda = totalRenda();
    const parc = parcelaMensalTotal();
    const desp = totalDespesasFixas();
    const sobra = renda - parc - desp;
    const cor = sobra >= 0 ? "var(--success)" : "var(--danger)";
    el.innerHTML = `
      <span style="color:var(--text-secondary)">Renda <b style="color:var(--text)">${formatarMoeda(renda)}</b></span>
      <span style="color:var(--text-secondary)"> − parcelas ${formatarMoeda(parc)}</span>
      <span style="color:var(--text-secondary)"> − despesas ${formatarMoeda(desp)}</span>
      <b style="color:${cor}"> = sobra ${formatarMoeda(sobra)}</b>`;
  }

  // sugestao de meta de economia = metade da sobra, arredondada
  function renderMetaSugestao() {
    const el = document.getElementById("metaSugestao");
    if (!el) return;
    const sobra = saldoDisponivel();
    if (sobra <= 0) { el.textContent = ""; return; }
    const sugestao = Math.floor(sobra / 2 / 10) * 10;
    el.textContent = sugestao > 0
      ? `Com a sobra atual, até ${formatarMoeda(sugestao)} por mês cabe sem apertar.`
      : "";
  }

  function renderOrcamentoUI() {
    renderResumoOrcamento();
    renderMetaSugestao();
    // valor da renda em reais, embaixo do campo numérico
    const rf = document.getElementById("rendaFormatada");
    if (rf) rf.textContent = orcamento.rendaMensal ? formatarMoeda(orcamento.rendaMensal) : "";
  }

  function renderizarDespesas() {
    const lista = document.getElementById("despesas-lista");
    if (!lista) return;
    const desp = orcamento.despesas || [];
    if (desp.length === 0) {
      lista.innerHTML = `<p style="color:var(--text-secondary);font-size:13px;padding:8px 0">Nenhuma despesa cadastrada.</p>`;
      return;
    }

    const itens = desp.map((d, i) => ({ d, i, divida: dividaVinculadaDespesa(d) }));
    const normais = itens.filter((x) => !x.divida);
    const duplicadas = itens.filter((x) => x.divida);
    const rotulo = (d) => escapeHtml(window.rotuloCategoria ? window.rotuloCategoria(d.categoria) : d.categoria || "");
    const btnRemover = (i) => `
      <button type="button" class="despesa-remover" onclick="removerDespesa(${i})" aria-label="Excluir ${escapeHtml(desp[i].nome)}">
        <i data-lucide="x" class="icon icon-sm"></i>
      </button>`;

    const linhaNormal = ({ d, i }) => `
      <div class="despesa-item">
        <div>
          <div class="despesa-nome">${escapeHtml(d.nome)}</div>
          <div class="despesa-cat">${rotulo(d)}</div>
        </div>
        <div style="display:flex;align-items:center;gap:10px">
          <span class="despesa-valor">${formatarMoeda(d.valor)}</span>
          ${btnRemover(i)}
        </div>
      </div>`;

    const linhaDup = ({ d, i, divida }) => {
      // casou por nome mas ainda nao gravou o vinculo: sugerir em vez de decidir sozinho
      const sugerir = !d.dividaId;
      const aviso = sugerir
        ? `<div style="font-size:12px;margin-top:4px;color:var(--text-secondary)">Parece ser a dívida <b style="color:var(--text)">${escapeHtml(divida.nome)}</b>. <button type="button" onclick="vincularDespesa(${i},'${escapeHtml(divida.id)}')" style="background:none;border:none;color:var(--primary);cursor:pointer;padding:0;font:inherit;text-decoration:underline">Vincular</button></div>`
        : `<div class="despesa-aviso" style="color:var(--warning,#e3a54e);font-size:12px;margin-top:4px">Já cadastrada como dívida — não contada em dobro.</div>`;
      return `
      <div class="despesa-item">
        <div>
          <div class="despesa-nome">${escapeHtml(d.nome)}</div>
          <div class="despesa-cat">${rotulo(d)}</div>
          ${aviso}
        </div>
        <div style="display:flex;align-items:center;gap:10px">
          <span class="despesa-valor" style="text-decoration:line-through;opacity:.6">${formatarMoeda(d.valor)}</span>
          ${btnRemover(i)}
        </div>
      </div>`;
    };

    lista.innerHTML = `
      <div class="despesas-itens">
        ${normais.map(linhaNormal).join("")}
        ${duplicadas.length ? `
          <details style="margin-top:8px">
            <summary style="cursor:pointer;font-size:13px;color:var(--text-secondary);padding:6px 0">${duplicadas.length} ${duplicadas.length === 1 ? "despesa já contada" : "despesas já contadas"} nas dívidas</summary>
            ${duplicadas.map(linhaDup).join("")}
          </details>` : ""}
      </div>`;
    if (window.lucide) lucide.createIcons();
  }

  window.vincularDespesa = (i, dividaId) => {
    if (!orcamento.despesas || !orcamento.despesas[i]) return;
    orcamento.despesas[i].dividaId = dividaId;
    persistirOrcamento();
    renderizarDespesas();
    renderOrcamentoUI();
    renderTudo();
  };

  function renderizarRendasExtras() {
    const lista = document.getElementById("rendas-extras-lista");
    if (!lista) return;
    const extras = orcamento.rendasExtras || [];
    if (extras.length === 0) { lista.innerHTML = ""; return; }
    lista.innerHTML = extras
      .map(
        (r, i) => `
      <div style="display:flex;gap:8px;align-items:center">
        <input type="text" value="${escapeHtml(r.nome)}" placeholder="Descricao"
          style="flex:2;padding:8px;border:1px solid var(--border);border-radius:8px;background:var(--input-bg);color:var(--text);font-size:14px"
          onchange="editarRendaExtra(${i},'nome',this.value)">
        <input type="number" value="${escapeHtml(String(r.valor ?? ''))}" placeholder="Valor"
          style="flex:1;padding:8px;border:1px solid var(--border);border-radius:8px;background:var(--input-bg);color:var(--text);font-size:14px"
          onchange="editarRendaExtra(${i},'valor',parseFloat(this.value)||0)">
        <button onclick="removerRendaExtra(${i})" style="background:none;border:none;color:var(--danger);cursor:pointer;padding:4px;display:flex">
          <i data-lucide="x" style="width:14px;height:14px;stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"></i>
        </button>
      </div>`
      )
      .join("");
    if (window.lucide) lucide.createIcons();
  }

  // monta o seletor "Isso ja esta nas suas dividas?" com as dividas ativas
  function preencherVinculoDespesa() {
    const sel = document.getElementById("despesaVinculo");
    if (!sel) return;
    const ativas = dividasAtivas();
    sel.innerHTML =
      `<option value="">Não, é uma despesa à parte</option>` +
      ativas.map((d) => `<option value="${escapeHtml(d.id)}">Sim — ${escapeHtml(d.nome)}</option>`).join("");
  }

  window.adicionarDespesa = () => {
    document.getElementById("despesaNome").value = "";
    document.getElementById("despesaValor").value = "";
    document.getElementById("despesaCategoria").value = "";
    preencherVinculoDespesa();
    document.getElementById("modalDespesa").style.display = "flex";
    setTimeout(() => document.getElementById("despesaNome").focus(), 100);
  };

  window.confirmarDespesa = () => {
    const nome = document.getElementById("despesaNome").value.trim();
    const valor = parseFloat(document.getElementById("despesaValor").value);
    const categoria = document.getElementById("despesaCategoria").value;
    const dividaId = document.getElementById("despesaVinculo")?.value || "";
    if (!nome || isNaN(valor) || valor <= 0) return;
    const nova = { nome, valor, categoria };
    if (dividaId) nova.dividaId = dividaId;
    (orcamento.despesas = orcamento.despesas || []).push(nova);
    document.getElementById("modalDespesa").style.display = "none";
    persistirOrcamento();
    renderizarDespesas();
    renderOrcamentoUI();
    renderTudo();
  };

  window.removerDespesa = (i) => {
    const desp = orcamento.despesas || [];
    const nome = desp[i]?.nome || "esta despesa";
    if (!confirm(`Excluir "${nome}"?`)) return;
    orcamento.despesas.splice(i, 1);
    persistirOrcamento();
    renderizarDespesas();
    renderOrcamentoUI();
    renderTudo();
  };

  window.adicionarRendaExtra = () => {
    (orcamento.rendasExtras = orcamento.rendasExtras || []).push({ nome: "", valor: 0 });
    renderizarRendasExtras();
  };

  window.editarRendaExtra = (i, campo, valor) => {
    orcamento.rendasExtras[i][campo] = valor;
    persistirOrcamento();
    renderOrcamentoUI();
    renderTudo();
  };

  window.removerRendaExtra = (i) => {
    const extras = orcamento.rendasExtras || [];
    const nome = extras[i]?.nome || "esta renda";
    if (!confirm(`Excluir "${nome}"?`)) return;
    orcamento.rendasExtras.splice(i, 1);
    persistirOrcamento();
    renderizarRendasExtras();
    renderOrcamentoUI();
    renderTudo();
  };

  // ─── Tabs ──────────────────────────────────────────────────────────────────

  // achado 12: atalho para a aba Orcamento a partir da Simulacao
  window.irParaOrcamento = () => {
    const btn = document.getElementById("tab-orcamento");
    if (btn) window.abrirTabAssistente("orcamento", btn);
  };

  window.abrirTabAssistente = (tab, btn) => {
    document.querySelectorAll(".assistente-tab").forEach((b) => {
      b.classList.remove("ativo");
      b.setAttribute("aria-selected", "false");
    });
    document.querySelectorAll(".assistente-painel").forEach((p) => p.classList.remove("ativo"));
    btn.classList.add("ativo");
    btn.setAttribute("aria-selected", "true");
    document.getElementById("painel-" + tab)?.classList.add("ativo");
    // aba Chat: a página não rola, só a conversa (CSS em .assistente-modo-chat)
    document.getElementById("assistenteScreen")?.classList.toggle("assistente-modo-chat", tab === "chat");
    if (tab === "orcamento") renderOrcamentoUI();
    if (tab === "visao") renderTudo();
    if (tab === "chat") {
      renderChatPerguntas();
      personalizarSaudacaoChat();
      if (window.lucide) lucide.createIcons();
      rolarChatParaFim();
    }
  };


  // --- Chat IA (Groq via Cloudflare Worker) ---

  // URL fixa: o ID token do usuário só pode ir para o nosso Worker
  const WORKER_URL = 'https://groq-proxy.bahiacruz0.workers.dev';
  let historicoMensagensChat = [];

  try { localStorage.removeItem('groq_worker_url'); } catch (e) {}

  function getWorkerUrl() {
    return WORKER_URL;
  }

  // Chamado no logout/troca de conta: a conversa não pode passar para o próximo usuário
  window.limparChatAssistente = () => {
    historicoMensagensChat = [];
    renderChatPerguntas();
    const c = document.getElementById('chatMensagens');
    if (c) c.innerHTML = '';
    garantirSaudacaoChat();
  };

  // perguntas prontas geradas dos dados reais, trocadas conforme a situacao
  function gerarPerguntasChat() {
    const perguntas = [];
    const hoje = new Date();
    const proxMes = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 1);
    const nomeProxMes = proxMes.toLocaleDateString("pt-BR", { month: "long" });
    const sobra = saldoDisponivel();
    const faltaReserva = Math.max(0, (orcamento.metaReserva || 0) - (orcamento.reservaAtual || 0));
    const fim = ultimaParcelaPendente();

    perguntas.push(`Como me organizar para ${nomeProxMes}?`);
    if (faltaReserva > 0) perguntas.push("Quanto guardar para completar a reserva?");
    if (sobra > 0) perguntas.push("O que fazer com a minha folga do mês?");
    if (fim) perguntas.push("Como me preparo para quando as parcelas acabarem?");
    if (perguntas.length < 3) perguntas.push("Como montar minha reserva de emergência?");
    return perguntas.slice(0, 4);
  }

  function renderChatPerguntas() {
    const el = document.getElementById("chatPerguntas");
    if (!el) return;
    if (historicoMensagensChat.length) { el.innerHTML = ""; el.hidden = true; return; }
    el.hidden = false;
    el.innerHTML = gerarPerguntasChat()
      .map(
        (q) =>
          `<button class="chip" type="button" onclick="window.enviarPerguntaChip('${q.replace(/'/g, "\\'")}')">${escapeHtml(q)}</button>`,
      )
      .join("");
  }

  // a conversa sempre começa pela saudação (some ao limpar o chat no login/logout)
  function garantirSaudacaoChat() {
    const c = document.getElementById("chatMensagens");
    if (!c || document.getElementById("chatSaudacao")) return;
    const w = document.createElement("div");
    w.className = "chat-mensagem assistente";
    w.innerHTML = '<div class="chat-avatar"><i data-lucide="bot" class="icon icon-sm"></i></div><div class="chat-balao" id="chatSaudacao"></div>';
    c.prepend(w);
    if (window.lucide) lucide.createIcons({ nodes: [w] });
  }

  function personalizarSaudacaoChat() {
    garantirSaudacaoChat();
    const el = document.getElementById("chatSaudacao");
    if (!el) return;
    const u = window.getCurrentUser && window.getCurrentUser();
    const nome = u && u.displayName ? u.displayName.trim().split(/\s+/)[0] : "";
    const parc = totalParcelas();
    const saud = nome ? `Oi, ${escapeHtml(nome)}! ` : "Oi! ";
    const vi = parc > 0 ? `Vi suas ${parc} parcelas e sua renda. ` : "";
    el.innerHTML = `${saud}${vi}Em que posso ajudar?`;
  }

  function coletarContextoFinanceiro() {
    const renda = totalRenda();
    const despesas = totalDespesasFixas();
    const dividas = totalDividasPendentes();
    const parcelas = parcelaMensalTotal();
    const saldo = saldoDisponivel();
    const gasto = gastoHoje();

    const fmt = (v) => typeof window.formatarMoeda === 'function'
      ? window.formatarMoeda(v)
      : 'R$ ' + v.toFixed(2);

    const listaDiv = (window.getDividas ? window.getDividas() : [])
      .filter(d => d.status !== 'paga')
      .slice(0, 8)
      .map(d => {
        const nome = d.nome || d.descricao || 'Divida';
        const val = fmt(d.valorTotal || d.valor || 0);
        const parc = d.recorrente
          ? ' por mes (recorrente)'
          : d.parcelas ? ' -- ' + d.parcelas.length + 'x' : '';
        return '* ' + nome + ': ' + val + parc;
      })
      .join('\n');

    return [
      'Contexto financeiro do usuario:',
      '- Renda mensal total: ' + fmt(renda),
      '- Despesas fixas: ' + fmt(despesas),
      '- Total em dividas pendentes: ' + fmt(dividas),
      '- Parcelas mensais: ' + fmt(parcelas),
      '- Saldo disponivel estimado: ' + fmt(saldo),
      '- Gasto hoje: ' + fmt(gasto),
      '',
      'Dividas em aberto:',
      listaDiv || 'Nenhuma divida cadastrada.'
    ].join('\n');
  }

  function rolarChatParaFim() {
    const c = document.getElementById('chatMensagens');
    if (c) c.scrollTop = c.scrollHeight;
  }

  function adicionarMensagemNaTela(texto, autor) {
    const container = document.getElementById('chatMensagens');
    if (!container) return null;

    const wrapper = document.createElement('div');
    wrapper.className = 'chat-mensagem ' + autor;

    const avatar = document.createElement('div');
    avatar.className = 'chat-avatar';
    avatar.innerHTML = autor === 'assistente'
      ? '<i data-lucide="bot" class="icon icon-sm"></i>'
      : '<i data-lucide="user" class="icon icon-sm"></i>';

    const balao = document.createElement('div');
    balao.className = 'chat-balao';
    balao.innerHTML = escapeHtml(texto)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\n/g, '<br>');

    wrapper.appendChild(avatar);
    wrapper.appendChild(balao);
    container.appendChild(wrapper);

    if (window.lucide) lucide.createIcons({ nodes: [avatar] });
    rolarChatParaFim();
    return balao;
  }

  // Firebase ID token para o Worker: SDK web, ou o login nativo do app Android
  async function obterIdToken() {
    const u = window.firebase && firebase.auth().currentUser;
    if (u) return u.getIdToken();
    if (window.Android && typeof Android.getIdToken === 'function') {
      return Android.getIdToken() || null;
    }
    return null;
  }

  window.enviarPerguntaChip = (texto) => {
    const input = document.getElementById('chatInput');
    if (input) { input.value = texto; input.focus(); }
    window.enviarMensagemChat();
  };

  window.enviarMensagemChat = async () => {
    const workerUrl = getWorkerUrl();
    const input = document.getElementById('chatInput');
    const btnEnviar = document.getElementById('btnEnviarChat');
    if (!input) return;

    const mensagem = input.value.trim();
    if (!mensagem) return;

    adicionarMensagemNaTela(mensagem, 'usuario');
    input.value = '';
    if (btnEnviar) btnEnviar.disabled = true;

    historicoMensagensChat.push({ role: 'user', content: mensagem });
    renderChatPerguntas();

    // Indicador de digitacao
    const container = document.getElementById('chatMensagens');
    const typing = document.createElement('div');
    typing.className = 'chat-mensagem assistente chat-typing';
    const dot = '<span style="width:7px;height:7px;border-radius:50%;background:var(--text-secondary);display:inline-block"></span>';
    typing.innerHTML =
      '<div class="chat-avatar"><i data-lucide="bot" class="icon icon-sm"></i></div>' +
      '<div class="chat-balao" style="display:flex;gap:5px;align-items:center">' + dot + dot + dot + '</div>';
    if (container) container.appendChild(typing);
    if (window.lucide) lucide.createIcons({ nodes: [typing] });
    rolarChatParaFim();

    try {
      const idToken = await obterIdToken();
      if (!idToken) throw new Error('Faca login novamente para usar o assistente.');

      const contexto = coletarContextoFinanceiro();
      const resp = await fetch(workerUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + idToken,
        },
        body: JSON.stringify({
          contexto: contexto,
          historico: historicoMensagensChat.slice(-10),
        }),
      });

      if (container && typing.parentNode === container) container.removeChild(typing);

      if (!resp.ok) {
        const errJson = await resp.json().catch(() => ({}));
        throw new Error(errJson.error || 'HTTP ' + resp.status);
      }

      const data = await resp.json();
      const resposta = data.resposta || data.content || 'Nao obtive resposta.';
      adicionarMensagemNaTela(resposta, 'assistente');
      historicoMensagensChat.push({ role: 'assistant', content: resposta });

    } catch (err) {
      if (container && typing.parentNode === container) container.removeChild(typing);
      adicionarMensagemNaTela(
        'Erro ao conectar: ' + err.message + '\n\nVerifique a URL do Worker.',
        'assistente'
      );
      console.error('[Chat IA]', err);
    } finally {
      if (btnEnviar) btnEnviar.disabled = false;
      if (input) input.focus();
    }
  };

  // ─── Entry point ───────────────────────────────────────────────────────────

  function renderTudo() {
    renderSobraMes();
    renderProximosMeses();
    renderPlanoAcao();
    renderReserva();
    atualizarSliderMax();
    const slider = document.getElementById("extraQuitacaoSlider");
    renderSimulacaoExtra(slider ? parseFloat(slider.value) || 0 : 0);
    if (window.lucide) lucide.createIcons();
  }

  window.iniciarAssistente = async () => {
    await carregarOrcamento();
    carregarPreferenciaNotificacao();
    renderTudo();
    renderChatPerguntas();
    personalizarSaudacaoChat();
  };
})();
