# Step 10 Invoice Calculator Audit
- `src/utils/invoiceCalculator.ts` is used solely for non-authoritative live UI preview in `AutomationInvoice.tsx`.
- Authoritative Sales & Purchase Invoice persistence (`POST /create`, `PUT /:id`) and `POST /calculate` execute in Python `invoice_engine.py` (`Decimal`, `ROUND_HALF_UP`).