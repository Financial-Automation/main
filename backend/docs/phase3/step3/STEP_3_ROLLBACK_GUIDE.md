# Step 3 Rollback Guide

To roll back Step 3 on `backend-restructure`:
```bash
git revert HEAD
cd backend && npm test
```
This restores the inline `InventoryItem` model and `routes/inventoryRoutes.js` without affecting Steps 1 or 2.
