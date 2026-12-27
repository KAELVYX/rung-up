"""Makes practice receipts: thousands of rows as a till would print them, with the mistakes a photo adds."""
import random, re

ROLES = ["store", "address", "contact", "when", "item", "detail", "discount", "subtotal", "tax", "total", "paid", "change", "other"]
KINDS, ITEMS = [], {}
for l in open(__file__.rsplit("/", 1)[0] + "/items.txt"):
    if l.startswith("# "):
        KINDS.append(l[2:].strip()); ITEMS[KINDS[-1]] = []
    elif l.strip():
        ITEMS[KINDS[-1]] += l.strip().split("|")

BRAND = "STM KRG GV SBY JS TSC WMT HMFRM GRNFLD M&S ORG FRSH PRM OWN VAL BST SIMPLY CHOICE ESS BASIC FARM DAIRY CO-OP KS SEL PL SFWY SMRT NBL HLTH FINEST EVERYDAY SELECT MARKET PANTRY".split()
SIZE = "1L 2L 500ML 750ML 330ML 1KG 500G 250G 400G 100G 2KG 5KG 1PT 2PT 4PT 12OZ 16OZ 8OZ 1LB 2LB 32OZ 64OZ 6PK 4PK 12PK 24PK 2PCS 3PK 10S 1.5L 200G 150G 600G 12CT 18CT".split()
SHORT = {"chicken": "CHKN CKN CHIX CHCKN", "breast": "BRST BRS", "boneless": "BNLS", "skinless": "SKNLS", "organic": "ORG ORGNC", "large": "LG LRG", "medium": "MED", "white": "WHT WH", "whole": "WHL", "milk": "MLK MILK", "cheese": "CHS CHSE", "cheddar": "CHED CHDR", "chocolate": "CHOC CHOCO", "strawberry": "STRWB STRAWB", "vanilla": "VAN VNLA", "potato": "POT", "potatoes": "POTS PTATO", "tomato": "TOM", "tomatoes": "TOMS TOMATO", "ground": "GRND GRD", "beef": "BF BEEF", "bread": "BRD", "butter": "BTR BUTTR", "yogurt": "YOG YGRT YOGHURT", "sauce": "SCE SAUC", "frozen": "FRZ FZN", "orange": "ORNG ORG", "water": "WTR", "juice": "JCE JUC", "paper": "PPR", "towels": "TWL TWLS", "toilet": "TLT", "detergent": "DETRG DET", "laundry": "LNDRY", "coffee": "COFF COF", "instant": "INST", "green": "GRN", "salad": "SLD", "cream": "CRM", "sandwich": "SNDWCH SAND", "sparkling": "SPRK SPKL", "natural": "NAT", "semi": "SEMI", "skimmed": "SKIM SKMD", "shampoo": "SHMP SHAMP", "bananas": "BANANA BNNA", "free range": "F/RANGE FR", "mince": "MNC", "minced": "MNCD", "bottle": "BTL", "with": "W/", "and": "& N", "batteries": "BATT BATTS", "biscuits": "BISC BSCTS", "vegetable": "VEG", "vegetables": "VEG", "sausages": "SAUS SSGS", "mayonnaise": "MAYO", "spaghetti": "SPAG SPAGH", "conditioner": "COND", "original": "ORIG", "smoked": "SMKD", "sliced": "SLCD SL", "fillet": "FLT FIL", "red": "RD", "mineral": "MIN", "wine": "WN", "cat": "CAT", "dog": "DG DOG", "food": "FD FOOD"}


def shorten(w, r):
    if w in SHORT and r.random() < 0.6:
        return r.choice(SHORT[w].split())
    if len(w) > 4 and r.random() < 0.5:
        how = r.random()
        if how < 0.4:
            return w[: r.randint(3, max(3, len(w) - 1))]
        if how < 0.85:
            v = w[0] + re.sub("[aeiou]", "", w[1:])
            return v if len(v) > 2 else w
        return w[: r.randint(3, 5)] + "."
    return w


def item(r, kind=None):
    kind = kind or r.choice(KINDS)
    name = r.choice(ITEMS[kind])
    ws = name.split()
    if r.random() < 0.62:
        ws = [shorten(w, r) for w in ws]
    if r.random() < 0.08 and len(ws) > 1:
        r.shuffle(ws)
    if r.random() < 0.3:
        ws.insert(0, r.choice(BRAND))
    if r.random() < 0.35:
        ws.append(r.choice(SIZE))
    t = " ".join(ws)
    c = r.random()
    t = t.upper() if c < 0.68 else t.title() if c < 0.85 else t.capitalize()
    if r.random() < 0.12:
        t = re.sub(" ", "", t, count=1) if r.random() < 0.5 else t[: r.randint(8, 20)].strip()
    return (t if len(t) > 1 else name.upper()), kind


def money(r, top=30):
    v = r.choice([r.uniform(0.3, 6), r.uniform(1, top), r.randint(1, 20) - 0.01, r.randint(1, 30) - 0.5])
    return f"{max(v, 0.05):.2f}"


def slip(t, r, p):
    """The mistakes a camera and a text reader make."""
    swap = {"0": "O", "O": "0", "1": "l", "l": "1", "I": "l", "5": "S", "S": "5", "8": "B", "B": "8", "G": "6", "Z": "2", ".": ",", "E": "F", "C": "G", "U": "V", "n": "r", "e": "c", " ": ""}
    out = []
    for c in t:
        x = r.random()
        if x < p * 0.5 and c in swap:
            out.append(swap[c])
        elif x < p * 0.62:
            continue
        else:
            out.append(c)
    return "".join(out) or t


CUR = ["", "", "", "$", "£", "€", "RM ", "RM", "USD ", "GBP "]
FIRST = "Green Corner Fresh Sunny River Hill Market Daily Happy Golden City Park Lake Royal Star Blue Red Old New Family Quick Super Value Best Good Maple Oak Cedar Harbour Valley Village Main Central Union Bella Casa Little Big Lucky Silver Ocean Prime Metro Urban North South East West".split()
LAST = "Market|Foods|Grocery|Supermarket|Store|Stores|Mart|Mini Mart|Pharmacy|Deli|Bakery|Cafe|Kitchen|Restaurant|Bistro|Diner|Grill|Express|Hardware|Trading|Superstore|Co-op|Wine & Spirits|Pet Shop|Books|Stationery|Petrol|Service Station|Coffee|Pizzeria|Noodle House|Butchers|Greengrocer|Ltd|LLC|Sdn Bhd|Inc|Enterprise".split("|")
ROAD = "Street St Road Rd Avenue Ave Lane Ln Drive Dr Blvd Way Square Jalan High Street Park Road".split()


def store(r):
    t = " ".join([r.choice(FIRST)] + ([r.choice(FIRST)] if r.random() < 0.3 else []) + [r.choice(LAST)])
    if r.random() < 0.3:  # the way firms are named on receipts in different countries
        a, b = r.choice(FIRST), r.choice(FIRST)
        t = r.choice([f"{a} {b} SDN BHD", f"{a} {b} (M) SDN. BHD.", f"{a} {b} TRADING", f"{a} GIFT & HOME DECO", f"RESTORAN {a} {b}", f"{a} {b} ENTERPRISE", f"{a} & {b} LTD", f"{a} HARDWARE TRADING SDN BHD", f"{a} BOOK CENTRE ({b}) SDN BHD", f"{a} {b} Holdings Ltd", f"{a} & Sons", f"{a} BAKERY & CAKE HOUSE", f"{a[0]}.{b[0]}. {a} STORE", f"{a}{b} MART #{r.randint(1, 900)}"])
    if r.random() < 0.15:
        t = r.choice(["Welcome to ", "The ", ""]) + r.choice(FIRST) + "'s " + r.choice(LAST)
    return t.upper() if r.random() < 0.6 else t


def simple(role, r):
    n = lambda a, b: r.randint(a, b)
    cur, m = r.choice(CUR), money(r, 120)
    gap = r.choice([" ", "  ", " : ", ": ", "   "])
    P = lambda *a: r.choice(a)
    if role == "store":
        return store(r)
    town = f"{r.choice(FIRST)} {P('BAHRU', 'JAYA', 'UTAMA', 'KEMBANGAN', 'HEIGHTS', 'PARK', 'INDAH')}"
    if role == "address" and r.random() < 0.5:
        t = P(f"NO.{n(1, 200)}, JALAN {r.choice(FIRST)} {n(1, 30)}/{n(1, 9)},", f"{n(1, 99)}, JALAN {r.choice(FIRST)} {n(1, 30)},", f"TAMAN {town},", f"{n(10000, 99999)} {town}, {P('JOHOR', 'SELANGOR', 'PENANG', 'KEDAH')}.", f"LOT {n(1, 2000)}-A & {n(1, 2000)}-B, JALAN {r.choice(FIRST)} {n(1, 9)},", f"KAWASAN PERINDUSTRIAN {r.choice(FIRST)},", f"{n(10000, 99999)} {town}", f"{P('JOHOR', 'SELANGOR', 'WILAYAH PERSEKUTUAN', 'KUALA LUMPUR')}.", f"NO {n(1, 99)}G&{n(1, 99)}, {r.choice(FIRST)} BOULEVARD,", f"BANDAR {town}", f"SEKSYEN {n(1, 30)}, {n(10000, 99999)} SHAH ALAM", f"{r.choice(FIRST)} Retail Park", f"{n(1, 400)}-{n(1, 400)} {r.choice(FIRST)} High St", f"{r.choice(FIRST)}field, {P('OR', 'GA', 'NJ', 'CO')} {n(10000, 99999)}-{n(1000, 9999)}", f"Eircode D{n(1, 24):02d} X{n(100, 999)}")
        return t.title() if r.random() < 0.3 else t
    if role == "address":
        return P(f"{n(1, 999)} {r.choice(FIRST)} {r.choice(ROAD)}", f"No. {n(1, 99)}, Jalan {r.choice(FIRST)} {n(1, 9)}/{n(1, 20)}", f"{r.choice(FIRST)}ville, {P('CA', 'TX', 'NY', 'OH', 'FL', 'WA')} {n(10000, 99999)}", f"{r.choice(FIRST)}ton {P('SW', 'N', 'E', 'LS', 'M')}{n(1, 20)} {n(1, 9)}{P('AB', 'QT', 'XY', 'LD')}", f"{n(10000, 99999)} {P('Kuala Lumpur', 'Johor Bahru', 'Selangor', 'Penang', 'Springfield', 'Leeds')}", f"Lot {n(1, 99)}, Taman {r.choice(FIRST)}", f"Unit {n(1, 40)} {r.choice(FIRST)} Shopping Centre")
    if role == "contact" and r.random() < 0.45:
        return P(f"(CO.REG :{n(10**5, 10**6)}-{P('X', 'W', 'A')})", f"TEL {n(1, 9):02d}-{n(10**6, 10**7)}", f"GST ID : {n(10**10, 10**12)}", f"Tel:{n(1, 9):02d}-{n(10**6, 10**7)}  Fax:{n(1, 9):02d}-{n(10**6, 10**7)}", f"{n(10**5, 10**6)}-{P('W', 'X', 'K', 'T')}", f"({P('JM', 'SA', 'PG')}{n(10**6, 10**7)}-{P('A', 'H')})", f"ROC NO. {n(10**5, 10**6)}-V", f"GST Reg No: {n(10**10, 10**12)}", f"Email: {r.choice(FIRST).lower()}@{r.choice(FIRST).lower()}.com", f"TEL: 0{n(10, 99)}-{n(100, 999)} {n(1000, 9999)}", f"Customer care {n(1000, 9999)} {n(100, 999)} {n(100, 999)}")
    if role == "contact":
        return P(f"Tel{gap}{n(100, 999)}-{n(100, 999)}-{n(1000, 9999)}", f"({n(200, 999)}) {n(200, 999)}-{n(1000, 9999)}", f"Phone{gap}0{n(1000, 9999)} {n(100000, 999999)}", f"www.{r.choice(FIRST).lower()}{r.choice(FIRST).lower()}.com", f"GST No{gap}{n(10**10, 10**11)}", f"VAT Reg No {n(100, 999)} {n(1000, 9999)} {n(10, 99)}", f"Tax ID {n(10, 99)}-{n(10**6, 10**7)}", f"Company No{gap}{n(10**5, 10**6)}-{P('A', 'X', 'K')}", f"Fax{gap}{n(10, 99)}-{n(10**6, 10**7)}")
    if role == "when":
        d, mo, y = n(1, 28), n(1, 12), n(2015, 2026)
        mon = P("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")
        day = P(f"{d:02d}/{mo:02d}/{y}", f"{mo:02d}/{d:02d}/{y % 100:02d}", f"{y}-{mo:02d}-{d:02d}", f"{d} {mon} {y}", f"{mon} {d}, {y}", f"{d:02d}.{mo:02d}.{y}", f"{d:02d}-{mon}-{y}", f"{d}/{mo}/{y}")
        hh = P(f"{n(0, 23):02d}:{n(0, 59):02d}", f"{n(1, 12)}:{n(0, 59):02d} {P('AM', 'PM')}", f"{n(0, 23):02d}:{n(0, 59):02d}:{n(0, 59):02d}")
        return P(day, f"Date{gap}{day}", f"{day} {hh}", f"Date{gap}{day} Time{gap}{hh}", f"{day}  {hh}  {n(1000, 9999)}")
    if role == "detail":
        q = n(2, 12)
        if r.random() < 0.45:
            k, v = n(1, 9), money(r)
            return P(f"{n(10**6, 10**13)}  {k} X {v}  {m}", f"{n(10**4, 10**7)}  {k}  {v}  {m}", f"{k} PC  {v}  0.00  {m}", f"E{n(1000, 9999)}  {k}  {v}  {m}  SR", f"{P('WA', 'HC', 'EZ', 'FZ')}{n(1, 30):02d}-{n(1, 9)}  - {n(4, 60)}", f"{k} X {v}  {m}", f"{k}  {v}  {m}  {P('SR', 'ZRL', 'S', 'T')}", f"{k} UNIT(S)  {v}  {m}", f"  {k} @ {v}  {m}", f"{n(10**11, 10**13)}  {k} X  {v}  {m}", f"SKU {n(10**5, 10**9)}")
        return P(f"{q} @ {cur}{m}", f"{q} x {m}", f"Qty {q} @ {m} each", f"{n(0, 3)}.{n(100, 999)} kg @ {cur}{m}/kg", f"{n(0, 5)}.{n(10, 99)} lb @ {m} /lb", f"{n(10**12, 10**13)}", f"{q} EA @ {m}/EA  {money(r)}", f"  {q}  X  {m}  {money(r)}", f"{n(1, 60)}.{n(10, 99)} L @ {m}")
    if role == "discount" and r.random() < 0.3:
        return P(f"DISC {n(5, 50)}.00%  -{money(r, 8)}", f"Item disc {n(5, 50)}%  -{money(r, 8)}", f"Discount :  0.00", f"Total Discount  -{money(r, 8)}", f"{P('MULTIBUY', 'OFFER', '3 FOR 2', 'MEAL DEAL')} {r.choice(ITEMS[r.choice(KINDS)]).upper()}  -{money(r, 5)}")
    if role == "discount":
        return P(f"{P('Discount', 'DISC', 'Savings', 'You saved', 'Member savings', 'Coupon', 'Multibuy', 'Promo', 'Loyalty discount', '2 for 1', 'Price cut', 'Clubcard price', 'Card savings')}{gap}-{cur}{money(r, 8)}", f"{P('Discount', 'Savings', 'Coupon')}  {money(r, 8)}-", f"Voucher {n(1000, 9999)}  -{money(r, 8)}")
    if role == "subtotal":
        return f"{P('Subtotal', 'Sub Total', 'SUB-TOTAL', 'SUBTOTAL', 'Sub-total', 'Net total', 'Total before tax', 'Total (excl. GST)', 'Total Sales (Excluding GST)', 'Net Amount', 'Goods total', 'Items total')}{gap}{cur}{m}"
    if role == "tax":
        return P(f"{P('Tax', 'Sales Tax', 'GST', 'VAT', 'HST', 'Total GST', 'Service Tax', 'GST 6%', 'VAT 20%', 'TAX 1 8.25%', 'State tax', 'Total Tax', 'Service charge 10%')}{gap}{cur}{money(r, 12)}", f"{P('SR', 'ZRL', 'A', 'S')} @ {n(0, 20)}%  {m}  {money(r, 9)}", f"VAT @ {n(5, 20)}.00%  {money(r, 9)}")
    if role == "total":
        return f"{P('Total', 'TOTAL', 'TOTAL', 'Total', 'Grand Total', 'GRAND TOTAL', 'Total Due', 'Amount Due', 'BALANCE DUE', 'Balance', 'TOTAL TO PAY', 'To pay', 'Total (Incl. GST)', 'Total Sales (Inclusive of GST)', 'Total Amount', 'Nett Total', 'NET TOTAL', 'Total Payable', 'TOTAL:', 'Rounded Total', 'TOTAL ROUNDED', 'TOTAL AMT.', 'Rounded Total (RM)', 'Total Sales (Inclusive GST @6%)', 'Total RM Incl. of GST', 'Grand total', 'Total inc VAT', 'Order total')}{gap}{cur}{m}"
    if role == "paid":
        return f"{P('Cash', 'CASH', 'Visa', 'VISA DEBIT', 'Mastercard', 'Credit Card', 'DEBIT', 'Card', 'Contactless', 'Amex', 'Cash tendered', 'Payment', 'Paid', 'Amount paid', 'TENDER', 'Apple Pay', 'EFTPOS', 'Gift card', 'Received')}{gap}{cur}{m}"
    if role == "change":
        return f"{P('Change', 'CHANGE', 'Change Due', 'Cash change', 'Your change', 'CHANGE:', 'Balance returned')}{gap}{cur}{money(r, 40)}"
    if r.random() < 0.4:
        return P("CASH BILL", "SIMPLIFIED TAX INVOICE", "INVOICE", "-INVOICE-", f"Document No : TD{n(10**6, 10**8)}", f"Doc No  CS{n(10**5, 10**8)}", f"Cashier: {P('MANIS', 'LEE', 'USER', 'SITI', 'Emma')}  Location/SP: 05 /0531", "Salesperson  Ref.", f"Item(s) : {n(1, 9)}  Qty(s) : {n(1, 20)}", "Item  Qty  S/Price  Amount  Tax", "CODE/DESC  PRICE  Disc  AMOUNT", "QTY  RM  RM", "RM  RM", "Desc/Item  Qty  Price  Amt(RM)", "Member :", "Tax Code  Amt (RM)  Tax (RM)", "GST SUMMARY", f"Room No: {n(1, 9):02d}", f"OPERATOR {P('TRAINEE CASHIER', 'ANNA', '12')}", "EXCHANGE ARE ALLOWED WITHIN", f"{n(7, 30)} DAYS WITH RECEIPT.", "STRICTLY NO CASH REFUND.", "GOODS SOLD ARE NOT REFUNDABLE", "Goods Sold Are Not Returnable", "Dealing In Wholesale And Retail.", "PLEASE COME AGAIN!", f"ROUNDING ADJUSTMENT  -0.0{n(1, 4)}", f"Rounding Adjustment:  0.00", f"Rounding  -0.0{n(1, 4)}", f"#Total Qty  {n(1, 30)}", f"Total Item(s) {n(1, 30)}", f"Bill No: {n(10**4, 10**8)}", f"Station : {n(1, 9)}", f"Pax: {n(1, 9)}", f"Token No. {n(1, 99)}", f"{P('SURVEY', 'Feedback')} CODE {n(10**5, 10**9)}", ",", "***", f"Ref {n(10**8, 10**10)}")
    return P("Thank you for shopping with us", "THANK YOU PLEASE COME AGAIN", f"Cashier{gap}{P('Anna', 'Tom', 'Maria', '01', 'USER', 'Hock')}", f"Receipt No{gap}{n(1000, 10**8)}", f"Invoice{gap}{P('INV', 'CS', '')}{n(1000, 10**7)}", "TAX INVOICE", "RECEIPT", "SALE", "Goods sold are not returnable", "Please keep your receipt", f"Table {n(1, 40)}", f"Items: {n(1, 40)}", f"Total Qty: {n(1, 30)}", f"No. of items {n(1, 30)}", f"Trans {n(1000, 99999)} Till {n(1, 20)}", f"Points earned {n(1, 400)}", f"Points balance {n(10, 4000)}", "Customer copy", f"AUTH CODE {n(10000, 999999)}", f"**** **** **** {n(1000, 9999)}", "Description  Qty  Price  Amount", "ITEM  QTY  U/P  AMOUNT", "GST Summary  Amount  Tax", "-" * n(6, 30), "=" * n(6, 30), "*" * n(5, 20), f"Order #{n(1, 999)}", "Dine in", "Take away", "Rounding  0.02", "Rounding adj  -0.01", "Have a nice day", "Returns within 30 days", f"Server: {P('Kim', 'Ali', 'Jo')}", f"Guests {n(1, 9)}", f"Counter {n(1, 9)}", "No refund without receipt", f"Terminal ID {n(10**6, 10**8)}", "Approved", "CARD SALE", "Contactless", "PIN verified")


def row(r, role=None):
    """-> (text, role, kind or -1)"""
    role = role or r.choices(ROLES, [4, 5, 5, 5, 34, 6, 4, 5, 6, 8, 6, 4, 12])[0]
    kind = -1
    if role == "item":
        t, k = item(r)
        kind = KINDS.index(k)
        cur, m = r.choice(CUR), money(r)
        x = r.random()
        if x < 0.16:
            t = f"{r.randint(1, 6)} {t}"
        elif x < 0.24:
            t = f"{r.randint(10**4, 10**12)} {t}"
        elif x < 0.28:
            t = f"({r.choice('ABTVR')}{r.randint(1, 20):02d}) {t}"
        x = r.random()
        if x < 0.62:
            t += r.choice(["  ", " ", "   "]) + cur + m + r.choice(["", "", "", " A", " F", " T", " N", "*", " SR", "B"])
        elif x < 0.75:
            t += f"  {r.randint(1, 9)}  {m}  {money(r)}"
        elif x < 0.80:
            t += f"  {r.randint(1, 5)}.0  {m}  {money(r)}"
    else:
        t = simple(role, r)
        if role not in ("store", "address") and r.random() < 0.2:
            t = t.upper()
    if r.random() < 0.5:
        t = slip(t, r, r.choice([0.02, 0.05, 0.1]))
    return t, ROLES.index(role), kind


if __name__ == "__main__":
    r = random.Random(1)
    for _ in range(45):
        t, a, k = row(r)
        print(f"{ROLES[a]:9s} {KINDS[k] if k >= 0 else '':11s} {t}")
