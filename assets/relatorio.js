/* ===== Relatório do painel: prévia na tela, PDF (pela impressão do navegador) e Excel =====
   Usa o que o painel já calculou (dash.data) e segue os filtros aplicados no momento. */
(function () {
  var SECOES = [
    ['resumo', 'Resumo e indicadores', true],
    ['mensal', 'Evolução mensal', true],
    ['equip', 'Resumo por equipamento', true],
    ['motivo', 'Motivo e tipo de atividade', true],
    ['condicao', 'Condição atual das correias', true],
    ['trocas', 'Trocas de correia', true],
    ['sap', 'Consumo por código SAP', true],
    ['lista', 'Todas as intervenções', true],
    ['conferir', 'Pontos a conferir', false]
  ];
  var CHAVE = 'ca_relatorio_secoes';
  var ROT_FILTRO = {planta: 'Planta', carc: 'Carcaça', sit: 'Situação atual', prog: 'Programação', mes: 'Mês', motivo: 'Motivo', ativ: 'Atividade', equip: 'Equipamento'};
  var COR = {PROGRAMADO: '#3D6FE0', OPORTUNIDADE: '#1FA38A', CORRETIVA: '#E59A1F', EMERGENCIA: '#E0405E'};
  var SITC = {'CRÍTICO': '#D3264A', REGULAR: '#B86F00', BOM: '#13866F', 'SEM AVALIAÇÃO': '#7A8496'};
  var XLSX_URL = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]; }); }
  function ok(id) { var d = dash.data(id); return d.status === 'ok' ? d.data : null; }
  function f1(v) { return nf1.format(Math.round((v || 0) * 10) / 10); }
  function n0(v) { return nf.format(v || 0); }
  function mesTxt(m) { return m === 'sem' ? 'Sem data' : mesLabel(m); }
  function hojeISO() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function lerEscolha() {
    var padrao = {};
    SECOES.forEach(function (s) { padrao[s[0]] = s[2]; });
    try { var g = JSON.parse(localStorage.getItem(CHAVE) || 'null'); if (g) Object.keys(padrao).forEach(function (k) { if (typeof g[k] === 'boolean') padrao[k] = g[k]; }); } catch (e) {}
    return padrao;
  }
  function salvarEscolha(o) { try { localStorage.setItem(CHAVE, JSON.stringify(o)); } catch (e) {} }

  /* ---------- Dados do relatório (mesmos números do painel, com os filtros atuais) ---------- */
  function coletar() {
    var filtrado = ok('filtrado'), kk = ok('kpis');
    if (!filtrado || !kk || !kk[0]) return null;
    var p = dash.params();
    var filtros = FILTROS.map(function (key) { return [ROT_FILTRO[key], lista(p[key]).map(function (v) { return rotuloVal(key, v); })]; }).filter(function (x) { return x[1].length; });
    var busca = String(p.busca || '').trim().toUpperCase();
    var interv = filtrado;
    if (busca) {
      var tagB = normTag(busca);
      interv = interv.filter(function (r) { return [r.equipamento, r.atividade, r.motivo, r.tipo_reparo, r.planta, r.programacao].some(function (v) { return String(v || '').indexOf(busca) >= 0 || String(v || '').indexOf(tagB) >= 0; }); });
    }
    interv = interv.slice().sort(function (a, b) { return (b.data || '').localeCompare(a.data || '') || b.linha - a.linha; });
    var datas = filtrado.map(function (r) { return r.data; }).filter(Boolean).sort();
    var meses = Array.from(new Set(filtrado.map(function (r) { return r.mes || 'sem'; }))).sort(function (a, b) { return (a === 'sem') - (b === 'sem') || a.localeCompare(b); });
    var mensal = meses.map(function (m) {
      var rs = filtrado.filter(function (r) { return (r.mes || 'sem') === m; });
      var o = {mes: m, n: rs.length, horas: d3.sum(rs, function (r) { return r.horas || 0; }), metros: d3.sum(rs, function (r) { return r.metros_aplicados || 0; }), emendas: d3.sum(rs, function (r) { return r.emendas || 0; })};
      PROGS.forEach(function (pg) { o[pg] = rs.filter(function (r) { return r.programacao === pg; }).length; });
      return o;
    });
    var equip = d3.rollups(filtrado, function (v) {
      return {planta: v[0].planta, sit: v[0].situacao_atual, n: v.length, np: v.filter(function (r) { return r.nao_planejada; }).length,
        s: v.filter(function (r) { return r.substituicao; }).length, e: v.filter(function (r) { return r.empalmo; }).length,
        emendas: d3.sum(v, function (r) { return r.emendas || 0; }), metros: d3.sum(v, function (r) { return r.metros_aplicados || 0; }), horas: d3.sum(v, function (r) { return r.horas || 0; })};
    }, function (r) { return r.equipamento; }).map(function (x) { return Object.assign({equipamento: x[0]}, x[1]); })
      .sort(function (a, b) { return b.n - a.n || b.emendas - a.emendas || a.equipamento.localeCompare(b.equipamento); });
    function porCol(col) {
      return d3.rollups(filtrado, function (v) { return {n: v.length, np: v.filter(function (r) { return r.nao_planejada; }).length, horas: d3.sum(v, function (r) { return r.horas || 0; })}; }, function (r) { return r[col] || '(em branco)'; })
        .map(function (x) { return Object.assign({k: x[0]}, x[1]); }).sort(function (a, b) { return b.n - a.n; });
    }
    var equipe = Array.from(document.querySelectorAll('#equipe > div')).map(function (d) { return [d.querySelector('dt').textContent, d.querySelector('dd').textContent]; });
    var resp = document.querySelector('.ca-client-r b');
    var sync = document.getElementById('sync-txt');
    return {
      p: p, filtros: filtros, busca: busca, k: kk[0], datas: datas, mensal: mensal, equip: equip,
      motivo: porCol('motivo'), ativ: porCol('atividade'),
      cond: ok('condicao_f') || [], trocas: ok('trocas') || [], sap: ok('consumo_sap') || [], interv: interv, alertas: ok('alertas') || [],
      equipe: equipe, responsavel: resp ? resp.textContent : '', leitura: sync ? sync.textContent : '',
      emitido: new Date()
    };
  }

  /* ---------- Folha em HTML ---------- */
  function cel(v) {
    if (v == null) return '<td class="m">—</td>';
    if (typeof v === 'object') return '<td' + (v.c ? ' class="' + v.c + '"' : '') + '>' + (v.h != null ? v.h : esc(v.t == null || v.t === '' ? '—' : v.t)) + '</td>';
    return '<td>' + esc(v === '' ? '—' : v) + '</td>';
  }
  function tabela(cab, linhas, rodape, vazioMsg) {
    if (!linhas.length) return '<p class="rp-empty">' + esc(vazioMsg || 'Nada com os filtros atuais.') + '</p>';
    var h = '<div class="rp-wrap"><table class="rp-t"><thead><tr>' + cab.map(function (c) { return '<th' + (c[1] ? ' class="' + c[1] + '"' : '') + '>' + esc(c[0]) + '</th>'; }).join('') + '</tr></thead><tbody>';
    h += linhas.map(function (l) { return '<tr>' + l.map(cel).join('') + '</tr>'; }).join('');
    h += '</tbody>';
    if (rodape) h += '<tfoot><tr>' + rodape.map(cel).join('') + '</tr></tfoot>';
    return h + '</table></div>';
  }
  function barra(v, max) { return {c: 'n rp-bar-c', h: esc(f1(v)) + (v ? '<i style="width:calc((100% - 16px) * ' + (v / (max || 1)).toFixed(4) + ')"></i>' : '')}; }
  function secao(id, titulo, nota, corpo) {
    return '<section class="rp-sec" data-sec="' + id + '"><h3>' + esc(titulo) + '</h3>' + (nota ? '<p class="rp-note">' + esc(nota) + '</p>' : '') + corpo + '</section>';
  }
  function graficoMensal(mensal) {
    var dados = mensal.filter(function (m) { return m.mes !== 'sem'; });
    if (!dados.length) return '';
    var W = 1000, H = 210, M = {t: 22, r: 8, b: 24, l: 36};
    var x = d3.scaleBand().domain(dados.map(function (d) { return d.mes; })).range([M.l, W - M.r]).padding(0.3);
    var y = d3.scaleLinear().domain([0, d3.max(dados, function (d) { return d.n; }) || 1]).nice(4).range([H - M.b, M.t]);
    var svg = d3.create('svg').attr('viewBox', '0 0 ' + W + ' ' + H).attr('role', 'img').attr('aria-label', 'Intervenções por mês e programação');
    y.ticks(4).forEach(function (t) {
      svg.append('line').attr('x1', M.l).attr('x2', W - M.r).attr('y1', y(t)).attr('y2', y(t)).attr('stroke', '#E6E9EF');
      svg.append('text').attr('x', M.l - 6).attr('y', y(t)).attr('dy', '0.35em').attr('text-anchor', 'end').text(nf.format(t));
    });
    d3.stack().keys(PROGS)(dados).forEach(function (camada) {
      camada.forEach(function (s) {
        if (s[1] <= s[0]) return;
        svg.append('rect').attr('x', x(s.data.mes)).attr('width', x.bandwidth()).attr('y', y(s[1])).attr('height', Math.max(0, y(s[0]) - y(s[1]) - 1)).attr('fill', COR[camada.key]);
      });
    });
    dados.forEach(function (d) {
      if (d.n) svg.append('text').attr('class', 'rp-v').attr('x', x(d.mes) + x.bandwidth() / 2).attr('y', y(d.n) - 5).attr('text-anchor', 'middle').text(nf.format(d.n));
      svg.append('text').attr('x', x(d.mes) + x.bandwidth() / 2).attr('y', H - 8).attr('text-anchor', 'middle').text(mesLabel(d.mes));
    });
    var leg = '<div class="rp-leg">' + PROGS.map(function (pg) { return '<span><i style="background:' + COR[pg] + '"></i>' + esc(cap(pg)) + '</span>'; }).join('') + '</div>';
    return leg + '<div class="rp-chart">' + svg.node().outerHTML + '</div>';
  }

  function montarFolha(D) {
    var k = D.k;
    var per = D.datas.length ? dataBR(D.datas[0]) + ' a ' + dataBR(D.datas[D.datas.length - 1]) : '—';
    var emit = D.emitido.toLocaleDateString('pt-BR') + ' às ' + D.emitido.toLocaleTimeString('pt-BR', {hour: '2-digit', minute: '2-digit'});
    var filtrosTxt = D.filtros.length ? D.filtros.map(function (f) { return f[0] + ': ' + f[1].join(', '); }).join(' · ') : 'Nenhum (todos os registros)';
    var h = '';
    h += '<header class="rp-head"><img src="assets/logo-alfa.png" alt="Alfa Transportadores">';
    h += '<div class="rp-cli"><span>Cliente</span><img src="assets/logo-eurochem.svg" alt="EuroChem"><span>Unidade Serra do Salitre</span>' + (D.responsavel ? '<span>Responsável: <b>' + esc(D.responsavel) + '</b></span>' : '') + '</div></header>';
    h += '<div class="rp-body"><h1 class="rp-title">Relatório de correias transportadoras</h1>';
    h += '<dl class="rp-meta"><div><dt>Período dos registros</dt><dd>' + esc(per) + '</dd></div><div><dt>Emitido em</dt><dd>' + esc(emit) + '</dd></div>';
    D.equipe.forEach(function (e) { h += '<div><dt>' + esc(e[0]) + '</dt><dd>' + esc(e[1]) + '</dd></div>'; });
    h += '<div class="rp-wide"><dt>Filtros aplicados</dt><dd>' + esc(filtrosTxt) + '</dd></div></dl>';

    // Resumo
    var topEq = D.equip[0];
    var topTroca = D.trocas[0];
    var resumo = '<p class="rp-take">Com os filtros aplicados são <b>' + n0(k.intervencoes) + '</b> intervenções em <b>' + n0(k.equipamentos) + '</b> equipamentos, e <b>' + esc(f1(k.pct_nao_planejadas)) + '%</b> delas foram não planejadas. Foram feitas <b>' + n0(k.emendas) + '</b> emendas e aplicados <b>' + esc(f1(k.metros_aplicados)) + ' m</b> de correia.' +
      (topEq ? ' O equipamento com mais intervenções é <b>' + esc(topEq.equipamento) + '</b> (' + n0(topEq.n) + ')' : '') +
      (topTroca ? ', e a correia mais trocada é <b>' + esc(topTroca.equipamento) + '</b> (' + n0(topTroca.trocas) + (topTroca.trocas === 1 ? ' troca' : ' trocas') + ').' : '.') + '</p>';
    var kp = [
      ['Intervenções', n0(k.intervencoes), 'em ' + n0(k.equipamentos) + ' equipamentos'],
      ['Horas de intervenção', f1(k.horas), n0(k.sem_horas) + ' sem horas lançadas'],
      ['Correias substituídas', n0(k.substituicoes), 'mais ' + n0(k.empalmos) + ' empalmos (troca de trecho)'],
      ['Metros de correia aplicados', f1(k.metros_aplicados), f1(k.metros_substituidos) + ' m em substituições · ' + f1(k.metros_empalmo) + ' m em empalmos'],
      ['Emendas feitas', n0(k.emendas), n0(k.emendas_estimadas) + ' empalmos contados pelo mínimo (2)'],
      ['Não planejadas', f1(k.pct_nao_planejadas) + '%', n0(k.nao_planejadas) + ' corretivas ou emergências'],
      ['Empalmos', n0(k.empalmos), 'troca de um ou mais trechos'],
      ['Sem metragem', n0(k.sem_metragem), 'trocas ou empalmos sem metros informados']
    ];
    resumo += '<div class="rp-kpis">' + kp.map(function (x) { return '<div class="rp-kpi"><span>' + esc(x[0]) + '</span><b>' + esc(x[1]) + '</b><small>' + esc(x[2]) + '</small></div>'; }).join('') + '</div>';
    h += secao('resumo', 'Resumo', '', resumo);

    // Mensal
    var tot = {n: 0, horas: 0, metros: 0, emendas: 0};
    PROGS.forEach(function (pg) { tot[pg] = 0; });
    D.mensal.forEach(function (m) { ['n', 'horas', 'metros', 'emendas'].concat(PROGS).forEach(function (c) { tot[c] += m[c]; }); });
    h += secao('mensal', 'Evolução mensal', 'Intervenções por mês, separadas pela programação.', graficoMensal(D.mensal) + tabela(
      [['Mês']].concat(PROGS.map(function (pg) { return [cap(pg), 'n']; })).concat([['Intervenções', 'n'], ['Horas', 'n'], ['Metros aplicados', 'n'], ['Emendas', 'n']]),
      D.mensal.map(function (m) { return [mesTxt(m.mes)].concat(PROGS.map(function (pg) { return {t: n0(m[pg]), c: 'n'}; })).concat([{t: n0(m.n), c: 'n'}, {t: f1(m.horas), c: 'n'}, {t: f1(m.metros), c: 'n'}, {t: n0(m.emendas), c: 'n'}]); }),
      ['Total'].concat(PROGS.map(function (pg) { return {t: n0(tot[pg]), c: 'n'}; })).concat([{t: n0(tot.n), c: 'n'}, {t: f1(tot.horas), c: 'n'}, {t: f1(tot.metros), c: 'n'}, {t: n0(tot.emendas), c: 'n'}])
    ));

    // Por equipamento
    var maxEq = d3.max(D.equip, function (r) { return r.metros; }) || 1;
    h += secao('equip', 'Resumo por equipamento', 'Todos os equipamentos com intervenção no período, do que teve mais intervenções para o que teve menos.', tabela(
      [['Equipamento'], ['Planta'], ['Situação atual'], ['Intervenções', 'n'], ['Não planejadas', 'n'], ['Substituições', 'n'], ['Empalmos', 'n'], ['Emendas', 'n'], ['Metros aplicados', 'n'], ['Horas', 'n']],
      D.equip.map(function (r) { return [{t: r.equipamento, c: 'c'}, cap(r.planta), {h: '<span class="rp-sit" style="color:' + (SITC[r.sit] || '#7A8496') + '">' + esc(cap(r.sit)) + '</span>'}, {t: n0(r.n), c: 'n'}, {t: n0(r.np), c: 'n'}, {t: n0(r.s), c: 'n'}, {t: n0(r.e), c: 'n'}, {t: n0(r.emendas), c: 'n'}, barra(r.metros, maxEq), {t: f1(r.horas), c: 'n'}]; })
    ));

    // Motivo e atividade
    var cabMA = function (t) { return [[t], ['Intervenções', 'n'], ['Não planejadas', 'n'], ['Horas', 'n']]; };
    var linMA = function (rs) { return rs.map(function (r) { return [cap(r.k), {t: n0(r.n), c: 'n'}, {t: n0(r.np), c: 'n'}, {t: f1(r.horas), c: 'n'}]; }); };
    h += secao('motivo', 'Motivo e tipo de atividade', '', '<div class="rp-grid2"><div>' + tabela(cabMA('Motivo'), linMA(D.motivo)) + '</div><div>' + tabela(cabMA('Atividade'), linMA(D.ativ)) + '</div></div>');

    // Condição atual
    h += secao('condicao', 'Condição atual das correias', 'Situação na última inspeção. A última substituição considera a data mais recente entre a condição atual e as atividades.', tabela(
      [['Equipamento'], ['Planta'], ['Situação'], ['Observação'], ['Carcaça'], ['Largura', 'n'], ['Comprimento (m)', 'n'], ['Última substituição'], ['Responsável EuroChem'], ['Correia preparada?']],
      D.cond.map(function (r) {
        return [{t: r.equipamento, c: 'c'}, cap(r.planta), {h: '<span class="rp-sit" style="color:' + (SITC[r.situacao] || '#7A8496') + '">' + esc(cap(r.situacao)) + '</span>'},
          {t: r.obs ? r.obs.replace(/\s*\n\s*/g, ' · ') : '', c: 'o'}, r.carcaca || '', {t: r.largura_pol != null ? r.largura_pol + '"' : '', c: 'n'},
          {t: r.comprimento != null ? f1(r.comprimento) + (r.medida ? ' (' + r.medida.toLowerCase() + ')' : '') : '', c: 'n'},
          r.ultima_substituicao ? dataBR(r.ultima_substituicao) + ' · ' + n0(r.dias_desde) + ' dias' : '', r.responsavel ? cap(r.responsavel) : '', r.preparada ? cap(r.preparada) : ''];
      }), null, 'Nenhuma correia com os filtros atuais.'
    ));

    // Trocas
    var maxT = d3.max(D.trocas, function (r) { return r.metros_total || 0; }) || 1;
    h += secao('trocas', 'Trocas de correia por equipamento', 'Cada substituição é a troca da correia inteira, com o comprimento da especificação. Intervalo médio da primeira à última troca.', tabela(
      [['Equipamento'], ['Planta'], ['Trocas', 'n'], ['Metros/correia', 'n'], ['Metros trocados', 'n'], ['Largura', 'n'], ['Carcaça'], ['Código SAP'], ['Última troca'], ['Intervalo médio', 'n']],
      D.trocas.map(function (r) {
        return [{t: r.equipamento, c: 'c'}, cap(r.planta), {t: n0(r.trocas), c: 'n'}, {t: r.metros_correia != null ? f1(r.metros_correia) : '', c: 'n'},
          r.metros_total != null ? barra(r.metros_total, maxT) : {t: '', c: 'n'}, {t: r.largura_pol != null ? r.largura_pol + '"' : '', c: 'n'}, r.carcaca || '', {t: r.sap || '', c: 'c'},
          dataBR(r.ultima_troca), {t: r.intervalo_medio_dias != null ? n0(r.intervalo_medio_dias) + ' dias' : '', c: 'n'}];
      }), null, 'Nenhuma substituição com os filtros atuais.'
    ));

    // SAP
    h += secao('sap', 'Consumo por código SAP', 'Metros de correia aplicados (substituições e empalmos) por código de material.', tabela(
      [['Código SAP'], ['Largura'], ['Trocas', 'n'], ['Empalmos', 'n'], ['Equipamentos', 'n'], ['Metros aplicados', 'n']],
      D.sap.map(function (r) { return [{t: r.sap, c: 'c'}, r.larguras || '', {t: n0(r.trocas), c: 'n'}, {t: n0(r.empalmos), c: 'n'}, {t: n0(r.equipamentos), c: 'n'}, {t: f1(r.metros_total), c: 'n'}]; }),
      D.sap.length ? ['Total', '', {t: n0(d3.sum(D.sap, function (r) { return r.trocas; })), c: 'n'}, {t: n0(d3.sum(D.sap, function (r) { return r.empalmos; })), c: 'n'}, '', {t: f1(d3.sum(D.sap, function (r) { return r.metros_total; })), c: 'n'}] : null,
      'Nenhuma substituição ou empalmo com os filtros atuais.'
    ));

    // Intervenções
    h += secao('lista', 'Todas as intervenções', (D.busca ? 'Busca na lista: "' + D.busca + '". ' : '') + n0(D.interv.length) + ' registros, mais recentes primeiro. * empalmo contado pelo mínimo de 2 emendas.', tabela(
      [['Data'], ['Equipamento'], ['Planta'], ['Atividade'], ['Emenda / reparo'], ['Programação'], ['Motivo'], ['Horas', 'n'], ['Emendas', 'n'], ['Metros aplicados', 'n']],
      D.interv.map(function (r) {
        return [dataBR(r.data), {t: r.equipamento, c: 'c'}, cap(r.planta), cap(r.atividade), r.tipo_reparo ? cap(r.tipo_reparo) : '', cap(r.programacao), cap(r.motivo),
          {t: r.horas != null ? f1(r.horas) : (r.parada_anual ? 'Parada anual' : ''), c: 'n'},
          {t: r.emendas ? n0(r.emendas) + (r.emendas_estimadas ? '*' : '') : '', c: 'n'},
          {t: (r.substituicao || r.empalmo) ? (r.sem_metragem ? 'sem metragem' : f1(r.metros_aplicados)) : '', c: 'n'}];
      }), null, 'Nenhuma intervenção encontrada.'
    ));

    // Pontos a conferir
    h += secao('conferir', 'Pontos a conferir', 'Informações que faltam ou não batem entre as abas da planilha.', tabela(
      [['Tipo'], ['Equipamento'], ['Detalhe']],
      D.alertas.map(function (a) { return [a.tipo, {t: a.equipamento, c: 'c'}, {t: a.texto, c: 'o'}]; }), null, 'Nada a conferir com os filtros atuais.'
    ));

    h += '</div><p class="rp-foot">Relatório gerado pelo painel Correias Alfa a partir da planilha de acompanhamento (' + esc(D.leitura || 'dados da planilha') + '). Os números seguem as mesmas regras do painel, descritas em “Como os números são calculados”.</p>';
    return h;
  }

  /* ---------- Excel ---------- */
  var xlsxP = null;
  function carregaXLSX() {
    if (window.XLSX) return Promise.resolve();
    if (!xlsxP) xlsxP = new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = XLSX_URL;
      s.onload = res;
      s.onerror = function () { xlsxP = null; s.remove(); rej(new Error('sem acesso à biblioteca do Excel')); };
      document.head.appendChild(s);
    });
    return xlsxP;
  }
  function dt(d) { return d ? new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) : ''; }
  function r1(v) { return v == null ? '' : Math.round(v * 10) / 10; }
  function aba(wb, nome, linhas) {
    var ws = XLSX.utils.aoa_to_sheet(linhas, {cellDates: true, dateNF: 'dd/mm/yyyy'});
    var larg = [];
    linhas.forEach(function (l) { l.forEach(function (v, i) { var t = v instanceof Date ? 10 : String(v == null ? '' : v).length; larg[i] = Math.min(60, Math.max(larg[i] || 8, t + 2)); }); });
    ws['!cols'] = larg.map(function (w) { return {wch: w}; });
    XLSX.utils.book_append_sheet(wb, ws, nome);
  }
  function gerarExcel(D, sel) {
    var wb = XLSX.utils.book_new();
    var k = D.k;
    var res = [['Relatório de correias transportadoras — Alfa Transportadores'], [],
      ['Cliente', 'EuroChem · Unidade Serra do Salitre'], ['Responsável EuroChem', D.responsavel]]
      .concat(D.equipe.map(function (e) { return [e[0], e[1]]; }))
      .concat([['Período dos registros', D.datas.length ? dataBR(D.datas[0]) + ' a ' + dataBR(D.datas[D.datas.length - 1]) : ''],
        ['Emitido em', D.emitido.toLocaleString('pt-BR')],
        ['Filtros aplicados', D.filtros.length ? D.filtros.map(function (f) { return f[0] + ': ' + f[1].join(', '); }).join(' · ') : 'Nenhum (todos os registros)'],
        [], ['Indicador', 'Valor'],
        ['Intervenções', k.intervencoes], ['Equipamentos com intervenção', k.equipamentos], ['Horas de intervenção', r1(k.horas)], ['Intervenções sem horas lançadas', k.sem_horas],
        ['Correias substituídas', k.substituicoes], ['Empalmos', k.empalmos], ['Metros de correia aplicados', r1(k.metros_aplicados)],
        ['Metros em substituições', r1(k.metros_substituidos)], ['Metros em empalmos', r1(k.metros_empalmo)], ['Trocas/empalmos sem metragem', k.sem_metragem],
        ['Emendas feitas', k.emendas], ['Empalmos contados pelo mínimo (2 emendas)', k.emendas_estimadas],
        ['Não planejadas', k.nao_planejadas], ['% não planejadas', r1(k.pct_nao_planejadas)]]);
    aba(wb, 'Resumo', res);
    if (sel.mensal) aba(wb, 'Mensal', [['Mês'].concat(PROGS.map(cap)).concat(['Intervenções', 'Horas', 'Metros aplicados', 'Emendas'])]
      .concat(D.mensal.map(function (m) { return [mesTxt(m.mes)].concat(PROGS.map(function (pg) { return m[pg]; })).concat([m.n, r1(m.horas), r1(m.metros), m.emendas]); })));
    if (sel.equip) aba(wb, 'Equipamentos', [['Equipamento', 'Planta', 'Situação atual', 'Intervenções', 'Não planejadas', 'Substituições', 'Empalmos', 'Emendas', 'Metros aplicados', 'Horas']]
      .concat(D.equip.map(function (r) { return [r.equipamento, cap(r.planta), cap(r.sit), r.n, r.np, r.s, r.e, r.emendas, r1(r.metros), r1(r.horas)]; })));
    if (sel.motivo) {
      aba(wb, 'Motivo', [['Motivo', 'Intervenções', 'Não planejadas', 'Horas']].concat(D.motivo.map(function (r) { return [cap(r.k), r.n, r.np, r1(r.horas)]; })));
      aba(wb, 'Atividade', [['Atividade', 'Intervenções', 'Não planejadas', 'Horas']].concat(D.ativ.map(function (r) { return [cap(r.k), r.n, r.np, r1(r.horas)]; })));
    }
    if (sel.condicao) aba(wb, 'Condição atual', [['Equipamento', 'Planta', 'Situação', 'Observação', 'Carcaça', 'Largura (pol)', 'Comprimento (m)', 'Medida', 'Última substituição', 'Dias desde a última', 'Responsável EuroChem', 'Correia preparada?']]
      .concat(D.cond.map(function (r) { return [r.equipamento, cap(r.planta), cap(r.situacao), r.obs ? r.obs.replace(/\s*\n\s*/g, ' · ') : '', r.carcaca || '', r.largura_pol != null ? r.largura_pol : '', r1(r.comprimento), r.medida ? r.medida.toLowerCase() : '', dt(r.ultima_substituicao), r.dias_desde != null ? r.dias_desde : '', r.responsavel ? cap(r.responsavel) : '', r.preparada ? cap(r.preparada) : '']; })));
    if (sel.trocas) aba(wb, 'Trocas', [['Equipamento', 'Planta', 'Trocas', 'Metros/correia', 'Metros trocados', 'Largura (pol)', 'Carcaça', 'Código SAP', 'Última troca', 'Intervalo médio (dias)']]
      .concat(D.trocas.map(function (r) { return [r.equipamento, cap(r.planta), r.trocas, r1(r.metros_correia), r1(r.metros_total), r.largura_pol != null ? r.largura_pol : '', r.carcaca || '', r.sap || '', dt(r.ultima_troca), r.intervalo_medio_dias != null ? r.intervalo_medio_dias : '']; })));
    if (sel.sap) aba(wb, 'Consumo SAP', [['Código SAP', 'Largura', 'Trocas', 'Empalmos', 'Equipamentos', 'Metros aplicados']]
      .concat(D.sap.map(function (r) { return [r.sap, r.larguras || '', r.trocas, r.empalmos, r.equipamentos, r1(r.metros_total)]; })));
    if (sel.lista) aba(wb, 'Intervenções', [['Data', 'Equipamento', 'Planta', 'Atividade', 'Emenda / reparo', 'Programação', 'Motivo', 'Horas', 'Emendas', 'Emendas pelo mínimo?', 'Metros aplicados', 'Observação']]
      .concat(D.interv.map(function (r) {
        return [dt(r.data), r.equipamento, cap(r.planta), cap(r.atividade), r.tipo_reparo ? cap(r.tipo_reparo) : '', cap(r.programacao), cap(r.motivo),
          r.horas != null ? r1(r.horas) : (r.parada_anual ? 'Parada anual' : ''), r.emendas || '', r.emendas_estimadas ? 'sim' : '',
          (r.substituicao || r.empalmo) ? (r.sem_metragem ? 'sem metragem' : r1(r.metros_aplicados)) : '', r.obs ? r.obs.replace(/\s*\n\s*/g, ' · ') : ''];
      })));
    if (sel.conferir) aba(wb, 'Pontos a conferir', [['Tipo', 'Equipamento', 'Detalhe']].concat(D.alertas.map(function (a) { return [a.tipo, a.equipamento, a.texto]; })));
    XLSX.writeFile(wb, 'Relatorio_Correias_Alfa_' + hojeISO() + '.xlsx', {compression: true});
  }

  /* ---------- Janela de prévia ---------- */
  var ov = null, doc = null, msg = null, btnAbrir = null, dados = null, escolha = lerEscolha();
  function aplicarEscolha() {
    if (!doc) return;
    doc.querySelectorAll('.rp-sec').forEach(function (s) { s.hidden = !escolha[s.dataset.sec]; });
  }
  function criar() {
    ov = document.createElement('div');
    ov.id = 'ca-rel';
    ov.className = 'rp-ov';
    ov.hidden = true;
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.setAttribute('aria-label', 'Relatório');
    var bar = '<div class="rp-bar"><h2>Relatório</h2><details class="rp-secs"><summary>O que entra</summary><div class="rp-secs-box">' +
      SECOES.map(function (s) { return '<label><input type="checkbox" data-s="' + s[0] + '">' + esc(s[1]) + '</label>'; }).join('') +
      '</div></details><span class="rp-sp"></span>' +
      '<button type="button" class="rp-btn rp-pri" data-a="pdf">Salvar PDF / imprimir</button>' +
      '<button type="button" class="rp-btn" data-a="xlsx">Baixar Excel</button>' +
      '<button type="button" class="rp-btn" data-a="fechar">Fechar</button><div class="rp-msg" role="status"></div></div>';
    ov.innerHTML = bar + '<div class="rp-scroll"><article class="rp-doc"></article></div>';
    document.body.appendChild(ov);
    doc = ov.querySelector('.rp-doc');
    msg = ov.querySelector('.rp-msg');
    ov.querySelectorAll('input[data-s]').forEach(function (c) {
      c.checked = !!escolha[c.dataset.s];
      c.addEventListener('change', function () { escolha[c.dataset.s] = c.checked; salvarEscolha(escolha); aplicarEscolha(); });
    });
    ov.querySelector('[data-a="fechar"]').addEventListener('click', fechar);
    ov.querySelector('[data-a="pdf"]').addEventListener('click', imprimir);
    ov.querySelector('[data-a="xlsx"]').addEventListener('click', function () {
      var b = this, t = b.textContent;
      if (!dados) return;
      b.disabled = true; b.textContent = 'Gerando…'; msg.textContent = '';
      carregaXLSX().then(function () { gerarExcel(dados, escolha); })
        .catch(function (e) { console.error('excel', e); msg.textContent = 'Não foi possível gerar o Excel (' + e.message + '). Verifique a internet e tente de novo.'; })
        .then(function () { b.disabled = false; b.textContent = t; });
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Escape' || !ov || ov.hidden) return;
      var det = ov.querySelector('.rp-secs[open]');
      if (det) { det.open = false; return; }
      fechar();
    });
    ov.querySelector('.rp-scroll').addEventListener('click', function () { var det = ov.querySelector('.rp-secs[open]'); if (det) det.open = false; });
  }
  function abrir() {
    dados = coletar();
    if (!dados) return;
    if (!ov) criar();
    msg.textContent = '';
    doc.innerHTML = montarFolha(dados);
    aplicarEscolha();
    ov.hidden = false;
    document.documentElement.style.overflow = 'hidden';
    ov.querySelector('.rp-scroll').scrollTop = 0;
    ov.querySelector('[data-a="pdf"]').focus();
  }
  function fechar() {
    if (!ov) return;
    ov.hidden = true;
    document.body.classList.remove('rp-imprimindo');
    document.documentElement.style.overflow = '';
    if (btnAbrir) btnAbrir.focus();
  }
  function imprimir() {
    var titulo = document.title;
    document.body.classList.add('rp-imprimindo');
    document.title = 'Relatório Correias Alfa ' + hojeISO();
    var fim = function () { document.body.classList.remove('rp-imprimindo'); document.title = titulo; window.removeEventListener('afterprint', fim); };
    window.addEventListener('afterprint', fim);
    var imgs = Array.from(doc.querySelectorAll('img')).filter(function (i) { return !i.complete; });
    Promise.all(imgs.map(function (i) { return new Promise(function (r) { i.onload = i.onerror = r; }); })).then(function () { window.print(); });
  }

  btnAbrir = document.getElementById('relatorio-btn');
  if (btnAbrir) {
    btnAbrir.addEventListener('click', abrir);
    dash.onData(function () { btnAbrir.disabled = dash.data('filtrado').status !== 'ok'; });
  }
  window.caRelatorio = {abrir: abrir, coletar: coletar};
})();
