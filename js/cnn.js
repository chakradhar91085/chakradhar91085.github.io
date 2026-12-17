// The Keras network from digit-recognition, run by hand: conv, pool, conv, pool, dense.
export function loadWeights(meta, buffer) {
  return meta.map(({ shape, type, scale, offset }) => {
    const n = shape.reduce((a, b) => a * b, 1);
    if (type === 'f32') return new Float32Array(buffer, offset, n);
    return Float32Array.from(new Int8Array(buffer, offset, n), (v) => v * scale);
  });
}

function convRelu(input, size, chIn, kernel, bias, chOut) {
  const out = size - 2, res = new Float32Array(out * out * chOut);
  for (let y = 0; y < out; y++) for (let x = 0; x < out; x++) {
    const at = (y * out + x) * chOut;
    for (let o = 0; o < chOut; o++) res[at + o] = bias[o];
    for (let ky = 0; ky < 3; ky++) for (let kx = 0; kx < 3; kx++) {
      const i = ((y + ky) * size + x + kx) * chIn, k = (ky * 3 + kx) * chIn * chOut;
      for (let c = 0; c < chIn; c++) {
        const v = input[i + c];
        if (v) for (let o = 0; o < chOut; o++) res[at + o] += v * kernel[k + c * chOut + o];
      }
    }
    for (let o = 0; o < chOut; o++) if (res[at + o] < 0) res[at + o] = 0;
  }
  return res;
}

function pool(input, size, ch) {
  const out = size >> 1, res = new Float32Array(out * out * ch);
  for (let y = 0; y < out; y++) for (let x = 0; x < out; x++) for (let c = 0; c < ch; c++) {
    const i = (y * 2 * size + x * 2) * ch + c, d = size * ch;
    res[(y * out + x) * ch + c] = Math.max(input[i], input[i + ch], input[i + d], input[i + d + ch]);
  }
  return res;
}

/** pixels: 784 values, 0 to 1. Returns ten probabilities. */
export function predict([k1, b1, k2, b2, kd, bd], pixels) {
  let t = pool(convRelu(pixels, 28, 1, k1, b1, 32), 26, 32);
  t = pool(convRelu(t, 13, 32, k2, b2, 64), 11, 64);
  const z = Array.from(bd);
  for (let i = 0; i < 1600; i++) if (t[i]) for (let o = 0; o < 10; o++) z[o] += t[i] * kd[i * 10 + o];
  const top = Math.max(...z), e = z.map((v) => Math.exp(v - top)), sum = e.reduce((a, b) => a + b);
  return e.map((v) => v / sum);
}

/** Column runs that hold ink; strokes closer than minGap belong to one digit. Same rule as digits.py. */
export function splitDigits(columnHasInk, minGap = 12) {
  const runs = [];
  let start = -1;
  for (let x = 0; x <= columnHasInk.length; x++) {
    if (columnHasInk[x] && start < 0) start = x;
    else if (!columnHasInk[x] && start >= 0) {
      const last = runs.at(-1);
      if (last && start - last[1] < minGap) last[1] = x; else runs.push([start, x]);
      start = -1;
    }
  }
  return runs;
}
