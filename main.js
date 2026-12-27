// The show: opens the shop, sends the photo to be read, and rings things up as the lines come back.
import { Shop } from "./shop.js";
import { COLS, line } from "./till.js";
import { Rows } from "./rows.js";
import { GROUPS, groupOf, understand } from "./receipt.js";

const $ = id => document.getElementById(id), body = document.body, calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const picture = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => i.decode().then(() => ok(i), () => ok(i)); i.onerror = () => no(new Error("Part of the page didn't load")); i.src = src; });
export const PLAIN = { bread: "bread", milk: "milk", eggs: "eggs", cheese: "cheese", yogurt: "yogurt", meat: "meat", fish: "fish", fruit: "fruit", veg: "vegetables", frozen: "frozen food", grain: "pasta, rice or flour", cereal: "cereal", tin: "tinned food", jar: "a sauce or a spread", crisps: "crisps or nuts", sweet: "something sweet", coffee: "coffee or tea", soda: "a fizzy drink", water: "water", juice: "juice", beer: "beer", wine: "wine or spirits", cleaner: "cleaning stuff", paper: "tissue or paper", toiletry: "toiletries", medicine: "medicine", pet: "something for a pet", bag: "a bag", stationery: "stationery", hardware: "hardware", meal: "a meal", fuel: "fuel", clothes: "clothes", other: "something else" };
const SHOWN = ["bread", "wine", "fruit", "soda", "cheese", "cereal", "fish", "crisps", "milk", "jar", "veg", "coffee", "eggs", "cleaner"], PRICE = { bread: 3.25, wine: 8.5, fruit: 2.4, soda: 0.85, cheese: 4.6, cereal: 2.95, fish: 6.2, crisps: 1.75, milk: 2.35, jar: 2.75, veg: 0.95, coffee: 3.1, eggs: 3.8, cleaner: 1.9 };

let shop, art, model, eyes, sample, job = null, jobs = 0;

// ---- opening ----
async function open() {
  const goods = await (await fetch("goods/goods.json")).json();
  art = { goods, things: new Map(), turns: new Map() };
  const [display, edge, back, front, paper] = await Promise.all(["display", "edge", "bin_back", "bin_front", "receipt"].map(n => picture(`img/${n}.webp`)));
  Object.assign(art, { display, edge, back, front }); sample = paper;
  await document.fonts.load("800 20px Unbounded"); shop = new Shop($("shop"), art, { calm });
  shop.ondown = it => beep(it.off ? 520 : 1180); shop.onland = land; shop.onsettle = settle;
  const clear = () => { shop.clear = $("sample").getBoundingClientRect().bottom + scrollY; }; clear(); document.fonts.ready.then(clear); // the receipt hangs below the buttons on a phone
  body.classList.add("open"); hero(); addEventListener("resize", () => { clear(); shop.fit(); if (body.dataset.scene === "hero") shelf(); }); requestAnimationFrame(tick);
  for (const k of SHOWN) need(k);
}
const need = kind => { if (art.things.has(kind)) return; art.things.set(kind, null); picture(`goods/${kind}.webp`).then(i => art.things.set(kind, i)); picture(`goods/${kind}_turn.webp`).then(i => art.turns.set(kind, i), () => 0); };

let last = 0, parade = 0;
function tick(now) {
  const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
  if (body.dataset.scene === "hero") stock(); else if (job) feed(dt);
  shop.step(dt); shop.draw(dt); requestAnimationFrame(tick);
}
/** The opening: shopping that never runs out. */
function stock() { const first = shop.items.reduce((a, b) => (a && a.x < b.x ? a : b), null); if (!first || first.x + first.g.solid[0] * shop.U > -shop.U * 0.4) { const kind = SHOWN[parade++ % SHOWN.length], s = shop.size(kind).solid; shop.ride({ kind, price: PRICE[kind], sign: "£" }, (first ? first.x + first.g.solid[0] * shop.U : 0) - (s[2] + 0.62) * shop.U); } }
function shelf() { shop.items = []; let x = shop.W * 0.985; while (x > -shop.U * 3) { const kind = SHOWN[parade++ % SHOWN.length], s = shop.size(kind).solid; x -= s[2] * shop.U; shop.ride({ kind, price: PRICE[kind], sign: "£" }, x); x += (s[0] - 0.62) * shop.U; } }
function hero() {
  job = null; Object.assign(shop, { scene: "hero", settled: false, baskets: [], rows: [], span: null, queue: null }); shop.pan.to = 0; shop.tillUp.to = 1; shop.beamOn.set(0); shop.hang(sample); shelf(); shop.speed.to = calm ? 0 : 46; if (calm) shop.speed.set(0);
  body.dataset.scene = "hero"; $("next").classList.remove("on"); $("labels").replaceChildren(); $("slip").classList.remove("on"); parade = 3;
}

// ---- reading ----
function wake() {
  if (eyes) return; eyes = new Worker("eyes.js", { type: "module" });
  eyes.onmessage = ({ data }) => { if (data.awake) wake.ready = true; if (data.loaded !== undefined) wake.loaded = data.loaded; if (data.failed && !job) { eyes = null; } if (job && data.job === job.id) heard(data); };
  eyes.onerror = () => { eyes = null; if (job) trouble("The reader didn't start in this browser. Try a newer one."); }; eyes.postMessage({});
}
async function ring(pic, own) {
  if (!shop) return; const c = document.createElement("canvas"), k = Math.min(1, 2000 / Math.max(pic.width, pic.height)); c.width = Math.round(pic.width * k); c.height = Math.round(pic.height * k);
  const g = c.getContext("2d", { willReadFrequently: true }); if (!own) { g.fillStyle = "#6bcbb0"; g.fillRect(0, 0, c.width, c.height); } g.imageSmoothingQuality = "high"; g.drawImage(pic, 0, 0, c.width, c.height);
  job = { id: ++jobs, photo: c, k, own, rows: [], n: 0, sent: new Map(), queue: [], at: -1, looked: -1, clock: 0, sum: 0 };
  Object.assign(shop, { scene: "read", settled: false, baskets: [], queue: null, pan: Object.assign(shop.pan, { to: 0 }) }); trouble("");
  $("next").classList.remove("on"); $("labels").replaceChildren(); $("slip").classList.remove("on");
  if (own) { shop.paper.x.set(shop.W * 0.27); shop.paper.y.set(-shop.H); shop.hang(c, true); shop.paper.x.set(shop.paper.x.to); shop.paper.y.set(-shop.H * 0.6); shop.paper.y.to = shop.H * 0.45; } else { shop.hang(pic); shop.rows = []; const p = shop.paper, now = [p.x.v, p.y.v, p.k.v, p.a.v]; shop.scene = "hero"; shop.pose(true); shop.scene = "read"; void now; }
  shop.pose(); shop.speed.to = 900; shop.tillUp.to = 0; $("skip").textContent = "Skip to the end"; shop.till.say(line("Good " + (new Date().getHours() < 12 ? "morning" : new Date().getHours() < 18 ? "afternoon" : "evening")), line("")); body.dataset.scene = "read"; scrollTo({ top: 0, behavior: "smooth" });
  model ??= Rows.load(); wake(); const px = g.getImageData(0, 0, c.width, c.height); eyes.postMessage({ job: job.id, pic: { data: px.data, width: c.width, height: c.height } }, [px.data.buffer]);
  try { job.model = await model; } catch { model = null; trouble("The reader didn't load. Check your connection and try again."); }
}
function heard(d) {
  if (d.failed) return trouble("The reader didn't load. Check your connection and try again.");
  if (d.turn) { const a = job.photo, c = document.createElement("canvas"), g = c.getContext("2d"); c.width = a.height; c.height = a.width; g.translate(c.width / 2, c.height / 2); g.rotate((d.turn * Math.PI) / 2); g.drawImage(a, -a.width / 2, -a.height / 2); job.photo = c; shop.paper.a.v -= (d.turn === 1 ? 1 : -1) * Math.PI / 2; Object.assign(shop.paper, { pic: c, w: c.width, h: c.height }); shop.pose(); }
  if (d.rows) {
    if (!d.rows.length) return trouble("I can't find any print in that photo. Try one that's flat and well lit.");
    job.n = d.rows.length; job.boxes = d.rows; const f = 1 / (job.own ? 1 : job.k), grown = d.rows.map(r => ({ v: r.v * f, parts: r.parts.map(p => ({ ...p, cx: p.cx * f, cy: p.cy * f, w: p.w * f, h: p.h * f })) })); shop.found(grown);
  }
  if (d.parts) job.rows[d.i] = { parts: d.parts };
  if (d.done) job.read = true;
}
/** Every frame while reading: move the beam, name the rows, send things to the belt when there's room. */
function feed(dt) {
  if (!job.n) { const p = wake.ready ? null : Math.round((wake.loaded || 0) * 100); job.clock += dt; if (job.clock > 1.1) shop.till.say(line(p === null ? "Finding the print" : "Opening the till", p === null ? "" : p + "%"), p === null ? "" : "=".repeat(Math.round((p / 100) * COLS))); return; }
  if (!job.model || job.over) return;
  const have = job.rows.length; job.clock -= dt;
  if (job.looked < have - 1 && job.clock <= 0) { // one row at a time, however fast the reading goes
    job.looked++; job.clock = job.fast ? -1 : Math.max(0.045, Math.min(0.13, 3.4 / job.n)); shop.look(job.looked);
    const all = job.looked === job.n - 1 && job.read, r = (job.result = understand(job.rows.slice(0, job.looked + 1), job.model, job.n));
    for (const q of r.rows) shop.mark(q.at, q.role); if (r.totalRow && all) shop.mark(r.totalRow.at, "total");
    // the newest row may still get its price from the line below, so it waits until the next look
    for (const it of r.items) if (!job.sent.has(it.row.at) && (all || it.row.at < job.looked)) send(it, r);
    if (all) { const keep = new Set(r.items.map(i => i.row.at)); for (const [at, s] of job.sent) if (!keep.has(at)) { job.queue = job.queue.filter(q => q !== s); const on = shop.items.find(q => q.id === s.id); if (on) { shop.drop(on); job.sum -= on.price; } job.sent.delete(at); } job.whole = true; if (!r.items.length) return trouble("I can read the print, but I can't find any prices in it. Try another photo."); }
  }
  if (job.fast && job.whole && !job.checked) { // asked to skip: the rest goes straight to the end of the belt
    for (const it of shop.items) if (it.mode === "fly") Object.assign(it, { mode: "belt", x: shop.end + shop.U * 4, k: 1 }); for (const s of job.queue.splice(0)) { shop.ride(s, shop.end + shop.U * 4).keep = true; job.sum += s.price; } }
  shop.speed.to = job.queue.length || shop.items.some(i => i.mode === "fly") ? (job.fast ? 1600 : shop.U * (3.4 + Math.min(4, job.queue.length * 0.35))) : job.whole ? 40 : shop.U * 0.9;
  if (job.queue.length && shop.room(job.queue[0].kind)) { const s = job.queue.shift(); shop.launch(s, s.row.at).keep = true; job.sum += s.price; shop.till.say(line(s.name, money(s.price)), line("Total", money(job.sum))); }
  if (job.whole && !job.queue.length && !job.checked && !shop.items.some(i => i.mode === "fly")) { job.checked = true; const r = job.result; for (const i of shop.items) if (i.keep) i.sign = r.sign; shop.till.say(line("Total", (r.sign || "") + money(r.total ?? r.sum)), line({ exact: "The lines add up", tax: "Adds up with the tax", off: "Off by " + money(Math.abs((r.total ?? 0) - r.sum)), none: `${r.items.length} things` }[r.adds])); setTimeout(() => job?.checked && !job.over && baskets(), job.fast ? 200 : 1500); }
}
function send(it, r) { const s = { ...it, id: `${job.id}-${it.row.at}`, sign: r.sign || "", kind: it.off ? "other" : it.kind }; job.sent.set(it.row.at, s); need(s.kind); if (!it.off) job.queue.push(s); else job.sum += it.price; }
const money = v => (v < 0 ? "-" : "") + Math.abs(v).toFixed(2);

// ---- sorting ----
function baskets() {
  const r = job.result; job.over = true; const groups = Object.keys(GROUPS).map(name => ({ name, items: shop.items.filter(i => i.keep && !i.off && groupOf(i.kind) === name && i.price > 0).sort((a, b) => b.price - a.price) })).filter(g => g.items.length); for (const g of groups) g.sign = r.sign, g.sum = g.items.reduce((t, i) => t + i.price, 0); groups.sort((a, b) => b.sum - a.sum);
  const total = r.total ?? r.sum, sign = r.sign, all = groups.reduce((t, g) => t + g.sum, 0), top = groups[0], best = groups.flatMap(g => g.items).sort((a, b) => b.price - a.price)[0], part = Math.round((100 * top.sum) / all);
  $("sumTotal").textContent = sign + money(total); $("sumTotal").style.setProperty("--fit", Math.min(1, 6.4 / $("sumTotal").textContent.length)); $("sumWhere").textContent = [nice(r.store), when(r.date)].filter(Boolean).join(", ");
  $("sumGist").textContent = `${groups.length > 1 ? `${top.name} took the most, ${part}% of it.` : `All of it went on ${top.name.toLowerCase()}.`} The dearest thing was ${nice(best.name)} at ${sign}${money(best.price)}.`;
  job.groups = groups; $("labels").replaceChildren(...groups.map(g => { const li = document.createElement("li"); li.textContent = `${g.name}, ${sign}${money(g.sum)}`; return li; }));
  body.dataset.scene = "sort"; shop.sort(groups); if (calm) settle();
}
function land() { beep(360 + Math.random() * 90, 0.05, 0.12); }
function settle() { $("next").classList.add("on"); }
/** "GRND COFFEE 250G" is easier to read as "Grnd coffee 250g". */
function nice(t) { t = t.replace(/\s+/g, " ").trim(); return /[a-z]/.test(t) ? t : t.toLowerCase().replace(/(^|[\s/(.])([a-z])/g, (m, a, b) => a + b.toUpperCase()); }
function when(d) { return d ? new Date(Date.UTC(d.y, d.m - 1, d.d)).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : ""; }

/** A strip of the photo: exactly where a line was read. */
function cut(it, canvas) {
  const parts = [...it.row.parts, ...(it.more ? it.more.parts : [])], a = parts[0].a, c = Math.cos(a), s = Math.sin(a), us = parts.flatMap(p => { const u = p.cx * c + p.cy * s; return [u - p.w / 2, u + p.w / 2]; }), vs = parts.flatMap(p => { const v = p.cy * c - p.cx * s; return [v - p.h / 2, v + p.h / 2]; });
  const u0 = Math.min(...us), u1 = Math.max(...us), v0 = Math.min(...vs), v1 = Math.max(...vs), k = Math.min(2, 620 / (u1 - u0)); canvas.width = Math.round((u1 - u0) * k); canvas.height = Math.round((v1 - v0) * k); const g = canvas.getContext("2d"); g.scale(k, k); g.translate(-u0, -v0); g.rotate(-a); g.drawImage(job.photo, 0, 0);
}
function point(e) {
  if (body.dataset.scene !== "sort" || !shop.settled) return hide(); const box = $("shop").getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top, it = shop.under(x, y); if (!it) return hide();
  const slip = $("slip"); if (shop.hot !== it) { shop.hot = it; shop.rested = 0; cut(it, $("slipPic")); $("slipText").textContent = `Read as ${PLAIN[it.kind]}, ${it.sign}${money(it.price)}`; }
  slip.classList.add("on"); const w = slip.offsetWidth, h = slip.offsetHeight; slip.style.transform = `translate(${Math.max(10, Math.min(shop.W - w - 10, x - w / 2))}px, ${y - h - 24 > 8 ? y - h - 24 : y + 28}px)`;
}
function hide() { if (shop) shop.hot = null; $("slip").classList.remove("on"); }

function roll() {
  const r = job.result; $("rollShop").textContent = nice(r.store) || "Your receipt"; $("rollDate").textContent = when(r.date);
  $("rollLines").replaceChildren(...r.items.map(it => { const li = document.createElement("li"), b = document.createElement("b"), s = document.createElement("span"), m = document.createElement("em"), c = document.createElement("canvas"); if (it.off) li.append(document.createElement("i")); else { const i = new Image(); i.src = `goods/${it.kind}.webp`; i.alt = ""; li.append(i); } b.textContent = it.name; s.textContent = it.off ? "Taken off" : `${groupOf(it.kind)}, read as ${PLAIN[it.kind]}`; m.textContent = money(it.price); cut(it, c); li.append(b, m, s, c); return li; }));
  $("rollTotal").textContent = r.sign + money(r.total ?? r.sum); $("rollAdds").textContent = { exact: "The lines add up to the total, so the prices were read right.", tax: "The lines and the tax add up to the total, so the prices were read right.", off: `The lines add up to ${r.sign}${money(r.sum)}, which isn't the total. Check the strips above for one that was misread.`, none: "No total was found on this one." }[r.adds];
  $("copy").textContent = "Copy for a spreadsheet"; $("roll").showModal();
}
async function copy() {
  const r = job.result, d = r.date ? `${r.date.y}-${String(r.date.m).padStart(2, "0")}-${String(r.date.d).padStart(2, "0")}` : "", tidy = s => s.replace(/^[=+\-@\t]+/, "").replace(/\s+/g, " ");
  const text = [["Date", "Shop", "Item", "Group", "Price"], ...r.items.map(i => [d, tidy(r.store), tidy(i.name), i.off ? "Discount" : groupOf(i.kind), money(i.price)])].map(l => l.join("\t")).join("\n");
  try { await navigator.clipboard.writeText(text); } catch { const t = document.createElement("textarea"); t.value = text; $("roll").append(t); t.select(); document.execCommand("copy"); t.remove(); }
  $("copy").textContent = "Copied, now paste it"; setTimeout(() => ($("copy").textContent = "Copy for a spreadsheet"), 2400);
}

// ---- small things ----
let sound = null;
function beep(f, len = 0.07, loud = 0.05) { if (!sound) return; const t = sound.currentTime, o = sound.createOscillator(), g = sound.createGain(); o.type = f > 900 ? "square" : "triangle"; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + 0.004); g.gain.setValueAtTime(loud, t + len); g.gain.linearRampToValueAtTime(0, t + len + 0.02); o.connect(g).connect(sound.destination); o.start(t); o.stop(t + len + 0.03); }
function trouble(text) { const t = $("trouble"); clearTimeout(trouble.t); if (text) t.textContent = text; t.classList.toggle("on", !!text); if (text) { job = null; hero(); trouble.t = setTimeout(() => t.classList.remove("on"), 6500); } }
async function own(file) { if (!file) return; try { ring(await createImageBitmap(file, { imageOrientation: "from-image" }), true); } catch { trouble("That file didn't open as a photo. Try a JPG or a PNG."); } }

$("beeps").onclick = () => { sound = sound ? (sound.close(), null) : new AudioContext(); $("beeps").setAttribute("aria-pressed", !!sound); $("beeps").lastElementChild.textContent = sound ? "Beeps on" : "Beeps off"; beep(1180); };
$("sample").onclick = () => ring(sample, false); $("open").onclick = $("again").onclick = () => $("file").click(); $("file").onchange = e => { own(e.target.files[0]); e.target.value = ""; };
$("sample").onpointerenter = $("open").onpointerenter = () => wake(); $("home").onclick = e => { e.preventDefault(); scrollTo({ top: 0, behavior: "smooth" }); if (shop) hero(); };
$("skip").onclick = () => { if (job) { job.fast = true; $("skip").firstChild.textContent = "Skipping"; } }; $("lines").onclick = roll; $("shut").onclick = () => $("roll").close(); $("copy").onclick = copy; $("roll").onclick = e => { if (e.target === $("roll")) $("roll").close(); };
$("stage").onpointermove = point; $("stage").onpointerdown = point; $("stage").onpointerleave = hide;
let over = 0; addEventListener("dragenter", e => { e.preventDefault(); over++; body.classList.add("dragging"); }); addEventListener("dragleave", () => { if (--over <= 0) { over = 0; body.classList.remove("dragging"); } }); addEventListener("dragover", e => e.preventDefault());
addEventListener("drop", e => { e.preventDefault(); over = 0; body.classList.remove("dragging"); own(e.dataTransfer.files[0]); }); addEventListener("paste", e => own([...(e.clipboardData?.files || [])].find(f => f.type.startsWith("image/"))));

// ---- the record ----
new IntersectionObserver((e, me) => { if (e.some(x => x.isIntersecting)) { $("printer").classList.add("on"); me.disconnect(); } }, { threshold: 0.25 }).observe($("printer"));
fetch("facts.json").then(r => r.json()).then(f => {
  $("proofLines").replaceChildren(...f.lines.map(([a, b]) => { const li = document.createElement("li"), s = document.createElement("span"), n = document.createElement("b"); s.textContent = a; n.textContent = b; li.append(s, n); return li; })); $("proofNote").textContent = f.note;
  $("wrong").replaceChildren(...f.wrong.map(w => { const li = document.createElement("li"), i = new Image(), p = document.createElement("p"); i.src = w.img; i.alt = w.alt; i.loading = "lazy"; i.width = w.w; i.height = w.h; p.textContent = w.text; li.append(i, p); return li; }));
}).catch(() => {});
open().catch(e => { console.error(e); }); if (matchMedia("(pointer: fine)").matches && !navigator.connection?.saveData) setTimeout(wake, 2500);
window.rungup = { get shop() { return shop; }, get job() { return job; }, ring, hero, heard };
