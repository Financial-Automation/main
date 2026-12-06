# Step 4 API Compatibility Report

All 14 existing `/api/invoice/*` endpoints preserve exact HTTP methods, URLs, request/response contracts, status codes, and `authenticateUser` + `checkSubscription` + `checkModuleAccess("invoice")` middleware.
