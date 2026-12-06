# Step 4 Implementation Report — Sales Invoice & Python Engine

- **Created:**
  - `backend/python-engine/invoice_engine.py` — `Decimal` (`ROUND_HALF_UP`) invoice & GST calculation engine
  - `backend/python-engine/dispatcher.py` — JSON `stdin`/`stdout` dispatcher
  - `backend/src/integrations/python-engine/pythonBridge.js` — Node-to-Python bridge (`5000ms` timeout, 1 transient retry, fail-safe errors)
  - `backend/src/modules/invoice/invoice.routes.js` — Modularized 14 endpoints + `POST /calculate` Python endpoint
  - `backend/test/step4InvoiceParity.test.js` — Node/Python parity & bridge failure tests
- **Modified:**
  - `backend/routes/invoiceRoutes.js` — Re-export shim (`export { default }` & `export *`)
