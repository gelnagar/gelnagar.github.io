// Builds the layered line-art diagram and inlines it into index.html
// between <!-- diagram:start --> and <!-- diagram:end -->.  Run: node tools/diagram.mjs
// Story, bottom to top: a data lake (raw, high-frequency text) and a data warehouse
// (traditional datasets) feed one agentic layer (pipeline -> agentic RAG + agents, with a
// human overseeing), which produces reports, tables and visualizations.
import { readFileSync, writeFileSync } from 'node:fs';

const W = 1000, H = 830, T = 14;
const f = n => Math.round(n * 10) / 10;
const out = [];

function slab({ cx, cy, w, h }) {
  return `<g class="slab">
    <path class="side" d="M${cx - w},${cy} L${cx},${cy + h} L${cx},${cy + h + T} L${cx - w},${cy + T}Z"/>
    <path class="side" d="M${cx},${cy + h} L${cx + w},${cy} L${cx + w},${cy + T} L${cx},${cy + h + T}Z"/>
    <path class="top" d="M${cx - w},${cy} L${cx},${cy - h} L${cx + w},${cy} L${cx},${cy + h}Z"/>
  </g>`;
}
const pillW = t => t.length * 7 + 22;
const pill = (x, y, text, cls = '') => { const w = pillW(text); return `<g class="pill ${cls}"><rect x="${f(x - w / 2)}" y="${y - 11}" width="${f(w)}" height="22" rx="11"/><text x="${x}" y="${y + 4}">${text}</text></g>`; };

function screen(x, y, kind) {
  let inner = '';
  if (kind === 'doc') inner = `<rect class="fill" x="${x + 8}" y="${y + 7}" width="26" height="5"/>` + [0, 1, 2, 3].map(i => `<path class="ln2" d="M${x + 8},${y + 18 + i * 5.5} H${x + (i === 3 ? 40 : 60)}"/>`).join('');
  if (kind === 'chartdoc') inner = `<path class="ln2" d="M${x + 8},${y + 9} H${x + 30} M${x + 8},${y + 15} H${x + 26}"/>` + [0, 1, 2].map(i => { const bh = [8, 14, 11][i]; return `<rect class="fill" x="${x + 38 + i * 8}" y="${y + 34 - bh}" width="5" height="${bh}"/>`; }).join('') + `<path class="ln2" d="M${x + 8},${y + 24} H${x + 30} M${x + 8},${y + 30} H${x + 24}"/>`;
  if (kind === 'table') { inner = `<rect class="fill" x="${x + 6}" y="${y + 6}" width="56" height="7"/>`; for (let r = 0; r < 3; r++) inner += `<path class="ln2" d="M${x + 6},${y + 20 + r * 7} H${x + 62}"/>`; inner += `<path class="ln2" d="M${x + 24},${y + 6} V${y + 36} M${x + 43},${y + 6} V${y + 36}"/>`; }
  if (kind === 'line') inner = `<polyline class="ln" points="${x + 8},${y + 30} ${x + 20},${y + 20} ${x + 32},${y + 25} ${x + 44},${y + 12} ${x + 58},${y + 16}"/><circle class="fill" cx="${x + 44}" cy="${y + 12}" r="3"/>`;
  if (kind === 'map') inner = `<path class="ln" d="M${x + 6},${y + 30} Q${x + 22},${y + 6} ${x + 36},${y + 22} T${x + 62},${y + 12}"/><circle class="fill" cx="${x + 20}" cy="${y + 20}" r="3"/><circle class="fill" cx="${x + 48}" cy="${y + 18}" r="3"/><circle cx="${x + 34}" cy="${y + 30}" r="3"/>`;
  return `<g class="screen"><rect x="${x}" y="${y}" width="68" height="42" rx="2"/>${inner}<path d="M${x + 34},${y + 42} V${y + 50} M${x + 24},${y + 50} H${x + 44}"/></g>`;
}
function bundle(x1, y1, x2, y2, n, s1, s2) {
  let s = '';
  for (let i = 0; i < n; i++) {
    const k = n === 1 ? 0 : i / (n - 1) - 0.5, a = x1 + k * s1, b = x2 + k * s2, my = (y1 + y2) / 2;
    s += `<path d="M${f(a)},${y1} C${f(a)},${my} ${f(b)},${my} ${f(b)},${y2}"/>`;
  }
  return `<g class="wire">${s}</g>`;
}
const cube = (x, y, s = 11) => `<g class="cube"><path class="top" d="M${x - s},${y - s * .5} L${x},${y - s} L${x + s},${y - s * .5} L${x},${y}Z"/><path class="side" d="M${x - s},${y - s * .5} L${x},${y} L${x},${y + s} L${x - s},${y + s * .5}Z"/><path class="side" d="M${x},${y} L${x + s},${y - s * .5} L${x + s},${y + s * .5} L${x},${y + s}Z"/></g>`;
const cyl = (x, y) => `<g class="cyl"><path d="M${x - 11},${y - 8} V${y + 6} A11 4 0 0 0 ${x + 11},${y + 6} V${y - 8}"/><ellipse class="fill" cx="${x}" cy="${y - 8}" rx="11" ry="4"/><path d="M${x - 11},${y - 1} A11 4 0 0 0 ${x + 11},${y - 1}"/></g>`;
// raw-text "document stack" icon for the lake
const docs = (x, y) => `<g class="cyl">${[6, 3, 0].map(d => `<path d="M${x - 9 + d},${y - 16 - d} h14 l4,4 v18 h-18z"/>`).join('')}<path class="ln2" d="M${x - 5},${y - 8} h10 M${x - 5},${y - 4} h10 M${x - 5},${y} h7"/></g>`;
// a small standing person
const person = (x, y) => `<g class="person"><ellipse class="pad" cx="${x}" cy="${y + 2}" rx="20" ry="8"/>
  <path d="M${x - 9},${y} L${x - 7},${y - 22} Q${x},${y - 28} ${x + 7},${y - 22} L${x + 9},${y}"/>
  <path d="M${x - 7},${y - 20} L${x - 13},${y - 8} M${x + 7},${y - 20} L${x + 12},${y - 10}"/>
  <circle cx="${x}" cy="${y - 34}" r="7"/></g>`;

// ---------- layout ----------
const TY = 150, TW = 135, TH = 55;
const M = { cx: 500, cy: 400, w: 400, h: 150 };
const BY = 700, BW = 165, BH = 60;
const top = [
  { cx: 170, label: 'Reports', href: '#research', screens: [['doc', -70, -62], ['chartdoc', 2, -54]] },
  { cx: 500, label: 'Tabular output', href: '#experience', screens: [['table', -70, -62], ['table', 2, -54]] },
  { cx: 830, label: 'Visualizations', href: 'visualizations.html', screens: [['map', -70, -62], ['line', 2, -54]] },
];
const bot = [
  { cx: 290, label: 'Data lake', sub: 'Raw, high-frequency text', icon: docs, items: ['Filings', 'Transcripts', 'News'] },
  { cx: 710, label: 'Data warehouse', sub: 'Traditional datasets', icon: cyl, items: ['Market data', 'Panels', 'Surveys'] },
];
const mTop = x => x <= M.cx ? M.cy - (x - (M.cx - M.w)) * M.h / M.w : M.cy - ((M.cx + M.w) - x) * M.h / M.w;
const mBot = x => x <= M.cx ? M.cy + (x - (M.cx - M.w)) * M.h / M.w + T : M.cy + ((M.cx + M.w) - x) * M.h / M.w + T;

out.push(`<svg class="dgm" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="dgm-t">
<title id="dgm-t">How I work: a data lake of raw, high-frequency text and a data warehouse of traditional datasets feed one data pipeline. The pipeline feeds an agentic RAG and a set of agents, overseen by a person who brings financial, econometric and game-theory judgment. Out of the top come reports, tables and visualizations. Each layer is a link.</title>
<defs><pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="5"/></pattern>
<marker id="arr" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L8,4 L0,8z"/></marker></defs>`);

// wires: bottom -> middle, middle -> top
for (const s of top) { const tx = s.cx < 500 ? s.cx + 150 : s.cx > 500 ? s.cx - 150 : 500; out.push(bundle(s.cx, TY + TH + T, tx, f(mTop(tx)) + 4, 7, 90, 120)); }
for (const s of bot) { const sx = s.cx < 500 ? 340 : 660; out.push(bundle(sx, f(mBot(sx)), s.cx, BY - BH + 6, 7, 120, 90)); }

// ---- middle: the agentic layer ----
out.push(`<a href="#experience" class="layer" aria-label="Agentic layer: jump to experience">${slab(M)}`);
const N = {
  extract:  { x: 268, y: 402, name: 'Extraction agent', icon: cube },
  pipe:     { x: 390, y: 450, name: 'Data pipeline', icon: cyl },
  rag:      { x: 470, y: 322, name: 'Agentic RAG', icon: cyl, hi: true },
  analysis: { x: 585, y: 440, name: 'Analysis agent', icon: cube, hi: true },
  plot:     { x: 445, y: 512, name: 'Plotting agent', icon: cube },
  qa:       { x: 330, y: 352, name: 'Ontology agent', icon: cube },
};
const flows = [['extract', 'pipe'], ['pipe', 'rag'], ['pipe', 'analysis'], ['pipe', 'plot'], ['qa', 'rag'], ['extract', 'qa']];
const shorten = (a, b, k = 24) => { const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy); return [a.x + dx / d * k, a.y + dy / d * k, b.x - dx / d * k, b.y - dy / d * k].map(f); };
out.push('<g class="flow">' + flows.map(([a, b]) => { const [x1, y1, x2, y2] = shorten(N[a], N[b]); return `<path d="M${x1},${y1} L${x2},${y2}" marker-end="url(#arr)"/>`; }).join('') + '</g>');
const HU = { x: 690, y: 372 };
out.push('<g class="over">' + ['rag', 'analysis'].map(k => { const [x1, y1, x2, y2] = shorten(HU, N[k], 26); return `<path d="M${x1},${y1 - 14} L${x2},${y2}"/>`; }).join('') + '</g>');
for (const n of Object.values(N)) {
  out.push(`<ellipse class="pad" cx="${n.x}" cy="${n.y + 4}" rx="28" ry="11"/>${n.icon(n.x, n.y - 5)}${pill(n.x + pillW(n.name) / 2 + 30, n.y + 2, n.name, n.hi ? 'hi' : '')}`);
}
out.push(person(HU.x, HU.y));
out.push(`<text class="cap" x="${M.cx}" y="${M.cy + M.h + T + 34}">Agentic layer</text></a>`);

// ---- top: outputs ----
for (const s of top) {
  out.push(`<a href="${s.href}" class="layer" aria-label="${s.label}">${slab({ cx: s.cx, cy: TY, w: TW, h: TH })}`);
  for (const [k, dx, dy] of s.screens) out.push(screen(s.cx + dx, TY + dy, k));
  out.push(`<text class="cap" x="${s.cx}" y="${TY - TH - 28}">${s.label}</text></a>`);
}

// ---- bottom: sources ----
for (const s of bot) {
  out.push(`<a href="#skills" class="layer" aria-label="${s.label}: ${s.sub}">${slab({ cx: s.cx, cy: BY, w: BW, h: BH })}`);
  s.items.forEach((it, i) => { const x = s.cx - 95 + i * 95, y = BY - 4; out.push(s.icon(x, y - 14)); out.push(pill(x, y + 16, it, 'sm')); });
  out.push(`<text class="cap" x="${s.cx}" y="${BY + BH + T + 30}">${s.label}</text><text class="sub" x="${s.cx}" y="${BY + BH + T + 50}">${s.sub}</text></a>`);
}

// ---- callout cards ----
const card = (x, y, w, rows, leader) => {
  let s = `<g class="card"><path class="leader" d="${leader}"/><rect x="${x}" y="${y}" width="${w}" height="${28 + rows.length * 17}" rx="4"/>`;
  rows.forEach(([k, v, hi], i) => { const yy = y + 20 + i * 17 + (i ? 6 : 0); s += `<text class="k" x="${x + 12}" y="${yy}">${k}</text><text class="v${hi ? ' hi' : ''}" x="${x + w - 12}" y="${yy}">${v}</text>`; if (i === 0) s += `<line x1="${x + 12}" y1="${yy + 7}" x2="${x + w - 12}" y2="${yy + 7}"/>`; });
  return s + '</g>';
};
out.push(card(6, 248, 204, [['System', 'G. Elnagar'], ['Inputs', 'Lake + warehouse'], ['Fused into', 'One pipeline', true], ['Checked by', 'A human']], 'M150,330 L238,392'));
out.push(card(812, 456, 180, [['Oversight', 'Human'], ['Financial', 'insight', true], ['Econometric', 'insight', true], ['Game theory', 'insight', true]], 'M840,456 L712,360'));

out.push('</svg>');

const p = new URL('../index.html', import.meta.url);
const html = readFileSync(p, 'utf8');
const next = html.replace(/<!-- diagram:start -->[\s\S]*?<!-- diagram:end -->/, () => `<!-- diagram:start -->\n${out.join('\n')}\n<!-- diagram:end -->`);
if (!/<!-- diagram:start -->/.test(html)) throw new Error('diagram markers not found in index.html');
writeFileSync(p, next);
console.log('diagram written');
