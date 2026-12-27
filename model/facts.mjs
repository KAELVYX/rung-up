// node facts.mjs <photos> <results from look.mjs> <answers> <"id:row:what to say" for each misread to show>
// Writes the record on the page, and cuts the strips of the misreads out of their photos. Needs ffmpeg.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { score } from "./score.mjs";
const [, , photos, seen, keys, ...slips] = process.argv, site = new URL(existsSync(new URL("../ocr.js", import.meta.url)) ? "../" : "../site/", import.meta.url).pathname;
const n = score(seen, keys, i => i >= 200), pc = (a, b) => `${a} of ${b}`; mkdirSync(site + "img/slips", { recursive: true });
const wrong = slips.map((s, i) => { // "id:row:what to say about it"
  const [id, row, ...say] = s.split(":"), { rows, width, height } = JSON.parse(readFileSync(`${seen}/${id}.json`)), P = rows[+row].parts, x0 = Math.max(0, Math.min(...P.map(p => p.cx - p.w / 2)) - 6), x1 = Math.min(width, Math.max(...P.map(p => p.cx + p.w / 2)) + 6), y0 = Math.max(0, Math.min(...P.map(p => p.cy - p.h / 2)) - 3), y1 = Math.min(height, Math.max(...P.map(p => p.cy + p.h / 2)) + 3), w = Math.round(x1 - x0), h = Math.round(y1 - y0), img = `img/slips/${i + 1}.webp`;
  execFileSync("ffmpeg", ["-y", "-v", "error", "-i", `${photos}/${id}.jpg`, "-vf", `scale=${width}:${height}:flags=area,crop=${w}:${h}:${Math.round(x0)}:${Math.round(y0)},scale=iw*2:-1:flags=lanczos`, "-quality", "82", site + img]);
  return { img, w: w * 2, h: h * 2, alt: "A strip of a real receipt", text: say.join(":") };
});
writeFileSync(site + "facts.json", JSON.stringify({ lines: [["Receipts", String(n.all)], ["Total right", pc(n.total, n.all - n.noTotal)], ["Date right", pc(n.date, n.all - n.noDate)], ["Shop right", pc(n.store, n.all)], ["Proved by its own sum", pc(n.adds, n.all)]], note: "Photos and scans from shops in Malaysia, checked against answers that people typed in. None of them was used to train this project's own network or to fix its code.", wrong }));
console.log("written");
