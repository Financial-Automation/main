# Step 5 Python Calculation Report

- `backend/python-engine/dispatcher.py` now routes both `invoice` and `purchase` engines to `invoice_engine.py` (`Decimal` with `ROUND_HALF_UP`).
- `POST /api/purchase-invoice/calculate` exposes authoritative Python purchase calculation to the frontend.
