from decimal import Decimal, ROUND_HALF_UP

ENGINE_VERSION = "1.0.0"

DEFAULT_SELLER_STATE = "tamil nadu"


def round_dec(val, decimals=2):
    d = Decimal(str(val if val is not None else 0))
    q = Decimal("10") ** (-decimals)
    return float(d.quantize(q, rounding=ROUND_HALF_UP))


def _dec(val):
    if val is None or val == "":
        return Decimal("0")
    return Decimal(str(val))


def normalize_state(state):
    return str(state or "").strip().lower()


def determine_is_inter_state(place_of_supply, seller_state="Tamil Nadu"):
    pos = normalize_state(place_of_supply)
    seller = normalize_state(seller_state or DEFAULT_SELLER_STATE)
    if not pos or not seller:
        return False
    return pos != seller


def calculate_line_item(item, is_inter_state=False):
    qty = max(_dec(item.get("quantity", 0)), Decimal("0"))
    unit_price = max(_dec(item.get("unitPrice", item.get("price", item.get("rate", 0)))), Decimal("0"))
    tax_rate = max(_dec(item.get("taxRate", item.get("gstRate", 0))), Decimal("0"))
    tax_mode = "inclusive" if (item.get("priceIncludesTax") or item.get("taxMode") == "inclusive") else "exclusive"
    discount_val = max(_dec(item.get("discount", 0)), Decimal("0"))
    discount_type = item.get("discountType", "percentage")

    gross = qty * unit_price
    if discount_type == "fixed":
        discount_amount = min(discount_val, gross)
    else:
        discount_amount = gross * (min(discount_val, Decimal("100")) / Decimal("100"))

    net_after_discount = max(gross - discount_amount, Decimal("0"))

    if tax_mode == "inclusive" and tax_rate > 0:
        taxable_amount = net_after_discount / (Decimal("1") + (tax_rate / Decimal("100")))
        tax_amount = net_after_discount - taxable_amount
    else:
        taxable_amount = net_after_discount
        tax_amount = taxable_amount * (tax_rate / Decimal("100"))

    if is_inter_state:
        cgst = Decimal("0")
        sgst = Decimal("0")
        igst = tax_amount
    else:
        cgst = tax_amount / Decimal("2")
        sgst = tax_amount / Decimal("2")
        igst = Decimal("0")

    line_total = taxable_amount + tax_amount

    return {
        "quantity": round_dec(qty, 4),
        "unitPrice": round_dec(unit_price, 2),
        "taxRate": round_dec(tax_rate, 2),
        "taxMode": tax_mode,
        "discount": round_dec(discount_val, 2),
        "discountType": discount_type,
        "discountAmount": round_dec(discount_amount, 2),
        "taxableAmount": round_dec(taxable_amount, 2),
        "cgstAmount": round_dec(cgst, 2),
        "sgstAmount": round_dec(sgst, 2),
        "igstAmount": round_dec(igst, 2),
        "cgst": round_dec(cgst, 2),
        "sgst": round_dec(sgst, 2),
        "igst": round_dec(igst, 2),
        "taxAmount": round_dec(tax_amount, 2),
        "total": round_dec(line_total, 2),
    }


def calculate_invoice_totals(payload):
    items = payload.get("items") or []
    is_inter_state = bool(payload.get("isInterState", False))
    shipping_charges = max(_dec(payload.get("shippingCharges", 0)), Decimal("0"))
    invoice_discount_val = max(_dec(payload.get("discount", 0)), Decimal("0"))
    invoice_discount_type = payload.get("discountType", "fixed")
    apply_round_off = bool(payload.get("applyRoundOff", False))

    calculated_items = []
    subtotal = Decimal("0")
    total_cgst = Decimal("0")
    total_sgst = Decimal("0")
    total_igst = Decimal("0")
    total_item_discount = Decimal("0")

    for item in items:
        calc = calculate_line_item(item, is_inter_state=is_inter_state)
        calculated_items.append({**item, **calc})
        subtotal += _dec(calc["taxableAmount"])
        total_cgst += _dec(calc["cgst"])
        total_sgst += _dec(calc["sgst"])
        total_igst += _dec(calc["igst"])
        total_item_discount += _dec(calc["discountAmount"])

    total_tax = total_cgst + total_sgst + total_igst

    if invoice_discount_type == "percentage":
        inv_discount_amount = subtotal * (min(invoice_discount_val, Decimal("100")) / Decimal("100"))
    else:
        inv_discount_amount = min(invoice_discount_val, subtotal)

    raw_grand_total = max(subtotal - inv_discount_amount + total_tax + shipping_charges, Decimal("0"))

    if apply_round_off:
        rounded_grand = raw_grand_total.quantize(Decimal("1"), rounding=ROUND_HALF_UP)
        round_off = rounded_grand - raw_grand_total
        grand_total = rounded_grand
    else:
        round_off = Decimal("0")
        grand_total = raw_grand_total

    return {
        "items": calculated_items,
        "subtotal": round_dec(subtotal, 2),
        "itemDiscount": round_dec(total_item_discount, 2),
        "invoiceDiscount": round_dec(inv_discount_amount, 2),
        "cgst": round_dec(total_cgst, 2),
        "sgst": round_dec(total_sgst, 2),
        "igst": round_dec(total_igst, 2),
        "totalTax": round_dec(total_tax, 2),
        "shippingCharges": round_dec(shipping_charges, 2),
        "roundOff": round_dec(round_off, 2),
        "grandTotal": round_dec(grand_total, 2),
        "isInterState": is_inter_state,
    }


def validate_and_recalculate_invoice(payload):
    seller_state = payload.get("sellerState", "Tamil Nadu")
    place_of_supply = payload.get("placeOfSupply", "")
    is_inter_state = determine_is_inter_state(place_of_supply, seller_state)
    result = calculate_invoice_totals({**payload, "isInterState": is_inter_state})
    paid_amount = max(_dec(payload.get("paidAmount", 0)), Decimal("0"))
    balance_due = max(_dec(result["grandTotal"]) - paid_amount, Decimal("0"))
    return {
        **result,
        "paidAmount": round_dec(paid_amount, 2),
        "balanceDue": round_dec(balance_due, 2),
    }
