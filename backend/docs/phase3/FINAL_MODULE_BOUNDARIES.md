# Final Module Boundaries (Phase 3)

| Module | Owned Responsibilities | API Prefix(es) |
| :--- | :--- | :--- |
| `auth` | Login, register, store auth, password reset | `/api/auth/*` |
| `subscription` | Plans, Razorpay checkout, trial, module gating | `/api/subscription/*`, `/api/plans/*` |
| `inventory` | Stock items, categories, stock movements | `/api/inventory/*` |
| `invoice` | Sales invoices, PDF/templates, summaries | `/api/invoice/*`, `/api/invoice-summary/*`, `/api/invoice-templates/*`, `/api/customers/*` |
| `purchase-invoice` | Purchase bills, supplier payables, templates | `/api/purchase-invoice/*`, `/api/purchase-templates/*` |
| `payments` | Incremental & full payments, reconciliation | `/api/invoice/:id/payment`, `/api/purchase-invoice/:id/payment` |
| `bookkeeping` | Automated & manual bookkeeping entries | `/api/bookkeeping/*` |
| `accounting` | Chart of accounts, journal entries, COGS | Internal service (`accountingEngine`) |
| `tax` | GST analytics, ITC, Net GST Payable | `/api/tax/*` |
| `reports` | P&L, Balance Sheet, Cash Flow, Ratios, Dashboard | `/api/profitloss/*`, `/api/balance/*`, `/api/cashflow*`, `/api/financial-ratios/*`, `/api/dashboard/*` |
| `payroll` | Employees & payroll runs | `/api/payroll/*` |
| `bank-reconciliation` | Bank statements & matching | `/api/bank-reconciliation/*` |
| `fraud-detection` | Anomaly & fraud checks | `/api/fraud-detection/*` |
| `civil` | Civil engineering projects & schedules | `/api/civil/*`, `/api/civil-engineering/*` |
| `ai` | AI CFO, Q&A, scanned docs | `/api/ai/*`, `/api/scanned-docs/*` |

**Boundary Rule:** Cross-module reads/writes must go through the owning module's `service` interface, never direct Mongoose calls to another module's collection.
