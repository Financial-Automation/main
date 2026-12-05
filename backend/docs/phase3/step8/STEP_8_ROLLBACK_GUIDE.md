# Step 8 Rollback Guide
```bash
git revert HEAD
cd backend && npm test
```
Restores `payrollRoutes.js`, `bankReconciliationRoutes.js`, `fraudDetectionRoutes.js`, and `aiRoutes.js` without affecting Steps 1–7.