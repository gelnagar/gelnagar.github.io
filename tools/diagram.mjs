// Builds the layered line-art diagram and inlines it into index.html
// between <!-- diagram:start --> and <!-- diagram:end -->.  Run: node tools/diagram.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const W = 1000, H = 800, T = 14;           // canvas, slab thickness
const f = n => Math.round(n * 10) / 10;
const out = [];

// isometric slab: top face diamond + two hatched side faces
function slab({ cx, cy, w, h, cls = '' }) {
  return `<g class="slab ${cls}">
    <path class="side" d="M${cx - w},${cy} L${cx},${cy + h} L${cx},${cy + h + T} L${cx - w},${cy + T}Z"/>
    <path class="side" d="M${cx},${cy + h} L${cx + w},${cy} L${cx + w},${cy + T} L${cx},${cy + h + T}Z"/>
    <path class="top" d="M${cx - w},${cy} L${cx},${cy - h} L${cx + w},${cy} L${cx},${cy + h}Z"/>
  </g>`;
}
const pill = (x, y, text, cls = '') => {
  const w = text.length * 7.2 + 22;
  return `<g class="pill ${cls}"><rect x="${f(x - w / 2)}" y="${y - 11}" width="${f(w)}" height="22" rx="11"/><text x="${x}" y="${y + 4}">${text}</text></g>`;
};
// small upright screen standing on a slab
function screen(x, y, kind) {
  let inner = '';
  if (kind === 'bars') inner = [0, 1, 2, 3, 4].map(i => { const bh = [10, 18, 13, 24, 16][i]; return `<rect class="fill" x="${x + 10 + i * 10}" y="${y + 34 - bh}" width="6" height="${bh}"/>`; }).join('');
  if (kind === 'line') inner = `<polyline class="ln" points="${x + 8},${y + 30} ${x + 20},${y + 20} ${x + 32},${y + 25} ${x + 44},${y + 12} ${x + 58},${y + 16}"/><circle class="fill" cx="${x + 44}" cy="${y + 12}" r="3"/>`;
  if (kind === 'tree') inner = `<rect class="fill" x="${x + 26}" y="${y + 7}" width="16" height="7"/><rect x="${x + 10}" y="${y + 24}" width="14" height="7"/><rect x="${x + 44}" y="${y + 24}" width="14" height="7"/><path class="ln" d="M${x + 34},${y + 14} V${y + 19} H${x + 17} V${y + 24} M${x + 34},${y + 19} H${x + 51} V${y + 24}"/>`;
  if (kind === 'map') inner = `<path class="ln" d="M${x + 6},${y + 30} Q${x + 22},${y + 6} ${x + 36},${y + 22} T${x + 62},${y + 12}"/><circle class="fill" cx="${x + 20}" cy="${y + 20}" r="3"/><circle class="fill" cx="${x + 48}" cy="${y + 18}" r="3"/><circle cx="${x + 34}" cy="${y + 30}" r="3"/>`;
  return `<g class="screen"><rect x="${x}" y="${y}" width="68" height="42" rx="2"/>${inner}<path d="M${x + 34},${y + 42} V${y + 50} M${x + 24},${y + 50} H${x + 44}"/></g>`;
}
// dashed bundle of curves between two points
function bundle(x1, y1, x2, y2, n, spread1, spread2) {
  let s = '';
  for (let i = 0; i < n; i++) {
    const k = n === 1 ? 0 : i / (n - 1) - 0.5;
    const a = x1 + k * spread1, b = x2 + k * spread2, my = (y1 + y2) / 2;
    s += `<path d="M${f(a)},${y1} C${f(a)},${my} ${f(b)},${my} ${f(b)},${y2}"/>`;
  }
  return `<g class="wire">${s}</g>`;
}
// small isometric cube icon (node marker)
const cube = (x, y, s = 11) => `<g class="cube"><path class="top" d="M${x - s},${y - s * .5} L${x},${y - s} L${x + s},${y - s * .5} L${x},${y}Z"/><path class="side" d="M${x - s},${y - s * .5} L${x},${y} L${x},${y + s} L${x - s},${y + s * .5}Z"/><path class="side" d="M${x},${y} L${x + s},${y - s * .5} L${x + s},${y + s * .5} L${x},${y + s}Z"/></g>`;
const cyl = (x, y) => `<g class="cyl"><path d="M${x - 11},${y - 8} V${y + 6} A11 4 0 0 0 ${x + 11},${y + 6} V${y - 8}"/><ellipse class="fill" cx="${x}" cy="${y - 8}" rx="11" ry="4"/><path d="M${x - 11},${y - 1} A11 4 0 0 0 ${x + 11},${y - 1}"/></g>`;

// ---------- layout ----------
const top = [
  { cx: 170, label: 'Experience', href: '#experience', screens: [['bars', -70, -62], ['line', 2, -54]] },
  { cx: 500, label: 'Projects', href: '#projects', screens: [['tree', -70, -62], ['tree', 2, -54]] },
  { cx: 830, label: 'Visualizations', href: 'visualizations.html', screens: [['map', -70, -62], ['line', 2, -54]] },
];
const TY = 150, TW = 135, TH = 55;
const M = { cx: 500, cy: 400, w: 400, h: 150 };
const bot = [
  { cx: 290, label: 'Data', href: '#skills', items: ['Financial', 'Legal', 'Archival'] },
  { cx: 710, label: 'Tools', href: '#skills', items: ['Python', 'PyTorch', 'Postgres'] },
];
const BY = 690, BW = 160, BH = 58;

// y on the middle slab's top edges for a given x
const mTop = x => x <= M.cx ? M.cy - (x - (M.cx - M.w)) * M.h / M.w : M.cy - ((M.cx + M.w) - x) * M.h / M.w;
const mBot = x => x <= M.cx ? M.cy + (x - (M.cx - M.w)) * M.h / M.w + T : M.cy + ((M.cx + M.w) - x) * M.h / M.w + T;

out.push(`<svg class="dgm" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="dgm-t">
<title id="dgm-t">A map of this site: experience, projects and visualizations sit on top of methods, which sit on data and tools. Each layer is a link.</title>
<defs><pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="5"/></pattern></defs>`);

// wires first so slabs sit over them
for (const s of top) {
  const tx = s.cx < 500 ? s.cx + 150 : s.cx > 500 ? s.cx - 150 : 500;
  out.push(bundle(s.cx, TY + TH + T, tx, f(mTop(tx)) + 4, 7, 90, 120));
}
for (const s of bot) {
  const sx = s.cx < 500 ? 360 : 640;
  out.push(bundle(sx, f(mBot(sx)), s.cx, BY - BH + 6, 7, 120, 90));
}

// middle layer
out.push(`<a href="#skills" class="layer" aria-label="Methods: jump to skills">${slab({ ...M, w: M.w, h: M.h })}`);
const nodes = { RAG: [500, 300], Agents: [375, 365], Ontologies: [628, 352], Econometrics: [505, 445], Mapping: [690, 432], 'Game theory': [360, 455] };
const edges = [['RAG', 'Agents'], ['RAG', 'Ontologies'], ['Agents', 'Econometrics'], ['Ontologies', 'Mapping'], ['Econometrics', 'Mapping'], ['Agents', 'Game theory'], ['Game theory', 'Econometrics'], ['RAG', 'Econometrics']];
out.push('<g class="edge">' + edges.map(([a, b]) => `<path d="M${nodes[a][0]},${nodes[a][1]} L${nodes[b][0]},${nodes[b][1]}"/>`).join('') + '</g>');
for (const [name, [x, y]] of Object.entries(nodes)) {
  out.push(`<ellipse class="pad" cx="${x}" cy="${y + 4}" rx="30" ry="12"/>${name === 'RAG' || name === 'Econometrics' ? cyl(x, y - 4) : cube(x, y - 6)}${pill(x + (name.length * 3.6 + 42), y + 2, name)}`);
}
out.push(`<text class="cap" x="${M.cx}" y="${M.cy + M.h + T + 34}">Methods</text></a>`);

// top layer
for (const s of top) {
  out.push(`<a href="${s.href}" class="layer" aria-label="${s.label}">${slab({ cx: s.cx, cy: TY, w: TW, h: TH })}`);
  for (const [k, dx, dy] of s.screens) out.push(screen(s.cx + dx, TY + dy, k));
  out.push(`<text class="cap" x="${s.cx}" y="${TY - TH - 28}">${s.label}</text></a>`);
}

// bottom layer
for (const s of bot) {
  out.push(`<a href="${s.href}" class="layer" aria-label="${s.label}: jump to skills">${slab({ cx: s.cx, cy: BY, w: BW, h: BH })}`);
  s.items.forEach((it, i) => { const x = s.cx - 92 + i * 92, y = BY - 6; out.push(s.label === 'Data' ? cyl(x, y - 14) : cube(x, y - 12)); out.push(pill(x, y + 14, it, 'sm')); });
  out.push(`<text class="cap" x="${s.cx}" y="${BY + BH + T + 34}">${s.label}</text></a>`);
}

// callout card, like a record inspector
out.push(`<g class="card"><path class="leader" d="M150,330 L246,368"/><rect x="18" y="250" width="160" height="92" rx="4"/>
<text class="k" x="30" y="272">Subject</text><text class="v" x="166" y="272">G-0001</text>
<line x1="30" y1="281" x2="166" y2="281"/>
<text class="k" x="30" y="299">Role</text><text class="v" x="166" y="299">Sr. RA</text>
<text class="k" x="30" y="316">Seeking</text><text class="v" x="166" y="316">AI eng.</text>
<text class="k" x="30" y="333">Status</text><text class="v hi" x="166" y="333">Open</text></g>`);

out.push('</svg>');

const p = new URL('../index.html', import.meta.url);
const html = readFileSync(p, 'utf8');
const svg = out.join('\n');
const next = html.replace(/<!-- diagram:start -->[\s\S]*?<!-- diagram:end -->/, `<!-- diagram:start -->\n${svg}\n<!-- diagram:end -->`);
if (next === html && !html.includes(svg)) throw new Error('diagram markers not found in index.html');
writeFileSync(p, next);
console.log('diagram written');
