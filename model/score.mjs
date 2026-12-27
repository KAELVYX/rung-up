// node score.mjs <results from look.mjs> <answers> [tune]
// Checks the shop, the date and the total against the answers people typed in. The first 200 receipts were used to
// fix mistakes in the code ("tune"); the record on the page is from the others, which were never looked at before.
import { readFileSync, readdirSync, existsSync } from "node:fs";
const [, , seen, keys, mode] = process.argv, S = new URL(existsSync(new URL("../ocr.js", import.meta.url)) ? "../" : "../site/", import.meta.url).pathname;
const { understand, dateIn } = await import(S + "receipt.js"), { Rows } = await import(S + "rows.js"), bin = readFileSync(S + "rows.bin"), model = new Rows(JSON.parse(readFileSync(S + "rows.json")), bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength));
const bare = s => (s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
export function apart(a, b) { let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = q; } return p[b.length]; }
/** Which receipts to count is up to the caller. */
export function score(seen, keys, want) {
  const pick = readdirSync(seen).sort().filter((_, i) => want(i)); const n = { total: 0, date: 0, store: 0, adds: 0, items: 0, all: 0, noTotal: 0, noDate: 0 }, bad = [];
  for (const f of pick) {
    const { rows } = JSON.parse(readFileSync(`${seen}/${f}`)), key = JSON.parse(readFileSync(`${keys}/${f}`)), r = understand(rows, model); n.all++;
    const sum = parseFloat((key.total || "").replace(/[^\d.]/g, "")), total = r.total !== null && Math.abs(r.total - sum) < 0.005;
    const store = bare(r.store), shop = bare(key.company), okStore = store.length > 3 && (shop.startsWith(store) || store.startsWith(shop) || apart(store, shop) <= shop.length * 0.2 || (store.length > 7 && shop.includes(store)));
    const d = dateIn(key.date || ""), okDate = !!r.date && !!d && r.date.y === d.y && r.date.m === d.m && r.date.d === d.d;
    n.total += total; n.date += okDate; n.store += okStore; n.adds += r.adds === "exact" || r.adds === "tax"; n.items += r.items.length; n.noTotal += isNaN(sum); n.noDate += !d;
    bad.push({ id: f.slice(0, 3), ...(total || isNaN(sum) ? {} : { total: [r.total, sum] }), ...(okDate || !d ? {} : { date: [r.date?.text, key.date] }), ...(okStore ? {} : { store: [r.store, key.company] }) });
  }
  return Object.assign(n, { bad });
}
if (process.argv[1].endsWith("score.mjs")) {
  const n = score(seen, keys, i => (mode === "tune" ? i < 200 : i >= 200)), { bad } = n;
  const pc = (v, no = 0) => `${v} of ${n.all - no} (${((100 * v) / (n.all - no)).toFixed(1)}%)`; // a few answers are blank, and those don't count
  console.log("total", pc(n.total, n.noTotal), " date", pc(n.date, n.noDate), " shop", pc(n.store), " adds up", pc(n.adds), " items", n.items);
  if (process.argv.includes("--bad")) for (const b of bad) if (Object.keys(b).length > 1) console.log(JSON.stringify(b));
}
