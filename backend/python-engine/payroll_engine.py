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


def calculate_payroll(payload):
    basic = _dec(payload.get("basicSalary", 0))
    hra = _dec(payload.get("hra", 0))
    allowances = _dec(payload.get("allowances", 0))
    bonus = _dec(payload.get("bonus", 0))
    pf = _dec(payload.get("pf", 0))
    esi = _dec(payload.get("esi", 0))
    tds = _dec(payload.get("tds", 0))
    other_deductions = _dec(payload.get("otherDeductions", 0))

    gross_salary = basic + hra + allowances + bonus
    total_deductions = pf + esi + tds + other_deductions
    net_salary = max(gross_salary - total_deductions, Decimal("0"))

    return {
        "grossSalary": round_dec(gross_salary, 2),
        "totalDeductions": round_dec(total_deductions, 2),
        "netSalary": round_dec(net_salary, 2),
    }
