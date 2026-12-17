// node test/cnn.mjs <folder with x.u8 y.u8 p.f32 exported from Keras>
import fs from 'node:fs'; import assert from 'node:assert';
import { loadWeights, predict, splitDigits } from '../js/cnn.js';
const col = new Array(300).fill(false); col.fill(true, 20, 40).fill(true, 60, 70).fill(true, 75, 85);
assert.deepEqual(splitDigits(col), [[20, 40], [60, 85]]);
const dir = process.argv[2]; if (!dir) process.exit(0);
const b = fs.readFileSync(new URL('../data/digits.bin', import.meta.url));
const w = loadWeights(JSON.parse(fs.readFileSync(new URL('../data/digits.json', import.meta.url))), b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
const x = fs.readFileSync(dir + '/x.u8'), y = fs.readFileSync(dir + '/y.u8'), pb = fs.readFileSync(dir + '/p.f32');
const p = new Float32Array(pb.buffer.slice(pb.byteOffset, pb.byteOffset + pb.length));
let ok = 0, worst = 0; const t = performance.now();
for (let i = 0; i < 10000; i++) {
  const r = predict(w, Float32Array.from(x.subarray(i * 784, i * 784 + 784), (v) => v / 255));
  if (r.indexOf(Math.max(...r)) === y[i]) ok++;
  if (i < 200) r.forEach((v, k) => { worst = Math.max(worst, Math.abs(v - p[i * 10 + k])); });
}
console.log({ accuracy: ok / 1e4, worstDifferenceFromKeras: worst, msEach: (performance.now() - t) / 1e4 });
assert(ok / 1e4 > 0.985);
