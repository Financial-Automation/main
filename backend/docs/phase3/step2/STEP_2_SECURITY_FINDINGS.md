# Step 2 Security Findings (Read-Only — Do Not Fix Silently)

1. **`/api/purchase-templates` Unprotected Mount:** In `src/app.js` (line 1497), `/api/purchase-templates` is mounted without `authenticateUser` or `checkSubscription`.
2. **Stale JWT on Role Change:** JWT carries role claims until token expiry; `authenticateUser` fetches `User` from DB, which mitigates deleted users, but role/permission sync behaviour must be preserved/documented.
3. **`JWT_SECRET` Dependency:** Missing `JWT_SECRET` causes runtime error on token sign/verify (observed during local setup).
