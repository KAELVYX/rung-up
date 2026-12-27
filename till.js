// The shopper's display: two rows of twenty 5 by 7 dot characters, lit the way a vacuum fluorescent display is.
// Each letter is five columns of seven dots, one byte per column, lowest bit at the top.
const FONT = `  0000000000 !00005f0000 "0007000700 #147f147f14 $242a7f2a12 %2313086462 &3649562050 '0000070300 (001c224100 )0041221c00 *2a1c7f1c2a +08083e0808 ,0050300000 -0808080808 .0060600000 /2010080402
03e5149453e 100427f4000 26251494946 32141454b31 41814127f10 52745454539 63c4a494930 70171090503 83649494936 9064949291e :0036360000 ;0056360000 <0814224100 =1414141414 >0041221408 ?0201510906 @324979413e
A7e1111117e B7f49494936 C3e41414122 D7f4141221c E7f49494941 F7f09090901 G3e4149497a H7f0808087f I00417f4100 J2040413f01 K7f08142241 L7f40404040 M7f020c027f N7f0408107f O3e4141413e P7f09090906 Q3e4151215e R7f09192946 S4649494931
T01017f0101 U3f4040403f V1f2040201f W3f4038403f X6314081463 Y0708700807 Z6151494543 £487e494142 €143e555541 _4040404040 [007f414100 ]0041417f00 |00007f0000`;
const GLYPH = new Map(); for (const m of FONT.matchAll(/(?:^|\s)(\S| )([0-9a-f]{10})(?=\s|$)/gm)) GLYPH.set(m[1], m[2].match(/../g).map(h => parseInt(h, 16)));

export const COLS = 20;
/** Two ends of one row: words on the left, figures on the right, the words cut to fit. */
export const line = (left, right = "") => { right = String(right); const room = COLS - right.length - (right ? 1 : 0); return left.slice(0, room).padEnd(COLS - right.length) + right; };

export class Till {
  constructor() { this.canvas = document.createElement("canvas"); this.rows = ["", ""]; this.lit = new Float32Array(COLS * 2 * 35); this.want = new Uint8Array(this.lit.length); this.w = 0; }
  say(top, bottom = this.rows[1]) {
    this.rows = [top, bottom]; let i = 0;
    for (const row of this.rows) for (let c = 0; c < COLS; c++) { const g = GLYPH.get((row[c] || " ").toUpperCase()) || GLYPH.get(" "); for (let x = 0; x < 5; x++) for (let y = 0; y < 7; y++) this.want[i++] = (g[x] >> y) & 1; }
  }
  /** Draws the dots w pixels wide. Phosphor comes on at once and dies away slowly. */
  draw(w, dt) {
    w = Math.max(80, Math.round(w)); const h = Math.round(w * 0.215), k = this.canvas, fade = Math.exp(-dt * 16); let moving = this.w !== w;
    for (let i = 0; i < this.lit.length; i++) { const v = this.want[i] ? 1 : this.lit[i] * fade; if (Math.abs(v - this.lit[i]) > 0.004) moving = true; this.lit[i] = v < 0.01 ? 0 : v; }
    if (!moving) return k;
    if (this.w !== w) { k.width = w; k.height = h; this.w = w; }
    const c = k.getContext("2d"), cell = w / (COLS * 6 - 1), dot = cell * 0.8, gap = (h - cell * 14) / 1.0; c.clearRect(0, 0, w, h);
    const put = (want, colour) => { c.fillStyle = colour; let i = 0; for (let r = 0; r < 2; r++) for (let q = 0; q < COLS; q++) for (let x = 0; x < 5; x++) for (let y = 0; y < 7; y++) { const v = this.lit[i++]; if (want(v)) { c.globalAlpha = v || 1; c.fillRect((q * 6 + x) * cell, y * cell + r * (7 * cell + gap), dot, dot); } } c.globalAlpha = 1; };
    put(v => v === 0, "rgba(150,255,226,.045)"); // the dots that are off can still be seen, just
    c.shadowColor = "#3dffd0"; c.shadowBlur = cell * 3.2; put(v => v > 0, "#a5ffe9"); c.shadowBlur = 0; put(v => v > 0, "#c9fff3");
    return k;
  }
}
