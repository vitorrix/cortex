/* ============================================================================
   CÓRTEX · resumo mensal gravado pela Secretina
   ----------------------------------------------------------------------------
   ONDE COLAR: em secretina-dashboard.html, no segundo <script> (o que NÃO é
   type="module"), logo DEPOIS da linha:
       window.renderHome = window.renderHome || function(){};
   e ANTES de "// ── SESSION TIMER ──".

   O QUE FAZ: monta e grava UM documento por mês em
       users/{uid}/resumo/AAAA-MM
   com os números do MÊS ATUAL (não do mês que você está olhando na tela).
   Usa as próprias funções da Secretina, para os números baterem:
     saldo/entradas/saídas  -> mesma conta do renderHome (lancMesCaixa + getSaldoInicial)
     total investido        -> calcValorInvestimento
     faturas de cartão      -> calcularSituacaoFatura (falta pagar)
     contas fixas           -> STATE.contasFixas

   O QUE NÃO FAZ: não altera nenhuma função existente (só "embrulha" renderHome
   e renderFinanceiro para saber quando algo mudou), não escreve em nenhuma outra
   coleção, não mostra toast nem alerta: se falhar, só avisa no console.

   REGRA DO FIRESTORE: precisa liberar escrita do dono em users/{uid}/resumo/{doc}.
   Sem isso a gravação falha com permission-denied (só aparece no console).
   ============================================================================ */
(function () {
  var ESPERA_MS = 4000;           // espera as telas terminarem de atualizar
  var timer = null, ultimaAssinatura = '';

  var r2 = function (n) { return Math.round((Number(n) || 0) * 100) / 100; };
  var pad = function (n) { return String(n).padStart(2, '0'); };
  var ymd = function (d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  var somar = function (arr, tipos) {
    return arr.filter(function (l) { return tipos.indexOf(l.tipo) >= 0; })
              .reduce(function (a, b) { return a + (parseFloat(b.valor) || 0); }, 0);
  };
  // dia "dia" do mês (ano, mes0), sem vazar para o mês seguinte (31 em fevereiro -> 28/29)
  var diaNoMes = function (ano, mes0, dia) {
    var ultimo = new Date(ano, mes0 + 1, 0).getDate();
    return new Date(ano, mes0, Math.min(dia, ultimo));
  };

  function montarResumo() {
    var S = window.STATE;
    if (!S || !Array.isArray(S.lancamentos)) return null;

    var hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    var mes = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
    var mesKey = window.getMesKey(mes);

    // ---- caixa do mês (idêntico ao renderHome) ----
    var caixa = lancMesCaixa(mes);
    var entradas = somar(caixa, ['entrada', 'resgate_investimento']);
    var saidas = somar(caixa, ['saida', 'pagamento_fatura']);
    var saldoInicial = getSaldoInicial(mes);
    var saldo = saldoInicial + entradas - saidas;

    // ---- total investido ----
    var totalInvestido = (S.investimentos || []).reduce(function (a, i) { return a + calcValorInvestimento(i); }, 0);

    // ---- contas a vencer ----
    var itens = [];

    // Faturas de cartão: fatura do mês anterior, do atual e do próximo, se ainda falta pagar.
    // Vencimento: se o dia de vencimento é depois do fechamento, vence no próprio mês da fatura;
    // senão vence no mês seguinte.
    (S.cartoes || []).forEach(function (c) {
      [-1, 0, 1].forEach(function (off) {
        var ref = new Date(mes.getFullYear(), mes.getMonth() + off, 1);
        var sit = calcularSituacaoFatura(c, window.getMesKey(ref));
        if (!(sit.faltaPagar > 0.005)) return;
        var fech = c.fechamento || 1, venc = c.vencimento || 1;
        var dueMes0 = ref.getMonth() + (venc > fech ? 0 : 1);
        var due = diaNoMes(ref.getFullYear(), dueMes0, venc);
        itens.push({ tipo: 'fatura', nome: 'Fatura ' + c.nome, valor: r2(sit.faltaPagar),
                     venc: ymd(due), dias: Math.round((due - hoje) / 86400000) });
      });
    });

    // Contas fixas (grupo|||item -> {dia, valor}). A Secretina não marca conta fixa como paga;
    // uso como sinal de "paga" existir uma saída do mesmo item/grupo no mês da ocorrência.
    var lancsMes = lancMesFatura(mes);
    Object.keys(S.contasFixas || {}).forEach(function (key) {
      var cf = S.contasFixas[key]; if (!cf || !cf.dia) return;
      var partes = key.split('|||'), g = (S.grupos || []).find(function (x) { return x.id === partes[0]; });
      if (!g) return;
      var item = partes[1];
      var due = diaNoMes(hoje.getFullYear(), hoje.getMonth(), cf.dia);
      if (due < hoje) due = diaNoMes(hoje.getFullYear(), hoje.getMonth() + 1, cf.dia);   // próxima ocorrência
      var noMesAtual = due.getMonth() === hoje.getMonth();
      var paga = noMesAtual && lancsMes.some(function (l) { return l.tipo === 'saida' && l.item === item && l.grupo === g.nome; });
      if (paga) return;
      var valor = parseFloat((S.orcamento || {})[key]) || cf.valor || 0;
      itens.push({ tipo: 'conta_fixa', nome: item, valor: r2(valor), venc: ymd(due), dias: Math.round((due - hoje) / 86400000) });
    });

    itens.sort(function (a, b) { return a.venc.localeCompare(b.venc) || a.nome.localeCompare(b.nome); });
    var soma = function (arr) { return { qtd: arr.length, total: r2(arr.reduce(function (a, b) { return a + b.valor; }, 0)) }; };
    var ate = function (n) { return itens.filter(function (i) { return i.dias >= 0 && i.dias <= n; }); };

    return {
      mes: mesKey,
      saldo: r2(saldo), entradas: r2(entradas), saidas: r2(saidas), saldoInicial: r2(saldoInicial),
      totalInvestido: r2(totalInvestido),
      aVencer5: soma(ate(5)), aVencer30: soma(ate(30)),
      atrasadas: soma(itens.filter(function (i) { return i.dias < 0; })),
      proximas: ate(30).slice(0, 10),
      origem: 'secretina'
    };
  }

  async function gravar() {
    try {
      if (!window._uid || !window._setDoc || !window._doc || !window._db) return;
      var r = montarResumo(); if (!r) return;
      var assinatura = JSON.stringify(r);
      if (assinatura === ultimaAssinatura) return;            // nada mudou: não grava de novo
      r.geradoEm = window._serverTimestamp();
      await window._setDoc(window._doc(window._db, 'users', window._uid, 'resumo', r.mes), r);
      ultimaAssinatura = assinatura;
    } catch (e) { console.warn('[Córtex] resumo não gravado:', e && (e.code || e.message)); }
  }
  function agendar() { clearTimeout(timer); timer = setTimeout(gravar, ESPERA_MS); }

  // Sempre que Home ou Financeiro re-renderizam (o que acontece depois de qualquer lançamento),
  // agenda a gravação. Os wrappers chamam a função original e devolvem o mesmo resultado.
  ['renderHome', 'renderFinanceiro'].forEach(function (nome) {
    var orig = window[nome]; if (typeof orig !== 'function') return;
    window[nome] = function () { var r = orig.apply(this, arguments); agendar(); return r; };
  });
  setInterval(agendar, 15 * 60 * 1000);   // virada de dia / vencimentos mudam sem lançamento novo

  // Para conferir à mão no console: cortexResumoPreview() mostra o que seria gravado.
  window.cortexResumoPreview = montarResumo;
})();
