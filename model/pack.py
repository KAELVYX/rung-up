"""Makes the two PP-OCR networks small enough for a web page and cuts everything heavy into pieces.

python pack.py <folder with the finder, the reader and ort-wasm-simd-threaded.wasm>

1. The reader knows 18,708 letters, nearly all of them Chinese. Its last layer has a row of weights for each one, so the
   rows for letters this page never uses are cut out. That alone removes about half of the network.
2. The remaining numbers are stored with 16 bits instead of 32.
3. The result is cut into pieces, so the page can show real progress and no file is too big to upload to GitHub by hand.
"""
import gzip, json, sys
from pathlib import Path
import numpy as np, onnx
from onnx import helper, numpy_helper, TensorProto

SRC, OUT, PIECE = Path(sys.argv[1]), Path(__file__).parent.parent / ("site/eyes" if (Path(__file__).parent.parent / "site").exists() else "eyes"), 3_300_000
LATIN = [chr(c) for c in range(33, 127)] + ["£", "€"]


def trim(m):
    """Keep only the outputs for blank, the Latin letters and space. -> the letters, in their new order"""
    letters = next(p.value for p in m.metadata_props if p.key == "character").split("\n")
    names = {t.name: t for t in m.graph.initializer}
    total = max(t.dims[-1] for t in m.graph.initializer if len(t.dims) == 1 and t.dims[0] > 5000)
    keep = [0] + [letters.index(c) + 1 for c in LATIN] + [total - 1]  # 0 is "no letter here", the last is a space
    for n in m.graph.node:
        for i in n.input:
            t = names.get(i)
            if t is not None and total in t.dims:
                a = numpy_helper.to_array(t); a = np.take(a, keep, axis=list(a.shape).index(total)); t.CopyFrom(numpy_helper.from_array(a, i))
    for t in m.graph.initializer:  # shapes that spell the old size out
        a = numpy_helper.to_array(t)
        if a.dtype == np.int64 and total in a.reshape(-1).tolist():
            t.CopyFrom(numpy_helper.from_array(np.where(a == total, len(keep), a), t.name))
    m.graph.output[0].type.tensor_type.ClearField("shape"); del m.graph.value_info[:]; del m.metadata_props[:]
    return LATIN


def halve(m):
    """Numbers in 16 bits, turned back into 32 when the page loads them."""
    g, casts, moved = m.graph, [], []
    for n in list(g.node):
        if n.op_type == "Constant" and n.attribute[0].name == "value" and numpy_helper.to_array(n.attribute[0].t).dtype == np.float32:
            g.initializer.append(numpy_helper.from_array(numpy_helper.to_array(n.attribute[0].t), n.output[0])); moved.append(n)
    for n in moved:
        g.node.remove(n)
    for t in list(g.initializer):
        a = numpy_helper.to_array(t)
        if a.dtype == np.float32 and a.size > 64:
            g.initializer.remove(t); g.initializer.append(numpy_helper.from_array(a.astype(np.float16), t.name + "_half"))
            casts.append(helper.make_node("Cast", [t.name + "_half"], [t.name], to=TensorProto.FLOAT))
    rest = list(g.node); del g.node[:]; g.node.extend(casts + rest)
    return m.SerializeToString()


if __name__ == "__main__":
    parts = {}
    for f in OUT.glob("*-[0-9].bin"):
        f.unlink()
    find, read = onnx.load(next(SRC.glob("*det*.onnx"))), onnx.load(next(SRC.glob("*rec*.onnx")))
    json.dump(trim(read), open(OUT / "letters.json", "w"))
    for name, raw in (("find", halve(find)), ("read", halve(read)), ("run", (SRC / "ort-wasm-simd-threaded.wasm").read_bytes())):
        z = gzip.compress(raw, 9, mtime=0); n = -(-len(z) // PIECE)
        for i in range(n):
            (OUT / f"{name}-{i}.bin").write_bytes(z[i * PIECE : (i + 1) * PIECE])
        parts[name] = {"pieces": n, "bytes": len(z)}; print(name, len(raw), "->", len(z), n, "pieces")
    json.dump(parts, open(OUT / "pieces.json", "w"))
