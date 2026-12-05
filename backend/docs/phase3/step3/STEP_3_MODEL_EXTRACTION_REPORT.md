# Step 3 Model Extraction Report

- `InventoryItem` extracted from `routes/inventoryRoutes.js` into `backend/models/InventoryItem.js` using `mongoose.models.InventoryItem || mongoose.model("InventoryItem", inventorySchema)`.
- Exact schema fields, defaults, `{ userId: 1, lastUpdated: -1 }` index, and MongoDB collection name preserved.
- Load-order fragility eliminated across `purchaseInvoiceRoutes.js`, `invoiceRoutes.js`, and `financeAggregator.js`.
