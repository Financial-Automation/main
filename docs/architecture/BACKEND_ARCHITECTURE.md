# Backend Architecture
- `backend/server.js` → `backend/src/server.js` & `backend/src/app.js`
- `backend/src/config/{environment,database,integrations}.js`
- `backend/src/middleware/authMiddleware.js`
- `backend/src/modules/{inventory,invoice,purchase-invoice,bookkeeping,tax,reports,payroll,bank-reconciliation,fraud-detection,ai}/`
- `backend/routes/*` backward-compatible re-export shims.