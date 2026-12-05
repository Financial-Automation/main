# Existing Test Coverage Report (Phase 2)

## Test Runner & Command
- **Command:** `cd backend && npm test` (`node --test --test-concurrency=1 test/*.test.js`)
- **Database:** Uses `mongodb-memory-server` for isolated in-memory MongoDB tests (no production DB dependency).
- **Latest Baseline Run:** **131 tests total | 130 passed | 1 failed** (duration: ~10.9s).
- **Single Failure:** `test/aiChatbotKeyVerification.test.js` (`Test A — Configuration`) failed solely because `GEMINI_API_KEY` is not set in local `backend/.env`.

## Test Files Inventory (`backend/test/`)
| File | Focus Area | External Dependencies |
| :--- | :--- | :--- |
| `invoiceCalculator.test.js` | Line item, GST (CGST/SGST/IGST), discount, rounding | None (pure unit) |
| `invoiceIncrementalPayment.test.js` | Incremental/partial payment & balance updates | In-memory MongoDB |
| `invoicePaymentReconciliation.test.js` | Payment reconciliation & status transitions | In-memory MongoDB |
| `aiCfoFullSuite.test.js` | AI CFO tools, payables, receivables, P&L, inventory, payroll, ratios, cash flow | In-memory MongoDB |
| `aiChatbotKeyVerification.test.js` | Gemini client config, key masking, health check | `GEMINI_API_KEY` env var |
| `applicationKnowledge.test.js` | Application Q&A & workflow explanations | In-memory MongoDB |
| `cfoChatDirectGemini.test.js` | Direct Gemini CFO chat integration | `GEMINI_API_KEY` (optional/mocked) |
| `financialAssistant.test.js` | Financial assistant intent classification & metrics | In-memory MongoDB |
| `masterEngineeringAudit.test.js` | Cross-module engineering audit scenarios | In-memory MongoDB |
| `phase9AuditAndAccuracy.test.js` | Deterministic CFO scenarios (D1–D28) & hallucination guard | In-memory MongoDB |
| `shreeAndalChatbot.test.js` | Chatbot domain Q&A | In-memory MongoDB |
| `twelveMandatoryQuestions.test.js` | 16 mandatory user workflow & metric questions | In-memory MongoDB |

## Missing Coverage Gaps (To Protect Before Phase 3+)
1. **Auth & Tenant Isolation:** JWT role preservation (`admin` vs `store`) and cross-tenant data isolation on every route.
2. **Subscription & Module Access:** Expired subscription blocking and plan-level `checkModuleAccess` enforcement.
3. **Purchase Invoice Validation:** `paymentMethod` enum handling (e.g., `credit`), stock creation/update, and supplier payable creation.
4. **Invoice Cancellation & Reversal:** Reversal of stock movements, bookkeeping entries, and receivables without deleting audit history.
5. **End-to-End Golden Chain:** Single integrated test running `Purchase → Inventory → Sales Invoice → Payment → Bookkeeping → COGS → P&L → Balance Sheet → Cash Flow → Ratios → Dashboard`.
