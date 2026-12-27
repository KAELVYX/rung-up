// Finds the lines of print in a photo and reads them. Two pretrained networks from PP-OCR do the seeing (Apache 2.0);
// everything around them, from the pixels in to the letters out, is written here.
// A picture is { data: RGBA bytes, width, height }.

export class Ocr {
  constructor(ort, finder, reader, letters) { Object.assign(this, { ort, finder, reader, letters }); }

  /** files: { find, read } as bytes, and the list of letters. */
  static async load(ort, files) {
    const opt = { executionProviders: ["wasm"], graphOptimizationLevel: "all" };
    return new Ocr(ort, await ort.InferenceSession.create(files.find, opt), await ort.InferenceSession.create(files.read, opt), ["", ...files.letters, " "]);
  }

  /** Where the lines of print are: [{ cx, cy, w, h, a }], a tilted box each, a being its angle. */
  async find(pic, longest = 1280) {
    const { width: W, height: H } = pic, k = Math.min(longest / Math.max(W, H), Math.max(1, 640 / Math.min(W, H))), w = Math.max(32, Math.round((W * k) / 32) * 32), h = Math.max(32, Math.round((H * k) / 32) * 32);
    const x = new Float32Array(3 * w * h), mean = [0.485, 0.456, 0.406], std = [0.229, 0.224, 0.225], sx = W / w, sy = H / h;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const p = look(pic, (i + 0.5) * sx - 0.5, (j + 0.5) * sy - 0.5, sx, sy); for (let c = 0; c < 3; c++) x[c * w * h + j * w + i] = (p[2 - c] / 255 - mean[c]) / std[c]; }
    const out = await this.finder.run({ [this.finder.inputNames[0]]: new this.ort.Tensor("float32", x, [1, 3, h, w]) }), heat = out[this.finder.outputNames[0]].data;
    return islands(heat, w, h).map(b => ({ cx: b.cx * sx, cy: b.cy * sy, w: b.w * sx, h: b.h * sy, a: b.a, sure: b.sure }));
  }

  /** The text in one box, and how sure the network is of it. */
  async read(pic, box) {
    const h = 48, w = Math.min(1600, Math.max(24, Math.round((box.w / box.h) * h))), x = new Float32Array(3 * h * w), c = Math.cos(box.a), s = Math.sin(box.a), k = box.h / h;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const u = ((i + 0.5) / w - 0.5) * box.w, v = ((j + 0.5) / h - 0.5) * box.h, p = look(pic, box.cx + u * c - v * s - 0.5, box.cy + u * s + v * c - 0.5, k, k);
      for (let q = 0; q < 3; q++) x[q * w * h + j * w + i] = (p[2 - q] / 255 - 0.5) / 0.5;
    }
    const out = await this.reader.run({ [this.reader.inputNames[0]]: new this.ort.Tensor("float32", x, [1, 3, h, w]) }), t = out[this.reader.outputNames[0]], [, n, m] = t.dims;
    // the network names a letter for every sliver of the box; repeats and blanks fall away
    let text = "", last = 0, sum = 0, seen = 0;
    for (let i = 0; i < n; i++) {
      let b = 0; const row = i * m; for (let q = 1; q < m; q++) if (t.data[row + q] > t.data[row + b]) b = q;
      if (b && b !== last) { text += this.letters[b] ?? ""; seen++; sum += t.data[row + b]; }
      last = b;
    }
    return { text, sure: seen ? sum / seen : 0 };
  }
}

/** The colour at a point between pixels. When shrinking a lot, nearby pixels are averaged so thin print survives. */
const px = new Float32Array(3);
function look({ data, width, height }, x, y, sx, sy) {
  const nx = Math.min(4, Math.max(1, Math.round(sx))), ny = Math.min(4, Math.max(1, Math.round(sy))); px[0] = px[1] = px[2] = 0;
  for (let b = 0; b < ny; b++) for (let a = 0; a < nx; a++) {
    const X = Math.min(width - 1.001, Math.max(0, x + (nx > 1 ? ((a + 0.5) / nx - 0.5) * sx : 0))), Y = Math.min(height - 1.001, Math.max(0, y + (ny > 1 ? ((b + 0.5) / ny - 0.5) * sy : 0)));
    const i = X | 0, j = Y | 0, u = X - i, v = Y - j, p = (j * width + i) * 4, q = p + width * 4;
    for (let c = 0; c < 3; c++) px[c] += (data[p + c] * (1 - u) + data[p + 4 + c] * u) * (1 - v) + (data[q + c] * (1 - u) + data[q + 4 + c] * u) * v;
  }
  const n = nx * ny; px[0] /= n; px[1] /= n; px[2] /= n; return px;
}

function islands(heat, w, h) { // groups of hot pixels, each turned into the tightest tilted box
  const seen = new Uint8Array(w * h), out = [], stack = [];
  for (let s = 0; s < w * h; s++) {
    if (seen[s] || heat[s] < 0.3) continue;
    stack.push(s); seen[s] = 1; let sum = 0, n = 0; const left = new Map(), right = new Map();
    while (stack.length) {
      const p = stack.pop(), x = p % w, y = (p / w) | 0; sum += heat[p]; n++;
      if (!(left.get(y) <= x)) left.set(y, x); if (!(right.get(y) >= x)) right.set(y, x);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy, q = Y * w + X; if (X >= 0 && Y >= 0 && X < w && Y < h && !seen[q] && heat[q] >= 0.3) { seen[q] = 1; stack.push(q); } }
    }
    if (n < 12 || sum / n < 0.5) continue;
    const pts = []; for (const [y, x] of left) pts.push([x, y], [x, y + 1]); for (const [y, x] of right) pts.push([x + 1, y], [x + 1, y + 1]);
    const b = tight(hull(pts)); if (Math.min(b.w, b.h) < 3) continue;
    if (b.h > b.w * 1.4 && Math.abs(b.a) < 0.8) { /* a tall box is print running down the page, or one thin letter: leave it upright */ }
    const grow = (b.w * b.h * 1.6) / (2 * (b.w + b.h)); b.w += grow * 2; b.h += grow * 2; b.sure = sum / n; out.push(b);
  }
  return out;
}
function hull(p) {
  p.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = list => { const s = []; for (const q of list) { while (s.length > 1 && turn(s.at(-2), s.at(-1), q) <= 0) s.pop(); s.push(q); } s.pop(); return s; };
  return [...half(p), ...half([...p].reverse())];
}
function tight(p) {
  let best = null;
  for (let i = 0; i < p.length; i++) {
    const [ax, ay] = p[i], [bx, by] = p[(i + 1) % p.length], a = Math.atan2(by - ay, bx - ax), c = Math.cos(a), s = Math.sin(a);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of p) { const u = x * c + y * s, v = y * c - x * s; if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < y0) y0 = v; if (v > y1) y1 = v; }
    const area = (x1 - x0) * (y1 - y0); if (best && area >= best.area) continue;
    const u = (x0 + x1) / 2, v = (y0 + y1) / 2; best = { area, cx: u * c - v * s, cy: u * s + v * c, w: x1 - x0, h: y1 - y0, a };
  }
  // measure the angle from level, so the long side runs along the line of print
  let { a, w, h } = best; while (a > Math.PI / 4) { a -= Math.PI / 2; [w, h] = [h, w]; } while (a <= -Math.PI / 4) { a += Math.PI / 2; [w, h] = [h, w]; }
  return { ...best, a, w, h };
}
