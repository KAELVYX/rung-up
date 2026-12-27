// The row reader: reads one row of a receipt letter by letter and says what it is, and what was bought.
// No libraries. model/train.py is the same network in Python, and check.mjs proves both agree.

export class Rows {
  constructor(info, buffer) {
    Object.assign(this, { T: info.longest, E: info.letters, C: info.width, H: info.hidden, roles: info.roles, kinds: info.kinds, weights: info.weights, size: buffer.byteLength });
    this.id = new Map([...info.chars].map((c, i) => [c, i + 2])); this.w = {};
    for (const [name, { shape, at, int8 }] of Object.entries(info.index)) {
      const n = shape.reduce((a, b) => a * b, 1);
      if (!int8) { this.w[name] = new Float32Array(buffer, at, n); continue; }
      const [rows, cols] = shape, scale = new Float32Array(buffer, at, rows), q = new Int8Array(buffer, at + rows * 4, n), f = new Float32Array(n);
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) f[r * cols + c] = q[r * cols + c] * scale[r];
      this.w[name] = f;
    }
  }
  static async load(base = "") { const [a, b] = await Promise.all([fetch(base + "rows.json"), fetch(base + "rows.bin")]); if (!a.ok || !b.ok) throw new Error("The model didn't load"); return new Rows(await a.json(), await b.arrayBuffer()); }

  /** text, and how far down the receipt it sits (0 to 1) -> { role: chances, kind: chances } */
  read(text, pos) {
    const { w, E, C, H } = this, ids = [...text].slice(0, this.T).map(c => this.id.get(c) ?? 1), n = ids.length || 1; if (!ids.length) ids.push(1);
    let x = new Float32Array(n * E); ids.forEach((id, i) => { for (let e = 0; e < E; e++) x[i * E + e] = w.emb[id * E + e]; });
    // three passes, each letting a letter see the ones on either side, the last one reaching two letters out
    const pass = (x, D, m, b, step) => {
      const y = new Float32Array(n * C);
      for (let i = 0; i < n; i++) {
        for (let k = 0; k < 3; k++) { const j = i + (k - 1) * step; if (j < 0 || j >= n) continue; for (let d = 0; d < D; d++) { const v = x[j * D + d], r = (k * D + d) * C; if (v) for (let c = 0; c < C; c++) y[i * C + c] += v * m[r + c]; } }
        for (let c = 0; c < C; c++) y[i * C + c] = Math.max(0, y[i * C + c] + b[c]);
      }
      return y;
    };
    x = pass(x, E, w.c1, w.b1, 1);
    for (const [m, b, step] of [[w.c2, w.b2, 1], [w.c3, w.b3, 2]]) { const y = pass(x, C, m, b, step); for (let i = 0; i < x.length; i++) x[i] += y[i]; }
    const f = new Float32Array(2 * C + 5);
    for (let c = 0; c < C; c++) { let top = -Infinity, sum = 0; for (let i = 0; i < n; i++) { const v = x[i * C + c]; if (v > top) top = v; sum += v; } f[c] = top; f[C + c] = sum / n; }
    f.set(feats(text, pos), 2 * C);
    const h = dense(f, w.d, w.bd, H).map(v => Math.max(0, v));
    return { role: soft(dense(h, w.role, w.br, this.roles.length)), kind: soft(dense(h, w.kind, w.bk, this.kinds.length)) };
  }
}
function feats(t, pos) {
  const n = Math.max(1, t.length), last = t.replace(/[ AFTNSRB*-]+$/, "");
  return [pos, /[.,]\d\d$/.test(last) && last.length > 3 ? 1 : 0, (t.match(/\d/g) || []).length / n, Math.min(1, n / 40), t.toUpperCase() === t ? 1 : 0];
}
function dense(x, m, b, H) { const y = Float32Array.from(b); for (let i = 0; i < x.length; i++) if (x[i]) for (let k = 0; k < H; k++) y[k] += x[i] * m[i * H + k]; return y; }
function soft(a) { const m = Math.max(...a); let s = 0; const e = a.map(v => { const q = Math.exp(v - m); s += q; return q; }); return e.map(v => v / s); }
