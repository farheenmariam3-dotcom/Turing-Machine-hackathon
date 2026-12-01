{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const show = s => s === B ? 'B' : s;
const OPS = [
  { key:'add', tab:'Add', sym:'+', maxA:8, maxB:6 },
  { key:'fastadd', tab:'Add (ripple-carry)', sym:'+', maxA:10, maxB:10 },
  { key:'sub', tab:'Subtract', sym:'−', maxA:8, maxB:6 },
  { key:'mul', tab:'Multiply', sym:'×', maxA:5, maxB:4 },
  { key:'div', tab:'Divide', sym:'÷', maxA:8, maxB:5 }
];
const DEFAULTS = { add:['1011','110'], fastadd:['101101','11011'], sub:['1101','101'], mul:['101','11'], div:['1110','100'] };
const COLORS = { add:'#2f6fdf', fastadd:'#178a4c', sub:'#e8590c', mul:'#c2255c', div:'#7048e8' };
const SPEEDS = [1,2,4,8,16,40,120,500,2500,12000];
// [x, y, self-loop direction in degrees]
const LAYOUT = {
  add: { start:180, P:{ q0:[90,260,-90], q1:[260,260,-90], q2:[430,125,-90], q3:[660,195,0], q4:[480,385,90], q5:[260,430,0], qH:[90,430] } },
  sub: { start:180, P:{ q0:[90,260,-90], q1:[260,260,-90], q2:[430,125,-90], q3:[640,195,-90], q4:[480,385,90], q5:[260,430,0], qH:[90,430], qR:[700,430] } },
  fastadd: { start:135, P:{ s0:[470,265,-125], s1:[210,265], c0:[310,125,-90], a0:[560,115,-90], c1:[310,415,90], a1:[560,420,90], cy:[730,330,-90], f:[110,115,-90], qH:[70,430] } }
};

let cur = 'add', m = null, tm = null, running = false, raf = 0, acc = 0, lastT = 0, layout = [], logLines = [];

// ---------- tabs ----------
$('tabs').innerHTML = OPS.map(o => `<button class="tab" role="tab" type="button" id="tab-${o.key}" aria-selected="${o.key===cur}">${esc(o.tab)}</button>`).join('');
OPS.forEach(o => $('tab-' + o.key).addEventListener('click', () => selectOp(o.key)));

function selectOp(k) {
  cur = k;
  OPS.forEach(o => $('tab-' + o.key).setAttribute('aria-selected', o.key === k));
  $('ina').value = DEFAULTS[k][0]; $('inb').value = DEFAULTS[k][1];
  try { location.hash = k; } catch (e) {}
  load();
}

// ---------- input ----------
function op() { return OPS.find(o => o.key === cur); }
function validate() {
  const o = op(); let ok = true;
  for (const [id, d, max] of [['ina','da',o.maxA],['inb','db',o.maxB]]) {
    const v = $(id).value.trim();
    const good = /^[01]+$/.test(v) && v.length <= max;
    $(id).classList.toggle('err', !good);
    $(d).textContent = good ? `= ${parseInt(v,2)} in decimal` : `use 0s and 1s, up to ${max} bits`;
    ok = ok && good;
  }
  return ok;
}
$('ina').addEventListener('input', () => { if (validate()) load(true); });
$('inb').addEventListener('input', () => { if (validate()) load(true); });
$('load').addEventListener('click', () => load());
$('rnd').addEventListener('click', () => {
  const o = op(), r = n => (Math.floor(Math.random() * (2 ** n))).toString(2);
  let a = r(Math.min(o.maxA, cur === 'mul' ? 4 : 6)), b = r(Math.min(o.maxB, cur === 'mul' ? 3 : 4));
  if (cur === 'sub' && parseInt(b,2) > parseInt(a,2)) [a, b] = [b, a];
  if (cur === 'div' && parseInt(b,2) === 0) b = '10';
  $('ina').value = a; $('inb').value = b; load();
});

// ---------- load machine ----------
function load(soft) {
  if (!validate()) return;
  pause();
  const a = $('ina').value.trim(), b = $('inb').value.trim();
  m = buildMachine(cur, a, b);
  tm = new TM(m);
  $('opsym').textContent = op().sym;
  $('blurb').textContent = m.blurb;
  // field layout for colouring
  layout = [];
  if (m.kind === 'compiled') {
    let p = 0;
    m.fields.forEach((f, i) => { if (i) layout[p++] = 's'; for (let j = 0; j < f.width; j++) layout[p++] = i; });
    $('legend').innerHTML = m.fields.map((f, i) => `<span><i style="background:var(--f${i})"></i>${esc(f.name)}${f.name==='t'?' (temporary)':''}</span>`).join('') + `<span>separators: ${m.seps.slice(1).map(esc).join(' ')}</span>`;
  } else {
    [...m.tape].forEach((ch, i) => layout[i] = /[01]/.test(ch) ? (i < m.tape.indexOf(m.op) ? 0 : 1) : 's');
    $('legend').innerHTML = `<span><i style="background:var(--f0)"></i>a</span><span><i style="background:var(--f1)"></i>b</span><span><i style="background:#fff;border-color:#c2255c"></i>just written (pink text)</span>`;
  }
  $('sStates').textContent = Object.keys(m.rules).length + m.accept.length + m.reject.length;
  logLines = [];
  buildTable(); buildDiagram(); render(true);
}

// ---------- tape ----------
function cellW() { return window.innerWidth <= 600 ? 40 : 46; }
function render(noAnim) {
  const lo = Math.min(tm.minPos, tm.head) - 8, hi = Math.max(tm.maxPos, tm.head) + 8;
  let h = '';
  for (let i = lo; i <= hi; i++) {
    const s = tm.read(i), f = layout[i];
    const cls = ['cell', s === B ? 'blank' : '', i === tm.head ? 'on' : '', tm.last && tm.last.pos === i ? 'w' : '', f === 's' ? 'sep' : ''].join(' ');
    h += `<div class="${cls}" ${typeof f === 'number' && s !== B ? `data-f="${f}"` : ''}>${i % 5 === 0 ? `<span class="ix">${i}</span>` : ''}${s === B ? '·' : esc(s)}</div>`;
  }
  const strip = $('strip'), cw = cellW(), W = $('tapebox').clientWidth;
  strip.classList.toggle('anim', !noAnim && SPEEDS[$('spd').value - 1] <= 8);
  strip.innerHTML = h;
  strip.style.transform = `translateX(${W / 2 - (tm.head - lo) * (cw - 1) - cw / 2}px)`;
  $('hstate').textContent = tm.state;
  $('sSteps').textContent = tm.steps.toLocaleString();
  $('sCells').textContent = (tm.maxPos - tm.minPos + 1).toLocaleString();
  $('sVis').textContent = tm.visited.size;
  const L = tm.last;
  if (L) {
    $('nowD').textContent = `δ(${L.from}, ${show(L.read)}) = (${show(L.write)}, ${L.move}, ${L.to})`;
    $('nowE').textContent = m.desc[L.from] || '';
  } else { $('nowD').textContent = 'Ready'; $('nowE').textContent = 'Press Step or Run to start. ' + (m.desc[tm.state] || ''); }
  if (tm.halted) $('nowE').textContent = m.desc[tm.state] || 'Halted';
  highlight();
  showResult();
  $('bk').disabled = !tm.hist.length;
  $('st').disabled = $('fin').disabled = tm.halted;
  $('run').disabled = tm.halted;
  $('run').textContent = running ? 'Pause' : 'Run';
}

function showResult() {
  const r = $('result');
  if (!tm.halted) { r.className = 'result'; return; }
  const a = parseInt($('ina').value, 2), b = parseInt($('inb').value, 2);
  if (!tm.accepted) {
    r.className = 'result show rej';
    r.innerHTML = `<b>${esc(m.desc[tm.state] || 'Rejected: no rule for this symbol')}</b> (after ${tm.steps.toLocaleString()} steps). The machine stopped in a reject state, so there is no answer.`;
    return;
  }
  const parts = tm.result().parts, v = parts.map(p => parseInt(p.bits || '0', 2));
  let expect, text;
  if (cur === 'add' || cur === 'fastadd') { expect = [a + b]; text = `${a} + ${b} = ${v[0]}`; }
  if (cur === 'sub') { expect = [a - b]; text = `${a} − ${b} = ${v[0]}`; }
  if (cur === 'mul') { expect = [a * b]; text = `${a} × ${b} = ${v[0]}`; }
  if (cur === 'div') { expect = [Math.floor(a / b), a % b]; text = `${a} ÷ ${b} = ${v[0]} remainder ${v[1]}`; }
  const ok = expect.every((e, i) => e === v[i]);
  r.className = 'result show' + (ok ? '' : ' rej');
  r.innerHTML = `<b>${esc(text)}</b> ${ok ? '✓ matches normal arithmetic' : '✗ does not match'}<br><span class="mono">${parts.map(p => esc(p.name) + ' = ' + esc((p.bits || '0').replace(/^0+(?=.)/, ''))).join('   ')}</span> · ${tm.steps.toLocaleString()} steps`;
}

// ---------- run loop ----------
function stepOnce() {
  if (tm.halted) return;
  const before = tm.state, pos = tm.head, sym = tm.read();
  tm.step();
  if (tm.last) {
    logLines.push(`${String(tm.steps).padStart(7)}  δ(${before}, ${show(sym)}) = (${show(tm.last.write)}, ${tm.last.move}, ${tm.last.to})  @${pos}`);
    if (logLines.length > 300) logLines.shift();
  }
}
function tick(t) {
  if (!running) return;
  const sps = SPEEDS[$('spd').value - 1];
  acc += Math.min(t - lastT, 100) * sps / 1000; lastT = t;
  let n = Math.floor(acc); acc -= n;
  if (sps > 1000) { while (n-- > 0 && !tm.halted) { tm.step(false); } }
  else while (n-- > 0 && !tm.halted) stepOnce();
  render();
  if (tm.halted) { pause(); render(); writeLog(); return; }
  raf = requestAnimationFrame(tick);
}
function play() { if (tm.halted) return; running = true; acc = 1; lastT = performance.now(); raf = requestAnimationFrame(tick); render(); }
function pause() { running = false; cancelAnimationFrame(raf); if (tm) { render(true); writeLog(); } }
function writeLog() { $('log').textContent = logLines.join('\n') || 'No steps yet.'; }
$('run').addEventListener('click', () => running ? pause() : play());
$('st').addEventListener('click', () => { pause(); stepOnce(); render(); writeLog(); });
$('bk').addEventListener('click', () => { pause(); if (tm.back()) logLines.pop(); render(); writeLog(); });
$('fin').addEventListener('click', () => { pause(); tm.run(); render(true); writeLog(); });
$('rst').addEventListener('click', () => load());
$('spd').addEventListener('input', () => { $('spdv').textContent = SPEEDS[$('spd').value - 1] + '/s'; });
$('spdv').textContent = SPEEDS[$('spd').value - 1] + '/s';
document.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' && e.target.type !== 'range') return;
  if (e.key === ' ') { e.preventDefault(); running ? pause() : play(); }
  else if (e.key === 'ArrowRight') { e.preventDefault(); $('st').click(); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); $('bk').click(); }
  else if (e.key === 'r' || e.key === 'R') load();
});
const tro = new ResizeObserver(() => tm && render(true)); tro.observe($('tapebox'));

// ---------- transition table ----------
function symbols() {
  const s = new Set();
  Object.values(m.rules).forEach(r => Object.keys(r).forEach(k => s.add(k)));
  const order = ['0','1','X','Y',...(m.seps ? m.seps.slice(1) : [m.op]), B];
  return [...s].sort((a, b) => order.indexOf(a) - order.indexOf(b));
}
function buildTable() {
  const syms = symbols(), states = [...Object.keys(m.rules), ...m.accept, ...m.reject];
  $('tbl').innerHTML = `<thead><tr><th>state</th>${syms.map(s => `<th>${esc(show(s))}</th>`).join('')}</tr></thead><tbody>` +
    states.map(st => `<tr id="r-${esc(st)}"><td class="st" title="${esc(m.desc[st] || '')}">${st === m.start ? '→' : ''}${m.accept.includes(st) ? '*' : ''}${esc(st)}</td>${syms.map(s => {
      const r = m.rules[st]?.[s];
      return r ? `<td data-k="${esc(st + '|' + s)}">${esc(show(r[0]))},${r[1]},${esc(r[2])}</td>` : `<td class="no">–</td>`;
    }).join('')}</tr>`).join('') + '</tbody>';
}
let lastRow = null, lastCell = null;
function highlight() {
  const row = document.getElementById('r-' + (tm.halted ? tm.state : tm.state));
  if (lastRow && lastRow !== row) lastRow.classList.remove('on');
  if (row) row.classList.add('on'); lastRow = row;
  if (lastCell) lastCell.classList.remove('hit');
  if (!tm.halted) {
    const c = $('tbl').querySelector(`td[data-k="${CSS.escape(tm.state + '|' + tm.read())}"]`);
    if (c) c.classList.add('hit'); lastCell = c;
  }
  if (row && (!running || SPEEDS[$('spd').value - 1] <= 40)) {
    const w = $('tblwrap'), top = row.offsetTop - 34;
    if (top < w.scrollTop || top > w.scrollTop + w.clientHeight - 70) w.scrollTop = top - 40;
  }
  // diagram
  document.querySelectorAll('#dBody .on').forEach(n => n.classList.remove('on'));
  if (m.kind === 'hand') {
    const n = document.getElementById('n-' + tm.state); if (n) n.classList.add('on');
    if (tm.last) { const e = document.getElementById('e-' + tm.last.from + '-' + tm.last.to); if (e) e.classList.add('on'); }
  } else {
    const k = /^I(\d+)/.exec(tm.state);
    if (k) { const li = document.getElementById('p-' + k[1]); if (li) li.classList.add('on'); }
    regs();
  }
}

// ---------- diagram / program ----------
function regs() {
  let p = 0; const out = [];
  m.fields.forEach((f, i) => { if (i) p++; let s = ''; for (let j = 0; j < f.width; j++) s += tm.read(p++); out.push(`<div class="reg" style="background:var(--f${i})"><span>${esc(f.name)}</span><b>${parseInt(s.replace(/[^01]/g,'') || '0', 2)}</b></div>`); });
  $('regs').innerHTML = out.join('');
}
function buildDiagram() {
  $('g2').classList.toggle('two', m.kind === 'compiled');
  if (m.kind === 'compiled') {
    $('dTitle').textContent = 'Program the machine runs';
    $('dNote').textContent = `This program uses only +1, −1 and "is it zero?". Our compiler turned it into ${Object.keys(m.rules).length + m.accept.length + m.reject.length} Turing Machine states (see the table). Boxes show each part of the tape in decimal, live.`;
    $('dBody').innerHTML = `<div class="regs" id="regs"></div><ol class="prog">${m.program.map((l, i) => `<li id="p-${i}">${esc(l)}</li>`).join('')}</ol>`;
    return;
  }
  $('dTitle').textContent = 'State diagram';
  $('dNote').textContent = 'Edge labels: symbol read (/written if it changes), then ▸ move right or ◂ move left. Double circle = halt.';
  const P = LAYOUT[cur].P, R = 28;
  const groups = {};
  for (const [st, row] of Object.entries(m.rules)) for (const [sym, [w, mv, nx]] of Object.entries(row)) {
    const g = groups[st + '>' + nx] ||= { from: st, to: nx, L: [], R: [] };
    g[mv].push(sym === w ? show(sym) : show(sym) + '/' + show(w));
  }
  const lbl = g => [g.R.length ? g.R.join(' ') + ' ▸' : '', g.L.length ? g.L.join(' ') + ' ◂' : ''].filter(Boolean).join('  ');
  let edges = '', labels = '';
  for (const g of Object.values(groups)) {
    const [x1, y1] = P[g.from], [x2, y2] = P[g.to], text = esc(lbl(g)), id = `e-${g.from}-${g.to}`;
    if (g.from === g.to) {
      const ang = (P[g.from][2] ?? -90) * Math.PI / 180, a1 = ang - .45, a2 = ang + .45;
      const sx = x1 + R * Math.cos(a1), sy = y1 + R * Math.sin(a1), ex = x1 + R * Math.cos(a2), ey = y1 + R * Math.sin(a2);
      const c1x = x1 + 92 * Math.cos(a1 - .2), c1y = y1 + 92 * Math.sin(a1 - .2), c2x = x1 + 92 * Math.cos(a2 + .2), c2y = y1 + 92 * Math.sin(a2 + .2);
      edges += `<path id="${id}" class="edge" d="M${sx} ${sy}C${c1x} ${c1y} ${c2x} ${c2y} ${ex} ${ey}" marker-end="url(#ar)"/>`;
      const lx = x1 + 70 * Math.cos(ang) + (Math.cos(ang) > .4 ? 4 : Math.cos(ang) < -.4 ? -4 : 0), ly = y1 + 70 * Math.sin(ang) + (Math.sin(ang) < -.4 ? -4 : Math.sin(ang) > .4 ? 16 : 5);
      labels += `<text x="${lx}" y="${ly}" text-anchor="${Math.cos(ang) > .4 ? 'start' : Math.cos(ang) < -.4 ? 'end' : 'middle'}">${text}</text>`;
    } else {
      const dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy), ux = dx / d, uy = dy / d, nx = -uy, ny = ux, bend = 22;
      const mx = (x1 + x2) / 2 + nx * bend, my = (y1 + y2) / 2 + ny * bend;
      const s0 = [x1 + ux * R, y1 + uy * R], e0 = [x2 - ux * (R + 2), y2 - uy * (R + 2)];
      edges += `<path id="${id}" class="edge" d="M${s0[0]} ${s0[1]}Q${mx} ${my} ${e0[0]} ${e0[1]}" marker-end="url(#ar)"/>`;
      labels += `<text x="${(x1 + x2) / 2 + nx * (bend + 4)}" y="${(y1 + y2) / 2 + ny * (bend + 4) + 4}" text-anchor="middle">${text}</text>`;
    }
  }
  const nodes = Object.entries(P).map(([s, [x, y]]) => {
    const acc = m.accept.includes(s), rej = m.reject.includes(s);
    return `<g id="n-${s}" class="node${acc ? ' acc' : ''}${rej ? ' rej' : ''}"><circle cx="${x}" cy="${y}" r="${R}"/>${acc ? `<circle cx="${x}" cy="${y}" r="${R - 5}"/>` : ''}<text x="${x}" y="${y + 5}" text-anchor="middle" class="nl">${esc(s)}</text></g>`;
  }).join('');
  const [sx, sy] = P[m.start], sa = LAYOUT[cur].start * Math.PI / 180, sc = Math.cos(sa), ss = Math.sin(sa);
  $('dBody').innerHTML = `<div class="diag"><svg viewBox="0 0 800 515" role="img" aria-label="State diagram of the ${esc(m.name)} machine">
  <style>.edge{fill:none;stroke:var(--mute);stroke-width:1.4}.edge.on{stroke:var(--mint);stroke-width:2.5}.node circle{fill:var(--card);stroke:var(--ink);stroke-width:1.6}.node.on circle{fill:var(--mint);stroke:var(--mint)}.node.on .nl{fill:#fff;stroke:none}.node.rej circle{stroke:var(--bad)}.nl{font-weight:700;font-size:16px;fill:var(--ink)}.diag text{font-size:14.5px;fill:var(--ink)}</style>
  <defs><marker id="ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="10" markerHeight="10" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="var(--mute)"/></marker></defs>
  <path class="edge" d="M${sx + sc * (R + 52)} ${sy + ss * (R + 52)}L${sx + sc * (R + 2)} ${sy + ss * (R + 2)}" marker-end="url(#ar)"/><text x="${sx + sc * (R + 40)}" y="${sy + ss * (R + 40) + (ss > .5 ? 22 : -10)}" text-anchor="middle">start</text>
  ${edges}${nodes}${labels}</svg></div>`;
}

$('copy').addEventListener('click', async () => {
  const syms = symbols(), states = [...Object.keys(m.rules), ...m.accept, ...m.reject];
  const md = `| State | ${syms.map(show).join(' | ')} |\n|${'---|'.repeat(syms.length + 1)}\n` +
    states.map(st => `| ${st === m.start ? '→' : ''}${m.accept.includes(st) ? '*' : ''}${st} | ${syms.map(s => { const r = m.rules[st]?.[s]; return r ? `${show(r[0])},${r[1]},${r[2]}` : '–'; }).join(' | ')} |`).join('\n');
  try { await navigator.clipboard.writeText(md); toast('Transition table copied'); } catch (e) { toast('Copy was blocked by the browser'); }
});
function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('show'); setTimeout(() => el.classList.remove('show'), 1800); }

// ---------- complexity lab ----------
const labData = OPS.map(o => {
  const pts = [];
  for (let n = 1; n <= (o.key === 'mul' ? 6 : 8); n++) { const s = '1'.repeat(n); pts.push([n, new TM(buildMachine(o.key, s, s)).run().steps]); }
  return { ...o, pts };
});
const at = (k, n) => labData.find(d => d.key === k).pts.find(p => p[0] === n)[1];
const ratio = Math.round(at('add', 8) / at('fastadd', 8));
$('labTitle').textContent = `At 8 bits, ripple-carry addition is ${ratio}× faster than counting addition`;
$('labNote').textContent = `Counting machines repeat once per unit of the number, so their steps roughly double with each extra bit. Ripple-carry repeats once per bit. Multiplication at 6 bits already needs ${at('mul', 6).toLocaleString()} steps.`;
$('chips').innerHTML = labData.map(d => `<span><i style="background:${COLORS[d.key]}"></i>${esc(d.tab)}</span>`).join('');
$('labtbl').innerHTML = `<thead><tr><th>n bits</th>${labData.map(d => `<th>${esc(d.tab.replace(' (ripple-carry)', ' (ripple)'))}</th>`).join('')}</tr></thead><tbody>` +
  [1,2,3,4,5,6,7,8].map(n => `<tr><td>${n}</td>${labData.map(d => { const p = d.pts.find(q => q[0] === n); return `<td>${p ? p[1].toLocaleString() : '–'}</td>`; }).join('')}</tr>`).join('') + '</tbody>';
const chart = $('chart');
function drawChart() {
  const W = chart.clientWidth, H = chart.clientHeight; if (!W) return;
  const ml = 52, mr = W < 520 ? 14 : 110, mt = 16, mb = 38, maxL = 6;
  const X = n => ml + (n - 1) / 7 * (W - ml - mr), Y = v => mt + (1 - Math.log10(v) / maxL) * (H - mt - mb);
  let s = '';
  for (let e = 0; e <= maxL; e++) s += `<line x1="${ml}" x2="${W - mr}" y1="${Y(10 ** e)}" y2="${Y(10 ** e)}" stroke="var(--line)"/><text x="${ml - 8}" y="${Y(10 ** e) + 4}" text-anchor="end">${e < 3 ? 10 ** e : e < 6 ? (10 ** (e - 3)) + 'k' : '1M'}</text>`;
  for (let n = 1; n <= 8; n++) if (W >= 520 || n % 2) s += `<text x="${X(n)}" y="${H - mb + 18}" text-anchor="middle">${n}</text>`;
  s += `<text x="${(ml + W - mr) / 2}" y="${H - 6}" text-anchor="middle">input size, bits</text>`;
  labData.forEach(d => {
    s += `<polyline fill="none" stroke="${COLORS[d.key]}" stroke-width="${d.key === 'fastadd' ? 3.5 : 2.2}" points="${d.pts.map(p => X(p[0]) + ',' + Y(p[1])).join(' ')}"/>`;
    s += d.pts.map(p => `<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="3" fill="${COLORS[d.key]}"/>`).join('');
  });
  if (W >= 520) {
    const ends = labData.map(d => { const p = d.pts.at(-1); return { d, x: X(p[0]) + 8, y: Y(p[1]) + 4 }; }).sort((a, b) => a.y - b.y);
    for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 15) ends[i].y = ends[i - 1].y + 15;
    s += ends.map(e => `<text x="${e.x}" y="${e.y}" style="fill:${COLORS[e.d.key]};font-weight:700">${esc(e.d.tab.replace(' (ripple-carry)', ' ripple'))}</text>`).join('');
  }
  chart.innerHTML = s;
}
const cro = new ResizeObserver(drawChart); cro.observe($('fig'));

// ---------- start ----------
let h0 = ''; try { h0 = location.hash.slice(1); } catch (e) {}
selectOp(OPS.some(o => o.key === h0) ? h0 : 'add');
addEventListener('hashchange', () => { const h = location.hash.slice(1); if (h !== cur && OPS.some(o => o.key === h)) selectOp(h); });
}
