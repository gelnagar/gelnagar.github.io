// Builds the layered line-art diagram and inlines it into index.html
// between <!-- diagram:start --> and <!-- diagram:end -->.  Run: node tools/diagram.mjs
// Story, bottom to top: a data lake (raw, high-frequency text) feeds an extraction agent and a
// data warehouse (traditional datasets) feeds an ontology agent; both feed one data pipeline,
// which feeds the agentic RAG, the Economist and the plotting agent. Those produce reports,
// tables and visualizations. Gordon, the AI engineer, builds and runs all of it.
// A layout check runs before writing: it fails if any box leaves its platform, any line
// crosses a box it does not connect, two lines cross, or two boxes touch.
import { readFileSync, writeFileSync } from 'node:fs';

const W = 1000, OFF = 128, H = 830 + OFF, T = 14;   // OFF: room at the top for the overseeing economist
const f = n => Math.round(n * 10) / 10;
const tip = t => ` data-tip="${t}"`;   // hover explanation (one or two lines)
const out = [], problems = [];
const CH = 6.7;
const CYL_RX = 17, CYL_RY = 5, CYL_H = 13;      // pedestal under each agent box                                   // approx. width of one 11.5px label character

// ---------- shapes ----------
function slab({ cx, cy, w, h }) {
  return `<g class="slab">
    <path class="side" d="M${cx - w},${cy} L${cx},${cy + h} L${cx},${cy + h + T} L${cx - w},${cy + T}Z"/>
    <path class="side" d="M${cx},${cy + h} L${cx + w},${cy} L${cx + w},${cy + T} L${cx},${cy + h + T}Z"/>
    <path class="top" d="M${cx - w},${cy} L${cx},${cy - h} L${cx + w},${cy} L${cx},${cy + h}Z"/>
  </g>`;
}
const tagW = t => f(t.length * CH + 16);
const tag = (x, y, text, cls = '') => { const w = tagW(text); return `<g class="tag ${cls}"><rect x="${f(x - w / 2)}" y="${y - 9}" width="${w}" height="18"/><text x="${x}" y="${y + 4}">${text}</text></g>`; };
function screen(x, y, kind) {
  let inner = '';
  if (kind === 'doc') inner = `<rect class="fill" x="${x + 8}" y="${y + 7}" width="26" height="5"/>` + [0, 1, 2, 3].map(i => `<path class="ln2" d="M${x + 8},${y + 18 + i * 5.5} H${x + (i === 3 ? 40 : 60)}"/>`).join('');
  if (kind === 'chartdoc') inner = `<path class="ln2" d="M${x + 8},${y + 9} H${x + 30} M${x + 8},${y + 15} H${x + 26} M${x + 8},${y + 24} H${x + 30} M${x + 8},${y + 30} H${x + 24}"/>` + [0, 1, 2].map(i => { const bh = [8, 14, 11][i]; return `<rect class="fill" x="${x + 38 + i * 8}" y="${y + 34 - bh}" width="5" height="${bh}"/>`; }).join('');
  if (kind === 'table') { inner = `<rect class="fill" x="${x + 6}" y="${y + 6}" width="56" height="7"/>`; for (let r = 0; r < 3; r++) inner += `<path class="ln2" d="M${x + 6},${y + 20 + r * 7} H${x + 62}"/>`; inner += `<path class="ln2" d="M${x + 24},${y + 6} V${y + 36} M${x + 43},${y + 6} V${y + 36}"/>`; }
  if (kind === 'line') inner = `<polyline class="ln" points="${x + 8},${y + 30} ${x + 20},${y + 20} ${x + 32},${y + 25} ${x + 44},${y + 12} ${x + 58},${y + 16}"/><rect class="fill" x="${x + 41}" y="${y + 9}" width="6" height="6"/>`;
  if (kind === 'map') inner = `<polyline class="ln" points="${x + 6},${y + 30} ${x + 20},${y + 14} ${x + 34},${y + 24} ${x + 48},${y + 10} ${x + 62},${y + 16}"/><rect class="fill" x="${x + 17}" y="${y + 11}" width="6" height="6"/><rect class="fill" x="${x + 45}" y="${y + 7}" width="6" height="6"/>`;
  return `<g class="screen"><rect x="${x}" y="${y}" width="68" height="42"/>${inner}<path d="M${x + 34},${y + 42} V${y + 50} M${x + 24},${y + 50} H${x + 44}"/></g>`;
}
function bundle(x1, y1, x2, y2, n, s1, s2, t = '') {
  let s = '';
  for (let i = 0; i < n; i++) {
    const k = n === 1 ? 0 : i / (n - 1) - 0.5, a = x1 + k * s1, b = x2 + k * s2, my = (y1 + y2) / 2;
    s += `<path d="M${f(a)},${y1} C${f(a)},${my} ${f(b)},${my} ${f(b)},${y2}"/>`;
  }
  return `<g class="wire"${t ? tip(t) : ''}>${s}<g class="hit">${s}</g></g>`;
}
const plates = (x, y) => `<g class="cube">${[8, 0, -8].map(d => `<path class="top" d="M${x - 12},${y + d} L${x},${y + d - 6} L${x + 12},${y + d} L${x},${y + d + 6}Z"/>`).join('')}</g>`;
const docs = (x, y) => `<g class="cube">${[6, 3, 0].map(d => `<path class="top" d="M${x - 9 + d},${y - 12 - d} h14 l4,4 v18 h-18z"/>`).join('')}<path class="ln2" d="M${x - 5},${y - 4} h10 M${x - 5},${y} h10 M${x - 5},${y + 4} h7"/></g>`;
const drawPerson = (x, y) => `<g class="person">
  <path class="base" d="M${x - 22},${y} L${x},${y - 10} L${x + 22},${y} L${x},${y + 10}Z"/>
  <path d="M${x - 6},${y} L${x - 6},${y - 20} M${x + 6},${y} L${x + 6},${y - 20}"/>
  <path d="M${x - 11},${y - 20} L${x - 11},${y - 44} L${x - 6},${y - 50} L${x + 6},${y - 50} L${x + 11},${y - 44} L${x + 11},${y - 20}Z"/>
  <path d="M${x - 11},${y - 42} L${x - 18},${y - 26} M${x + 11},${y - 42} L${x + 18},${y - 26}"/>
  <rect class="head" x="${x - 8}" y="${y - 68}" width="16" height="16"/></g>`;

// ---------- geometry helpers for the layout check ----------
const inDiamond = (S, x, y, m = 0.95) => Math.abs(x - S.cx) / S.w + Math.abs(y - S.cy) / S.h <= m;
const segHitsRect = (x1, y1, x2, y2, r, pad = 3) => {           // Liang–Barsky clip
  const [minX, minY, maxX, maxY] = [r.x0 - pad, r.y0 - pad, r.x1 + pad, r.y1 + pad];
  let t0 = 0, t1 = 1; const dx = x2 - x1, dy = y2 - y1;
  for (const [p, q] of [[-dx, x1 - minX], [dx, maxX - x1], [-dy, y1 - minY], [dy, maxY - y1]]) {
    if (p === 0) { if (q < 0) return false; continue; }
    const t = q / p; if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; }
  }
  return t1 - t0 > 0.001;
};
const segsCross = (a, b) => {
  const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  const [p1, p2, p3, p4] = [[a[0], a[1]], [a[2], a[3]], [b[0], b[1]], [b[2], b[3]]];
  const share = [p1, p2].some(p => [p3, p4].some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) < 2));
  return !share && o(p1, p2, p3) * o(p1, p2, p4) < 0 && o(p3, p4, p1) * o(p3, p4, p2) < 0;
};
// where a line to/from an agent attaches: the box edge, or the cylinder's base when it leaves downward
const anchor = (n, tx, ty) => { const [x, y] = exitPt(n, tx, ty); return y >= n.y1 - 0.01 ? [n.x, f(n.y1 + CYL_H + CYL_RY)] : [x, y]; };
const exitPt = (b, tx, ty) => {   // where the line from a box centre towards (tx,ty) leaves the box
  const dx = tx - b.x, dy = ty - b.y, sx = dx ? (b.w / 2) / Math.abs(dx) : Infinity, sy = dy ? (b.h / 2) / Math.abs(dy) : Infinity, s = Math.min(sx, sy);
  return [f(b.x + dx * s), f(b.y + dy * s)];
};

// ---------- layout ----------
const TY = 150, TW = 135, TH = 55;
const M = { cx: 500, cy: 400, w: 400, h: 150 };
const BY = 700, BW = 165, BH = 60;
const top = {
  reports: { cx: 170, t: 'Reports: written findings with sources. Click for research.', w: 'Agentic RAG answers, with citations, become written reports.', label: 'Reports', href: '#research', screens: [['doc', -70, -62], ['chartdoc', 2, -54]] },
  tables:  { cx: 500, t: 'Tabular output: clean tables ready for analysis. Click for experience.', w: 'The Economist AI’s calls become tables.', label: 'Tabular output', href: '#experience', screens: [['table', -70, -62], ['table', 2, -54]] },
  viz:     { cx: 830, t: 'Visualizations: interactive maps and charts. Click to open them.', w: 'The plotting agent’s charts and maps become visualizations.', label: 'Visualizations', href: 'visualizations.html', screens: [['map', -70, -62], ['line', 2, -54]] },
};
const bot = {
  lake:      { cx: 290, t: 'Data lake: raw, high-frequency text, stored as-is until an agent reads it.', w: 'Raw text flows up to the extraction agent.', tips: ['Filings: legal and regulatory text, mined for facts.', 'Transcripts: meetings and calls, parsed for who said what.', 'News: read at high frequency for events and signals.'], label: 'Data lake', sub: 'Raw, high-frequency text', icon: docs, items: ['Filings', 'Transcripts', 'News'] },
  warehouse: { cx: 710, t: 'Data warehouse: clean, structured datasets, ready to query.', w: 'Structured tables flow up to the ontology agent.', tips: ['Market data: prices and volumes in time-stamped tables.', 'Panels: the same units tracked over time.', 'Surveys: structured responses, ready for econometrics.'], label: 'Data warehouse', sub: 'Traditional datasets', icon: plates, items: ['Market data', 'Panels', 'Surveys'] },
};
const N = {
  extract:  { x: 320, y: 418, name: 'Extraction agent', t: 'Extraction agent: turns raw text into structured facts (names, dates, figures).' },
  ontology: { x: 660, y: 440, name: 'Ontology agent', t: 'Ontology agent: maps every dataset onto one shared vocabulary so they join cleanly.' },
  pipe:     { x: 500, y: 470, name: 'Data pipeline', main: true, t: 'Data pipeline: fuses text and tables into one clean feed for the agents above.' },
  rag:      { x: 378, y: 345, name: 'Agentic RAG', hi: true, t: 'Agentic RAG: finds the exact sources a question needs and answers with citations.' },
  econ:     { x: 502, y: 304, name: 'Economist AI', hi: true, t: 'Economist AI: makes the calls an economist would, then passes them up for review.' },
  plot:     { x: 624, y: 358, name: 'Plotting agent', hi: true, t: 'Plotting agent: turns results into charts and maps.' },
};
for (const n of Object.values(N)) { n.w = f(tagW(n.name) + 22); n.h = 24; n.x0 = n.x - n.w / 2; n.x1 = n.x + n.w / 2; n.y0 = n.y - n.h / 2; n.y1 = n.y + n.h / 2;
  // a short cylinder stands under every box; bb is box + cylinder, used for lines and checks
  const cb = n.y1 + CYL_H + CYL_RY; n.bb = { x: n.x, y: (n.y0 + cb) / 2, w: n.w, h: cb - n.y0, x0: n.x0, x1: n.x1, y0: n.y0, y1: cb }; }
const HU = { x: 740, y: 405 };
const flows = [['extract', 'pipe'], ['ontology', 'pipe'], ['pipe', 'rag'], ['pipe', 'econ'], ['pipe', 'plot']];
const flowTip = { 'extract-pipe': 'Extracted facts enter the pipeline.', 'ontology-pipe': 'Mapped, structured data enters the pipeline.', 'pipe-rag': 'Clean data the RAG agent searches.', 'pipe-econ': 'Clean data the Economist AI analyzes.', 'pipe-plot': 'Clean data the plotting agent charts.' };
const ins = [['lake', 'extract'], ['warehouse', 'ontology']];
const outs = [['rag', 'reports'], ['econ', 'tables'], ['plot', 'viz']];

const mTop = x => x <= M.cx ? M.cy - (x - (M.cx - M.w)) * M.h / M.w : M.cy - ((M.cx + M.w) - x) * M.h / M.w;
const mBot = x => x <= M.cx ? M.cy + (x - (M.cx - M.w)) * M.h / M.w + T : M.cy + ((M.cx + M.w) - x) * M.h / M.w + T;

// ---------- compute every line, then check ----------
const segs = [];
for (const [a, b] of flows) { const A = N[a], B = N[b]; segs.push({ cls: 'flow', a: [...anchor(A, B.x, B.y), ...anchor(B, A.x, A.y)], ends: [a, b] }); }
// (no cross-layer feed arrows: the gray washes carry that link)
// (no cross-layer feed arrows: the gray washes carry that link)

for (const n of Object.values(N)) for (const [cx, cy] of [[n.x0, n.y0], [n.x1, n.y0], [n.x0, n.y1], [n.x1, n.y1], [n.x - CYL_RX, n.bb.y1], [n.x + CYL_RX, n.bb.y1]]) if (!inDiamond(M, cx, cy)) problems.push(`box "${n.name}" leaves the platform at ${f(cx)},${f(cy)}`);
const keys = Object.keys(N);
for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) { const a = N[keys[i]].bb, b = N[keys[j]].bb; a.name = N[keys[i]].name; b.name = N[keys[j]].name; if (a.x0 < b.x1 + 6 && b.x0 < a.x1 + 6 && a.y0 < b.y1 + 6 && b.y0 < a.y1 + 6) problems.push(`boxes "${a.name}" and "${b.name}" touch`); }
const personBox = { x0: HU.x - 22, x1: HU.x + 22, y0: HU.y - 68, y1: HU.y + 10, name: 'Gordon' };
const cards = [{ x0: 6, y0: 478, x1: 215, y1: 583, name: 'left card' }, { x0: 800, y0: 452, x1: 997, y1: 572, name: 'right card' }];
for (const s of segs) for (const [k, n] of [...Object.entries(N).map(([k, n]) => [k, { ...n.bb, name: n.name }]), ['person', personBox], ...cards.map(c => [c.name, c])]) if (!s.ends.includes(k) && segHitsRect(...s.a, n)) problems.push(`line ${s.ends.join('→')} crosses "${n.name}"`);
for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++) if (segsCross(segs[i].a, segs[j].a)) problems.push(`lines ${segs[i].ends.join('→')} and ${segs[j].ends.join('→')} cross`);
for (const s of Object.values(bot)) s.items.forEach((it, i) => { const x = s.cx - 72 + i * 72, w = tagW(it); for (const [cx, cy] of [[x - w / 2, BY - 9], [x + w / 2, BY - 9], [x - w / 2, BY + 9], [x + w / 2, BY + 9]]) if (!inDiamond({ cx: s.cx, cy: BY, w: BW, h: BH }, cx, cy)) problems.push(`tag "${it}" leaves its platform`); });
if (problems.length) { console.error('Layout problems:\n - ' + problems.join('\n - ')); process.exit(1); }

// ---------- draw ----------
out.push(`<svg class="dgm" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="dgm-t">
<title id="dgm-t">How I work: a data lake of raw, high-frequency text feeds an extraction agent, and a data warehouse of traditional datasets feeds an ontology agent. Both feed one data pipeline, which feeds an agentic RAG, an Economist AI agent that makes the calls an economist would and feeds them up, and a plotting agent. These produce reports, tables and visualizations. Gordon, the AI engineer, builds and runs the whole system, and a human economist oversees the analysis from the top. Each layer is a link.</title>
<defs><pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="5"/></pattern>
<marker id="arr" viewBox="0 0 8 8" refX="7.5" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L8,4 L0,8z"/></marker></defs>
<g transform="translate(0,${OFF})">`);


for (const s of Object.values(top)) { const tx = s.cx < 500 ? s.cx + 150 : s.cx > 500 ? s.cx - 150 : 500; out.push(bundle(s.cx, TY + TH + T, tx, f(mTop(tx)) + 4, 7, 90, 120, s.w)); }
for (const s of Object.values(bot)) { const sx = s.cx < 500 ? 340 : 660; out.push(bundle(sx, f(mBot(sx)), s.cx, BY - BH + 6, 7, 120, 90, s.w)); }
out.push(`<a href="#experience" class="layer" aria-label="Agentic layer: jump to experience"${tip('Agentic layer: specialized agents, each doing one job, fed by one pipeline.')}>${slab(M)}</a>`);
const line = s => { const d = `M${s.a[0]},${s.a[1]} L${s.a[2]},${s.a[3]}`; return `<g${tip(flowTip[s.ends.join('-')])}><path d="${d}" marker-end="url(#arr)"/><path class="hitp" d="${d}"/></g>`; };
out.push('<g class="flow">' + segs.filter(s => s.cls === 'flow').map(line).join('') + '</g>');
for (const n of Object.values(N)) {
  const cy = n.y1 + CYL_H;
  out.push(`<g class="ped"${tip(`${n.name} store: its working memory of inputs and cached results.`)}><path d="M${n.x - CYL_RX},${n.y1 - 2} V${cy} A${CYL_RX} ${CYL_RY} 0 0 0 ${n.x + CYL_RX},${cy} V${n.y1 - 2}Z"/><path class="rim" d="M${n.x - CYL_RX},${n.y1 + 4} A${CYL_RX} ${CYL_RY} 0 0 0 ${n.x + CYL_RX},${n.y1 + 4}"/></g>`);
  out.push(`<g class="node${n.hi ? ' hi' : ''}${n.main ? ' main' : ''}"${tip(n.t)}><rect class="shd" x="${f(n.x0 + 3)}" y="${f(n.y0 + 3)}" width="${n.w}" height="${n.h}"/><rect x="${f(n.x0)}" y="${f(n.y0)}" width="${n.w}" height="${n.h}"/><rect class="ic" x="${f(n.x0 + 7)}" y="${f(n.y - 4)}" width="8" height="8"/><text x="${f(n.x0 + 22)}" y="${f(n.y + 4)}">${n.name}</text></g>`);
}
out.push(`<g${tip('Gordon, the AI engineer: builds every agent and keeps the system running.')}>${drawPerson(HU.x, HU.y)}</g>`);
out.push(`<text class="cap" x="${M.cx}" y="${M.cy + M.h + T + 34}">Agentic layer</text>`);

for (const s of Object.values(top)) {
  out.push(`<a href="${s.href}" class="layer" aria-label="${s.label}"${tip(s.t)}>${slab({ cx: s.cx, cy: TY, w: TW, h: TH })}`);
  for (const [k, dx, dy] of s.screens) out.push(screen(s.cx + dx, TY + dy, k));
  out.push(`<text class="cap" x="${s.cx}" y="${TY - TH - 28}">${s.label}</text></a>`);
}
for (const s of Object.values(bot)) {
  out.push(`<a href="#skills" class="layer" aria-label="${s.label}: ${s.sub}"${tip(s.t)}>${slab({ cx: s.cx, cy: BY, w: BW, h: BH })}`);
  s.items.forEach((it, i) => { const x = s.cx - 72 + i * 72; out.push(`<g${tip(s.tips[i])}>${s.icon(x, BY - 26)}${tag(x, BY, it, 'sm')}</g>`); });
  out.push(`<text class="cap" x="${s.cx}" y="${BY + BH + T + 30}">${s.label}</text><text class="sub" x="${s.cx}" y="${BY + BH + T + 50}">${s.sub}</text></a>`);
}

const card = (x, y, w, title, rows, leader) => {
  const h = 34 + rows.length * 17;
  let s = `<g class="card"${tip(title === 'One system' ? 'In short: two kinds of data, fused into one pipeline, three kinds of output.' : 'What Gordon brings: he builds and runs it, with an economist’s toolkit.')}><path class="leader" d="${leader}"/><rect class="shd" x="${x + 3}" y="${y + 3}" width="${w}" height="${h}"/><rect x="${x}" y="${y}" width="${w}" height="${h}"/>`;
  s += `<rect class="hd" x="${x}" y="${y}" width="${w}" height="22"/><text class="ttl" x="${x + 10}" y="${y + 15}">${title}</text>`;
  rows.forEach(([k, v, hi], i) => { const yy = y + 40 + i * 17; s += `<text class="k" x="${x + 10}" y="${yy}">${k}</text><text class="v${hi ? ' hi' : ''}" x="${x + w - 10}" y="${yy}">${v}</text>`; });
  return s + '</g>';
};
out.push(card(6, 478, 206, 'One system', [['Lake', 'Unstructured text'], ['Warehouse', 'Structured data'], ['Fused into', 'One pipeline', true], ['Output', 'Reports · tables · charts']], 'M110,478 L130,420'));
out.push(card(800, 452, 194, 'Gordon · AI engineer', [['Builds', 'every agent', true], ['Keeps', 'the pipeline running', true], ['Brings', 'financial insight'], ['', 'econometrics'], ['', 'game theory']], `M846,452 L${HU.x + 16},${HU.y - 30}`));
out.push('</g>');

// ---- the human economist overseeing the outputs, with gray swirling washes down to each output ----
{
  const ex = 500, ey = 96, ty = OFF + TY - TH - 46;          // feet of the figure; just above the output captions
  let w = '';
  for (const s of Object.values(top)) for (const k of [-1, 0, 1]) {
    const tx = s.cx + k * 10, dx = tx - ex, sw = dx === 0 ? 34 : Math.sign(dx) * 30;
    w += `<path d="M${ex + k * 6},${ey + 8} C${f(ex + k * 6 - sw)},${ey + 40} ${f(tx + dx * 0.25 + sw)},${ty - 34} ${tx},${ty}"/>`;
  }
  out.push(`<g class="wire swirl"${tip('Human review: the economist checks every output before it goes out.')}>${w}<g class="hit">${w}</g></g>`);
  out.push(`<g${tip('Human economist: oversees the analysis and signs off on conclusions.')}>${drawPerson(ex, ey)}</g>`);
  // light bulb: the idea / the analysis
  const bx = ex + 34, by = ey - 66;
  out.push(`<g class="bulb"${tip('The judgment call: the insight only a human expert adds.')}><path class="glass" d="M${bx - 9},${by} A9 9 0 1 1 ${bx + 9},${by} C${bx + 9},${by + 6} ${bx + 4},${by + 8} ${bx + 4},${by + 13} H${bx - 4} C${bx - 4},${by + 8} ${bx - 9},${by + 6} ${bx - 9},${by}Z"/><rect class="base" x="${bx - 4.5}" y="${by + 14}" width="9" height="6"/><path class="rays" d="M${bx},${by - 15} V${by - 21} M${bx + 13},${by - 9} L${bx + 18},${by - 13} M${bx - 13},${by - 9} L${bx - 18},${by - 13} M${bx + 16},${by + 2} H${bx + 22} M${bx - 16},${by + 2} H${bx - 22}"/></g>`);
  out.push(`<text class="cap" x="${ex - 40}" y="${ey - 30}" text-anchor="end" style="text-anchor:end">Economist</text><text class="sub" x="${ex - 40}" y="${ey - 12}" style="text-anchor:end">Human oversight of the analysis</text>`);
}
out.push('</svg>');

const p = new URL('../index.html', import.meta.url);
const html = readFileSync(p, 'utf8');
if (!/<!-- diagram:start -->/.test(html)) throw new Error('diagram markers not found in index.html');
writeFileSync(p, html.replace(/<!-- diagram:start -->[\s\S]*?<!-- diagram:end -->/, () => `<!-- diagram:start -->\n${out.join('\n')}\n<!-- diagram:end -->`));
console.log('diagram written, layout check passed');
