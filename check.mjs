// node check.mjs  - proves the browser model matches Python, reads the sample receipt, and tests the money, the dates and the physics.
import { readFileSync } from "node:fs";
import { Rows } from "./rows.js";
import { amounts, dateIn, rowsOf, understand } from "./receipt.js";
import { Tumble, Box } from "./tumble.js";
import { Till, line, COLS } from "./till.js";

const file = f => readFileSync(new URL(f, import.meta.url)), bin = file("rows.bin"), model = new Rows(JSON.parse(file("rows.json")), bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength));
let bad = 0; const ok = (pass, what) => { console.log((pass ? "ok    " : "FAIL  ") + what); if (!pass) bad++; };

// 1. same answers as Python
let gap = 0; for (const { text, at, role, kind } of JSON.parse(file("model/probe.json"))) { const r = model.read(text, at); role.forEach((v, i) => { gap = Math.max(gap, Math.abs(v - r.role[i])); }); kind.forEach((v, i) => { gap = Math.max(gap, Math.abs(v - r.kind[i])); }); }
ok(gap < 0.08, `matches the full-precision Python model (largest gap ${gap.toFixed(4)}, from 8-bit weights)`);

// 2. the sample receipt, from the boxes the eyes found
const r = understand(JSON.parse(file("model/sample.json")), model), want = "milk eggs bread cheese meat fruit veg grain jar sweet crisps crisps juice soda beer wine coffee cleaner paper pet bag".split(" "), got = r.items.filter(i => !i.off).map(i => i.kind);
ok(r.total === 71.7 && r.adds === "exact", `total ${r.total}, and the lines add up to it`);
ok(/HARBOUR LANE MARKET/.test(r.store) && r.date?.d === 12 && r.date.m === 12 && r.date.y === 2026, `${r.store}, ${r.date?.text}`);
const right = want.filter((k, i) => k === got[i]).length; ok(right >= 20, `${right} of ${want.length} things named right${right < want.length ? ": missed " + r.items.filter((it, i) => !it.off && it.kind !== want[i]).map(i => `${i.name} (${i.kind})`).join(", ") : ""}`);
ok(r.items.some(i => i.off && i.price === -1), "the discount is taken off");

// 3. money and dates as tills print them
for (const [t, v] of [["TOTAL  RM 1,234.50", [1234.5]], ["2 x 3.99   7.98", [3.99, 7.98]], ["Coupon 1.50-", [-1.5]], ["-$0.75", [-0.75]], ["GST 6.00%", []], ["Tel 03-1234.5678", []], ["1O.OO", [10]], ["12,50 €", [12.5]]]) ok(JSON.stringify(amounts(t).map(m => m.value)) === JSON.stringify(v), `"${t}" is ${v.join(" and ") || "not money"}`);
for (const [t, v] of [["Date: 25/12/2018 8:13:39 PM", "2018-12-25"], ["12/25/18", "2018-12-25"], ["2026-01-09", "2026-1-9"], ["09 MAR 2018", "2018-3-9"], ["Mar 9, 2018", "2018-3-9"], ["Total 12.50", ""]]) { const d = dateIn(t); ok((d ? `${d.y}-${d.m}-${d.d}` : "") === v, `"${t}" is ${v || "not a date"}`); }

// 4. boxes at an angle still make rows
const tilt = 0.12, turn = (x, y) => ({ cx: x * Math.cos(tilt) - y * Math.sin(tilt), cy: x * Math.sin(tilt) + y * Math.cos(tilt), a: tilt }), rows = rowsOf([0, 1, 2, 3].flatMap(i => [{ ...turn(100, i * 24), w: 160, h: 18 }, { ...turn(400, i * 24), w: 60, h: 18 }]));
ok(rows.length === 4 && rows.every(q => q.parts.length === 2), "a tilted photo gives the same rows");

// 5. everything that falls comes to rest inside the bin
const t = new Tumble(2400); t.add(new Box(200, 420, 500, 40, true)); t.add(new Box(40, 0, 20, 1200, true)); t.add(new Box(360, 0, 20, 1200, true)); const things = []; let seed = 7, rest = -1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
for (let f = 0; f < 1500 && rest < 0; f++) { if (f % 20 === 0 && things.length < 18) things.push(t.add(new Box(120 + rnd() * 160, -60, 30 + rnd() * 60, 30 + rnd() * 60, false, rnd() * 3))); if (t.step(1 / 120) && things.length === 18) rest = f; }
let deep = 0; for (const { points } of t.touch.values()) for (const p of points) deep = Math.max(deep, p.deep);
ok(rest > 0 && things.every(b => b.y < 400 && b.x > 50 && b.x < 350), `18 boxes settle after ${(rest / 120).toFixed(1)} seconds`); ok(deep < 1.5, `and overlap by ${deep.toFixed(1)} pixels at most`);

// 6. the display
ok(line("GRND COFFEE 250G EXTRA", "4.95").length === COLS && line("Total", "£71.70").endsWith("£71.70"), "names are cut to fit, prices never are");

console.log(`      ${(bin.length / 1e3).toFixed(0)} KB, ${model.weights.toLocaleString("en")} weights`); console.log(bad ? `\n${bad} failed` : "\nAll good"); process.exit(bad ? 1 : 0);
