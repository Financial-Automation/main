import express from "express";
import { authenticateUser, requireOwner } from "../utils/authMiddleware.js";
import {
  trackAnalyticsEvent,
  getAnalyticsDashboard,
} from "../controllers/analyticsController.js";

const router = express.Router();

// Authenticated users can record lightweight usage events
router.post("/track", authenticateUser, trackAnalyticsEvent);

// Strictly owner-only analytics dashboard data
router.get("/dashboard", authenticateUser, requireOwner, getAnalyticsDashboard);

export default router;
