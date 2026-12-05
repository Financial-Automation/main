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


def calculate_profit_loss(payload):
    revenue = _dec(payload.get("revenue", 0))
    cogs = _dec(payload.get("cogs", 0))
    operating_expenses = _dec(payload.get("operatingExpenses", 0))
    other_income = _dec(payload.get("otherIncome", 0))
    other_expenses = _dec(payload.get("otherExpenses", 0))

    gross_profit = revenue - cogs
    operating_income = gross_profit - operating_expenses
    net_profit = operating_income + other_income - other_expenses

    return {
        "revenue": round_dec(revenue, 2),
        "cogs": round_dec(cogs, 2),
        "grossProfit": round_dec(gross_profit, 2),
        "operatingExpenses": round_dec(operating_expenses, 2),
        "operatingIncome": round_dec(operating_income, 2),
        "otherIncome": round_dec(other_income, 2),
        "otherExpenses": round_dec(other_expenses, 2),
        "netProfit": round_dec(net_profit, 2),
    }
