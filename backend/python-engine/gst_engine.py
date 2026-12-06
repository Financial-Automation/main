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


def calculate_gst_summary(payload):
    sales = payload.get("sales") or []
    purchases = payload.get("purchases") or []

    out_cgst = sum((_dec(s.get("cgst", 0)) for s in sales), Decimal("0"))
    out_sgst = sum((_dec(s.get("sgst", 0)) for s in sales), Decimal("0"))
    out_igst = sum((_dec(s.get("igst", 0)) for s in sales), Decimal("0"))
    total_output_gst = out_cgst + out_sgst + out_igst

    in_cgst = sum((_dec(p.get("cgst", 0)) for p in purchases), Decimal("0"))
    in_sgst = sum((_dec(p.get("sgst", 0)) for p in purchases), Decimal("0"))
    in_igst = sum((_dec(p.get("igst", 0)) for p in purchases), Decimal("0"))
    total_input_gst = in_cgst + in_sgst + in_igst

    net_gst_payable = max(total_output_gst - total_input_gst, Decimal("0"))

    return {
        "outputCgst": round_dec(out_cgst, 2),
        "outputSgst": round_dec(out_sgst, 2),
        "outputIgst": round_dec(out_igst, 2),
        "totalOutputGst": round_dec(total_output_gst, 2),
        "inputCgst": round_dec(in_cgst, 2),
        "inputSgst": round_dec(in_sgst, 2),
        "inputIgst": round_dec(in_igst, 2),
        "totalInputGst": round_dec(total_input_gst, 2),
        "netGstPayable": round_dec(net_gst_payable, 2),
    }
