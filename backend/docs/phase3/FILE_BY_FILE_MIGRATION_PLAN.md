# File-by-File Migration Plan (Phase 3)

| Step | Source File(s) | Target File(s) | Behaviour Preserved | Risk |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `server.js` (env, DB, middleware) | `src/config/*`, `src/middleware/*`, `src/app.js`, `src/server.js` | Identical port, CORS, DB guard, auth/sub checks | Medium |
| 2 | `routes/authRoutes.js`, inline auth/sub in `server.js` | `src/modules/auth/*`, `src/modules/subscription/*` | Identical JWT payload, trial/plan rules | Medium |
| 3 | `routes/inventoryRoutes.js` | `src/modules/inventory/*` | Stock CRUD, `StockMovement` audit | Medium |
| 4 | `routes/invoiceRoutes.js`, `utils/invoiceCalculator.js` | `src/modules/invoice/*` | GST split, discounts, totals, PDF templates | **High** |
| 5 | `routes/purchaseInvoiceRoutes.js` | `src/modules/purchase-invoice/*` | Supplier payables, ITC, stock updates | **High** |
| 6 | Payment handlers in invoice/purchase routes | `src/modules/payments/*` | Partial/full payments, `balanceDue` | **High** |
| 7 | `routes/bookkeepingRoutes.js`, `utils/bookkeepingHelper.js`, `utils/accountingEngine.js` | `src/modules/bookkeeping/*`, `src/modules/accounting/*` | Double-entry journals, automated entries | **High** |
| 8 | `routes/taxRoutes.js`, `utils/financeAggregator.js` | `src/modules/tax/*`, `src/modules/reports/*` | Output GST, ITC, P&L, Balance Sheet, Cash Flow, Ratios, Dashboard | **High** |
| 9 | `payrollRoutes.js`, `bankReconciliationRoutes.js`, `fraudDetectionRoutes.js`, `civil*Routes.js`, `aiRoutes.js` | Respective `src/modules/*` | Existing endpoints & AI CFO tools | Low–Medium |

**Per-Step Gate:** Run `npm test` before and after each step. Rollback via `git revert <step-commit>`.
