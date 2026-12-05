# Step 5 Rollback Guide

```bash
git revert HEAD
cd backend && npm test
```
Restores `purchaseInvoiceRoutes.js` and Step 4 `invoice.routes.js` without affecting Steps 1–3.
