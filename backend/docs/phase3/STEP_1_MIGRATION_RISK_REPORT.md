# Step 1 Migration Risk Report

## Identified Risks & Mitigations
1. **Risk: `npm start` / `nodemon server.js` breaking if `backend/server.js` is moved.**
   - **Mitigation:** Keep `backend/server.js` as a thin bootstrapper importing `./src/server.js` so `package.json` (`node server.js`) needs zero changes.
2. **Risk: Inline routes inside `backend/server.js` (auth, subscription, dashboard, health).**
   - **Mitigation:** In Step 1, keep inline routes intact in `src/app.js` (or mount them identically) and move them only in Step 2.
3. **Risk: Middleware / route order drift.**
   - **Mitigation:** Preserve exact line-by-line order from `SERVER_BOOTSTRAP_BEHAVIOUR_BASELINE.md`.
4. **Rollback:** Single commit for Step 1; `git revert <commit>` restores original `backend/server.js` immediately.
