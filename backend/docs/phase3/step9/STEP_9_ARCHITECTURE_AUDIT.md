# Step 9 Architecture Audit
- **Frontend (`src/`):** React + Vite + TypeScript; builds cleanly (`4.00s`, `0` TS errors).
- **Node.js (`backend/src/`):** Express 5, `config/`, `middleware/`, `modules/`, `integrations/python-engine/pythonBridge.js`.
- **Python (`backend/python-engine/`):** 9 `Decimal` (`ROUND_HALF_UP`) calculation engines + `dispatcher.py`.