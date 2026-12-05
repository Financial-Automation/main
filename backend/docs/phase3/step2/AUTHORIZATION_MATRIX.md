# Authorization Matrix (Read-Only)

| Role / State | Auth (`authenticateUser`) | Subscription (`checkSubscription`) | Module (`checkModuleAccess`) |
| :--- | :--- | :--- | :--- |
| Unauthenticated / Invalid JWT | `401` | N/A | N/A |
| `admin` (active/trial) | Allowed | Allowed | Checked against `Plan.allowedModules` |
| `store` / In-Store user | Allowed | Checked against parent/store subscription | Restricted by plan & role rules |
| Expired Subscription | Allowed | `403` (blocked) | Blocked |
| Cross-tenant (`userId` mismatch) | Isolated by `req.user.id` filter in queries | N/A | N/A |
