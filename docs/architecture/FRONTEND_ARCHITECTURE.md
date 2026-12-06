# Frontend Architecture
- Root `src/` is preserved for Vite (`vite.config.ts`, `tsconfig.json`, `.github/workflows/deploy.yml` compatibility).
- `src/pages/inventory/inventoryConstants.ts` extracted from `src/pages/Inventory.tsx`; purchase totals delegate to `POST /api/purchase-invoice/calculate`.
- `src/utils/invoiceCalculator.ts` remains as non-authoritative UI preview only.