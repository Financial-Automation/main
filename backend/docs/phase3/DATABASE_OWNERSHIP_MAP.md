# Database Ownership Map (Phase 3)

| Collection / Model | Owning Module | Read-Only Consumers |
| :--- | :--- | :--- |
| `User` | `auth` | All authenticated routes |
| `Plan`, `Subscription` | `subscription` | `middleware/checkSubscription` |
| `Category`, `StockMovement` (+ Inventory items) | `inventory` | `reports`, `ai` |
| `Invoice`, `InvoiceSummary`, `InvoiceTemplate`, `InvoiceTemplateVersion`, `Customer`, `Sale` | `invoice` | `payments`, `reports`, `tax`, `ai` |
| `PurchaseInvoiceTemplate` (+ Purchase invoices) | `purchase-invoice` | `payments`, `reports`, `tax`, `ai` |
| `Payment` | `payments` | `invoice`, `purchase-invoice`, `reports` |
| `BookkeepingEntry` | `bookkeeping` | `reports`, `ai` |
| `JournalEntry`, `LedgerAccount` | `accounting` | `reports` |
| `GstTransaction` | `tax` | `reports` |
| `CashTransaction` | `reports` (cashflow) | `ai` |
| `BankTransaction` | `bank-reconciliation` | `reports` |
| `Employee`, `Payroll` | `payroll` | `reports`, `ai` |
| `CivilProject` | `civil` | `ai` |
| `ChatMessage` | `ai` | None |

**Rule:** Collection names and Mongoose schemas remain **100% unchanged** during migration.
