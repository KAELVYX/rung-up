# Training and testing

1. `python train.py` makes practice rows as it goes, trains the network in a few minutes on an ordinary computer, and exports `rows.bin` and `rows.json`.
2. `python pack.py <folder>` trims the two PP-OCR networks and cuts them into pieces for the web. The folder holds `ch_PP-OCRv3_det_infer.onnx` and `PP-OCRv6_rec_small.onnx` (both come with the `rapidocr` packages) and ONNX Runtime Web's `ort-wasm-simd-threaded.wasm`.
3. `node look.mjs <photos> <results> 0 4` reads real receipts exactly as the page does. The last two numbers let you run four at once (0 4, 1 4, 2 4, 3 4).
4. `node score.mjs <results> <answers> tune` scores the first 200, the ones used to fix mistakes. Without `tune` it scores the rest, which is the record on the page.

The photos and answers are from [SROIE](https://rrc.cvc.uab.es/?ch=13). They aren't copied into this repository, apart from the thin strips shown on the page.

Needs Python with `torch`, `numpy` and `onnx`, Node 20 or later, and `ffmpeg`.
