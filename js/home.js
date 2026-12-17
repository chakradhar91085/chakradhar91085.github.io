import { loadWeights, predict, splitDigits } from './cnn.js';

const API = 'https://hxzcgfvh97.execute-api.ap-southeast-2.amazonaws.com/history';
const $ = (s, el = document) => el.querySelector(s);

/* The wheel: seven days as rings (today outside), 24 hours as spokes, PM2.5 as petal size and colour. */
const svg = $('.wheel__svg');
const R0 = 118, STEP = 34, CENTRE = 400, FULL = 60; // 60 µg/m³ is India's 24-hour PM2.5 limit
const COLOURS = ['#3a63a3', '#6a9be0', '#bcd3f2', '#ffe08a', '#ffb81c'];
const IST = 19800;
const day = (ts) => Math.floor((ts + IST) / 86400);
const hour = (ts) => Math.floor(((ts + IST) % 86400) / 3600);
const dayName = (d) => new Date(d * 864e5).toLocaleDateString('en-IN', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'short' });
const clock = (h) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`;

function mix(t) {
  const x = Math.min(0.9999, Math.max(0, t)) * (COLOURS.length - 1), i = Math.floor(x);
  const c = [COLOURS[i], COLOURS[i + 1]].map((h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16)));
  return `rgb(${c[0].map((v, k) => Math.round(v + (c[1][k] - v) * (x - i))).join()})`;
}
function petal(h, inner, outer) {
  const a0 = (h / 24) * 2 * Math.PI + 0.018, a1 = ((h + 1) / 24) * 2 * Math.PI - 0.018;
  const at = (r, a) => `${(CENTRE + r * Math.sin(a)).toFixed(1)} ${(CENTRE - r * Math.cos(a)).toFixed(1)}`;
  return `M${at(inner, a0)}A${inner} ${inner} 0 0 1 ${at(inner, a1)}L${at(outer, a1)}A${outer} ${outer} 0 0 0 ${at(outer, a0)}Z`;
}

let cells = [], picked = -1;
function drawWheel(rows) {
  const last = day(rows.at(-1).ts);
  cells = rows.map((r) => ({ ring: 6 - (last - day(r.ts)), hour: hour(r.ts), day: day(r.ts), v: r.pm2_5 })).filter((c) => c.ring >= 0 && Number.isFinite(c.v));
  $('#petals').innerHTML = cells.map((c) => {
    const t = Math.min(1, c.v / FULL), mid = R0 + c.ring * STEP + STEP / 2, half = (STEP - 3) / 2 * (0.14 + 0.86 * t);
    return `<path class="petal" style="--h:${c.hour}" d="${petal(c.hour, mid - half, mid + half)}" fill="${mix(t)}"/>`;
  }).join('');
  show(cells.length - 1, false);
}
function show(i, reading = true) {
  if (!cells[i]) return;
  picked = i;
  const c = cells[i], now = i === cells.length - 1;
  svg.classList.toggle('is-read', reading);
  [...$('#petals').children].forEach((p, k) => {
    p.classList.toggle('is-picked', k === i);
    p.classList.toggle('on-spoke', cells[k].hour === c.hour);
    p.classList.toggle('on-ring', cells[k].ring === c.ring);
  });
  const when = now ? `latest, ${clock(c.hour)}` : `${dayName(c.day).replace(/(\w{3})\w*day/, '$1')}, ${clock(c.hour)}`;
  $('.wheel__value').textContent = c.v.toFixed(0);
  $('.wheel__when').textContent = when;
  svg.setAttribute('aria-valuenow', i);
  svg.setAttribute('aria-valuemax', cells.length - 1);
  svg.setAttribute('aria-valuetext', `${dayName(c.day)}, ${clock(c.hour)}: PM2.5 ${c.v} micrograms per cubic metre`);
}
function read(e) {
  const b = svg.getBoundingClientRect(), k = 800 / b.width;
  const x = (e.clientX - b.left) * k - CENTRE, y = (e.clientY - b.top) * k - CENTRE;
  const r = Math.hypot(x, y);
  if (r < R0 - 20 || r > CENTRE) return;
  const h = Math.floor((((Math.atan2(x, -y) / (2 * Math.PI)) + 1) % 1) * 24);
  const ring = Math.min(6, Math.max(0, Math.floor((r - R0) / STEP)));
  // The hour may not have happened yet today: fall back to the ring inside it.
  for (let g = ring; g >= 0; g--) { const i = cells.findIndex((c) => c.hour === h && c.ring === g); if (i >= 0) return show(i); }
}
svg.addEventListener('pointerdown', read);
svg.addEventListener('pointermove', read);
svg.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') show(cells.length - 1, false); });
svg.addEventListener('blur', () => show(cells.length - 1, false));
svg.addEventListener('keydown', (e) => {
  const to = { ArrowRight: picked + 1, ArrowLeft: picked - 1, ArrowUp: picked + 24, ArrowDown: picked - 24, Home: 0, End: cells.length - 1 }[e.key];
  if (to === undefined) return;
  e.preventDefault();
  show(Math.min(cells.length - 1, Math.max(0, to)));
});

const saved = await fetch('data/air.json').then((r) => r.json());
drawWheel(saved);
fetch(API, { signal: AbortSignal.timeout(8000) }).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((rows) => {
  if (!Array.isArray(rows) || rows.length < 24) throw new Error('short history');
  drawWheel(rows);
}).catch(() => {
  $('#source').textContent = `Showing readings saved on ${dayName(day(saved.at(-1).ts))}; the live feed did not answer.`;
});

/* The digit reader */
const pad = $('.pad'), ctx = pad.getContext('2d', { willReadFrequently: true }), seen = $('.seen');
const MIN_GAP = 16;
let weights;
const ready = () => (weights ??= Promise.all([fetch('data/digits.json').then((r) => r.json()), fetch('data/digits.bin').then((r) => r.arrayBuffer())]).then(([m, b]) => loadWeights(m, b)));

function clearPad() { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, pad.width, pad.height); seen.replaceChildren(); }
function shape(x0, x1, ink) { // crop to the strokes, fit in 20 by 20, centre on 28 by 28, as MNIST does
  let y0 = pad.height, y1 = 0;
  for (let y = 0; y < pad.height; y++) for (let x = x0; x < x1; x++) if (ink[(y * pad.width + x) * 4] > 25) { y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); }
  const w = x1 - x0, h = y1 - y0, s = 20 / Math.max(w, h);
  const c = document.createElement('canvas'); c.width = c.height = 28;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillRect(0, 0, 28, 28); g.imageSmoothingQuality = 'high';
  const dw = Math.max(1, Math.round(w * s)), dh = Math.max(1, Math.round(h * s));
  g.drawImage(pad, x0, y0, w, h, (28 - dw) >> 1, (28 - dh) >> 1, dw, dh);
  return c;
}
async function readPad() {
  const w = await ready();
  const ink = ctx.getImageData(0, 0, pad.width, pad.height).data;
  const cols = Array.from({ length: pad.width }, (_, x) => { for (let y = 0; y < pad.height; y++) if (ink[(y * pad.width + x) * 4] > 25) return true; return false; });
  seen.replaceChildren(...splitDigits(cols, MIN_GAP).slice(0, 6).map(([a, b]) => {
    const c = shape(a, b, ink), px = c.getContext('2d').getImageData(0, 0, 28, 28).data;
    const p = predict(w, Float32Array.from({ length: 784 }, (_, i) => px[i * 4] / 255)), best = p.indexOf(Math.max(...p));
    const fig = document.createElement('div'), label = document.createElement('p');
    label.innerHTML = `<b>${best}</b>${Math.round(p[best] * 100)}% sure`;
    c.setAttribute('aria-hidden', 'true');
    fig.append(c, label);
    return fig;
  }));
}
let pen = null;
const at = (e) => { const b = pad.getBoundingClientRect(); return [(e.clientX - b.left) * pad.width / b.width, (e.clientY - b.top) * pad.height / b.height]; };
const stroke = ([x0, y0], [x1, y1]) => { ctx.strokeStyle = '#fff'; ctx.lineWidth = 30; ctx.lineCap = ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); };
pad.addEventListener('pointerdown', (e) => { pad.setPointerCapture(e.pointerId); $('.pad__hint').hidden = true; pen = at(e); stroke(pen, pen); ready(); });
pad.addEventListener('pointermove', (e) => { if (!pen) return; const p = at(e); stroke(pen, p); pen = p; });
for (const t of ['pointerup', 'pointercancel']) pad.addEventListener(t, () => { if (pen) { pen = null; readPad(); } });
$('#clear').addEventListener('click', () => { clearPad(); $('.pad__hint').hidden = false; });
$('#sample').addEventListener('click', () => {
  clearPad(); $('.pad__hint').hidden = true;
  ctx.fillStyle = '#fff'; ctx.font = '500 330px "Anek Latin"'; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'center';
  [...String(1000 + Math.floor(Math.random() * 9000))].forEach((d, i) => {
    const x = 120 + i * 200;
    if (d === '1') stroke([x, 105], [x, 310]); // the typeface's flagged 1 looks like a handwritten 7
    else ctx.fillText(d, x, 325);
  });
  readPad();
});
clearPad();
// Show one reading when the section arrives, unless the visitor has already started drawing.
new IntersectionObserver(([e], o) => { if (!e.isIntersecting) return; o.disconnect(); if (!$('.pad__hint').hidden) document.fonts.ready.then(() => $('#sample').click()); }, { threshold: 0.4 }).observe(pad);
