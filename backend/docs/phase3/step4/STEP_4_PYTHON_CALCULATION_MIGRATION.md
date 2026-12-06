# Step 4 Python Calculation Migration

- Migrated `roundDec`, `determineIsInterState`, `calculateLineItem`, `calculateInvoiceTotals`, `validateAndRecalculateInvoice` to `backend/python-engine/invoice_engine.py` using `decimal.Decimal` (`ROUND_HALF_UP`).
- `POST /api/invoice/calculate` invokes `callPythonEngine("invoice", "validate_and_recalculate", req.body)`.
- `backend/utils/invoiceCalculator.js` retained as compatibility adapter for existing imports until all downstream callers migrate.
