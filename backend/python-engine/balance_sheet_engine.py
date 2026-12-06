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


def calculate_balance_sheet(payload):
    current_assets = _dec(payload.get("currentAssets", 0))
    non_current_assets = _dec(payload.get("nonCurrentAssets", 0))
    current_liabilities = _dec(payload.get("currentLiabilities", 0))
    non_current_liabilities = _dec(payload.get("nonCurrentLiabilities", 0))
    equity = _dec(payload.get("equity", 0))

    total_assets = current_assets + non_current_assets
    total_liabilities = current_liabilities + non_current_liabilities
    total_liabilities_and_equity = total_liabilities + equity
    diff = abs(total_assets - total_liabilities_and_equity)

    return {
        "currentAssets": round_dec(current_assets, 2),
        "nonCurrentAssets": round_dec(non_current_assets, 2),
        "totalAssets": round_dec(total_assets, 2),
        "currentLiabilities": round_dec(current_liabilities, 2),
        "nonCurrentLiabilities": round_dec(non_current_liabilities, 2),
        "totalLiabilities": round_dec(total_liabilities, 2),
        "equity": round_dec(equity, 2),
        "totalLiabilitiesAndEquity": round_dec(total_liabilities_and_equity, 2),
        "balanced": diff == Decimal("0"),
        "difference": round_dec(diff, 2),
    }
