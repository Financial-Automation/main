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


def calculate_financial_ratios(payload):
    current_assets = _dec(payload.get("currentAssets", 0))
    inventory = _dec(payload.get("inventory", 0))
    current_liabilities = _dec(payload.get("currentLiabilities", 0))
    total_liabilities = _dec(payload.get("totalLiabilities", 0))
    equity = _dec(payload.get("equity", 0))
    revenue = _dec(payload.get("revenue", 0))
    gross_profit = _dec(payload.get("grossProfit", 0))
    net_profit = _dec(payload.get("netProfit", 0))

    current_ratio = (current_assets / current_liabilities) if current_liabilities > 0 else Decimal("0")
    quick_ratio = ((current_assets - inventory) / current_liabilities) if current_liabilities > 0 else Decimal("0")
    gross_margin = ((gross_profit / revenue) * Decimal("100")) if revenue > 0 else Decimal("0")
    net_margin = ((net_profit / revenue) * Decimal("100")) if revenue > 0 else Decimal("0")
    debt_to_equity = (total_liabilities / equity) if equity > 0 else Decimal("0")

    return {
        "currentRatio": round_dec(current_ratio, 2),
        "quickRatio": round_dec(quick_ratio, 2),
        "grossMargin": round_dec(gross_margin, 2),
        "netMargin": round_dec(net_margin, 2),
        "debtToEquity": round_dec(debt_to_equity, 2),
    }
