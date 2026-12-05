# Step 4 — API & Database Compatibility (Read-Only)

All 14 `/api/invoice/*` endpoints (`GET /public/:id`, `POST /create`, `GET /all`, `GET /receivables-payables`, `GET /search`, `GET /:id`, `GET /number/:invoiceNumber`, `PUT /:id`, `DELETE /:id`, `PATCH /:id/status`, `GET /stats/overview`, `GET /reports/generate`, `GET /overdue`, `POST /bulk/update`) and `Invoice` Mongoose schema must remain **100% unchanged**.
