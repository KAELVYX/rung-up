// node look.mjs <folder of receipt photos> <folder for the results> [part] [of] [first]
// Reads every photo exactly as the page does and keeps what it read, so score.mjs can be run again and again.
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { execFileSync } from "node:child_process";
const [, , photos, out, part = 0, of = 1, first = 1e9] = process.argv, S = new URL(existsSync(new URL("../ocr.js", import.meta.url)) ? "../" : "../site/", import.meta.url).pathname;
const ort = await import(S + "eyes/ort.wasm.min.mjs"), { Ocr } = await import(S + "ocr.js"), { rowsOf } = await import(S + "receipt.js");
const pieces = JSON.parse(readFileSync(S + "eyes/pieces.json")), get = n => gunzipSync(Buffer.concat(Array.from({ length: pieces[n].pieces }, (_, i) => readFileSync(`${S}eyes/${n}-${i}.bin`))));
ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = get("run");
const eyes = await Ocr.load(ort, { find: get("find"), read: get("read"), letters: JSON.parse(readFileSync(S + "eyes/letters.json")) });
mkdirSync(out, { recursive: true });
for (const f of readdirSync(photos).filter(f => /\.jpe?g$/.test(f)).sort().filter((_, i) => i % of == part && i < first)) {
  const id = f.split(".")[0], to = `${out}/${id}.json`; if (existsSync(to)) continue;
  const [w, h] = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", `${photos}/${f}`]).toString().trim().split(",").map(Number), k = Math.min(1, 2000 / Math.max(w, h)), width = Math.round(w * k), height = Math.round(h * k);
  const data = new Uint8Array(execFileSync("ffmpeg", ["-v", "error", "-i", `${photos}/${f}`, "-vf", `scale=${width}:${height}:flags=area`, "-f", "rawvideo", "-pix_fmt", "rgba", "-"], { maxBuffer: 1 << 28 })), pic = { data, width, height };
  const t = performance.now(), rows = rowsOf(await eyes.find(pic)); for (const r of rows) for (const p of r.parts) { Object.assign(p, await eyes.read(pic, p)); delete p.at; }
  writeFileSync(to, JSON.stringify({ width, height, ms: Math.round(performance.now() - t), rows }));
}
