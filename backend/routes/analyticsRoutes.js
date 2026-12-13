import express from "express";
import { authenticateUser, requireAnalyticsAuth } from "../utils/authMiddleware.js";
import {
  trackAnalyticsEvent,
  getAnalyticsDashboard,
} from "../controllers/analyticsController.js";
import {
  analyticsLogin,
  analyticsLogout,
  analyticsSession,
} from "../controllers/analyticsAuthController.js";

const router = express.Router();

// Independent Analytics authentication endpoints (no public registration)
router.post("/login", analyticsLogin);
router.post("/logout", analyticsLogout);
router.get("/me", requireAnalyticsAuth, analyticsSession);

// Authenticated main-app users can record lightweight usage events
router.post("/track", authenticateUser, trackAnalyticsEvent);

// Strictly Analytics-authenticated owner-only dashboard data
router.get("/dashboard", requireAnalyticsAuth, getAnalyticsDashboard);

export default router;
