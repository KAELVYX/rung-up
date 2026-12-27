// Boxes that fall, knock into each other, slide and come to rest. A small physics engine, written out by hand.
// Same idea as Erin Catto's Box2D Lite: find where boxes touch, then push them apart a little, many times over.

export class Box {
  constructor(x, y, w, h, still = false, a = 0) {
    Object.assign(this, { x, y, w, h, a, vx: 0, vy: 0, va: 0, still, rest: 0 });
    this.im = still ? 0 : 1 / (w * h); this.ii = still ? 0 : 12 / (w * h * (w * w + h * h));
  }
}

export class Tumble {
  constructor(g = 2600) { this.g = g; this.boxes = []; this.touch = new Map(); }
  add(b) { b.id = this.next = (this.next || 0) + 1; this.boxes.push(b); return b; }

  step(dt, rounds = 10) {
    const { boxes } = this, seen = new Set();
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j]; if (a.still && b.still) continue;
      const ra = Math.hypot(a.w, a.h) / 2, rb = Math.hypot(b.w, b.h) / 2; if (!a.still && !b.still && Math.hypot(a.x - b.x, a.y - b.y) > ra + rb) continue;
      const c = meet(a, b); if (!c.length) continue;
      const key = a.id * 4096 + b.id, old = this.touch.get(key); seen.add(key);
      for (const p of c) { const q = old?.points.find(o => o.f === p.f); p.pn = q ? q.pn : 0; p.pt = q ? q.pt : 0; } // start from last time's push
      if (!old && Math.hypot(a.vx - b.vx, a.vy - b.vy) > 260) this.onhit?.(a, b);
      this.touch.set(key, { a, b, points: c });
    }
    for (const k of this.touch.keys()) if (!seen.has(k)) this.touch.delete(k);
    for (const b of boxes) if (!b.still) { b.vy += this.g * dt; }
    for (const { a, b, points } of this.touch.values()) for (const p of points) {
      p.ax = p.x - a.x; p.ay = p.y - a.y; p.bx = p.x - b.x; p.by = p.y - b.y;
      const an = p.ax * p.ny - p.ay * p.nx, bn = p.bx * p.ny - p.by * p.nx, tx = p.ny, ty = -p.nx, at = p.ax * ty - p.ay * tx, bt = p.bx * ty - p.by * tx;
      p.mn = 1 / (a.im + b.im + an * an * a.ii + bn * bn * b.ii); p.mt = 1 / (a.im + b.im + at * at * a.ii + bt * bt * b.ii);
      p.bias = (0.2 / dt) * Math.max(0, p.deep - 0.6); push(a, b, p, p.pn * p.nx + p.pt * tx, p.pn * p.ny + p.pt * ty);
    }
    for (let r = 0; r < rounds; r++) for (const { a, b, points } of this.touch.values()) for (const p of points) {
      let dvx = b.vx - b.va * p.by - a.vx + a.va * p.ay, dvy = b.vy + b.va * p.bx - a.vy - a.va * p.ax;
      const n0 = p.pn; p.pn = Math.max(0, n0 + p.mn * (-(dvx * p.nx + dvy * p.ny) + p.bias)); push(a, b, p, (p.pn - n0) * p.nx, (p.pn - n0) * p.ny);
      dvx = b.vx - b.va * p.by - a.vx + a.va * p.ay; dvy = b.vy + b.va * p.bx - a.vy - a.va * p.ax;
      const tx = p.ny, ty = -p.nx, t0 = p.pt, most = 0.42 * p.pn; p.pt = Math.max(-most, Math.min(most, t0 - p.mt * (dvx * tx + dvy * ty))); push(a, b, p, (p.pt - t0) * tx, (p.pt - t0) * ty);
    }
    let still = true;
    for (const b of boxes) { if (b.still) continue; const damp = 1 - 0.6 * dt; b.vx *= damp; b.va *= 1 - 1.6 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt; if (Math.hypot(b.vx, b.vy) + Math.abs(b.va) * 40 > 14) still = false; }
    return still;
  }
}
function push(a, b, p, x, y) { a.vx -= a.im * x; a.vy -= a.im * y; a.va -= a.ii * (p.ax * y - p.ay * x); b.vx += b.im * x; b.vy += b.im * y; b.va += b.ii * (p.bx * y - p.by * x); }

/** Where two boxes touch: up to two points, each with the way out (from a to b) and how deep it is. */
function meet(a, b) {
  const ha = [a.w / 2, a.h / 2], hb = [b.w / 2, b.h / 2], ca = Math.cos(a.a), sa = Math.sin(a.a), cb = Math.cos(b.a), sb = Math.sin(b.a), dx = b.x - a.x, dy = b.y - a.y;
  const da = [ca * dx + sa * dy, -sa * dx + ca * dy], db = [cb * dx + sb * dy, -sb * dx + cb * dy], c = ca * cb + sa * sb, s = ca * sb - sa * cb, C = Math.abs(c), S = Math.abs(s);
  const fa = [Math.abs(da[0]) - ha[0] - C * hb[0] - S * hb[1], Math.abs(da[1]) - ha[1] - S * hb[0] - C * hb[1]], fb = [Math.abs(db[0]) - hb[0] - C * ha[0] - S * ha[1], Math.abs(db[1]) - hb[1] - S * ha[0] - C * ha[1]];
  if (fa[0] > 0 || fa[1] > 0 || fb[0] > 0 || fb[1] > 0) return [];
  // the shallowest way out, keeping to the first box's faces unless another is clearly better
  let which = 0, gap = fa[0], nx = da[0] > 0 ? ca : -ca, ny = da[0] > 0 ? sa : -sa; const better = (f, h) => f > 0.95 * gap + 0.01 * h;
  if (better(fa[1], ha[1])) { which = 1; gap = fa[1]; nx = da[1] > 0 ? -sa : sa; ny = da[1] > 0 ? ca : -ca; }
  if (better(fb[0], hb[0])) { which = 2; gap = fb[0]; nx = db[0] > 0 ? cb : -cb; ny = db[0] > 0 ? sb : -sb; }
  if (better(fb[1], hb[1])) { which = 3; gap = fb[1]; nx = db[1] > 0 ? -sb : sb; ny = db[1] > 0 ? cb : -cb; }
  const onA = which < 2, P = onA ? a : b, Q = onA ? b : a, hp = onA ? ha : hb, hq = onA ? hb : ha, cp = Math.cos(P.a), sp = Math.sin(P.a), cq = Math.cos(Q.a), sq = Math.sin(Q.a), ax = which % 2;
  const fx = onA ? nx : -nx, fy = onA ? ny : -ny, front = P.x * fx + P.y * fy + hp[ax], sx = ax ? cp : -sp, sy = ax ? sp : cp, side = P.x * sx + P.y * sy, reach = hp[1 - ax];
  // the edge of the other box that faces this one
  const lx = -(cq * fx + sq * fy), ly = -(-sq * fx + cq * fy); let e;
  if (Math.abs(lx) > Math.abs(ly)) { const k = lx > 0 ? 1 : -1; e = [[k * hq[0], -hq[1], lx > 0 ? 1 : 3], [k * hq[0], hq[1], lx > 0 ? 2 : 4]]; } else { const k = ly > 0 ? 1 : -1; e = [[-hq[0], k * hq[1], ly > 0 ? 5 : 7], [hq[0], k * hq[1], ly > 0 ? 6 : 8]]; }
  e = e.map(([x, y, f]) => ({ x: Q.x + cq * x - sq * y, y: Q.y + sq * x + cq * y, f }));
  for (const k of [-1, 1]) { // trimmed to the width of the face
    const d0 = k * (e[0].x * sx + e[0].y * sy - side) - reach, d1 = k * (e[1].x * sx + e[1].y * sy - side) - reach, out = [];
    if (d0 <= 0) out.push(e[0]); if (d1 <= 0) out.push(e[1]);
    if (d0 * d1 < 0) { const t = d0 / (d0 - d1); out.push({ x: e[0].x + t * (e[1].x - e[0].x), y: e[0].y + t * (e[1].y - e[0].y), f: (d0 > 0 ? e[0].f : e[1].f) + 10 * (k + 2) }); }
    if (out.length < 2) return []; e = out;
  }
  const hit = []; for (const p of e) { const sep = p.x * fx + p.y * fy - front; if (sep <= 0) hit.push({ x: p.x - sep * fx, y: p.y - sep * fy, nx, ny, deep: -sep, f: p.f * 4 + which }); }
  return hit;
}
