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


def calculate_summary(payload):
    entries = payload.get("entries") or []
    total_income = Decimal("0")
    total_expense = Decimal("0")
    by_category = {}

    for entry in entries:
        amt = _dec(entry.get("amount", 0))
        etype = str(entry.get("type", "")).lower()
        cat = str(entry.get("category") or "Uncategorized")
        if etype == "income":
            total_income += amt
        elif etype == "expense":
            total_expense += amt
        by_category[cat] = by_category.get(cat, Decimal("0")) + amt

    net_balance = total_income - total_expense
    return {
        "totalIncome": round_dec(total_income, 2),
        "totalExpense": round_dec(total_expense, 2),
        "netBalance": round_dec(net_balance, 2),
        "categoryTotals": {k: round_dec(v, 2) for k, v in by_category.items()},
    }


def validate_journal_balance(payload):
    lines = payload.get("lines") or []
    total_debit = sum((_dec(l.get("debit", 0)) for l in lines), Decimal("0"))
    total_credit = sum((_dec(l.get("credit", 0)) for l in lines), Decimal("0"))
    diff = abs(total_debit - total_credit)
    return {
        "totalDebit": round_dec(total_debit, 2),
        "totalCredit": round_dec(total_credit, 2),
        "balanced": diff == Decimal("0"),
        "difference": round_dec(diff, 2),
    }
