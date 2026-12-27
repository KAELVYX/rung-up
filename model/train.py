"""Train the row reader: a small network that reads a receipt row letter by letter.

python train.py [steps]     exports rows.bin and rows.json for the page
"""
import json, math, os, random, sys, time
import numpy as np, torch, torch.nn as nn, torch.nn.functional as F
from data import KINDS, ROLES, row

T, E, C, H = 52, 24, 112, 144
CHARS = "".join(chr(i) for i in range(32, 127)) + "£€"
CID = {c: i + 2 for i, c in enumerate(CHARS)}
WHERE = {"store": (0, .1), "address": (.03, .22), "contact": (.04, .3), "when": (.08, 1), "item": (.18, .72), "detail": (.18, .72), "discount": (.25, .8), "subtotal": (.45, .85), "tax": (.45, .95), "total": (.45, .92), "paid": (.5, .97), "change": (.55, .97), "other": (0, 1)}
FEATS = 5


def feats(t, pos):
    n = max(1, len(t))
    last = t.rstrip(" AFTNSRB*-")
    money = 1.0 if len(last) > 3 and last[-3:-2] in ".," and last[-2:].isdigit() else 0.0
    return [pos, money, sum(c.isdigit() for c in t) / n, min(1, n / 40), 1.0 if t.upper() == t else 0.0]


def encode(t):
    return [CID.get(c, 1) for c in t[:T]] or [1]


class Rows(nn.Module):
    def __init__(self):
        super().__init__()
        g = lambda *s: nn.Parameter(torch.randn(*s) / math.sqrt(s[0]))
        self.emb = nn.Parameter(torch.randn(len(CHARS) + 2, E) * 0.3)
        self.c1, self.b1 = g(3 * E, C), nn.Parameter(torch.zeros(C))
        self.c2, self.b2 = g(3 * C, C), nn.Parameter(torch.zeros(C))
        self.c3, self.b3 = g(3 * C, C), nn.Parameter(torch.zeros(C))
        self.d, self.bd = g(2 * C + FEATS, H), nn.Parameter(torch.zeros(H))
        self.role, self.br = g(H, len(ROLES)), nn.Parameter(torch.zeros(len(ROLES)))
        self.kind, self.bk = g(H, len(KINDS)), nn.Parameter(torch.zeros(len(KINDS)))

    def forward(self, ids, f, drop=0.0):
        dp = lambda x: F.dropout(x, drop, self.training)
        on = (ids > 0).float()[..., None]
        x = self.emb[ids] * on

        def near(x, step):  # each letter with the ones on either side
            p = F.pad(x, (0, 0, step, step))
            return torch.cat([p[:, : -2 * step], x, p[:, 2 * step :]], -1)
        x = F.relu(near(x, 1) @ self.c1 + self.b1) * on
        x = x + F.relu(near(dp(x), 1) @ self.c2 + self.b2) * on
        x = x + F.relu(near(dp(x), 2) @ self.c3 + self.b3) * on
        top, mean = x.max(1).values, x.sum(1) / on.sum(1)
        h = dp(F.relu(torch.cat([top, mean, f], -1) @ self.d + self.bd))
        return h @ self.role + self.br, h @ self.kind + self.bk


def batch(r, n):
    rows = [row(r) for _ in range(n)]
    ids = np.zeros((n, T), np.int64)
    f = np.zeros((n, FEATS), np.float32)
    for i, (t, a, _) in enumerate(rows):
        e = encode(t)
        ids[i, : len(e)] = e
        lo, hi = WHERE[ROLES[a]]
        f[i] = feats(t, r.uniform(lo, hi))
    return torch.tensor(ids), torch.tensor(f), torch.tensor([a for _, a, _ in rows]), torch.tensor([k for *_, k in rows])


def export(m, path="../site/rows" if os.path.isdir("../site") else "../rows"):
    blobs, index, at = [], {}, 0
    for k, v in m.named_parameters():
        v = v.detach().numpy()
        if v.ndim == 2:
            s = np.abs(v).max(1, keepdims=True) / 127 + 1e-12
            q = np.clip(np.round(v / s), -127, 127).astype(np.int8).tobytes()
            raw = s.astype("<f4").tobytes() + q + b"\0" * (-len(q) % 4)
            index[k] = {"shape": v.shape, "at": at, "int8": True}
        else:
            raw = v.astype("<f4").tobytes()
            index[k] = {"shape": v.shape, "at": at}
        blobs.append(raw); at += len(raw)
    open(path + ".bin", "wb").write(b"".join(blobs))
    json.dump({"longest": T, "letters": E, "width": C, "hidden": H, "chars": CHARS, "roles": ROLES, "kinds": KINDS, "weights": sum(p.numel() for p in m.parameters()), "index": index}, open(path + ".json", "w"))
    print("exported", round(at / 1e3), "KB")


if __name__ == "__main__":
    torch.set_num_threads(int(os.environ.get("CORES", 4))); torch.manual_seed(0)
    steps = int(sys.argv[1]) if len(sys.argv) > 1 else 6000
    m, r, t0 = Rows(), random.Random(0), time.time()
    opt = torch.optim.AdamW(m.parameters(), lr=3e-3, weight_decay=0.01)
    sch = torch.optim.lr_scheduler.LambdaLR(opt, lambda s: min((s + 1) / 200, 0.02 + 0.98 * 0.5 * (1 + math.cos(math.pi * s / steps))))
    ema = {k: v.detach().clone() for k, v in m.named_parameters()}
    for s in range(steps):
        ids, f, a, k = batch(r, 192)
        ids = ids[:, : int((ids > 0).sum(1).max())]
        m.train()
        x, y = m(ids, f, 0.1)
        loss = F.cross_entropy(x, a, label_smoothing=0.03) + 1.2 * F.cross_entropy(y, k, ignore_index=-1, label_smoothing=0.03)
        opt.zero_grad(); loss.backward(); nn.utils.clip_grad_norm_(m.parameters(), 1.0); opt.step(); sch.step()
        with torch.no_grad():
            for n, v in m.named_parameters():
                ema[n].lerp_(v, 0.004)
        if s % 500 == 499:
            live = {n: v.detach().clone() for n, v in m.named_parameters()}
            m.load_state_dict(ema); m.eval()
            with torch.no_grad():
                ids, f, a, k = batch(random.Random(99), 3000)
                x, y = m(ids, f); on = k >= 0
            print(f"  step {s + 1} loss {loss.item():.3f} roles {(x.argmax(1) == a).float().mean():.3f} kinds {(y.argmax(1) == k)[on].float().mean():.3f} {time.time() - t0:.0f}s", flush=True)
            m.load_state_dict(live)
    m.load_state_dict(ema)
    export(m.eval())
    probe = [("Total  RM 19.50", 0.7), ("SPRNG WTR 6PK  4.99", 0.4), ("Thank you", 0.95)]
    out = []
    for t, pos in probe:
        with torch.no_grad():
            x, y = m(torch.tensor([encode(t)]), torch.tensor([feats(t, pos)]))
        out.append({"text": t, "at": pos, "role": x[0].softmax(0).tolist(), "kind": y[0].softmax(0).tolist()})
    json.dump(out, open("probe.json", "w"))
