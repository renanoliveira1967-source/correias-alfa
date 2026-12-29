/* ===== Mapa de trechos: a correia fechada (visão geral) e por parte (raio-X). Segue os filtros de equipamento e planta do painel. ===== */
(function () {
  var SIT = {
    exposto: {n: 'Cabo exposto', cor: 'var(--s-cabo)', o: 0},
    perda: {n: 'Cabo perdido ou rompido', cor: 'var(--s-rep)', o: 1},
    avaria: {n: 'Outra avaria ou reparo', cor: 'var(--s-ava)', o: 2},
    ok: {n: 'Sem avaria', cor: 'var(--s-ok)', o: 3}
  };
  var FAB = {MERCURIO: '#4F7DEB', METSO: '#D98A1F', BORPAC: '#1C9E86', FLEXSTEEL: '#B65FC9'};
  var HINT = {
    loop: 'A correia inteira, fechada como ela é na esteira. Cada bloco é um trecho, na proporção do seu comprimento; cada corte é uma emenda. Toque num trecho para abrir a ficha.',
    rx: 'A correia esticada, com uma linha para cada parte inspecionada. Mostra onde está o problema: no centro, na borda, na emenda ou no reparo.'
  };
  var nf = new Intl.NumberFormat('pt-BR', {maximumFractionDigits: 0}), nf1 = new Intl.NumberFormat('pt-BR', {maximumFractionDigits: 1});
  var est = {v: 'loop', c: 'situacao', tag: null, sel: 0, so: null}, mapas = [], raiz = null;
  var $ = function (id) { return raiz.querySelector('[data-tp="' + id + '"]'); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]; }); }
  function limpo(s) { return String(s || '').replace(/\s*\n\s*/g, ' · ').trim(); }
  function bom(s) { return /^(OK|N\/?A|NA|)$/.test(CA.semAcento(s)); }
  function cap(s) { s = String(s || ''); return s.charAt(0) + s.slice(1).toLowerCase(); }
  function data(d) { return d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : 'não informado'; }

  var EXP = /CABOS? EXPOSTO/, PER = /\bCABOS?\b|PERCA DE CAO/;
  function campos(t) { return [['Centro', t.centro], ['Bordas', [t.bordas, t.situacao_bordas].filter(function (v, i) { return v && !(i && bom(v)); }).join(' · ')], ['Emenda', t.emendas], ['Reparos', [t.reparos, t.situacao_reparos].filter(function (v, i) { return v && !(i && bom(v)); }).join(' · ')]]; }
  function ordem(a, b) { return SIT[a.sit].o - SIT[b.sit].o || (b.cabos_n || 0) - (a.cabos_n || 0) || b.m - a.m; }
  /* Situação de cada trecho, lida do que a inspeção escreveu */
  function classificar(t) {
    var tudo = CA.semAcento([t.centro, t.emendas, t.bordas, t.reparos, t.situacao_reparos, t.situacao_bordas].join(' | '));
    if (EXP.test(tudo)) return 'exposto';
    if (PER.test(tudo)) return 'perda';
    return t.problema ? 'avaria' : 'ok';
  }
  function preparar(tag, ts) {
    var acc = 0;
    ts = ts.map(function (t, i) {
      var o = Object.assign({}, t, {i: i, x0: acc, m: t.comprimento || 0, sit: classificar(t)});
      o.repPend = /NOK|REALIZAR|PRECISA|DANIFICAD/.test(CA.semAcento(t.reparos + ' ' + t.situacao_reparos));
      var qc = CA.semAcento([t.centro, t.bordas, t.situacao_bordas].join(' ')).match(/(\d+) CABOS?/);
      o.cabos_n = qc ? +qc[1] : null;
      o.emRuim = !bom(t.emendas);
      var e = CA.semAcento(t.emendas).replace(/[^A-Z0-9]/g, ''), ini = CA.semAcento(t.inicio).replace(/[^A-Z0-9]/g, ''), fim = CA.semAcento(t.fim).replace(/[^A-Z0-9]/g, '');
      o.emNoInicio = o.emRuim && ini && e.indexOf(ini) >= 0 && e.indexOf(fim) < 0;
      acc += o.m;
      return o;
    });
    return {tag: tag, total: acc, ts: ts};
  }
  function atual() { return mapas.find(function (m) { return m.tag === est.tag; }) || mapas[0]; }
  function motivo(t) {
    var cs = campos(t), re = t.sit === 'exposto' ? EXP : t.sit === 'perda' ? PER : null;
    var a = cs.filter(function (c) { return re && re.test(CA.semAcento(c[1])); })[0] || cs.filter(function (c) { return !bom(c[1]); })[0];
    if (a && a[0] === 'Bordas' && t.sit === 'perda' && t.cabos_n) return 'Borda com ' + t.cabos_n + (t.cabos_n > 1 ? ' cabos perdidos' : ' cabo perdido');
    if (!a) return '';
    // só a frase que explica a cor, não o campo inteiro
    var fr = String(a[1]).split(/\n| · /).map(function (x) { return x.trim(); }).filter(Boolean), f = (re && fr.find(function (x) { return re.test(CA.semAcento(x)); })) || fr.join(' · ');
    return a[0] + ': ' + f;
  }
  function espCor(v) { return d3.scaleLinear().domain([15, 20]).range(['#A9D3FF', '#2A5C9A']).clamp(true).interpolate(d3.interpolateLab)(v); }
  function cor(t) {
    if (est.c === 'fabricante') return FAB[t.fabricante] || '#7A8496';
    if (est.c === 'espessura') return t.espessura == null ? '#4A5465' : espCor(t.espessura);
    return SIT[t.sit].cor;
  }
  function chave(t) { return est.c === 'fabricante' ? t.fabricante : est.c === 'espessura' ? String(t.espessura) : t.sit; }
  function legenda(m) {
    var g = d3.rollups(m.ts, function (v) { return {n: v.length, m: d3.sum(v, function (t) { return t.m; }), t: v[0]}; }, chave);
    g.sort(function (a, b) { return est.c === 'situacao' ? SIT[a[0]].o - SIT[b[0]].o : est.c === 'espessura' ? a[0] - b[0] : b[1].n - a[1].n; });
    return g.map(function (x) {
      var nome = est.c === 'situacao' ? SIT[x[0]].n : est.c === 'espessura' ? (x[0] === 'null' ? 'Sem medida' : nf1.format(+x[0]) + ' mm') : cap(x[0]);
      return '<button type="button" class="tp-key" data-tpso="' + esc(x[0]) + '" aria-pressed="' + (est.so === x[0]) + '"><i style="background:' + cor(x[1].t) + '"></i>' + esc(nome) + ' <b>' + x[1].n + '</b></button>';
    }).join('');
  }
  function rotulo(t) { return 'Trecho ' + (t.i + 1) + ', ' + nf1.format(t.m) + ' metros, ' + SIT[t.sit].n; }

  /* ---------- A. correia fechada ---------- */
  function desenharLoop(el, m) {
    var W = el.clientWidth, mob = W < 620, B = mob ? 24 : 30, H = mob ? 300 : 290;
    var R = H / 2 - B / 2 - 14, xL = R + B / 2 + 14, xR = W - xL, S = Math.max(0, xR - xL), cy = H / 2, P = 2 * S + 2 * Math.PI * R;
    // s em px ao longo da correia: em cima da esquerda para a direita, tambor direito, volta por baixo, tambor esquerdo
    function pt(s, d) {
      s = ((s % P) + P) % P; d = d || 0;
      var r = R + d, a;
      if (s <= S) return [xL + s, cy - r];
      s -= S; if (s <= Math.PI * R) { a = -Math.PI / 2 + s / R; return [xR + r * Math.cos(a), cy + r * Math.sin(a)]; }
      s -= Math.PI * R; if (s <= S) return [xR - s, cy + r];
      s -= S; a = Math.PI / 2 + s / R; return [xL + r * Math.cos(a), cy + r * Math.sin(a)];
    }
    function faixa(a, b, w) {
      var n = Math.max(2, Math.ceil((b - a) / 4)), f = [], v = [];
      for (var i = 0; i <= n; i++) { var s = a + (b - a) * i / n; f.push(pt(s, w)); v.unshift(pt(s, -w)); }
      return 'M' + f.concat(v).map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join('L') + 'Z';
    }
    var k = P / (m.total || 1);
    el.innerHTML = '<div class="tp-loop"></div>';
    var box = el.firstChild;
    var svg = d3.select(box).append('svg').attr('width', W).attr('height', H).attr('viewBox', '0 0 ' + W + ' ' + H).attr('role', 'group').attr('aria-label', 'Correia ' + m.tag + ' fechada, ' + m.ts.length + ' trechos');
    // tambores e roletes
    if (S > 2 * R) [xL, xR].forEach(function (x) {
      svg.append('circle').attr('cx', x).attr('cy', cy).attr('r', R - B / 2 - 4).attr('fill', 'rgba(255,255,255,.022)').attr('stroke', 'rgba(160,174,200,.22)');
      if (!mob) svg.append('circle').attr('cx', x).attr('cy', cy).attr('r', 9).attr('fill', '#1C2433').attr('stroke', 'rgba(160,174,200,.35)');
    });
    if (!mob) d3.range(xL + 30, xR - 10, 58).forEach(function (x) {
      svg.append('circle').attr('cx', x).attr('cy', cy - R + B / 2 + 8).attr('r', 5).attr('fill', '#1C2433').attr('stroke', 'rgba(160,174,200,.3)');
      svg.append('circle').attr('cx', x).attr('cy', cy + R + B / 2 + 8).attr('r', 5).attr('fill', '#1C2433').attr('stroke', 'rgba(160,174,200,.3)');
    });
    var g = svg.selectAll('g.tp-seg').data(m.ts).join('g')
      .attr('class', function (t) { return 'tp-seg' + (t.i === est.sel ? ' on' : '') + (est.so && chave(t) !== est.so ? ' off' : ''); })
      .attr('tabindex', 0).attr('role', 'button').attr('aria-label', rotulo)
      .on('click', function (ev, t) { escolher(t.i); })
      .on('keydown', function (ev, t) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); escolher(t.i); } });
    // o texto comprido só cabe quando o meio do trecho está numa parte reta
    var reto = function (t) { var c = (t.x0 + t.m / 2) * k, v = S + Math.PI * R; return [[0, S], [v, v + S]].some(function (f) { return c - 36 >= f[0] && c + 36 <= f[1]; }); };
    var lim = function (t) { var a = t.x0 * k + 1.5, b = (t.x0 + t.m) * k - 1.5; return [a, Math.max(a + 2, b)]; };
    g.append('path').attr('class', 'foco').attr('d', function (t) { var l = lim(t); return faixa(l[0], l[1], B / 2 + 4); }).attr('fill', '#fff');
    g.append('path').attr('d', function (t) { var l = lim(t); return faixa(l[0], l[1], B / 2); }).attr('fill', cor);
    g.append('path').attr('d', function (t) { var l = lim(t); return faixa(l[0] - 3, l[1] + 3, B / 2 + 9); }).attr('fill', 'transparent');
    g.filter(function (t) { return t.m * k > 22; }).append('text').style('fill', function (t) { return est.c === 'espessura' && (t.espessura == null || t.espessura >= 19) ? '#fff' : null; }).attr('transform', function (t) { var p = pt((t.x0 + t.m / 2) * k); return 'translate(' + p[0].toFixed(1) + ',' + p[1].toFixed(1) + ')'; }).text(function (t) { return (t.i + 1) + (est.c === 'situacao' && t.cabos_n > 1 && t.m * k > 78 && reto(t) ? ' · ' + t.cabos_n + ' cabos' : ''); });
    // emendas com problema: losango do lado de fora
    m.ts.filter(function (t) { return t.emRuim; }).forEach(function (t) {
      var p = pt((t.emNoInicio ? t.x0 : t.x0 + t.m) * k, B / 2 + 7);
      svg.append('path').attr('d', 'M0,-6L6,0L0,6L-6,0Z').attr('transform', 'translate(' + p[0] + ',' + p[1] + ')').attr('fill', '#fff').attr('stroke', '#0E121A').attr('stroke-width', 2).style('pointer-events', 'none');
    });
    // centro
    var cont = d3.rollup(m.ts, function (v) { return v.length; }, function (t) { return t.sit; });
    var pior = ['exposto', 'perda', 'avaria', 'ok'].find(function (s) { return cont.get(s); });
    var c = document.createElement('div');
    c.className = 'tp-in';
    var fora = S < 560;
    c.style.width = (mob ? Math.min(W - 2 * (B + 44), 230) : Math.max(230, S - 2 * (R - B / 2) - 10)) + 'px';
    c.innerHTML = '<div class="tp-tag">' + esc(m.tag) + ' · ' + nf.format(m.total) + ' m</div><div class="tp-big">' + cont.get(pior) + ' de ' + m.ts.length + '<small>' + (cont.get(pior) === 1 ? 'trecho' : 'trechos') + ' com ' + esc({exposto: 'cabo exposto', perda: 'cabo perdido ou rompido', avaria: 'avaria ou reparo', ok: 'situação boa'}[pior]) + '</small></div>' + (fora ? '' : '<div class="tp-leg">' + legenda(m) + '</div>');
    box.appendChild(c);
    $('legfora').hidden = !fora;
    $('legfora').innerHTML = fora ? legenda(m) : '';
  }

  /* ---------- B. raio-x ---------- */
  function desenharRX(el, m) {
    var W = el.clientWidth, mob = W < 620, L = mob ? 66 : 104, lin = mob ? 34 : 38, T = 40;
    var linhas = [['Centro', function (t) { return !bom(t.centro) && t.centro; }], ['Bordas', function (t) { return (!bom(t.bordas) || !bom(t.situacao_bordas)) && t.bordas + ' ' + t.situacao_bordas; }], ['Emenda', null], ['Reparo', function (t) { return t.repPend && [t.reparos, t.situacao_reparos].join(' '); }]];
    var yE = T + linhas.length * lin + 14, hE = 64, H = yE + hE + 26;
    var x = d3.scaleLinear().domain([0, m.total || 1]).range([L, W - 8]);
    el.innerHTML = '';
    var svg = d3.select(el).append('svg').attr('class', 'tp-rx').attr('width', W).attr('height', H).attr('viewBox', '0 0 ' + W + ' ' + H).attr('role', 'group').attr('aria-label', 'Raio-X da correia ' + m.tag).style('display', 'block');
    linhas.forEach(function (l, i) {
      svg.append('text').attr('x', 0).attr('y', T + i * lin + lin / 2).attr('dy', '.35em').text(l[0]);
    });
    svg.append('text').attr('x', 0).attr('y', yE + 14).text(mob ? 'Esp.' : 'Espessura');
    svg.append('text').attr('x', 0).attr('y', yE + 30).text('(mm)');
    var g = svg.selectAll('g.tp-col').data(m.ts).join('g').attr('class', function (t) { return 'tp-col' + (t.i === est.sel ? ' on' : ''); })
      .attr('tabindex', 0).attr('role', 'button').attr('aria-label', rotulo)
      .on('click', function (ev, t) { escolher(t.i); })
      .on('keydown', function (ev, t) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); escolher(t.i); } });
    var X = function (t) { return x(t.x0) + 1; }, LG = function (t) { return Math.max(2, x(t.x0 + t.m) - x(t.x0) - 2); };
    g.append('rect').attr('class', 'fundo').attr('x', X).attr('y', 2).attr('width', LG).attr('height', H - 24).attr('rx', 4);
    var cab = g.append('g').attr('class', 'cab');
    cab.filter(function (t) { return LG(t) > 17; }).append('text').attr('x', function (t) { return X(t) + LG(t) / 2; }).attr('y', 20).text(function (t) { return t.i + 1; });
    linhas.forEach(function (l, i) {
      var y = T + i * lin + 5, h = lin - 10;
      if (!l[1]) {
        g.append('rect').attr('x', X).attr('width', LG).attr('y', y + h / 2 - 1).attr('height', 2).attr('fill', 'rgba(160,174,200,.22)');
        return;
      }
      g.append('rect').attr('x', X).attr('width', LG).attr('y', y).attr('height', h).attr('rx', 3)
        .attr('fill', function (t) { var v = l[1](t); return !v ? 'rgba(160,174,200,.10)' : i === 3 ? 'var(--s-ava)' : EXP.test(CA.semAcento(v)) ? 'var(--s-cabo)' : PER.test(CA.semAcento(v)) ? 'var(--s-rep)' : 'var(--s-ava)'; });
      if (l[0] === 'Bordas') g.filter(function (t) { return t.cabos_n && LG(t) > 14; }).append('text').attr('x', function (t) { return X(t) + LG(t) / 2; }).attr('y', y + h / 2).attr('dy', '.35em').attr('text-anchor', 'middle').style('fill', '#0B0F16').style('font-weight', 600).style('pointer-events', 'none').text(function (t) { return t.cabos_n + (LG(t) > 58 ? (t.cabos_n > 1 ? ' cabos' : ' cabo') : ''); });
    });
    var ye = T + 2 * lin + lin / 2;
    m.ts.forEach(function (t) {
      var px = t.emNoInicio ? x(t.x0) : x(t.x0 + t.m), te = CA.semAcento(t.emendas);
      if (t.emRuim) svg.append('path').attr('d', 'M0,-8L8,0L0,8L-8,0Z').attr('transform', 'translate(' + px + ',' + ye + ')').attr('fill', EXP.test(te) ? 'var(--s-cabo)' : PER.test(te) ? 'var(--s-rep)' : 'var(--s-ava)').attr('stroke', '#0E121A').attr('stroke-width', 2).style('pointer-events', 'none');
      else svg.append('rect').attr('x', px - 1).attr('y', ye - 6).attr('width', 2).attr('height', 12).attr('fill', '#6E788C').style('pointer-events', 'none');
    });
    var esp = m.ts.map(function (t) { return t.espessura; }).filter(function (v) { return v != null; });
    if (!esp.length) svg.append('text').attr('x', L).attr('y', yE + 14).text('sem medida nesta inspeção');
    var y = d3.scaleLinear().domain([(d3.min(esp) || 1) - 1, d3.max(esp) || 1]).range([yE + hE - 6, yE + 10]);
    Array.from(new Set(esp)).forEach(function (v) {
      svg.append('line').attr('x1', L).attr('x2', W - 8).attr('y1', y(v)).attr('y2', y(v)).attr('stroke', 'rgba(160,174,200,.12)').style('pointer-events', 'none');
      svg.append('text').attr('x', L - 6).attr('y', y(v)).attr('dy', '.35em').attr('text-anchor', 'end').style('font-size', '11px').text(nf1.format(v));
    });
    g.filter(function (t) { return t.espessura != null; }).append('rect').attr('x', X).attr('width', LG).attr('y', function (t) { return y(t.espessura) - 2; }).attr('height', 4).attr('rx', 2).attr('fill', '#7CC4FF');
    x.ticks(mob ? 3 : 8).forEach(function (v) { svg.append('text').attr('x', x(v)).attr('y', H - 4).attr('text-anchor', v === 0 ? 'start' : x(v) > W - 28 ? 'end' : 'middle').style('font-size', '11px').text(nf.format(v) + (v === 0 ? ' m' : '')); });
    $('legfora').hidden = false;
    $('legfora').innerHTML = [['--s-cabo', 'Cabo exposto'], ['--s-rep', 'Cabo perdido ou rompido'], ['--s-ava', 'Outra avaria ou reparo a fazer']].map(function (l) { return '<span class="tp-key" style="cursor:default;border:0"><i style="background:var(' + l[0] + ')"></i>' + l[1] + '</span>'; }).join('');
  }

  /* ---------- ficha e fila ---------- */
  function ficha(m) {
    var t = m.ts[est.sel];
    var chk = campos(t);
    $('ficha').innerHTML = '<div class="tp-fh"><h3>Trecho ' + (t.i + 1) + ' de ' + m.ts.length + '</h3><span class="tp-st"><i style="background:' + SIT[t.sit].cor + '"></i>' + SIT[t.sit].n + '</span>' +
      '<span class="tp-nav"><button type="button" class="ca-ghost" data-tpanda="-1" aria-label="Trecho anterior">←</button><button type="button" class="ca-ghost" data-tpanda="1" aria-label="Próximo trecho">→</button></span></div>' +
      '<p class="tp-emd">da emenda ' + esc(t.inicio) + ' até a emenda ' + esc(t.fim) + '</p>' +
      '<dl class="tp-nums"><div><dt>Comprimento</dt><dd>' + nf1.format(t.m) + ' m</dd></div><div><dt>Fabricante</dt><dd>' + esc(cap(t.fabricante)) + (t.classe ? ' ' + esc(t.classe) : '') + '</dd></div><div><dt>Espessura</dt><dd>' + (t.espessura != null ? nf1.format(t.espessura) + ' mm' : '—') + '</dd></div><div><dt>Largura</dt><dd>' + (t.largura_medida != null ? t.largura_medida + '"' : '—') + '</dd></div><div><dt>Instalado em</dt><dd>' + data(t.data_instalacao) + '</dd></div></dl>' +
      '<dl class="tp-chk">' + chk.map(function (c) { var b = bom(c[1]) || /^OK( · OK)?$/.test(limpo(c[1])); return '<div class="' + (b ? '' : 'ruim') + '"><dt>' + c[0] + '</dt><dd>' + esc(limpo(c[1]) || 'sem registro') + '</dd></div>'; }).join('') + '</dl>';
  }
  function fila(m) {
    var l = m.ts.filter(function (t) { return t.sit !== 'ok'; }).sort(ordem).slice(0, 6);
    $('fila').innerHTML = l.length ? l.map(function (t) {
      return '<li><button type="button" data-tpir="' + t.i + '" aria-current="' + (t.i === est.sel) + '"><span class="nn" style="background:' + SIT[t.sit].cor + '">' + (t.i + 1) + '</span><span class="tx" title="' + esc(motivo(t)) + '">' + esc(motivo(t)) + '</span><span class="mm">' + nf.format(t.m) + ' m</span></button></li>';
    }).join('') : '<li class="ca-empty">Nenhum trecho com avaria.</li>';
  }

  function escolher(i) { est.sel = i; desenhar(); var n = raiz.querySelectorAll('.tp-seg, .tp-col')[i]; if (n && document.activeElement === document.body) n.focus({preventScroll: true}); }
  function desenhar() {
    var m = atual(), el = $('desenho');
    raiz.querySelectorAll('[data-tpv]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.tpv === est.v)); });
    raiz.querySelectorAll('[data-tpc]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.tpc === est.c)); });
    $('corpo').hidden = !m; $('vazio').hidden = !!m;
    if (!m) return;
    est.tag = m.tag;
    $('tags').innerHTML = mapas.map(function (x) { return '<button type="button" data-tpt="' + esc(x.tag) + '" aria-pressed="' + (x.tag === m.tag) + '">' + esc(x.tag) + '</button>'; }).join('');
    $('cores').hidden = est.v !== 'loop';
    $('hint').textContent = HINT[est.v];
    $('nota').textContent = (est.v === 'loop' ? 'Losango branco: emenda com problema. O desenho não diz onde o trecho está na esteira agora, porque a correia gira. ' : 'Losango: emenda com problema. A metragem é contada a partir da primeira emenda do mapa. ') +
      'A fila mostra até 6 trechos: primeiro cabo exposto, depois quem perdeu mais cabos, depois o trecho mais longo.';
    if (est.v === 'loop') desenharLoop(el, m); else desenharRX(el, m);
    ficha(m); fila(m);
  }
  function pior(m) { return m.ts.slice().sort(ordem)[0].i; }

  function clique(ev) {
    var b = ev.target.closest('button'); if (!b) return;
    var d = b.dataset, volta = null;
    if (d.tpv) { est.v = d.tpv; est.so = null; }
    else if (d.tpc) { est.c = d.tpc; est.so = null; }
    else if (d.tpt) { est.tag = d.tpt; est.so = null; est.sel = pior(atual()); volta = '[data-tpt="' + d.tpt + '"]'; }
    else if (d.tpso != null) { est.so = est.so === d.tpso ? null : d.tpso; volta = '[data-tpso="' + d.tpso + '"]'; }
    else if (d.tpir) { est.sel = +d.tpir; volta = '[data-tpir="' + d.tpir + '"]'; }
    else if (d.tpanda) { var n = atual().ts.length; est.sel = (est.sel + +d.tpanda + n) % n; volta = '[data-tpanda="' + d.tpanda + '"]'; }
    else return;
    desenhar();
    var f = volta && raiz.querySelector(volta);
    if (f) f.focus({preventScroll: true});
  }

  dash.draw('mapa', {
    mount: function (el) {
      raiz = el;
      el.innerHTML = '<p class="ca-hint" data-tp="hint"></p>' +
        '<p class="ca-empty" data-tp="vazio" hidden>Nenhuma correia com mapa de trechos nos filtros atuais.</p>' +
        '<div class="tp-corpo" data-tp="corpo" hidden>' +
        '<div class="tp-bar"><div class="ca-seg" role="group" aria-label="Correia" data-tp="tags"></div>' +
        '<div class="ca-seg" role="group" aria-label="Forma de ver"><button type="button" data-tpv="loop">Correia inteira</button><button type="button" data-tpv="rx">Ver por parte</button></div></div>' +
        '<div class="tp-cores" data-tp="cores"><span>Colorir por</span><div class="ca-seg" role="group" aria-label="Colorir os trechos por"><button type="button" data-tpc="situacao">Situação</button><button type="button" data-tpc="fabricante">Fabricante</button><button type="button" data-tpc="espessura">Espessura</button></div></div>' +
        '<div data-tp="desenho"></div><div class="tp-leg" data-tp="legfora" hidden></div>' +
        '<div class="tp-baixo"><div data-tp="ficha" aria-live="polite"></div><div><h3>Por onde começar</h3><ol class="tp-fila" data-tp="fila"></ol></div></div>' +
        '<p class="tp-nota" data-tp="nota"></p></div>';
      el.addEventListener('click', clique);
      return {k: null};
    },
    update: function (el, m) {
      var st = dash.data('mapa');
      if (st.status !== 'ok') return;
      var dados = JSON.stringify(st.data), k = el.clientWidth + '|' + dados;
      if (k === m.k) return;
      if (dados !== m.dados) {
        mapas = st.data.map(function (x) { return preparar(x.tag, x.trechos); }).sort(function (x, y) { return y.total - x.total; });
        // mantém a correia e o trecho abertos se continuam no filtro
        var a = mapas.find(function (x) { return x.tag === est.tag; });
        if (!a && mapas.length) { est.tag = mapas[0].tag; est.sel = pior(mapas[0]); est.so = null; }
        else if (a && est.sel >= a.ts.length) est.sel = pior(a);
      }
      m.k = k; m.dados = dados;
      desenhar();
    }
  });
})();
