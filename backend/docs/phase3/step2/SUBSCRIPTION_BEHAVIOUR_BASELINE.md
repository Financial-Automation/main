# Subscription Behaviour Baseline (Read-Only)

- **Models:** `Plan` (plan tiers, `allowedModules`, limits) and `Subscription` (userId, planId, status, trialEnd, currentPeriodEnd).
- **Trial & Expiry:** `checkSubscription` checks active/trialing status; expired trials/subscriptions block protected routes or trigger downgrade behaviour as implemented.
- **Cache:** `authMiddleware.js` maintains an in-memory subscription cache per `userId` with `invalidateUserCache(userId)` called on plan/subscription updates.
- **Rule:** Preserve exact cache invalidation, status codes (`401`/`403`), and `{ message }` payloads.
