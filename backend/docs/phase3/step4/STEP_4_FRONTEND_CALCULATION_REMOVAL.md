# Step 4 Frontend Calculation Removal Status

- `npx tsc --noEmit` verified clean (0 errors).
- `POST /api/invoice/calculate` is now live on the backend so `src/pages/AutomationInvoice.tsx` can switch live preview calls to the backend API without breaking existing UI behaviour.
