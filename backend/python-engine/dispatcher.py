import json
import sys
from invoice_engine import (
    ENGINE_VERSION,
    calculate_line_item,
    calculate_invoice_totals,
    validate_and_recalculate_invoice,
)
from bookkeeping_engine import calculate_summary, validate_journal_balance
from gst_engine import calculate_gst_summary
from profit_loss_engine import calculate_profit_loss
from balance_sheet_engine import calculate_balance_sheet
from cash_flow_engine import calculate_cash_flow
from financial_ratios_engine import calculate_financial_ratios
from payroll_engine import calculate_payroll
from bank_reconciliation_engine import reconcile_transactions
from fraud_detection_engine import score_transaction


def main():
    try:
        raw = sys.stdin.read()
        if not raw or not raw.strip():
            print(json.dumps({"ok": False, "error": {"code": "EMPTY_INPUT", "message": "Empty stdin payload"}}))
            return

        req = json.loads(raw)
        engine = req.get("engine")
        action = req.get("action")
        payload = req.get("payload") or {}

        if engine in ("invoice", "purchase"):
            if action == "calculate_line_item":
                data = calculate_line_item(payload.get("item", {}), bool(payload.get("isInterState", False)))
            elif action == "calculate_totals":
                data = calculate_invoice_totals(payload)
            elif action == "validate_and_recalculate":
                data = validate_and_recalculate_invoice(payload)
            else:
                print(json.dumps({"ok": False, "error": {"code": "UNKNOWN_ACTION", "message": f"Unknown action: {action}"}}))
                return
        elif engine == "bookkeeping":
            if action == "calculate_summary":
                data = calculate_summary(payload)
            elif action == "validate_journal_balance":
                data = validate_journal_balance(payload)
            else:
                print(json.dumps({"ok": False, "error": {"code": "UNKNOWN_ACTION", "message": f"Unknown action: {action}"}}))
                return
        elif engine == "gst":
            if action == "calculate_gst_summary":
                data = calculate_gst_summary(payload)
            else:
                print(json.dumps({"ok": False, "error": {"code": "UNKNOWN_ACTION", "message": f"Unknown action: {action}"}}))
                return
        elif engine == "profit_loss":
            data = calculate_profit_loss(payload)
        elif engine == "balance_sheet":
            data = calculate_balance_sheet(payload)
        elif engine == "cash_flow":
            data = calculate_cash_flow(payload)
        elif engine == "financial_ratios":
            data = calculate_financial_ratios(payload)
        elif engine == "payroll":
            data = calculate_payroll(payload)
        elif engine == "bank_reconciliation":
            data = reconcile_transactions(payload)
        elif engine == "fraud_detection":
            data = score_transaction(payload)
        else:
            print(json.dumps({"ok": False, "error": {"code": "UNKNOWN_ENGINE", "message": f"Unknown engine: {engine}"}}))
            return

        print(json.dumps({"ok": True, "version": ENGINE_VERSION, "data": data}))
    except Exception as exc:
        print(json.dumps({"ok": False, "error": {"code": "PYTHON_ENGINE_ERROR", "message": str(exc)}}))


if __name__ == "__main__":
    main()
