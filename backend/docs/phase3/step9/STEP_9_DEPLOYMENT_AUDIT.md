# Step 9 Deployment Audit
- Verified `backend/ecosystem.config.cjs`, `backend/ecosystem.staging.cjs`, `.github/workflows/deploy.yml`, and `.github/workflows/feature-ci.yml`.
- Production requires `PRO_MONGO_URI`, `JWT_SECRET`, and `GEMINI_API_KEY` in server `.env`, plus `python3` available on `PATH`.