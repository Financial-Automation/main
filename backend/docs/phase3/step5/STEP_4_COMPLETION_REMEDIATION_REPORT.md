# Step 4 Completion Remediation Report

- `backend/src/modules/invoice/invoice.routes.js` `POST /create` and `PUT /:id` now route authoritative calculations through `callPythonEngine("invoice", "validate_and_recalculate", ...)` instead of `utils/invoiceCalculator.js`.
- `backend/utils/invoiceCalculator.js` is retained only for unit/parity test comparison (`invoiceCalculator.test.js`, `step4InvoiceParity.test.js`).
