# Step 5 — Purchase Invoice Data Flow (Read-Only)

1. **Create (`POST /create`):** Saves `PurchaseInvoice`, creates/increments `InventoryItem` stock (if not draft), posts automated bookkeeping entry, invalidates finance cache.
2. **Update (`PUT /:id`):** Updates `PurchaseInvoice`, adjusts `InventoryItem` stock, updates bookkeeping & cache.
3. **Payment (`POST /:id/payment`):** Records supplier payment, updates `paid` / `balance` / `status`, invalidates cache.
4. **Delete (`DELETE /:id`):** Reverses `InventoryItem` stock added by non-draft purchase, removes automated bookkeeping entry, invalidates cache.
