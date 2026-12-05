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


def calculate_cash_flow(payload):
    opening_cash = _dec(payload.get("openingCash", 0))
    operating = _dec(payload.get("operatingCashFlow", 0))
    investing = _dec(payload.get("investingCashFlow", 0))
    financing = _dec(payload.get("financingCashFlow", 0))

    net_cash_flow = operating + investing + financing
    closing_cash = opening_cash + net_cash_flow

    return {
        "openingCash": round_dec(opening_cash, 2),
        "operatingCashFlow": round_dec(operating, 2),
        "investingCashFlow": round_dec(investing, 2),
        "financingCashFlow": round_dec(financing, 2),
        "netCashFlow": round_dec(net_cash_flow, 2),
        "closingCash": round_dec(closing_cash, 2),
    }
