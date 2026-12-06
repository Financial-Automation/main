# Golden Baseline Results (Phase 2)

## 1. Existing Suite Baseline (`npm test`)
- **Total:** 131 tests
- **Passed:** 130
- **Failed:** 1 (`test/aiChatbotKeyVerification.test.js:95` — missing `GEMINI_API_KEY` in local `.env`)
- **Confirmed Behaviour Locked:**
  - `Total Payables` & `Total Receivables` match authoritative dashboard metrics.
  - `Net Profit` matches Profit & Loss calculation.
  - Incremental payments immediately reduce `balanceDue` and update invoice status.
  - Multi-tenant isolation prevents Company B data from leaking to Company A.
  - Hallucination guard rejects unsupported monetary figures (`422`).

## 2. Known Defects Documented Separately (Not Modified in Phase 2)
- `PurchaseInvoice` validation error when `paymentMethod: 'credit'` is sent (enum mismatch).
- `/api/purchase-templates` in `server.js` (line 1497) is mounted without `authenticateUser` / `checkSubscription`.
