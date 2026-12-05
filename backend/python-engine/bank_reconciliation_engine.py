from decimal import Decimal, ROUND_HALF_UP

ENGINE_VERSION = "1.0.0"


def round_dec(val, decimals=2):
    d = Decimal(str(val if val is not None else 0))
    q = Decimal("10") ** (-decimals)
    return float(d.quantize(q, rounding=ROUND_HALF_UP))


def _dec(val):
    if val is None or val == "":
        return Decimal("0")
    return Decimal(str(val))


def reconcile_transactions(payload):
    bank_txns = payload.get("bankTransactions") or []
    book_txns = payload.get("bookTransactions") or []

    matched = 0
    unmatched = 0
    bank_total = Decimal("0")
    book_total = sum((_dec(b.get("amount", 0)) for b in book_txns), Decimal("0"))
    book_amounts = [_dec(b.get("amount", 0)) for b in book_txns]

    for bt in bank_txns:
        amt = _dec(bt.get("amount", 0))
        bank_total += amt
        if amt in book_amounts:
            matched += 1
            book_amounts.remove(amt)
        else:
            unmatched += 1

    return {
        "matchedCount": matched,
        "unmatchedCount": unmatched,
        "bankTotal": round_dec(bank_total, 2),
        "bookTotal": round_dec(book_total, 2),
        "difference": round_dec(abs(bank_total - book_total), 2),
    }
