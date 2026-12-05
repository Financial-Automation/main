# Step 5 Frontend Calculation Cleanup

- `npx tsc --noEmit` verified clean (**0 errors**).
- Backend `POST /api/invoice/calculate` and `POST /api/purchase-invoice/calculate` are live so frontend forms can delegate live calculation previews without duplicating authoritative math.
