# Rung Up

Photograph a receipt. An AI in your browser reads every line, works out what each thing is, and rings your shopping back up.

No server, no API key. The photo never leaves the page.

**[Ring one up](https://kaelvyx.github.io/rung-up/)**

![A long receipt taped to a mint wall above a checkout belt full of shopping, with the words Where did it all go?](img/share.jpg)

## Try it

- **Read the sample:** a creased receipt from a made-up shop. Each line turns into the thing you bought and lands on the belt
- **Use your own:** a photo from your phone or a file. Drag, drop and paste work too
- **Look in the baskets:** everything is sized by its price, so the fullest basket is where the money went. Point at anything to see the strip of the photo it came from
- **Take it with you:** copy every line into a spreadsheet

## Results

Tested on 426 real receipts from [SROIE](https://rrc.cvc.uab.es/?ch=13) that were never used to train the network or fix the code:

| | Right |
| --- | --- |
| Total | 405 of 426 (95%) |
| Date | 420 of 425 (99%) |
| Shop | 400 of 426 (94%) |
| Prices add up to the total | 378 of 426 (89%) |

Everything runs in the browser: 6 MB of open text recognition, trimmed for this page, and a 133 KB network trained for it.

## How it works

| Part | File | What it does |
| --- | --- | --- |
| The eyes | `ocr.js`, `eyes.js` | Runs PP-OCR's two open networks on a second thread. Finding boxes, straightening them and turning the output into letters is plain JavaScript |
| The sense | `rows.js` | A small network trained for this project, with no libraries. Says what each row is and what was bought |
| The logic | `receipt.js` | Builds rows, reads them in order, finds the total and checks that it all adds up |
| The shop | `shop.js`, `till.js` | The receipt, the belt, the display and the baskets, on one canvas |
| The fall | `tumble.js` | A physics engine for boxes, written by hand |
| The show | `main.js` | What happens when |
| Training | `model/` | Trims the reader, makes the practice rows, trains the network, tests it on real receipts |
| The things | `scene/` | Models all 34 of them, the belt, the display and the receipt in Blender |

The full lesson, step by step: [HOW_IT_WORKS.md](HOW_IT_WORKS.md).

## Tests

```bash
node check.mjs
```

## Run it yourself

```bash
python -m http.server 8000    # then open http://localhost:8000
```

There's no build step. To train it again, see `model/README.md`.

## Credits

Text recognition by [PP-OCR](https://github.com/PaddlePaddle/PaddleOCR), Apache 2.0, trimmed for this page and run with [ONNX Runtime Web](https://onnxruntime.ai), MIT. Tested on [SROIE](https://rrc.cvc.uab.es/?ch=13), the receipt set from ICDAR 2019. Type: Unbounded, Onest and Azeret Mono, SIL Open Font License.
