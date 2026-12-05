# Step 5 Inventory & Bookkeeping Integration

- `purchaseInvoice.routes.js` preserves `InventoryItem` stock creation/increase on `POST /create` & `PUT /:id`, stock reversal on `DELETE /:id`, `bookkeepingHelper` automated entries, and `invalidateFinanceCache`.
