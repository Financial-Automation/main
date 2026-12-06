# Step 10 Security Remediation
- **Finding Checked:** `/api/purchase-templates` in `src/app.js` (line 1497).
- **Verified Resolution:** `backend/routes/purchaseInvoiceTemplateRoutes.js` already enforces `verifyToken` JWT authentication on all 7 endpoints (`GET /`, `GET /:id`, `POST /`, `PUT /:id`, `DELETE /:id`, `POST /:id/duplicate`, `POST /:id/set-default`). No unprotected endpoints exist.