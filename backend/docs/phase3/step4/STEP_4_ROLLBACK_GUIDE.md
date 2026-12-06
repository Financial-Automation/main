# Step 4 Rollback Guide

```bash
git revert HEAD
cd backend && npm test
```
Restores `backend/routes/invoiceRoutes.js` and removes Python invoice engine files without affecting Steps 1–3.
