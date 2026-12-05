# Step 6 Python Engine Architecture

- `bookkeeping_engine.py`: `calculate_summary`, `validate_journal_balance` using `decimal.Decimal` (`ROUND_HALF_UP`).
- `gst_engine.py`: `calculate_gst_summary` (`outputCgst`, `outputSgst`, `outputIgst`, `totalOutputGst`, `totalInputGst`, `netGstPayable`).
- `dispatcher.py`: Unified JSON `stdin`/`stdout` dispatch for `invoice`, `purchase`, `bookkeeping`, and `gst`.
