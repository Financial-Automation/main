# Step 2 Golden Test Plan

1. **Registration & Login:** Valid registration/login returns JWT; invalid credentials return `401`.
2. **JWT Validation:** Missing, malformed, or expired token returns `401`.
3. **Roles:** `admin` vs `store` role preservation in `req.user`.
4. **Subscription & Module Access:** Active/trial allowed; expired subscription returns `403`; restricted module returns `403`.
5. **Cross-Tenant Isolation:** User A cannot read/modify User B's records.
