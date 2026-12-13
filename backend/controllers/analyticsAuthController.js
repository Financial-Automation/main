import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { isOwnerUser } from "../utils/authMiddleware.js";

const COOKIE_NAME = "analytics_token";
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_FAILED_ATTEMPTS = 5;

const failedAttemptsByIp = new Map();

const getClientIp = (req) => {
  const fwd = req.headers["x-forwarded-for"];
  if (typeof fwd === "string" && fwd.length > 0) {
    return fwd.split(",")[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || "unknown";
};

const isRateLimited = (ip) => {
  const entry = failedAttemptsByIp.get(ip);
  if (!entry) return false;
  if (Date.now() - entry.firstAttemptAt > RATE_LIMIT_WINDOW_MS) {
    failedAttemptsByIp.delete(ip);
    return false;
  }
  return entry.count >= MAX_FAILED_ATTEMPTS;
};

const recordFailedAttempt = (ip) => {
  const now = Date.now();
  const entry = failedAttemptsByIp.get(ip);
  if (!entry || now - entry.firstAttemptAt > RATE_LIMIT_WINDOW_MS) {
    failedAttemptsByIp.set(ip, { count: 1, firstAttemptAt: now });
  } else {
    entry.count += 1;
  }
};

const clearFailedAttempts = (ip) => {
  failedAttemptsByIp.delete(ip);
};

const getCookieOptions = () => ({
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/api/analytics",
  maxAge: SESSION_TTL_MS,
});

export const analyticsLogin = async (req, res) => {
  const ip = getClientIp(req);

  if (isRateLimited(ip)) {
    return res.status(429).json({
      error: "Too many failed login attempts. Please try again in 15 minutes.",
    });
  }

  const { identifier, email, password } = req.body || {};
  const loginId = String(identifier || email || "").trim();

  if (!loginId || !password || typeof password !== "string") {
    return res.status(400).json({ error: "Username/email and password are required." });
  }

  try {
    const user = await User.findOne({
      $or: [
        { email: loginId.toLowerCase() },
        { name: loginId },
      ],
    });

    if (!user || !user.password) {
      recordFailedAttempt(ip);
      return res.status(401).json({ error: "Invalid credentials." });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      recordFailedAttempt(ip);
      return res.status(401).json({ error: "Invalid credentials." });
    }

    if (!isOwnerUser(user)) {
      recordFailedAttempt(ip);
      return res.status(403).json({ error: "Forbidden: You do not have Analytics access." });
    }

    const secret = process.env.JWT_SECRET;
    if (!secret) {
      return res.status(500).json({ error: "Server configuration error." });
    }

    clearFailedAttempts(ip);

    const token = jwt.sign(
      { id: user._id.toString(), scope: "analytics" },
      secret,
      { expiresIn: "8h" }
    );

    res.cookie(COOKIE_NAME, token, getCookieOptions());

    return res.json({
      authenticated: true,
      user: {
        email: user.email,
        name: user.name || "Owner",
        role: user.role,
      },
    });
  } catch (error) {
    console.error("Analytics login error:", error);
    return res.status(500).json({ error: "Login failed. Please try again." });
  }
};

export const analyticsLogout = (req, res) => {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/analytics",
  });
  return res.json({ authenticated: false, message: "Logged out" });
};

export const analyticsSession = (req, res) => {
  const user = req.analyticsUser;
  return res.json({
    authenticated: true,
    user: {
      email: user.email,
      name: user.name || "Owner",
      role: user.role,
    },
  });
};
