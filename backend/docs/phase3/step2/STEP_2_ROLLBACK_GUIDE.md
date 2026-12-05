# Step 2 Rollback Guide

If any issue arises from Step 2:
```bash
git revert HEAD
cd backend && npm test
```
This restores `backend/utils/authMiddleware.js` directly without affecting Step 1 (`166db4c6`) or any other module.
