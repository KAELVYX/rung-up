// The shop: one canvas with the receipt, the belt, everything that came off the receipt, the till display and the baskets.
// main.js says what happens; this file decides where things are and how they move.
import { Till } from "./till.js";
import { Tumble, Box } from "./tumble.js";

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const out = t => 1 - (1 - t) ** 3, inOut = t => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
class Spring { // glides to where it's told, without overshooting
  constructor(v, speed = 7) { this.v = this.to = v; this.d = 0; this.k = speed; }
  step(dt) { const k = this.k, x = this.v - this.to, e = Math.exp(-k * dt), t = (this.d + k * x) * dt; this.d = (this.d - k * t) * e; this.v = this.to + (x + t) * e; return this.v; }
  set(v) { this.v = this.to = v; this.d = 0; }
}
const AIR = 0.62; // seconds between leaving the receipt and landing
const DISPLAY = { wide: 4.9, tall: 3.4, y: 0.135, w: 0.765 }, BIN = { tall: 0.72, left: 0.1074, floor: 0.8058, top: 0.1083, lip: [0.0455, 0.6501, 0.9478, 0.8905] }; // sizes from scene/shop.py

export class Shop {
  constructor(canvas, art, { calm = false } = {}) {
    Object.assign(this, { canvas, art, calm, c: canvas.getContext("2d"), scene: "hero", items: [], rows: [], baskets: [], t: 0, belt: 0, speed: new Spring(0, 5), pan: new Spring(0, 3.4), till: new Till(), tillUp: new Spring(1, 5), beam: new Spring(0, 9), beamOn: new Spring(0, 8) });
    this.paper = { pic: null, x: new Spring(0, 4), y: new Spring(0, 5), k: new Spring(1, 4), a: new Spring(0, 4), shown: new Spring(1, 5) };
    this.fit();
  }

  fit() {
    const box = this.canvas.getBoundingClientRect(), W = (this.W = Math.round(box.width)), H = (this.H = Math.round(box.height)); this.dpr = Math.min(2, devicePixelRatio || 1);
    this.canvas.width = W * this.dpr; this.canvas.height = H * this.dpr; this.slim = W < 720;
    this.U = this.slim ? Math.min(W * 0.2, H * 0.098) : Math.min(H * 0.122, W * 0.082); // one unit of the 3D scenes, in pixels
    this.beltY = H - (this.slim ? Math.max(64, H * 0.092) : Math.max(84, H * 0.135)); this.end = W * 1.04;
    this.pose(true); if (this.scene === "sort") this.seat(true);
  }

  // ---- the receipt or photo ----
  /** pic: an image or canvas. pad: how much of it is empty around the paper. */
  hang(pic, own = false) { const p = this.paper; Object.assign(p, { pic, own, w: pic.width, h: pic.height }); this.rows = []; this.at = null; this.pose(true); }

  pose(now = false) {
    const { W, H, slim, paper: p } = this; if (!p.pic) return; let x, y, k, a = 0;
    if (this.scene === "hero") { k = slim ? (H * 0.56) / p.h : (H * 0.98) / p.h; x = slim ? W * 0.72 : W * 0.805; y = slim ? Math.max(H * 0.68, (this.clear || 0) + 16 + (p.h * k) / 2) : H * 0.49 + 40; a = slim ? 0.05 : 0.03; }
    else {
      const seen = this.rows.filter(r => r.parts), wide = slim ? W * 0.9 : W * 0.41, cx = slim ? W * 0.5 : W * 0.265, cy = H * (slim ? 0.47 : 0.45);
      if (!this.rows.length) { k = Math.min(wide / p.w, (H * (slim ? 0.5 : 0.74)) / p.h); x = cx; y = cy; }
      else {
        const { tilt, u0, u1 } = this.span, r = this.rows[clamp(Math.round(this.now ?? 0), 0, this.rows.length - 1)]; k = Math.min(wide / (u1 - u0) / 1.1, (H * 0.05) / this.span.high, 6); a = -tilt;
        const first = this.rows[0].v, last = this.rows.at(-1).v, half = (H * 0.33) / k, v = last - first < half * 2 ? (first + last) / 2 : clamp(r.v, first + half * 0.75, last - half * 0.55), u = (u0 + u1) / 2;
        // the middle of the row should land at (cx, cy); the picture turns about its own middle
        const c = Math.cos(tilt), s = Math.sin(tilt), mu = (p.w / 2) * c + (p.h / 2) * s, mv = (p.h / 2) * c - (p.w / 2) * s; x = cx - (u - mu) * k; y = cy - (v - mv) * k; void seen;
      }
      if (this.scene === "sort") x -= 0;
    }
    for (const [q, v] of [[p.x, x], [p.y, y], [p.k, k], [p.a, a]]) now ? q.set(v) : (q.to = v);
  }

  /** The rows found in the photo, before any has been read. */
  found(rows) {
    const all = rows.flatMap(r => r.parts), wide = all.filter(b => b.w > b.h * 3), tilt = wide.length ? wide.map(b => b.a).sort((a, b) => a - b)[wide.length >> 1] : 0, c = Math.cos(tilt), s = Math.sin(tilt);
    this.rows = rows.map(r => ({ v: r.v, u0: Math.min(...r.parts.map(b => b.cx * c + b.cy * s - b.w / 2)), u1: Math.max(...r.parts.map(b => b.cx * c + b.cy * s + b.w / 2)), h: Math.max(...r.parts.map(b => b.h)), lit: 0, on: false }));
    const high = this.rows.map(r => r.h).sort((a, b) => a - b)[rows.length >> 1] || 20;
    this.span = { tilt, high, u0: Math.min(...this.rows.map(r => r.u0)), u1: Math.max(...this.rows.map(r => r.u1)) }; this.now = 0; this.beam.set(this.rows[0]?.v - high * 2); this.beamOn.to = 1; this.pose();
  }
  look(i) { this.now = i; const r = this.rows[i]; if (r) { this.beam.to = r.v; } this.pose(); }
  mark(i, kind) { const r = this.rows[i]; if (r) { r.on = true; r.kind = kind; } }

  /** From a place on the straightened receipt to the screen. */
  spot(u, v) { const p = this.paper, { tilt } = this.span, c = Math.cos(tilt), s = Math.sin(tilt), x = u * c - v * s - p.w / 2, y = u * s + v * c - p.h / 2, k = p.k.v, ca = Math.cos(p.a.v), sa = Math.sin(p.a.v); return [p.x.v + (x * ca - y * sa) * k, p.y.v + (x * sa + y * ca) * k]; }

  // ---- things ----
  size(kind) { return this.art.goods[kind] || this.art.goods.other; }
  /** A thing jumps off its row, turns in the air and lands on the belt. */
  launch(item, row) {
    const g = this.size(item.kind), r = this.rows[row], [x, y] = r ? this.spot(mix(r.u0, r.u1, 0.75), r.v) : [this.W * 0.3, -80];
    const it = { ...item, g, id: item.id, k: 1, x0: x, y0: y, x, y, t: this.calm ? AIR : 0, mode: "fly", turn: 0, squash: 0, vs: 0, tag: 0, sway: 0, vsway: 0, a: 0, land: this.W * (this.slim ? 0.42 : 0.6) }; this.items.push(it); return it;
  }
  ride(item, x) { const it = { ...item, g: this.size(item.kind), k: 1, x, y: this.beltY, mode: "belt", squash: 0, vs: 0, tag: 1, sway: 0, vsway: 0, a: 0 }; this.items.push(it); return it; }
  /** Would something jumping now land clear of everything else, which has moved on by then? */
  room(kind) {
    const land = this.W * (this.slim ? 0.42 : 0.6), me = this.size(kind).solid, v = this.speed.to * 0.92, gap = this.U * 0.42;
    return this.items.every(it => { if (it.mode !== "belt" && it.mode !== "fly") return true; const x = (it.mode === "fly" ? it.land + v * it.t : it.x + v * (this.calm ? 0 : AIR)), s = it.g.solid; return x + s[0] * this.U > land + me[2] * this.U + gap || x + s[2] * this.U < land + me[0] * this.U - gap; });
  }
  drop(it) { it.mode = "gone"; it.t = 0; }

  // ---- the baskets ----
  sort(groups) { // [{ name, sum, items: [things on the belt] }]
    this.scene = "sort"; this.pan.to = 1; if (this.calm) this.pan.set(1); this.beamOn.to = 0; this.tillUp.to = 1; this.speed.to = this.calm ? 0 : 1500;
    this.baskets = groups.map(g => ({ ...g, got: 0, n: 0, world: new Tumble(this.H * 3.1), wait: [...g.items] })); this.seat();
    const mess = this.baskets.flatMap(b => b.wait.map(it => ({ b, it }))); let at = this.calm ? 0 : 0.75;
    // one from each basket in turn, the big ones first so the small ones settle on top
    this.queue = []; for (let i = 0; mess.length > this.queue.length; i++) for (const b of this.baskets) if (b.wait[i]) { this.queue.push({ b, it: b.wait[i], at }); at += Math.min(0.17, 2.6 / mess.length); }
    this.sorting = 0; if (this.calm) for (let i = 0; i < 900 && !this.settled; i++) this.tumble(1 / 60);
  }
  seat(again = false) {
    const { W, H, slim, baskets: B } = this, n = B.length, cols = slim ? Math.min(2, n) : n, lines = Math.ceil(n / cols), side = slim ? 10 : Math.max(30, W * 0.036);
    const room = (W - side * 2) / cols, w = Math.min(room * 1.05, slim ? Math.min(250, H * 0.265) : H * 0.52, 460), tall = w * BIN.tall, top = Math.max(...B.map(b => b.sum), 0.01);
    this.base = H - (slim ? 84 : Math.max(98, H * 0.142)); const gap = lines > 1 ? Math.min(tall * (H < 720 ? 1.3 : 1.42), (this.base - H * 0.42) / (lines - 1)) : 0, tight = Math.min(room, w * 1.04), lead = (W - tight * cols) / 2;
    B.forEach((b, i) => {
      const line = Math.floor(i / cols), inLine = Math.min(cols, n - line * cols); b.w = w; b.h = tall; b.u = (w * (1 - 2 * BIN.left)) / 3.2; b.x = lead + tight * ((i % cols) + 0.5) + ((cols - inLine) * tight) / 2; b.y = this.base - (lines - 1 - line) * gap - tall * BIN.lip[3]; b.floor = b.y + tall * (BIN.floor - 0.065); // a false bottom, so small things aren't hidden by the lip
      const half = w * (0.5 - BIN.left), thick = w * 0.4;
      if (!again) {
        b.world.add(new Box(b.x, b.floor + thick / 2, half * 2.6, thick, true)); for (const s of [-1, 1]) b.world.add(new Box(b.x + s * (half + thick / 2), b.floor - tall * 3, thick, tall * 7, true));
        b.scale = Math.sqrt((half * 2 * tall * (BIN.floor - BIN.top) * (slim ? 1.25 : 1.75)) / top);
      } else if (b.old) { // the window changed size: everything moves and shrinks together
        const f = w / b.old.w; for (const q of b.world.boxes) { q.x = b.x + (q.x - b.old.x) * f; q.y = b.floor + (q.y - b.old.floor) * f; q.w *= f; q.h *= f; if (!q.still) { q.im = 1 / (q.w * q.h); q.ii = 12 / (q.w * q.h * (q.w * q.w + q.h * q.h)); } } for (const it of b.items) if (it.mode === "tumble") it.k *= f; b.scale *= f; b.world.g = H * 3.1; b.world.touch.clear();
      }
      b.old = { x: b.x, floor: b.floor, w };
    });
  }
  tumble(dt) {
    this.sorting += dt;
    while (this.queue.length && this.queue[0].at <= this.sorting) {
      const { b, it } = this.queue.shift(), s = it.g.solid, sw = s[2] - s[0], sh = s[3] - s[1], k = Math.max(b.scale * Math.sqrt(it.price / (sw * sh)), (b.u * 0.3) / Math.max(sw, sh));
      const kk = Math.min(k, (b.u * 2.6) / sw, (b.u * 2.6) / sh); it.k = kk; it.mode = "tumble"; it.tag = 0; it.box = b.world.add(new Box(b.x + (Math.random() - 0.5) * b.u * 1.4, Math.min(-b.u, b.y - b.u * 2), sw * kk * 0.88, sh * kk * 0.9, false, (Math.random() - 0.5) * 1.3)); it.box.vy = this.H * 0.5; it.box.va = (Math.random() - 0.5) * 3; it.basket = b; it.due = this.sorting + 0.46;
    }
    let still = !this.queue.length;
    for (const b of this.baskets) { for (let i = 0; i < 2; i++) still = b.world.step(dt / 2) && still; for (const it of b.items) if (it.due && it.due <= this.sorting) { it.due = 0; b.got += it.price; b.n++; this.onland?.(b, it); } }
    if (still && !this.settled) { this.settled = true; this.onsettle?.(); }
  }
  under(x, y) { // the thing under the pointer
    for (const it of [...this.items].reverse()) {
      const g = it.g, [a, b, c, d] = g.solid; let X, Y;
      if (it.mode === "tumble") { const q = it.box, ca = Math.cos(-q.a), sa = Math.sin(-q.a), dx = x - q.x, dy = y - q.y; X = dx * ca - dy * sa; Y = dx * sa + dy * ca; if (Math.abs(X) < q.w / 2 && Math.abs(Y) < q.h / 2) return it; continue; }
      if (it.mode !== "belt") continue; X = (x - it.x) / this.U; Y = (y - it.y) / this.U; if (X > a && X < c && Y > b && Y < d) return it;
    }
    return null;
  }

  // ---- every frame ----
  step(dt) {
    this.t += dt; const { beltY, U } = this, v = this.speed.step(dt), acc = (v - (this.v0 ?? v)) / Math.max(dt, 0.001); this.v0 = v; this.belt += v * dt; this.pan.step(dt); this.tillUp.step(dt); this.beam.step(dt); this.beamOn.step(dt);
    for (const k of ["x", "y", "k", "a", "shown"]) this.paper[k].step(dt);
    for (const r of this.rows) if (r.on) r.lit = Math.min(1, r.lit + dt * 3.6);
    for (const it of this.items) {
      it.t += dt;
      if (it.mode === "fly") {
        const n = clamp(it.t / AIR), e = n; it.x = mix(it.x0, it.land, e); const top = Math.min(it.y0, beltY - U * 2.2) - U * 0.55, a = it.y0, b = beltY; // up a little, then down
        const q = 2 * (a + b) / 2, c1 = (4 * top - a - b) / 2; void q; it.y = (1 - e) ** 2 * a + 2 * (1 - e) * e * c1 + e * e * b; it.k = mix(0.18, 1, out(clamp(n * 1.5))); it.turn = (1 - out(n)) * 17;
        if (n >= 1) { it.mode = "belt"; it.turn = 0; it.y = beltY; it.k = 1; if (!this.calm) { it.vs = -5.2; it.vsway = 6; } this.ondown?.(it); }
      } else if (it.mode === "belt") {
        it.x += v * dt; it.tag = Math.min(1, it.tag + dt * 5); it.vsway += (-120 * it.sway - 9 * it.vsway - acc * 0.012) * dt; it.sway += it.vsway * dt;
      } else if (it.mode === "gone") { it.y += U * 6 * it.t * dt * 6; it.k = Math.max(0, 1 - it.t * 3); }
      if (it.squash || it.vs) { it.vs += (-420 * it.squash - 22 * it.vs) * dt; it.squash += it.vs * dt; if (Math.abs(it.squash) < 0.001 && Math.abs(it.vs) < 0.02) it.squash = it.vs = 0; }
    }
    this.items = this.items.filter(it => !(it.mode === "gone" && it.t > 0.4) && !(it.mode === "belt" && !it.keep && it.x > this.end + U * 3));
    if (this.scene === "sort" && this.queue && !(this.settled && this.rested > 1)) { this.tumble(Math.min(dt, 1 / 40)); this.rested = this.settled ? (this.rested || 0) + dt : 0; }
  }

  draw(dt) {
    const { c, W, H, dpr } = this, off = Math.round(-inOut(clamp(this.pan.v)) * W * 1.16); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    if (this.pan.v < 0.995) {
      c.save(); c.translate(off, 0); this.drawPaper(); this.drawTill(dt); this.drawBelt(); for (const it of this.items) if (it.mode !== "tumble") this.drawThing(it); c.restore();
    }
    if (this.scene === "sort") { c.save(); c.translate(off + Math.round(W * 1.16), 0); this.drawBaskets(); c.restore(); }
  }

  drawPaper() {
    const { c, paper: p } = this; if (!p.pic) return; const k = p.k.v;
    c.save(); c.translate(p.x.v, p.y.v); c.rotate(p.a.v); c.scale(k, k);
    if (p.own) { c.save(); c.shadowColor = "rgba(8,58,43,.42)"; c.shadowBlur = 50 * this.dpr; c.shadowOffsetY = 22 * this.dpr; c.fillStyle = "#fff"; c.beginPath(); c.roundRect(-p.w / 2, -p.h / 2, p.w, p.h, 14 / k); c.fill(); c.restore(); c.beginPath(); c.roundRect(-p.w / 2, -p.h / 2, p.w, p.h, 14 / k); c.clip(); }
    c.imageSmoothingQuality = "high"; c.drawImage(p.pic, -p.w / 2, -p.h / 2);
    if (this.span && this.rows.length) {
      const { tilt, high, u0, u1 } = this.span; c.rotate(tilt); const cs = Math.cos(tilt), sn = Math.sin(tilt), mu = (p.w / 2) * cs + (p.h / 2) * sn, mv = (p.h / 2) * cs - (p.w / 2) * sn; c.translate(-mu, -mv);
      c.globalCompositeOperation = "multiply";
      for (const r of this.rows) if (r.lit > 0 && r.kind) { const w = (r.u1 - r.u0 + high * 0.5) * out(r.lit), y = r.v - r.h * 0.5; c.fillStyle = r.kind === "item" ? "#ffd3b5" : r.kind === "total" ? "#ffa66b" : "#c9f5e4"; c.beginPath(); c.roundRect(r.u0 - high * 0.25, y, w, r.h, r.h * 0.16); c.fill(); }
      c.globalCompositeOperation = "source-over"; const on = this.beamOn.v;
      if (on > 0.01) { const y = this.beam.v, x0 = u0 - high, x1 = u1 + high, g = c.createLinearGradient(0, y - high * 1.5, 0, y + high * 1.5); g.addColorStop(0, "rgba(255,40,20,0)"); g.addColorStop(0.5, `rgba(255,40,20,${0.3 * on})`); g.addColorStop(1, "rgba(255,40,20,0)"); c.fillStyle = g; c.fillRect(x0, y - high * 1.5, x1 - x0, high * 3); c.fillStyle = `rgba(255,46,20,${on})`; c.fillRect(x0, y - 1.1 / k, x1 - x0, 2.2 / k); }
    }
    c.restore();
  }

  drawTill(dt) {
    const { c, W, H, slim, art } = this, up = this.tillUp.v; if (up > 0.99) return;
    const w = slim ? Math.min(W * 0.86, 420) : Math.min(W * 0.33, H * 0.56), h = (w * DISPLAY.tall) / DISPLAY.wide, x = (slim ? W / 2 : W * 0.785) - w / 2, y = slim ? 58 - up * (h + 80) : mix(this.beltY - h * 0.985, this.beltY + 20, up);
    c.save(); if (slim) { c.beginPath(); c.rect(0, 0, W, y + h * 0.46); c.clip(); } c.drawImage(art.display, x, y, w, h);
    const inner = w * DISPLAY.w, screen = this.till.draw(inner * this.dpr, dt); c.drawImage(screen, x + (w - inner) / 2, y + h * DISPLAY.y, inner, (inner * screen.height) / screen.width); c.restore();
  }

  drawBelt() {
    const { c, W, H, U, beltY, end, art } = this, back = beltY - U * 0.33, front = beltY + U * 0.33, r = (front - back) / 2;
    c.fillStyle = "rgba(8,58,43,.22)"; c.fillRect(-20, back - U * 0.05, end + 20, U * 0.05);
    c.save(); c.beginPath(); c.roundRect(-40, back, end + 40, front - back, [0, r, r, 0]); c.clip();
    const g = c.createLinearGradient(0, back, 0, front); g.addColorStop(0, "#2c3431"); g.addColorStop(0.35, "#1b211f"); g.addColorStop(1, "#0f1412"); c.fillStyle = g; c.fillRect(-40, back, end + 60, front - back);
    const gap = U * 0.2; c.strokeStyle = "rgba(255,255,255,.055)"; c.lineWidth = Math.max(1, U * 0.02); c.beginPath(); for (let x = (this.belt % gap) - gap * 3; x < end + gap; x += gap) { const s = (x - W / 2) * 0.03; c.moveTo(x - s, back); c.lineTo(x + s, front); } c.stroke();
    const seam = U * 9, sx = ((this.belt % seam) + seam) % seam; c.strokeStyle = "rgba(255,255,255,.16)"; c.lineWidth = Math.max(1, U * 0.03); c.beginPath(); for (let x = sx - seam; x < end; x += seam) { const s = (x - W / 2) * 0.03; c.moveTo(x - s, back); c.lineTo(x + s, front); } c.stroke(); // where the belt is joined
    c.restore();
    c.fillStyle = "#0f1412"; c.fillRect(-20, front - U * 0.12, end + 20 - r, U * 0.2); const e = art.edge, ew = U * 2.2, eh = (ew * e.height) / e.width; for (let x = 0; x < end - 1; x += ew) { const w = Math.min(ew + 0.6, end - x); c.drawImage(e, 0, 0, (e.width * Math.min(ew, end - x)) / ew, e.height, x, front - U * 0.05, w, eh); }
    if (front + eh < H) { c.fillStyle = "#f05406"; c.fillRect(0, front + eh - 1, end, H - front - eh + 2); }
  }

  drawThing(it) {
    const { c, U, art } = this, g = it.g, k = U * it.k, img = art.things.get(it.kind); if (it.x < -U * 3 || it.x > this.end + U * 3) return;
    if (it.mode === "belt" || it.mode === "fly") { // its shadow on the belt
      const s = g.solid, high = it.mode === "fly" ? clamp((this.beltY - it.y) / (U * 3)) : 0, w = (s[2] - s[0]) * U * 0.56 * (1 + high), al = 0.6 * (1 - high) * clamp(it.k); if (al > 0.02 && it.x < this.end) { c.save(); c.translate(it.x + ((s[0] + s[2]) / 2) * U + U * 0.05, this.beltY + U * 0.015); c.scale(1, 0.17); const q = c.createRadialGradient(0, 0, w * 0.35, 0, 0, w); q.addColorStop(0, `rgba(0,0,0,${al})`); q.addColorStop(1, "rgba(0,0,0,0)"); c.fillStyle = q; c.beginPath(); c.arc(0, 0, w, 0, 7); c.fill(); c.restore(); }
    }
    c.save(); c.translate(it.x, it.y); const q = it.squash; c.scale(1 - q * 0.6, 1 + q); this.picture(it, g, k, img); c.restore();
    if (it.tag > 0 && it.price !== null) this.drawTag(it, g, k);
  }
  picture(it, g, k, img) {
    const { c, art } = this, f = ((Math.round(it.turn || 0) % 12) + 12) % 12, strip = art.turns.get(it.kind);
    if (f && strip && g.turn) { const t = g.turn, w = strip.width / 12; c.drawImage(strip, f * w, 0, w, strip.height, -t.ox * k, -t.oy * k, t.w * k, t.h * k); }
    else if (img) c.drawImage(img, -g.ox * k, -g.oy * k, g.w * k, g.h * k);
  }
  drawTag(it, g, k) {
    const { c, U } = this, s = g.solid, grow = it.tag < 1 ? 1 + Math.sin(it.tag * Math.PI) * 0.22 : 1, f = clamp(U * 0.19, 12, 20), text = it.off ? `-${it.sign}${Math.abs(it.price).toFixed(2)}` : `${it.sign}${it.price.toFixed(2)}`;
    c.save(); c.translate(it.x + mix(s[0], s[2], 0.74) * k, it.y + mix(s[1], s[3], 0.13) * k); c.rotate(0.16 + it.sway * 0.09); c.scale(out(it.tag) * grow, out(it.tag) * grow);
    c.font = `800 ${f}px Unbounded`; const w = c.measureText(text).width + f * 1.75, h = f * 1.78, x = f * 0.35, y = f * 0.1;
    c.strokeStyle = "rgba(8,58,43,.85)"; c.lineWidth = Math.max(1, f * 0.07); c.beginPath(); c.moveTo(-f * 0.25, -f * 0.2); c.quadraticCurveTo(f * 0.1, f * 0.2, x + f * 0.62, y + h / 2); c.stroke();
    const shape = () => { c.beginPath(); c.moveTo(x + h * 0.36, y); c.arcTo(x + w, y, x + w, y + h, f * 0.32); c.arcTo(x + w, y + h, x, y + h, f * 0.32); c.lineTo(x + h * 0.36, y + h); c.lineTo(x, y + h * 0.66); c.lineTo(x, y + h * 0.34); c.closePath(); };
    c.save(); c.shadowColor = "rgba(4,30,22,.45)"; c.shadowBlur = f * 0.7 * this.dpr; c.shadowOffsetY = f * 0.24 * this.dpr; c.fillStyle = it.off ? "#083a2b" : "#ff5a0a"; shape(); c.fill(); c.restore();
    c.fillStyle = "#fff3dc"; c.beginPath(); c.arc(x + f * 0.62, y + h / 2, f * 0.19, 0, 7); c.fill(); c.fillStyle = it.off ? "#8fe0c8" : "#2a0d00"; c.textBaseline = "middle"; c.fillText(text, x + f * 1.12, y + h * 0.53); c.restore();
  }

  drawBaskets() {
    const { c, W, H, slim, art, dpr } = this, B = this.baskets; if (!B.length) return; c.imageSmoothingQuality = "high";
    const ground = this.base - B[0].h * 0.1, g = c.createLinearGradient(0, ground, 0, H); g.addColorStop(0, "#0b4f3a"); g.addColorStop(1, "#083a2b"); c.fillStyle = g; c.fillRect(-W * 0.2, ground, W * 1.4, H);
    for (const b of B) {
      const x = b.x - b.w / 2, [l, t, r, d] = BIN.lip, high = (d - t) * b.h;
      c.save(); c.translate(b.x, b.y + b.h * d - 1); c.scale(1, 0.09); const w = b.w * 0.54, q = c.createRadialGradient(0, 0, w * 0.6, 0, 0, w); q.addColorStop(0, "rgba(0,16,11,.75)"); q.addColorStop(1, "rgba(0,16,11,0)"); c.fillStyle = q; c.beginPath(); c.arc(0, 0, w, 0, 7); c.fill(); c.restore();
      c.drawImage(art.back, x, b.y, b.w, b.h); for (const it of b.items) if (it.mode === "tumble") this.drawFallen(it); c.drawImage(art.front, x, b.y, b.w, b.h);
      const mid = b.y + b.h * (t + d) * 0.5 + high * 0.05, f = Math.min(high * 0.42, 26); c.fillStyle = "#250b00"; c.textBaseline = "middle"; c.font = `900 ${f}px Unbounded`; const sum = b.sign + b.got.toFixed(2); c.textAlign = "right"; c.fillText(sum, x + b.w * r - high * 0.26, mid);
      c.textAlign = "left"; const left = b.w * (r - l) - high * 0.62 - c.measureText(sum).width; let e = f * 0.74; c.font = `800 ${e}px Unbounded`; const full = c.measureText(b.name).width; if (full > left) { e *= left / full; c.font = `800 ${e}px Unbounded`; } c.fillText(b.name, x + b.w * l + high * 0.28, mid);
    }
    if (this.hot?.box) { c.save(); c.shadowColor = "#fff"; c.shadowBlur = 24 * dpr; this.drawFallen(this.hot); c.restore(); } void slim;
  }
  drawFallen(it) { const { c } = this, q = it.box, s = it.g.solid; c.save(); c.translate(q.x, q.y); c.rotate(q.a); c.translate((-(s[0] + s[2]) / 2) * it.k, (-(s[1] + s[3]) / 2) * it.k); this.picture(it, it.g, it.k, this.art.things.get(it.kind)); c.restore(); }
}
