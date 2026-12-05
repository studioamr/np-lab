/* NORTHPOINT LAB · interfaz (Mesa · Journal · Análisis · 3D) */
(function () {
'use strict';
const $ = id => document.getElementById(id);
const fm = (v, d = 2) => v == null || isNaN(v) ? '—' : (v < 0 ? '−' : '') + '$' + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const pc = v => v == null || isNaN(v) ? '—' : (v * 100).toFixed(1) + '%';
const hm = t => new Date(t).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const hh = t => new Date(t).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
const OK = '<svg viewBox="0 0 24 24" fill="none" stroke="#22d3ee" stroke-width="2.2"><path d="M5 12.5l4.5 4.5L19 6.5"/></svg>', NO = '<svg viewBox="0 0 24 24" fill="none" stroke="#56627a" stroke-width="2"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const WEB = !/^(127\.0\.0\.1|localhost)$/.test(location.hostname);
const api = p => WEB ? ({ '/api/journal': 'data/journal.json', '/api/backtest': 'data/backtest.json' }[p] || (p.startsWith('/api/equidad') ? 'data/equidad.json' : p)) + '?t=' + Date.now() : p;
let S = null, vista = 'mesa', rango = 'cta', BT = null, JR = [], lastSig = 0, lastFlips = -1, lastOpen = null;

/* ---------- utilidades de gráficas ---------- */
function ctx(c) { const r = devicePixelRatio || 1, w = c.clientWidth; if (!c.dataset.h) c.dataset.h = c.getAttribute('height'); const h = +c.dataset.h; c.width = w * r; c.height = h * r; c.style.height = h + 'px'; const x = c.getContext('2d'); x.scale(r, r); return [x, w, h]; }
function linea(c, series, opt = {}) {
  const [x, w, h] = ctx(c), P = 24, L = 58, all = series.flatMap(s => s.v.filter(v => v != null)).concat((opt.marks || []).map(m => m.v));
  if (!all.length) { x.fillStyle = '#56627a'; x.font = '12px Inter'; x.fillText('Sin datos todavía', L, h / 2); return; }
  let lo = Math.min(...all), hi = Math.max(...all); if (opt.zero) lo = Math.min(lo, 0); if (hi === lo) { hi += 1; lo -= 1; } const pad = (hi - lo) * .08; lo -= pad; hi += pad;
  const n = Math.max(...series.map(s => s.v.length)), X = i => L + (w - L - 10) * (i / (n - 1 || 1)), Y = v => P / 2 + (h - P) * (1 - (v - lo) / (hi - lo));
  x.strokeStyle = 'rgba(148,180,255,.08)'; x.fillStyle = '#56627a'; x.font = '10.5px JetBrains Mono'; x.lineWidth = 1;
  for (let k = 0; k <= 4; k++) { const v = lo + (hi - lo) * k / 4, y = Y(v); x.beginPath(); x.moveTo(L, y); x.lineTo(w, y); x.stroke(); x.fillText(opt.fmt ? opt.fmt(v) : v.toFixed(0), 2, y + 3); }
  if (opt.bars) { const b = opt.bars, m = Math.max(...b.map(Math.abs)) || 1; b.forEach((v, i) => { x.fillStyle = v >= 0 ? 'rgba(34,211,238,.3)' : 'rgba(255,93,122,.3)'; const bh = (h * .2) * Math.abs(v) / m; x.fillRect(X(i) - 1.5, h - P / 2 - bh, 3, bh); }); }
  for (const s of series) { x.beginPath(); s.v.forEach((v, i) => { if (v == null) return; i ? x.lineTo(X(i), Y(v)) : x.moveTo(X(i), Y(v)); }); x.strokeStyle = s.c; x.lineWidth = s.w || 1.6; x.setLineDash(s.dash || []); x.stroke(); x.setLineDash([]);
    if (s.fill) { x.lineTo(X(s.v.length - 1), h - P / 2); x.lineTo(X(0), h - P / 2); x.closePath(); const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, s.fill); g.addColorStop(1, 'transparent'); x.fillStyle = g; x.fill(); } }
  for (const m of opt.marks || []) { const y = Y(m.v); x.strokeStyle = m.c; x.setLineDash([5, 4]); x.beginPath(); x.moveTo(L, y); x.lineTo(w, y); x.stroke(); x.setLineDash([]); x.fillStyle = m.c; x.font = '600 10.5px JetBrains Mono'; x.fillText(m.l, w - x.measureText(m.l).width - 6, y - 4); }
}

/* ---------- MESA ---------- */
function kpis() {
  const mt = S.mt || {}, m = S.m, fl = mt.eq != null && mt.bal != null ? mt.eq - mt.bal : null;
  const K = [['Saldo', fm(mt.bal), mt.login ? 'cuenta #' + mt.login : ''], ['Equidad', fm(mt.eq), fl != null ? (fl >= 0 ? '+' : '') + fm(fl) + ' flotante' : ''], ['Dobles en la ronda', `${m.racha} / 11`, `faltan ${m.faltan}`],
    ['Win rate de la ronda', m.ronda.n ? pc(m.ronda.wr) : '—', `${m.ronda.gan} ganados · ${m.ronda.perd} perdidos`], ['Probabilidad de completar 11', m.pLlegar >= .001 ? pc(m.pLlegar) : (m.pLlegar * 100).toFixed(3) + '%', `con win rate ${pc(m.pUsada)}`], ['Margen libre', mt.mfree != null ? fm(mt.mfree) : '—', 'spread ' + (mt.ask && mt.bid ? '$' + (mt.ask - mt.bid).toFixed(2) : '—')]];
  $('kpis').innerHTML = K.map(([a, b, c], i) => `<div class="card kpi"><span>${a}</span><strong class="${i === 1 && fl != null ? (fl >= 0 ? 'u' : 'd') : ''}">${b}</strong><em>${c}</em></div>`).join('');
}
function posicion() {
  const mt = S.mt || {}, P = (mt.pos || []).filter(p => /^BTC/.test(p.sym)), a = S.abierto;
  if (!P.length) { const last = S.flips[S.flips.length - 1];
    $('pos').innerHTML = `<div class="h"><b>Posición en vivo</b><small>${mt.login ? '#' + mt.login : ''}</small></div><div class="flat"><span class="side" style="color:var(--mut);border-color:var(--ln)">SIN POSICIÓN</span><div class="pnl m" style="font-size:44px">Esperando entrada</div>
    <div class="pnlp">La señal se actualiza cada 3 s en el panel de la derecha.</div>${last ? `<div class="lv" style="width:100%"><div><span>Último flip</span><b>${hh(last.ini)}</b></div><div><span>Lado</span><b class="${last.lado === 'buy' ? 'u' : 'd'}">${last.lado === 'buy' ? 'COMPRA' : 'VENTA'}</b></div><div><span>Resultado</span><b class="${last.pnl >= 0 ? 'u' : 'd'}">${last.pnl >= 0 ? '+' : ''}${fm(last.pnl)}</b></div><div><span>Duración</span><b>${Math.round(last.dur / 60)} min</b></div></div>` : ''}</div>`; return; }
  const v = P.reduce((s, p) => s + p.vol, 0), avg = P.reduce((s, p) => s + p.open * p.vol, 0) / v, sd = P[0].side === 'buy' ? 1 : -1, px = sd > 0 ? mt.bid : mt.ask, tp = P[0].tp, sl = P[0].sl, pnl = P.reduce((s, p) => s + p.pnl, 0);
  const base = a ? a.bal0 : mt.bal, dur = a ? Math.round((Date.now() - a.ini) / 1000) : 0, R = sl ? Math.abs(avg - sl) : 0, rNow = R ? (px - avg) * sd / R : 0;
  // posición del precio entre stop (0%) y objetivo (100%)
  const lo = sd > 0 ? sl : tp, hi = sd > 0 ? tp : sl, f = v => hi !== lo ? Math.max(0, Math.min(1, (v - lo) / (hi - lo))) * 100 : 50;
  $('pos').innerHTML = `<div class="h"><b>Posición en vivo</b><small>abierta ${a ? hm(a.ini) : ''} · ${Math.floor(dur / 60)}:${String(dur % 60).padStart(2, '0')}</small></div>
   <div style="display:flex;align-items:center;gap:10px"><span class="side ${sd > 0 ? 'b' : 's'}">${sd > 0 ? 'COMPRA' : 'VENTA'} · ${v.toFixed(2)} BTC</span><span class="pill">${P.length} posiciones · BTCUSDm</span></div>
   <div class="pnl ${pnl >= 0 ? 'u' : 'd'}">${pnl >= 0 ? '+' : ''}${fm(pnl)}</div><div class="pnlp">${base ? (pnl / base * 100).toFixed(1) + '% del saldo' : ''} · ${rNow >= 0 ? '+' : ''}${rNow.toFixed(2)} R</div>
   <div class="track"><div class="rail"></div>
     <div class="mk d" style="left:${f(sl)}%">STOP<br>${sl ? sl.toFixed(0) : '—'}<i></i></div>
     <div class="mk" style="left:${f(avg)}%;color:#e7eefb">ENTRADA<br>${avg.toFixed(0)}<i></i></div>
     <div class="mk u" style="left:${f(tp)}%">OBJETIVO<br>${tp ? tp.toFixed(0) : '—'}<i></i></div>
     <div class="now" style="left:${f(px)}%" title="precio ahora"></div></div>
   <div class="lv"><div><span>Precio ahora</span><b>${px ? px.toFixed(2) : '—'}</b></div><div><span>Al objetivo</span><b class="u">${tp ? '$' + Math.abs(tp - px).toFixed(0) : '—'}</b></div><div><span>Al stop</span><b class="d">${sl ? '$' + Math.abs(px - sl).toFixed(0) : '—'}</b></div><div><span>Mejor · peor</span><b>${fm(a?.mfe, 0)} · ${fm(a?.mae, 0)}</b></div>
   <div><span>Si toca objetivo</span><b class="u">${fm(base * 2, 0)}</b></div><div><span>Si toca stop</span><b class="d">${fm(base + (sl - avg) * sd * v, 0)}</b></div><div><span>Lote</span><b>${v.toFixed(2)} BTC</b></div><div><span>Spread</span><b>$${mt.ask && mt.bid ? (mt.ask - mt.bid).toFixed(1) : '—'}</b></div></div>`;
}
function senal() {
  const s = S.sig || {}; if (!s.px) { $('sig').innerHTML = '<div class="note">Cargando…</div>'; return; } $('sigT').textContent = hm(s.t);
  const col = s.lado === 'COMPRA' ? 'u' : s.lado === 'VENTA' ? 'd' : '';
  $('sig').innerHTML = `<div style="display:flex;align-items:baseline;justify-content:space-between"><span class="big ${col}">${s.lado}</span><b style="font:600 16px var(--mono)">${s.score > 0 ? '+' : ''}${s.score}</b></div>
   <div class="bar" style="height:10px"><i style="${s.score >= 0 ? 'left:50%' : 'right:50%'};width:${Math.min(50, Math.abs(s.score) * 10)}%;background:${s.score >= 0 ? '#22d3ee' : '#ff5d7a'}"></i></div>
   ${s.checks.map(([t, v]) => `<div class="chk">${v ? OK : NO}<span>${t}</span></div>`).join('')}
   <div class="rowx" style="margin-top:6px"><span>Delta minuto · anterior</span><b>${s.dmin} · ${s.dprev}</b></div><div class="rowx"><span>Delta 3 s · movimiento</span><b>${s.d3} · ${s.mv3 > 0 ? '+' : ''}${s.mv3}</b></div><div class="rowx"><span>Distancia a EMA14 · ATR</span><b>${s.ext} · $${s.atr}</b></div>`;
}
function precio() {
  const k = S.mkt; if (!k) return; const mt = S.mt || {}, P = (mt.pos || []).filter(p => /^BTC/.test(p.sym)), marks = [];
  if (P.length) { const v = P.reduce((s, p) => s + p.vol, 0), avg = P.reduce((s, p) => s + p.open * p.vol, 0) / v, off = mt.bid && k.c.length ? (mt.bid + mt.ask) / 2 - k.c[k.c.length - 1] : 0;   // Exness vs Binance
    marks.push({ v: avg - off, c: 'rgba(231,238,251,.8)', l: 'ENTRADA' }); if (P[0].tp) marks.push({ v: P[0].tp - off, c: '#22d3ee', l: 'OBJETIVO' }); if (P[0].sl) marks.push({ v: P[0].sl - off, c: '#ff5d7a', l: 'STOP' }); }
  const n = P.length ? 60 : 180, sl = a => a.slice(-n);
  linea($('pxC'), [{ v: sl(k.c), c: '#e7eefb', w: 1.5 }, { v: sl(k.e14), c: '#5ab0ff', w: 1.2 }, { v: sl(k.c).map(() => k.vw), c: '#ffc861', w: 1, dash: [5, 4] }], { bars: sl(k.d), fmt: v => v.toFixed(0), marks });
}
function escalera() {
  const m = S.m, cta = S.mt?.login, b0 = (S.flips.filter(f => f.cta === cta)[0] || {}).bal0 || m.bal0 || 50; let h = '';
  for (let k = 1; k <= 11; k++) { const v = b0 * Math.pow(2, k), cls = k <= m.racha ? 'ok' : k === m.racha + 1 ? 'now' : ''; h += `<div class="st ${cls}"><i>Flip ${k}</i><b>${v >= 1000 ? '$' + (v / 1000).toFixed(v >= 10000 ? 0 : 1) + 'k' : '$' + v.toFixed(0)}</b></div>`; }
  $('ladder').innerHTML = h; $('ladderInfo').textContent = `desde ${fm(b0)} · ${m.racha} dobles seguidos`;
}

function portafolio() {
  const E = S.port, el = $('port'); if (!E) { el.style.display = 'none'; return; } el.style.display = '';
  const A = E.actual, val = E.caja + (A ? A.saldo : 0), pct = Math.min(1, val / E.meta), tot = Math.floor(E.inicial / E.bala), H = E.historial || [];
  const q = H.filter(b => b.resultado === 'quemada').length, c = H.filter(b => b.resultado === 'cobrada').length;
  let balas = ''; for (let i = 1; i <= Math.max(tot, E.n); i++) { const h = H.find(b => b.n === i), cls = h ? (h.resultado === 'cobrada' ? 'c' : 'q') : A && A.n === i ? 'a' : ''; balas += `<i class="${cls}" title="Bala ${i}${h ? ' · ' + h.resultado + ' · $' + h.saldo : ''}">${i}</i>`; }
  el.innerHTML = `<div class="h"><b>Portafolio madre</b><small>${E.estado === 'activo' ? 'activo' : E.estado} · balas de ${fm(E.bala, 0)} · cobro en flip ${E.flipCobro} (×${Math.pow(2, E.flipCobro)})</small></div>
   <div class="pt"><div><span>Valor del portafolio</span><div class="v ${val >= E.inicial ? 'u' : 'd'}">${fm(val)}</div></div>
   <div><span>En caja</span><b>${fm(E.caja)}</b></div><div><span>Bala en juego</span><b>${A ? '#' + A.n + ' · ' + fm(A.saldo) : '—'}</b></div><div><span>Flips de la bala</span><b>${A ? A.dobles + ' / ' + E.flipCobro : '—'}</b></div><div><span>Balas</span><b><span class="d" style="display:inline">${q} quemadas</span> · <span class="gold" style="display:inline">${c} cobradas</span></b></div></div>
   <div class="prog"><i style="width:${(pct * 100).toFixed(1)}%"></i></div><div class="note" style="margin:0">${fm(val, 0)} de ${fm(E.meta, 0)} · ${(pct * 100).toFixed(1)}% de la meta · una bala cobrada en el flip ${E.flipCobro} vale ${fm(E.bala * Math.pow(2, E.flipCobro), 0)}</div>
   <div class="balas">${balas}</div>`;
}

/* ---------- JOURNAL ---------- */
async function journal() {
  try { JR = await (await fetch(api('/api/journal'))).json(); } catch (e) { return; }
  $('jrN').textContent = JR.length + ' entradas';
  const fl = S ? S.flips : [];
  $('jr').innerHTML = JR.map((j, i) => {
    const c = j.cierre, w = c ? c.pnl >= 0 : null, sd = /COMPRA|buy/i.test(j.lado) ? 1 : -1, R = j.sl && j.entrada ? Math.abs(j.entrada - j.sl) : 0, rr = R && j.tp ? Math.abs(j.tp - j.entrada) / R : 0;
    const chips = j.datos ? Object.entries(j.datos).map(([k, v]) => `<span>${k} ${v}</span>`).join('') : '';
    return `<div class="jr"><div class="tl"><b>${hh(j.t)}</b><small>${new Date(j.t).toLocaleDateString('es-MX', { day: '2-digit', month: 'short' })}</small><br><small>#${j.cta || ''}</small></div>
    <div class="ticket card ${w == null ? '' : w ? 'w' : 'l'}"><div class="th"><span class="side ${sd > 0 ? 'b' : 's'}">${sd > 0 ? 'COMPRA' : 'VENTA'}</span><span class="pill">BTCUSD · ${j.lote ?? '—'} BTC</span><span class="id">T-${String(JR.length - i).padStart(3, '0')}</span>
      <span class="res ${w == null ? 'm' : w ? 'u' : 'd'}">${c ? (c.pnl >= 0 ? '+' : '') + fm(c.pnl) : 'ABIERTO'}</span></div>
    <div class="lvl"><div><span>Entrada</span><b>${j.entrada ? j.entrada.toFixed(2) : '—'}</b></div><div><span>Objetivo</span><b class="u">${j.tp ? j.tp.toFixed(2) : '—'}</b></div><div><span>Stop</span><b class="d">${j.sl ? j.sl.toFixed(2) : '—'}</b></div><div><span>Riesgo : beneficio</span><b>1 : ${rr ? rr.toFixed(2) : '—'}</b></div><div><span>Saldo</span><b>${c ? fm(c.bal0, 0) + ' → ' + fm(c.bal1, 0) : '—'}</b></div></div>
    <div class="tes"><b>Tesis de entrada</b>${j.tesis || '—'}</div><div class="chips">${chips}</div>${j.leccion ? `<div class="lec"><b style="font-size:10.5px;letter-spacing:.1em;color:var(--gold)">LECCIÓN</b><br>${j.leccion}</div>` : ''}</div></div>`; }).join('') || '<div class="note">Sin entradas todavía.</div>';
}

/* ---------- ANÁLISIS ---------- */
function metricas() {
  const r = S.m.ronda, h = S.m.hist, L = [['Flips', r.n, h.n], ['Win rate', pc(r.wr), pc(h.wr)], ['Esperanza por flip', fm(r.esperanza), fm(h.esperanza)], ['Ganancia promedio', fm(r.aw), fm(h.aw)], ['Pérdida promedio', fm(r.al), fm(h.al)],
    ['Profit factor', r.pf == null || r.pf === Infinity ? '∞' : r.pf.toFixed(2), h.pf == null || h.pf === Infinity ? '∞' : h.pf.toFixed(2)], ['Mejor racha', r.mejor, h.mejor], ['Duración promedio', Math.round(r.dur / 60) + ' min', Math.round(h.dur / 60) + ' min'], ['Dobles', r.dobles, h.dobles], ['Caída máxima (cuenta)', pc(S.m.dd), '']];
  $('met').innerHTML = L.map(([a, b, c]) => `<div class="rowx"><span>${a}</span><b>${b}${c !== '' ? ` <span style="color:var(--mut2)">· ${c}</span>` : ''}</b></div>`).join('');
}
function flipsTabla() {
  const F = [...S.flips].reverse(); $('flN').textContent = F.length + ' registrados';
  $('flT').innerHTML = F.map(f => `<tr><td>${hh(f.ini)}</td><td>#${String(f.cta).slice(-4)}</td><td class="${f.lado === 'buy' ? 'u' : 'd'}">${f.lado === 'buy' ? 'COMPRA' : 'VENTA'}</td><td>${(f.maxVol || 0).toFixed(2)}</td><td>${fm(f.bal0, 0)} → ${fm(f.bal1, 0)}</td><td class="${f.pnl >= 0 ? 'u' : 'd'}">${f.pnl >= 0 ? '+' : ''}${fm(f.pnl)}</td><td>${pc(f.pct)}</td><td>${f.dur >= 60 ? Math.round(f.dur / 60) + 'm' : f.dur + 's'}</td><td><span class="tag ${f.res}">${f.res}</span></td></tr>`).join('');
  linea($('flC'), [{ v: S.flips.map(f => f.pct * 100), c: 'rgba(90,176,255,.6)', w: 1 }], { zero: 1, fmt: v => v.toFixed(0) + '%', bars: S.flips.map(f => f.pct) });
}
async function equidad() { try { const E = await (await fetch(rango === 'todo' || !WEB ? api('/api/equidad' + (rango === 'todo' ? '?todo=1&cta=x' : '')) : api('/api/equidad'))).json();
  linea($('eqC'), [{ v: E.map(p => p[2]), c: '#5ab0ff', w: 1.8, fill: 'rgba(90,176,255,.22)' }, { v: E.map(p => p[1]), c: 'rgba(231,238,251,.35)', w: 1, dash: [3, 3] }], { fmt: v => '$' + v.toFixed(0), marks: S && S.m.bal0 && rango === 'cta' ? [{ v: S.m.bal0, c: 'rgba(255,200,97,.7)', l: 'INICIO ' + fm(S.m.bal0, 0) }] : [] });
  $('eqNote').textContent = E.length ? `${E.length} puntos · desde ${hm(E[0][0])} · punteada = saldo, sólida = equidad` : ''; } catch (e) {} }
function montecarlo() {
  const p = +$('mcR').value / 100; $('mcP').textContent = Math.round(p * 100) + '%';
  const [x, w, h] = ctx($('mcC')), N = 3000, L = 44, B = 18, cw = (w - L - 10) / 11, llegan = Array(12).fill(0);
  let sd = 3; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  x.strokeStyle = 'rgba(148,180,255,.08)'; x.fillStyle = '#56627a'; x.font = '10.5px JetBrains Mono';
  const Y = k => h - B - (h - B - 10) * (k / 11);
  for (let k = 0; k <= 11; k += 1) { if (k % 2 === 0) { x.beginPath(); x.moveTo(L, Y(k)); x.lineTo(w, Y(k)); x.stroke(); x.fillText('×' + Math.pow(2, k), 2, Y(k) + 3); } }
  for (let i = 0; i < N; i++) { let k = 0; x.beginPath(); x.moveTo(L, Y(0)); for (let f = 1; f <= 11; f++) { const win = rnd() < p; if (!win) { x.lineTo(L + f * cw, h - B + 2); break; } k++; x.lineTo(L + f * cw, Y(k)); } llegan[k]++; if (i < 400) { x.strokeStyle = k >= 11 ? 'rgba(255,200,97,.9)' : k >= 5 ? 'rgba(34,211,238,.25)' : 'rgba(90,176,255,.06)'; x.lineWidth = k >= 11 ? 2 : 1; x.stroke(); } }
  for (let f = 1; f <= 11; f++) { x.fillText('F' + f, L + f * cw - 8, h - 3); }
  const acum = k => llegan.slice(k).reduce((a, b) => a + b, 0) / N;
  $('mcN').innerHTML = `De ${N.toLocaleString('es-MX')} rondas simuladas: <b class="u">${pc(acum(3))}</b> llegan al flip 3, <b class="u">${pc(acum(5))}</b> al 5, <b class="gold">${(acum(11) * 100).toFixed(2)}%</b> completan los 11. Mueve el win rate para ver cuánto cambia.`;
}
function reloj() {
  const [x, w, h] = ctx($('clC')), cx = w / 2, cy = h / 2, R = Math.min(w, h) / 2 - 22;
  x.strokeStyle = 'rgba(148,180,255,.12)'; for (const r of [R, R * .66, R * .33]) { x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.stroke(); }
  x.fillStyle = '#56627a'; x.font = '10.5px JetBrains Mono'; x.textAlign = 'center';
  for (let hr = 0; hr < 24; hr += 3) { const a = hr / 24 * Math.PI * 2 - Math.PI / 2; x.fillText(String(hr).padStart(2, '0'), cx + Math.cos(a) * (R + 13), cy + Math.sin(a) * (R + 13) + 3); }
  x.textAlign = 'left';
  const mx = Math.max(...S.flips.map(f => Math.abs(f.pct)), 0.01);
  S.flips.forEach(f => { const d = new Date(f.ini), a = (d.getHours() + d.getMinutes() / 60) / 24 * Math.PI * 2 - Math.PI / 2, r = R * (.25 + .75 * Math.min(1, Math.abs(f.pct) / mx)), s = 4 + 14 * Math.min(1, (f.maxVol || .05) / .8);
    const g = x.createRadialGradient(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0, cx + Math.cos(a) * r, cy + Math.sin(a) * r, s); const c = f.pnl >= 0 ? '34,211,238' : '255,93,122'; g.addColorStop(0, `rgba(${c},.95)`); g.addColorStop(1, `rgba(${c},0)`);
    x.strokeStyle = `rgba(${c},.25)`; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); x.stroke(); x.fillStyle = g; x.beginPath(); x.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, s, 0, Math.PI * 2); x.fill(); });
  x.fillStyle = '#e7eefb'; x.font = '600 13px JetBrains Mono'; x.textAlign = 'center'; x.fillText(S.flips.length + ' flips', cx, cy + 4); x.textAlign = 'left';
}
function calor() {
  const k = S.mkt; if (!k) return; const [x, w, h] = ctx($('hmC')), d = k.d.slice(-180), cols = 30, rows = Math.ceil(d.length / cols), cw = w / cols, ch = (h - 4) / rows, m = Math.max(...d.map(Math.abs)) || 1;
  d.forEach((v, i) => { const a = Math.min(1, Math.abs(v) / m), c = v >= 0 ? `rgba(34,211,238,${.08 + a * .85})` : `rgba(255,93,122,${.08 + a * .85})`; x.fillStyle = c; x.fillRect((i % cols) * cw + 1, Math.floor(i / cols) * ch + 1, cw - 2, ch - 2); });
  $('hmC').onmousemove = e => { const r = $('hmC').getBoundingClientRect(), i = Math.floor((e.clientY - r.top) / ch) * cols + Math.floor((e.clientX - r.left) / cw); if (d[i] == null) return tip(); const t = k.t.slice(-180)[i]; tip(e, `${hh(t)} · delta ${d[i] >= 0 ? '+' : ''}${d[i].toFixed(1)} BTC<br>cierre ${k.c.slice(-180)[i].toFixed(0)}`); };
  $('hmC').onmouseleave = () => tip();
}
async function backtest() { try { const B = await (await fetch(api('/api/backtest'))).json(); if (!B.res) return setTimeout(backtest, 5000); BT = B; $('btT').textContent = `${B.dias} días · ${B.velas.toLocaleString('es-MX')} velas · spread $${B.spread}`;
  $('btB').innerHTML = B.res.map((r, i) => `<tr><td style="font-family:Inter;white-space:normal">${r.regla}</td><td>${r.k}×</td><td>${r.trades}</td><td class="${r.wr >= .5 ? 'u' : 'd'}">${pc(r.wr)}</td><td><canvas data-i="${i}" height="26" style="width:100px"></canvas></td></tr>`).join('');
  document.querySelectorAll('#btB canvas').forEach(c => { const r = B.res[+c.dataset.i], [x, w, h] = ctx(c), v = r.curva, lo = Math.min(...v), hi = Math.max(...v); x.beginPath(); v.forEach((y, i) => { const X = i / (v.length - 1 || 1) * w, Y = h - 2 - (h - 4) * (y - lo) / ((hi - lo) || 1); i ? x.lineTo(X, Y) : x.moveTo(X, Y); }); x.strokeStyle = v[v.length - 1] >= 0 ? '#22d3ee' : '#ff5d7a'; x.lineWidth = 1.3; x.stroke(); });
  } catch (e) { setTimeout(backtest, 5000); } }

/* ---------- 3D ---------- */
function tip(e, html) { const t = $('tip'); if (!e) { t.style.display = 'none'; return; } t.innerHTML = html; t.style.display = 'block'; t.style.left = (e.clientX + 14) + 'px'; t.style.top = (e.clientY + 14) + 'px'; }
function escena3d(el) {
  const R = new THREE.WebGLRenderer({ antialias: true, alpha: true }); R.setPixelRatio(Math.min(2, devicePixelRatio)); R.setSize(el.clientWidth, el.clientHeight); el.innerHTML = ''; el.appendChild(R.domElement);
  const S3 = new THREE.Scene(), C = new THREE.PerspectiveCamera(45, el.clientWidth / el.clientHeight, .1, 100); C.position.set(0, 2.2, 7.5); C.lookAt(0, 0, 0);
  S3.add(new THREE.AmbientLight(0x6688ff, .6)); const dl = new THREE.DirectionalLight(0xffffff, .9); dl.position.set(3, 6, 4); S3.add(dl);
  const G = new THREE.Group(); S3.add(G); let drag = null, ry = .6, rx = .25, auto = true;
  el.onpointerdown = e => { drag = [e.clientX, e.clientY]; auto = false; }; el.onpointerup = () => drag = null;
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(); let hover = [];
  el.onpointermove = e => { if (drag) { ry += (e.clientX - drag[0]) * .008; rx = Math.max(-1, Math.min(1.2, rx + (e.clientY - drag[1]) * .006)); drag = [e.clientX, e.clientY]; }
    const r = el.getBoundingClientRect(); mouse.x = (e.clientX - r.left) / r.width * 2 - 1; mouse.y = -(e.clientY - r.top) / r.height * 2 + 1; ray.setFromCamera(mouse, C); const hit = ray.intersectObjects(hover)[0]; if (hit && hit.object.userData.tip) tip(e, hit.object.userData.tip); else tip(); };
  el.onpointerleave = () => tip();
  (function loop() { if (!el.isConnected) return; requestAnimationFrame(loop); if (auto) ry += .003; G.rotation.y = ry; G.rotation.x = rx; R.render(S3, C); })();
  const grid = new THREE.GridHelper(6, 12, 0x2a4b8a, 0x13213f); grid.position.y = -1.5; G.add(grid);
  return { G, hover, S3 };
}
function flips3d() {
  const { G, hover } = escena3d($('fl3')), F = S.flips; if (!F.length) return;
  const t0 = F[0].ini, t1 = F[F.length - 1].ini || t0 + 1, mxd = Math.max(...F.map(f => f.dur), 1), mxp = Math.max(...F.map(f => Math.abs(f.pct)), .01);
  const pts = [];
  F.forEach(f => { const x = ((f.ini - t0) / ((t1 - t0) || 1) - .5) * 5, y = f.pct / mxp * 1.4, z = (f.dur / mxd - .5) * 4, c = f.pnl >= 0 ? 0x22d3ee : 0xff5d7a;
    const m = new THREE.Mesh(new THREE.SphereGeometry(.08 + .25 * Math.min(1, (f.maxVol || .05) / .8), 24, 16), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: .55, roughness: .3, metalness: .2 }));
    m.position.set(x, y, z); m.userData.tip = `${hh(f.ini)} · ${f.lado === 'buy' ? 'COMPRA' : 'VENTA'} ${(f.maxVol || 0).toFixed(2)} BTC<br>${fm(f.bal0, 0)} → ${fm(f.bal1, 0)} (${pc(f.pct)})<br>${Math.round(f.dur / 60)} min · ${f.res}`; G.add(m); hover.push(m); pts.push(m.position.clone());
    const st = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x, -1.5, z), new THREE.Vector3(x, y, z)]), new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: .35 })); G.add(st); });
  G.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x5ab0ff, transparent: true, opacity: .5 })));
  const zero = new THREE.Mesh(new THREE.PlaneGeometry(6, 4.4), new THREE.MeshBasicMaterial({ color: 0x5ab0ff, transparent: true, opacity: .05, side: THREE.DoubleSide })); zero.rotation.x = -Math.PI / 2; G.add(zero);
}
function reglas3d() {
  if (!BT || !BT.res) return; const { G, hover } = escena3d($('bt3')), reglas = [...new Set(BT.res.map(r => r.regla))], ks = [...new Set(BT.res.map(r => r.k))];
  BT.res.forEach(r => { const i = reglas.indexOf(r.regla), j = ks.indexOf(r.k), hgt = Math.max(.05, (r.wr - .3) / .25 * 2.6), c = r.wr >= .5 ? 0x22d3ee : r.wr >= .46 ? 0x5ab0ff : 0xff5d7a;
    const m = new THREE.Mesh(new THREE.BoxGeometry(.6, hgt, .6), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: .35, transparent: true, opacity: .88, roughness: .35 }));
    m.position.set((i - (reglas.length - 1) / 2) * 1.05, -1.5 + hgt / 2, (j - .5) * 1.3); m.userData.tip = `${r.regla}<br>${r.k}× ATR · ${r.trades} trades<br>win rate ${pc(r.wr)}`; G.add(m); hover.push(m); });
  const h50 = (.5 - .3) / .25 * 2.6, pl = new THREE.Mesh(new THREE.PlaneGeometry(6, 3), new THREE.MeshBasicMaterial({ color: 0xffc861, transparent: true, opacity: .12, side: THREE.DoubleSide })); pl.rotation.x = -Math.PI / 2; pl.position.y = -1.5 + h50; G.add(pl);
}
let brainBig = null, mPrev = null;
function madre() {
  const E = S.port; if (!E) { $('mVal').textContent = '—'; $('mSub').textContent = 'El portafolio arranca cuando la demo tenga $1,000'; $('mEstado').textContent = 'esperando'; return; }
  const A = E.actual, val = E.caja + (A ? A.saldo : 0), P = (S.mt?.pos || []).filter(p => /^BTC/.test(p.sym)), flot = P.reduce((a, p) => a + p.pnl, 0), vivo = val + flot;
  const H = E.historial || [], q = H.filter(b => b.resultado === 'quemada').length, c = H.filter(b => b.resultado === 'cobrada').length, pct = Math.min(1, vivo / E.meta);
  const el = $('mVal'); el.textContent = fm(vivo); if (mPrev != null && Math.abs(vivo - mPrev) >= .5) { el.classList.remove('sube'); void el.offsetWidth; el.classList.add('sube'); brainBig && brainBig.rafaga(vivo > mPrev ? 0x22d3ee : 0xff5d7a); } mPrev = vivo;
  $('mSub').innerHTML = `${vivo >= E.inicial ? '+' : ''}${fm(vivo - E.inicial)} desde ${fm(E.inicial, 0)}${P.length ? ` · <span class="${flot >= 0 ? 'u' : 'd'}">${flot >= 0 ? '+' : ''}${fm(flot)} en juego</span>` : ''}`;
  $('mEstado').textContent = E.estado === 'activo' ? (P.length ? 'BALA EN JUEGO' : 'BUSCANDO ENTRADA') : E.estado.toUpperCase();
  $('mBar').style.width = (pct * 100).toFixed(1) + '%'; $('mMeta').textContent = (pct * 100).toFixed(1) + '% de ' + fm(E.meta, 0);
  $('mStats').innerHTML = `<div><span>En caja</span><b>${fm(E.caja)}</b></div><div><span>Bala en juego</span><b>${A ? '#' + A.n + ' · ' + fm(A.saldo) : '—'}</b></div><div><span>Flips de la bala</span><b>${A ? A.dobles + ' / ' + E.flipCobro : '—'}</b></div><div><span>Quemadas</span><b class="d">${q}</b></div><div><span>Cobradas</span><b class="gold">${c}</b></div>`;
  let b = ''; for (let i = 1; i <= Math.max(Math.floor(E.inicial / E.bala), E.n); i++) { const h = H.find(x => x.n === i), cls = h ? (h.resultado === 'cobrada' ? 'c' : 'q') : A && A.n === i ? 'a' : ''; b += `<i class="${cls}">${i}</i>`; } $('mBalas').innerHTML = b;
}
function heroStats() { const h = S.m.hist, F = S.flips, mult = F.length ? Math.max(...F.map(f => f.bal1)) / Math.min(...F.map(f => f.bal0).filter(v => v > 0)) : 0;
  $('heroStats').innerHTML = `<div><span>Flips registrados</span><b>${h.n}</b></div><div><span>Mejor racha</span><b class="u">${h.mejor}</b></div><div><span>Máximo multiplicado</span><b class="gold">×${mult.toFixed(1)}</b></div><div><span>Win rate histórico</span><b>${pc(h.wr)}</b></div>`; }

/* ---------- ciclo ---------- */
function pintar() {
  if (!S) return; const mt = S.mt || {};
  if (!WEB) { $('dot').className = 'dot ' + (mt.alive ? 'on' : 'bad'); $('conn').textContent = mt.alive ? 'en vivo · MT5 por DEPTH' : (mt.err || 'MT5 sin conexión'); } $('acct').textContent = mt.login ? `Exness ${mt.kind === 'real' ? 'REAL' : 'demo'} #${mt.login}` : '—';
  if (vista === 'mesa') { portafolio(); kpis(); posicion(); senal(); precio(); escalera(); }
  if (vista === 'analisis') { metricas(); flipsTabla(); calor(); }
  if (vista === 'tres') madre();
  // el cerebro reacciona al flujo
  const s = S.sig; if (s && s.t !== lastSig) { lastSig = s.t; const f = Math.min(6, Math.abs(s.d3) / 6 + Math.abs(s.score)); const col = s.score >= 0 ? 0x22d3ee : 0xff5d7a; mini && mini.pulso(col, f); brainBig && brainBig.pulso(col, f * 3); }
  const open = !!S.abierto; if (open !== lastOpen) { if (lastOpen != null) { mini && mini.rafaga(open ? 0xffc861 : 0x22d3ee); brainBig && brainBig.rafaga(open ? 0xffc861 : 0x22d3ee); if (vista === 'journal') journal(); } lastOpen = open; }
  if (S.flips.length !== lastFlips) { lastFlips = S.flips.length; if (vista === 'analisis') { reloj(); equidad(); } }
}
function cambiar(v) { vista = v; document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.v === v)); document.querySelectorAll('.view').forEach(x => x.classList.toggle('on', x.id === 'v-' + v));
  try { localStorage.setItem('lab.vista', v); } catch (e) {}
  if (v === 'journal') journal(); if (v === 'analisis') { equidad(); montecarlo(); if (S) { reloj(); } backtest(); }
  if (v === 'tres') { if (!brainBig) brainBig = Cerebro($('brainBig'), { n: 2200, giro: .0018, z: 5.6 }); }
  pintar(); }
document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => cambiar(b.dataset.v));
document.querySelectorAll('#eqTabs button').forEach(b => b.onclick = () => { document.querySelectorAll('#eqTabs button').forEach(x => x.classList.toggle('on', x === b)); rango = b.dataset.r; equidad(); });
$('mcR').oninput = montecarlo;
let mini = null; try { mini = Cerebro($('brainMini'), { n: 420, mini: true, giro: .006 }); } catch (e) {}
let n = 0; const llega = d => { S = d; pintar(); if (++n % 10 === 0 && vista === 'analisis') equidad(); if (n % 15 === 0 && vista === 'journal') journal(); if (WEB) { const age = Math.round((Date.now() - S.t) / 1000); $('conn').textContent = age < 150 ? 'web · actualizado hace ' + age + ' s' : 'web · la app de escritorio no publica desde hace ' + Math.round(age / 60) + ' min'; $('dot').className = 'dot ' + (age < 150 ? 'on' : 'bad'); } };
if (WEB) { const poll = async () => { try { llega(await (await fetch(api('data/snap.json'))).json()); } catch (e) { $('conn').textContent = 'sin datos publicados'; } }; poll(); setInterval(poll, 15000); n = 9; }
else { const es = new EventSource('/api/stream'); es.onmessage = e => llega(JSON.parse(e.data)); es.onerror = () => { $('dot').className = 'dot bad'; $('conn').textContent = 'reconectando…'; }; }
setInterval(() => $('clock').textContent = new Date().toLocaleTimeString('es-MX'), 1000);
addEventListener('resize', () => { if (vista === 'analisis') { montecarlo(); reloj(); equidad(); } pintar(); });
backtest();
let v0 = 'mesa'; try { v0 = localStorage.getItem('lab.vista') || 'mesa'; } catch (e) {} cambiar(v0);
})();
