# Python Engine Architecture (Phase 3)

## 1. Communication Mechanism
- **Bridge:** `backend/src/integrations/python-engine/pythonBridge.js` spawns `python3` (or persistent worker) executing `python-engine/dispatcher.py` via `stdin`/`stdout` JSON.
- **Timeout:** Default `5000ms` per calculation call; kills child process on timeout and returns structured error.
- **Retry Policy:** 1 automatic retry only on transient spawn/EOF errors (never retry on validation/schema errors).

## 2. Request & Response Contracts
- **Request:** `{ "engine": "invoice", "action": "calculate_totals", "version": "1.0.0", "payload": { ... } }`
- **Response:** `{ "ok": true, "version": "1.0.0", "data": { ... } }` or `{ "ok": false, "error": { "code": "...", "message": "..." } }`

## 3. Decimal Serialization & Validation
- All monetary inputs serialized as **strings or exact numbers**, parsed inside Python using `decimal.Decimal(str(val))` with `ROUND_HALF_UP` to 2 decimal places.
- Outputs returned as rounded `float`/`str` matching existing Node.js API contracts.

## 4. Calculation Versioning & Parity Testing
- Every engine exports `ENGINE_VERSION`.
- Before switching any route to Python, parity tests must compare `Node.js` vs `Python` outputs across all Phase 2 golden cases with **0.00 variance**.
