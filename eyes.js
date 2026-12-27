// The second thread: fetches the two networks, finds the print in a photo and reads it row by row,
// so the belt keeps moving while it works.
import * as ort from "./eyes/ort.wasm.min.mjs";
import { Ocr } from "./ocr.js";
import { rowsOf } from "./receipt.js";

const at = f => new URL("./eyes/" + f, import.meta.url).href;
let eyes, job = 0;

async function wake() {
  const pieces = await (await fetch(at("pieces.json"))).json(), total = Object.values(pieces).reduce((t, p) => t + p.bytes, 0); let got = 0;
  const get = async name => { // the pieces, back in one, unzipped
    const parts = await Promise.all(Array.from({ length: pieces[name].pieces }, async (_, i) => {
      const r = await fetch(at(`${name}-${i}.bin`)); if (!r.ok) throw new Error("Part of the reader didn't arrive");
      const out = [], from = r.body.getReader(); for (;;) { const { done, value } = await from.read(); if (done) break; out.push(value); got += value.length; postMessage({ loaded: got / total }); }
      return new Blob(out);
    }));
    return new Uint8Array(await new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
  };
  const [run, find, read, letters] = await Promise.all([get("run"), get("find"), get("read"), fetch(at("letters.json")).then(r => r.json())]);
  ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = run; ort.env.wasm.wasmPaths = { mjs: at("ort-wasm-simd-threaded.mjs") };
  const o = await Ocr.load(ort, { find, read, letters }); postMessage({ awake: true }); return o;
}

onmessage = async ({ data }) => {
  const mine = data.stop || data.pic ? ++job : job;
  try {
    const o = await (eyes ??= wake()); if (!data.pic) return;
    let { pic } = data, boxes = await o.find(pic); if (mine !== job) return;
    const long = boxes.filter(b => Math.max(b.w, b.h) > Math.min(b.w, b.h) * 2.5);
    if (long.length > 4 && long.filter(b => b.h > b.w).length > long.length * 0.6) { // the photo is on its side: try both ways up
      const tries = []; for (const way of [1, 3]) { const p = turned(pic, way), b = await o.find(p), some = [...b].sort((x, y) => y.w - x.w).slice(0, 5); let sure = 0; for (const q of some) sure += (await o.read(p, q)).sure; tries.push({ way, p, b, sure }); }
      const best = tries.sort((a, b) => b.sure - a.sure)[0]; if (mine !== job) return; pic = best.p; boxes = best.b; postMessage({ job: data.job, turn: best.way });
    }
    const rows = rowsOf(boxes); postMessage({ job: data.job, rows });
    for (const [i, row] of rows.entries()) {
      for (const p of row.parts) { Object.assign(p, await o.read(pic, p)); await new Promise(r => setTimeout(r)); if (mine !== job) return; }
      postMessage({ job: data.job, i, parts: row.parts });
    }
    postMessage({ job: data.job, done: true });
  } catch (e) { eyes = null; postMessage({ job: data.job, failed: e.message }); }
};

/** The picture turned by a quarter, once or three times. */
function turned({ data, width, height }, way) {
  const from = new Uint32Array(data.buffer, data.byteOffset, width * height), to = new Uint32Array(width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) to[way === 1 ? x * height + (height - 1 - y) : (width - 1 - x) * height + y] = from[y * width + x];
  return { data: new Uint8ClampedArray(to.buffer), width: height, height: width };
}
