# Migration Sequence and Risk Analysis (Phase 3)

## Recommended Sequence
1. **Bootstrap & Config** (Low/Medium risk — establishes `src/` foundation)
2. **Auth & Subscription** (Medium risk — protects all downstream routes)
3. **Inventory** (Medium risk — foundation for Purchase & Sales)
4. **Invoice + Purchase Invoice + Payments** (High risk — migrate one at a time with full `npm test` gate)
5. **Bookkeeping + Accounting + Tax** (High risk — double-entry & GST integrity)
6. **Reports + Dashboard** (High risk — depends on all upstream modules)
7. **Payroll, Bank Rec, Fraud, Civil, AI** (Low/Medium risk — independent leaf modules)

## Rollback Strategy
- **1 Module = 1 Commit:** Never bundle two high-risk modules in one commit.
- **Instant Rollback:** If any regression test fails after a step, execute `git revert <commit>` and re-run `npm test`.
- **Zero-Downtime Contracts:** All existing `/api/*` URLs, HTTP methods, status codes, and JSON keys remain unchanged.
