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


def score_transaction(payload):
    amount = _dec(payload.get("amount", 0))
    avg_amount = _dec(payload.get("averageAmount", 0))
    is_duplicate = bool(payload.get("isDuplicate", False))

    score = Decimal("0")
    if is_duplicate:
        score += Decimal("50")
    if avg_amount > 0 and amount > (avg_amount * Decimal("3")):
        score += Decimal("40")
    elif amount <= 0:
        score += Decimal("20")

    score = min(score, Decimal("100"))
    risk_level = "high" if score >= 70 else ("medium" if score >= 40 else "low")

    return {
        "riskScore": round_dec(score, 2),
        "riskLevel": risk_level,
    }
