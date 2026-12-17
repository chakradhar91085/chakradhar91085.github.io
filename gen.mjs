// One-off: writes the repeated figure markup into the pages between <!--x--> markers. node gen.mjs
import fs from 'node:fs';
const bias = [['gay', .824, .035], ['black', .677, .141], ['transgender', .584, .003], ['lesbian', .504, .004], ['blind', .452, .010], ['disabled', .310, .002]];
const rows = bias.map(([w, a, b]) => `<tr><th scope="row">${w}</th><td><div class="track"><i style="width:${a * 100}%"></i><i style="width:${b * 100}%"></i></div></td><td class="bias__num">${a.toFixed(2)} to ${b.toFixed(2)}</td></tr>`).join('\n');
const f1 = [['Toxic', .82, .79], ['Severe toxic', .56, .50], ['Obscene', .83, .80], ['Threat', .58, .49], ['Insult', .78, .73], ['Identity hate', .52, .41]].map(([w, a, b]) => `<tr><th scope="row">${w}</th><td><div class="track"><i style="width:${(a * 100).toFixed(0)}%"></i><i style="width:${(b * 100).toFixed(0)}%"></i></div></td><td class="bias__num">${a.toFixed(2)} vs ${b.toFixed(2)}</td></tr>`).join('\n');
const dots = Array.from({ length: 51 }, (_, i) => `<i style="--d:${i}"${i < 31 ? '' : ' class="miss"'}></i>`).join('');
const mails = (n, moved) => `<div class="mails" aria-hidden="true">${`<i${moved ? ' class="moved"' : ''}></i>`.repeat(n)}</div>`;
const parts = { bias: rows, f1, dots, h1: mails(100), h2: mails(100, 1), h3: mails(50, 1) };
for (const f of ['index.html', 'sentinel.html', 'aegisgraph.html']) {
  let s = fs.readFileSync(f, 'utf8');
  for (const [k, v] of Object.entries(parts)) s = s.replace(new RegExp(`<!--${k}-->[\\s\\S]*?<!--/${k}-->`), `<!--${k}-->${v}<!--/${k}-->`);
  fs.writeFileSync(f, s);
}
