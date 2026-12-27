# How Rung Up works

This is the lesson that goes with the code. Read it with the files open. By the end you should be able to explain the whole project to someone in an interview without notes.

## 1. The problem

A receipt is a photo of tiny abbreviations. Turning it into "you spent this much on food" takes four steps, and each one is a different kind of problem:

1. **Find** where the print is in the photo. A pretrained network does this.
2. **Read** each piece of print. A second pretrained network does this.
3. **Understand** each row: is it something you bought, a tax line, a phone number? And if you bought it, what is it? A network trained for this project does this.
4. **Check** the answer. Receipts add up, so the code can test itself.

## 2. Two networks that were borrowed

`ocr.js` runs two networks from PP-OCR, an open text reader made by PaddlePaddle. Training one from nothing takes millions of pictures of text, so using theirs is the sensible choice. What this project adds is the code around them, written by hand:

- **Finding:** the first network gets the photo and returns a heat map, bright wherever there's print. `islands()` groups the bright pixels into blobs. `hull()` and `tight()` then find the smallest tilted box around each blob, by trying every edge of its outline as the box's direction.
- **Straightening:** `read()` cuts each tilted box out of the photo as a level strip, 48 pixels high. It works out where every pixel of the strip came from and blends the four photo pixels around that point (bilinear sampling).
- **Reading:** the second network looks at the strip in thin slivers and names a letter for each one. "MMIILLKK" becomes "MILK" by dropping repeats, and a blank between two letters lets a real double, like the "LL" in "ROLL", survive. This is called CTC decoding.

**Making them fit on a page.** The reader knows 18,708 letters, because it was made for Chinese as well. Its last layer holds a row of weights for every one of them. `model/pack.py` cuts out the rows for letters this page never needs, then stores the rest in 16 bits instead of 32. That takes it from 21 MB to 6 MB. On 110 strips cut from real receipts, the small one read 105 exactly as the full one did.

## 3. From pieces to rows

The finder often sees "MILK 2L" and "2.35" as two boxes. `rowsOf()` in `receipt.js` works out how far the whole receipt is tilted, turns every box by that much, and puts boxes at the same height into one row. That's why a photo taken at an angle still works.

## 4. The network that understands

Open `rows.js` and find `read()`. It's a small convolutional network that reads letter by letter:

1. Each letter becomes 24 numbers.
2. Three passes let each letter see its neighbours. After the third, a letter knows about the four on either side of it, which is enough to notice "CHKN" or "2.35".
3. The strongest signal and the average signal across the row are kept (pooling), so the row's length doesn't matter.
4. Two answers come out: **what kind of row it is** (13 kinds, like item, tax, total or address) and **what the thing is** (34 kinds, like milk, meat or medicine).

**Why letters and not words?** Tills cut words up: CHKN, CKN, CHIX and CHCKN are all chicken. A list of words would never have them all. Letters let the network learn how shortening works.

**Where did the practice rows come from?** `model/data.py` makes them. It takes 1,194 product names, shortens them the way tills do, adds sizes, prices and codes, and then makes the mistakes a text reader makes, like O for 0. Nobody had to label anything. The risk with made-up data is that real life looks different, so the test uses real receipts only.

## 5. Reading in order

One row alone can fool the network. "CASH 20.00" is a payment at the bottom, but might be a shop's name at the top. Receipts run in order: shop, things, sums, goodbye. `settle()` finds the most likely set of labels for all rows together, where going back up the order costs points. This is the Viterbi algorithm, and it's the same idea that phones use to turn a string of taps into a word.

## 6. Checking itself

The best part of a receipt is that it contains its own answer key. `understand()` adds up the prices. If they match the total, or match once tax is added, every price was almost certainly read right. If they don't, the page says so instead of hiding it.

The total itself is found the same way, by evidence. A row that says TOTAL is a good sign. So is an amount that's printed twice. The best sign is one that equals the cash handed over less the change.

Adding up also repairs small mistakes. If the sum is out, and it would come right by leaving out one row, that row wasn't something you bought. If it would come right by taking in one priced row that was passed over, that row was. Only one row can move, and only when the match is exact, because with enough freedom you can make any numbers agree.

**How good is it?** SROIE is a set of 626 real receipts from shops in Malaysia, with the shop, date and total typed in by people. The first 200 were used to find and fix mistakes in the code. The other 426 were read once, at the end:

| | Right |
| --- | --- |
| Total | 405 of 426 |
| Date | 420 of 425 |
| Shop | 400 of 426 |
| Prices add up to the total | 378 of 426 |

The one date that's missing was left blank in the answers. On the 200 receipts used for fixing, the total was right on 193 of 199, a little better, which is why you never quote the score from the ones you practised on.

The last row needs no answer key at all. When you photograph a receipt nobody has checked, the page can still tell you whether to trust it.

## 7. The belt and the baskets

- **The things** were modelled in Blender with Python (`scene/goods.py`), 34 of them, each photographed from 12 sides. While one is in the air the page flips through the 12 pictures, so it really turns.
- **The size in the basket is the price.** A thing that cost twice as much covers twice the area. So the fullest basket is where most of the money went, and you can see that before you read a number.
- **The fall** is a small physics engine (`tumble.js`). For every pair of boxes it works out if they overlap, where they touch and the shortest way out. Then it pushes them apart a little, ten times per step, and friction stops them sliding. This is called sequential impulses.
- **The display** (`till.js`) is a grid of 5 by 7 dots per letter, like the real ones. Dots come on at once and fade out slowly, the way phosphor does.

The photo is read on a second thread (`eyes.js`), so the belt never stutters. Things appear on the belt as their rows are read. It isn't a recording.

## 8. Where it's weak

- It reads Latin letters only.
- A crumpled, faded or blurry photo loses letters, and one wrong digit means the sum won't match.
- It names things from their printed name alone. "DLX MIX 200G" could be nuts, sweets or cement, and it'll guess.
- Several receipts in one photo get mixed together.

## 9. Questions you could be asked

**Why not send the photo to a big AI model?** Cost and privacy. A receipt shows where you were, when, and how you paid. This runs on the visitor's device and costs nothing per receipt.

**What's CTC?** A way to read a strip without being told where each letter starts. The network may repeat a letter or say "blank", and the decoder cleans that up.

**Why train on made-up rows?** There's no free set of receipts with every item labelled by kind. Making the data gave the network a million different rows, and real receipts were kept for the test.

**How do you know it works on real photos?** The test receipts are real, and the numbers on the page come only from ones that weren't used to fix the code.

**What would you do next?** Let people correct a line and learn from it, then add receipts up over a month.

## 10. Try it yourself

1. Add ten products to `model/items.txt`, train again (`python train.py`), and check that they land in the right basket.
2. In `tumble.js`, set the friction (0.42) to 0. What happens to the pile, and why?
3. In `receipt.js`, make going back up the order free. Which receipts break?
4. Add a new kind of thing. List every file you'd have to touch.
