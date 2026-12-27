// Turns lines of print into a receipt: rows, what each row is, what was bought, and whether it adds up.

export const GROUPS = {
  Food: "bread milk eggs cheese yogurt meat fish fruit veg frozen grain cereal tin jar".split(" "),
  Treats: "crisps sweet".split(" "), Drinks: "coffee soda water juice beer wine".split(" "),
  Home: "cleaner paper toiletry medicine pet bag stationery hardware".split(" "), "Eating out": ["meal"], Fuel: ["fuel"], Clothes: ["clothes"], Other: ["other"],
};
const GROUP_OF = Object.fromEntries(Object.entries(GROUPS).flatMap(([g, ks]) => ks.map(k => [k, g])));
export const groupOf = kind => GROUP_OF[kind] || "Other";

/** Boxes of print, wherever they sit in the photo -> rows, top to bottom. Works on a photo taken at an angle. */
export function rowsOf(boxes) {
  if (!boxes.length) return [];
  const wide = boxes.filter(l => l.w > l.h * 3), angles = (wide.length ? wide : boxes).map(l => [l.a, l.w]).sort((a, b) => a[0] - b[0]);
  let half = angles.reduce((s, a) => s + a[1], 0) / 2, tilt = 0; for (const [a, w] of angles) { half -= w; if (half <= 0) { tilt = a; break; } }
  const c = Math.cos(tilt), s = Math.sin(tilt), high = boxes.map(l => l.h).sort((a, b) => a - b)[boxes.length >> 1], rows = [];
  const flat = boxes.map(l => ({ ...l, u: l.cx * c + l.cy * s, v: l.cy * c - l.cx * s })).sort((a, b) => a.v - b.v);
  for (const l of flat) { // a piece joins the row it's level with, unless something already stands in its place
    const row = rows.filter(r => Math.abs(r.v - l.v) < high * 0.55 && r.parts.every(p => l.u - l.w / 2 > p.u + p.w / 2 - high * 0.6 || l.u + l.w / 2 < p.u - p.w / 2 + high * 0.6)).sort((a, b) => Math.abs(a.v - l.v) - Math.abs(b.v - l.v))[0];
    if (row) { row.parts.push(l); row.v = row.parts.reduce((t, p) => t + p.v, 0) / row.parts.length; } else rows.push({ v: l.v, parts: [l] });
  }
  for (const r of rows) r.parts.sort((a, b) => a.u - b.u);
  return rows.sort((a, b) => a.v - b.v);
}
/** What a row says, once its pieces have been read. */
export const textOf = r => r.parts.filter(p => p.text && p.sure > 0.5).map(p => p.text.trim()).join("  ").replace(/(\d)\s?([.,])\s?(\d\d)\b/g, "$1$2$3");

const AMOUNT = /(-\s?)?(?:([$£€])|\b(RM|GBP|USD|EUR|PKR|Rs\.?|MYR|AUD|CAD)\b)?\s{0,3}(-\s?)?((?:\d{1,3}(?:,\d{3})+|\d+)[.,]\d{2})(?!\d|[.,]\d|\s?%|\s?(?:ml|l|lit(?:re|er)s?|ltrs?|kg|g|oz|lb|cm|mm|m)\b)\s?(-)?/gi;
/** A reader often takes a nought for the letter O. Next to a figure, it's a nought. */
const noughts = t => { t = t.replace(/\b(RM|MYR|Rs|[$£€])\s?[oOQD]?(?=[.,]\d\d\b)/g, "$10"); for (let i = 0; i < 3; i++) t = t.replace(/(\d[.,]?)[oO](?![a-z]{2})/gi, "$10").replace(/\b[oO](?=[.,]?\d)/g, "0"); return t.replace(/(\d[.,]\d?)[cC]{1,2}(?!\w)/g, (m, a) => a.padEnd(m.length, "0")); };
export function amounts(text) {
  return [...noughts(text).matchAll(AMOUNT)].map(m => { const n = m[5].replace(/,(?=\d{3})/g, "").replace(",", "."); return { value: +n * (m[1] || m[4] || m[6] ? -1 : 1), at: m.index, sign: m[2] || m[3] || "", each: /@\s*(rm|[$£€])?\s*$/i.test(text.slice(0, m.index + m[0].search(/\d/))) }; }).concat(lost(text)); // "@2.50" is the price of one
}
/** "80 91" at the end of a row is 80.91 with its point lost in the photo, if the row has no other price. */
function lost(text) { if (text.search(AMOUNT) >= 0) return []; const m = text.match(/(?:^|\s\s)(\d{1,4}) (\d\d)(?:\s+[A-Z]{1,2}[.*]?)?$/); return m ? [{ value: +`${m[1]}.${m[2]}`, at: m.index, sign: "" }] : []; }
const SIGN = { $: "$", "£": "£", "€": "€", GBP: "£", USD: "$", EUR: "€", RM: "RM ", MYR: "RM ", PKR: "Rs ", RS: "Rs ", "RS.": "Rs ", AUD: "$", CAD: "$" };
const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
export function dateIn(text) { // the date as it's printed, and as a tidy one when it's clear which number is the month
  const t = noughts(text), full = y => (y < 100 ? 2000 + y : y);
  const good = (y, m, d) => y > 2009 && y < 2036 && m > 0 && m < 13 && d > 0 && d < 32, named = (w, d, y, text) => { const m = MONTHS.indexOf(w.toLowerCase()) + 1; return m && good(full(+y), m, +d) ? { text, y: full(+y), m, d: +d } : null; };
  for (const m of t.matchAll(/(?<!\d)(20\d\d)[-/.](\d\d?)[-/.](\d\d)/g)) if (good(+m[1], +m[2], +m[3])) return { text: m[0], y: +m[1], m: +m[2], d: +m[3] };
  for (const m of t.matchAll(/\b(\d{1,2})[-/. ]?\s?([A-Za-z]{3})[a-z]*[-/., ]*\s?(20\d\d|\d\d)\b/g)) { const d = named(m[2], m[1], m[3], m[0]); if (d) return d; }
  for (const m of t.matchAll(/\b([A-Za-z]{3})[a-z]*\.?\s?(\d{1,2}),?\s?(20\d\d|\d\d)\b/g)) { const d = named(m[1], m[2], m[3], m[0]); if (d) return d; }
  // figures only. The print may run on into a number before it or the time after it, so each reading is tried in turn
  for (const form of [/(?<![\d/.-])(\d{1,2})([-/.])(\d{1,2})\2(20\d\d|\d\d(?!\d))/g, /(\d\d)([-/.])(\d\d)\2(20\d\d|\d\d(?=\d\d:\d\d)|\d\d(?!\d))/g, /(?<!\d)(\d\d)([-/. ])(\d\d)[-/. ](20\d\d|\d\d)(?![\d.])/g, /(?<!\d)([0-3]\d)()([01]\d)(20[0-4]\d)(?!\d)/g])
    for (const m of t.matchAll(form)) { const [a, b, y] = [+m[1], +m[3], full(+m[4])], [d, mo] = a > 12 || b <= 12 ? [a, b] : [b, a]; if (good(y, mo, d)) return { text: m[0], y, m: mo, d }; }
  return null;
}

// Receipts run in order: the shop, then what was bought, then the sums, then the goodbye. Going back up costs.
const PART = { store: 0, address: 0, contact: 0, when: -1, item: 1, detail: 1, discount: 1, subtotal: 2, tax: 2, total: 2, paid: 3, change: 3, other: -1 };
function settle(chances, roles) { // the most likely set of roles for all rows together (Viterbi)
  const P = [0, 1, 2, 3], n = chances.length; let best = P.map(p => (p ? -6 : 0)), back = [];
  const pick = chances.map(c => P.map(p => { let b = -1, v = -Infinity; roles.forEach((r, k) => { if (PART[r] !== -1 && PART[r] !== p) return; const q = Math.log(c[k] + 1e-6); if (q > v) { v = q; b = k; } }); return [v, b]; }));
  for (let i = 0; i < n; i++) {
    const next = [], from = [];
    for (const p of P) { let v = -Infinity, f = 0; for (const o of P) { const step = o === p ? 0 : p > o ? -0.7 * (p - o) : -2.6 * (o - p); if (best[o] + step > v) { v = best[o] + step; f = o; } } next.push(v + pick[i][p][0]); from.push(f); }
    back.push(from); best = next;
  }
  const out = []; let p = best.indexOf(Math.max(...best)); for (let i = n - 1; i >= 0; i--) { out[i] = roles[pick[i][p][1]]; p = back[i][p]; }
  return out;
}

/** Rows that have been read -> the receipt. Half-read receipts work too: of is how many rows there will be. */
const FIRM = /\b(sdn|bhd|ltd|limited|llc|inc|plc|gmbh|enterprise|trading|market|mart|store|stores|shop|restaurant|restoran|cafe|kitchen|hardware|pharmacy|supermarket|bakery|co)\b/i, tall = r => Math.max(...r.parts.map(p => p.h));
export function understand(all, model, of = all.length) {
  const whole = all.length === of;
  const rows = all.map((r, i) => ({ parts: r.parts, at: i, text: textOf(r) })).filter(r => /[a-z0-9]/i.test(r.text));
  const seen = rows.map(r => model.read(r.text, of > 1 ? r.at / (of - 1) : 0)), roles = settle(seen.map(s => s.role), model.roles);
  rows.forEach((r, i) => { r.role = roles[i]; r.odds = seen[i]; r.money = amounts(r.text); });
  // the total: said to be one, and backed up by the sums and by what was paid
  const say = (r, role) => r.odds.role[model.roles.indexOf(role)], lastOf = r => r.money.at(-1).value, handed = rows.filter(r => r.money.length && (r.role === "paid" || /cash|tender|paid|visa|card|debit/i.test(r.text)) && !/change/i.test(r.text)).flatMap(r => r.money.map(m => Math.abs(m.value))), back = rows.filter(r => r.money.length && (r.role === "change" || /change/i.test(r.text))).map(r => Math.abs(lastOf(r)));
  const left = new Set(handed.flatMap(p => back.map(c => round(p - c)))), after = rows.findIndex(r => r.role === "change" || /\bchange\b|summary/i.test(r.text)); // what was handed over, less the change, is the total
  const most = Math.max(0, ...rows.filter(r => r.money.length && (after < 0 || rows.indexOf(r) < after) && /subtotal|item|detail/.test(r.role)).map(lastOf)), fits = v => (v < most * 0.5 ? -1.5 : 0); // a total is never far below the dearest thing
  const could = rows.flatMap((r, i) => { if (!r.money.length) return []; const v = lastOf(r); return [{ r, v, score: say(r, "total") * 2 + (/\b[tlf][o0]t[ao]l\b|\bnett?\s?(amt|amount|total)|(amount|balance) due|to (be )?pa(y|id)/i.test(r.text) && !/sub|qty|item|tax|gst|vat|excl|saving|disc/i.test(r.text) ? 0.7 : 0) + fits(v) + (left.has(v) ? 0.9 : 0) + (rows.some((q, j) => j !== i && q.role === "total" && q.money.some(m => m.value === v)) ? 0.4 : 0) + (i / rows.length) * 0.3 + (handed.includes(v) ? 0.35 : 0) + (r.role === "total" ? 0.5 : 0) - (r.role === "item" || r.role === "change" || r.role === "paid" ? 0.6 : 0) - (after >= 0 && i > after ? 1.5 : 0) - (/qty|quantity|excl/i.test(r.text) ? 0.5 : 0) }]; }).concat([...left].map(v => ({ r: rows.find(r => r.role === "paid") || rows.at(-1), v, score: 2.3 + fits(v) }))).filter(t => t.v > 0).sort((a, b) => b.score - a.score || b.v - a.v);
  const total = could[0]?.score > 0.4 ? could[0] : !whole ? null : rows.flatMap(r => r.money.map(m => ({ r, v: m.value }))).filter(t => !["paid", "change"].includes(t.r.role)).sort((a, b) => b.v - a.v)[0] || null;
  if (total) total.r.role = "total";
  // some countries round the total to what coins can pay
  const nudge = rows.filter(r => /round/i.test(r.text) && !/total/i.test(r.text)).flatMap(r => r.money).map(m => m.value).find(v => v && Math.abs(v) < 0.06);
  if (total && !nudge && rows.some(r => /round/i.test(r.text))) { const p = [...left, ...handed].find(p => p !== total.v && near(p, total.v) && near((p * 20) % 1, 0, 1e-6)); if (p) total.v = p; }
  if (total && nudge && !left.has(total.v) && !near((total.v * 20 + 1e-9) % 1, 0, 1e-6)) { const to = [total.v + nudge, total.v - nudge, ...[...left, ...handed].filter(p => near(p, total.v) && near((p * 20 + 1e-9) % 1, 0, 1e-6))].map(round).find(v => left.has(v) || rows.some(r => r !== total.r && r.money.some(m => near(m.value, v, 0.001)))); if (to) { total.exact = total.v; total.v = to; } }
  const items = gather(rows, total?.r, model);
  const duty = [...new Set(rows.filter(r => r.money.length && (r.role === "tax" || /service|gst|vat|tax/i.test(r.text)) && r !== total?.r).map(lastOf))].filter(v => v > 0), duties = [...duty, ...duty.flatMap((a, i) => duty.slice(i + 1).map(b => round(a + b)))];
  const add = list => round(list.reduce((t, i) => t + i.price, 0)), taxOn = sum => (total && !near(sum, total.v) && duties.find(v => near(v, round(total.v - sum)))) || 0, meets = sum => !!total && (near(sum, total.v) || !!taxOn(sum));
  let good = items.filter(i => i.price);
  if (whole && total && good.length && !meets(add(good))) { // one row out? The sums say which: leave out a row that wasn't bought, or take in one that was
    const sum = add(good), spare = good.length > 1 && [...good].reverse().sort((a, b) => !!b.off - !!a.off).find(i => meets(round(sum - i.price)));
    const end = rows.indexOf(total.r), missed = !spare && rows.find((r, i) => i < end && /other|detail|tax/.test(r.role) && r.money.length && /[a-z]{3}/i.test(nameOf(r)) && !/total|round|gst|vat|tax|cash|change/i.test(r.text) && !good.some(g => g.row === r || g.more === r) && meets(round(sum + lastOf(r))));
    if (spare) good = good.filter(i => i !== spare);
    if (missed) { const o = missed.odds.kind, k = o.indexOf(Math.max(...o)); missed.role = "item"; good.push({ row: missed, name: nameOf(missed), kind: model.kinds[k], sure: o[k], price: lastOf(missed) }); good.sort((a, b) => a.row.at - b.row.at); }
  }
  const sum = add(good), tax = taxOn(sum), adds = total && good.length ? (near(sum, total.v) ? "exact" : tax ? "tax" : "off") : "none";
  // the shop's name is near the top, usually in capitals, often the biggest print, and often says what sort of firm it is
  const high = rows.map(tall).sort((a, b) => a - b)[rows.length >> 1] || 1, top = rows.slice(0, 7).filter(r => (r.text.match(/[a-z]/gi) || []).length > 4), shop = top.map((r, i) => ({ r, score: say(r, "store") + (FIRM.test(r.text) ? 0.55 : 0) + (r.text === r.text.toLowerCase() ? -0.6 : 0) + 0.35 * Math.min(1.5, tall(r) / high - 1) - i * 0.12 - say(r, "address") * 0.6 - say(r, "contact") * 0.6 })).sort((a, b) => b.score - a.score)[0]?.r, when = rows.map(r => ({ r, d: dateIn(r.text) })).filter(x => x.d).sort((a, b) => sayDay(b.r) - sayDay(a.r))[0];
  // a name that runs over two lines ends in the sort of firm it is
  const over = shop && /^\W*(co\W*)?(\(?m\)?\W*)?(sdn\W*bhd|ltd|limited|llc|inc|plc|enterprise|trading)\W*$/i.test(shop.text.replace(/\(.{5,}\)?$/, "")) ? rows[rows.indexOf(shop) - 1] : null, called = [over && !/\d{3}/.test(over.text) ? over.text : "", shop?.text || ""].join(" ");
  if (shop && shop.role !== "total") shop.role = "store";
  return { rows, items: good, store: called.replace(/\s*\(?\d{4,}.{0,5}$/, "").trim(), date: when?.d || null, total: total?.v ?? null, totalRow: total?.r, sum, tax, adds, sign: SIGN[rows.flatMap(r => r.money).find(m => m.sign)?.sign.toUpperCase()] ?? "" };
}
const sayDay = r => (/\bdate\b/i.test(r.text) ? 1.5 : 0) + (r.role === "when");
const round = v => Math.round(v * 100) / 100, near = (a, b, by = 0.045) => Math.abs(a - b) < by;

const HEAD = /\b(qty|quantity|price|amount|amt|description|desc|item|disc|u\/p|s\/price|rsp)\b/gi;
const tidy = t => t.replace(/(\d)[oO](?=(ml|cl|l|g|kg|mg|s|pk)?\b)/gi, "$10"); // "75OML" is 750ML
const nameOf = r => r.text.slice(0, r.money[0]?.at ?? undefined).replace(/^[-~*#.\s]+/, "").replace(/^\(?[A-Z]{0,2}\d{3,}\)?\s+(?=\D)/, "").replace(/^\d{1,2}\s*[xX]?\s+(?=[A-Za-z]{2})/, "").replace(/\s{2,}\d+(\.0)?\s*$/, "").replace(/[\s.:*(-]+$/, "").trim();
/** The things that were bought. A price can be beside the name, on the row below it, or, on many tills, on the row above. */
function gather(rows, total, model) {
  const cost = r => { const m = r.money.filter(q => !q.each).map(q => q.value), many = r.text.match(/^\W*(\d{1,3})\s*x\s*(?:rm|[$£€])?\s*(\d+\.\d\d)\W*$/i), over = rows[rows.indexOf(r) - 1]; if (many && over?.money.some(q => near(q.value, many[1] * many[2]))) return 0; /* "25 x 2.50" under a line that already has the sum */ return m.length ? m.at(-1) || Math.max(...m) : 0; }, named = r => { const n = nameOf(r); return /[a-z]{2}/i.test(n) && !/^\W*(rm|cash|qty|total|amount|item)\W*(\(?rm\)?)?$/i.test(n); };
  const head = rows.findIndex((r, i) => i < rows.length * 0.7 && (r.text.match(HEAD) || []).length > 1 && !/\d/.test(r.text)), first = rows.findIndex((r, i) => i > head && (r.role === "item" || r.role === "detail") && cost(r));
  let end = rows.findIndex((r, i) => i > first && r.money.length && (r.role === "subtotal" || r.role === "total" || /sub\W?t[ou0]t/i.test(r.text))); if (end < 0) end = rows.length;
  const lessOff = r => r.role === "discount" && (r.money.at(-1)?.value < 0 || /disc|sav|coupon|off|vouch|promo|multi|deal|loyal|member|card|less/i.test(r.text));
  for (const r of rows) if (r.role === "discount" && !lessOff(r)) r.role = "item"; // something bought that only sounds like an offer
  const goods = rows.map((r, i) => ({ r, i })).filter(({ r, i }) => i > head && i < end), prices = goods.filter(({ r }) => cost(r) > 0 && (r.role === "detail" || (r.role === "item" && !named(r)))), names = goods.filter(({ r }) => r.role === "item" && !cost(r) && named(r));
  const pair = way => { const used = new Set(), out = new Map(); for (const p of prices) { const n = names.filter(q => !used.has(q) && (q.i - p.i) * way > 0 && (q.i - p.i) * way < 4 && !prices.some(o => o !== p && (o.i - p.i) * way > 0 && (o.i - q.i) * way < 0)).sort((x, y) => Math.abs(x.i - p.i) - Math.abs(y.i - p.i))[0]; if (n) { used.add(n); out.set(p, n); } } return out; };
  const above = pair(-1), below = pair(1), pairs = below.size > above.size ? below : above, items = [];
  const add = (r, price, more) => { const o = r.odds.kind, k = o.indexOf(Math.max(...o)); items.push({ row: r, name: tidy(nameOf(r) || r.text.trim()), kind: model.kinds[k], sure: o[k], price, ...(more ? { more } : {}) }); };
  for (const { r, i } of goods) {
    const p = prices.find(q => q.r === r);
    if (p) { const n = pairs.get(p), near = n?.r || rows.slice(Math.max(0, i - 2), i).reverse().find(q => q.role === "other" && !q.money.length && /[a-z]{4}/i.test(q.text) && !(q.text.match(HEAD) || []).length) || r; add(near, cost(r), near === r ? null : r); }
    else if (r.role === "item" && cost(r) > 0) add(r, cost(r));
  }
  rows.forEach((r, i) => { if (r.role === "discount" && cost(r) && i > head && (!total || i < rows.indexOf(total))) items.push({ row: r, name: r.text.slice(0, r.money[0].at).trim() || "Discount", off: true, price: -Math.abs(cost(r)) }); });
  return items;
}
