# System Architecture
- **Frontend (`src/`):** React + Vite + TypeScript presentation layer (`npx tsc --noEmit` 0 errors, `vite build` clean).
- **Backend (`backend/src/`):** Node.js + Express 5 API, JWT auth, subscription/module gating, MongoDB/Mongoose persistence, and `pythonBridge.js`.
- **Python Engine (`backend/python-engine/`):** Authoritative `Decimal` (`ROUND_HALF_UP`) calculation layer via `dispatcher.py`.