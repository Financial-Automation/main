import "dotenv/config";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import User from "../models/User.js";

const run = async () => {
  // 1. Strict production guard
  if (process.env.NODE_ENV === "production") {
    console.error("❌ Blocked: seedDevOwner.js cannot run in production.");
    process.exit(1);
  }

  // 2. Local MongoDB only
  const mongoUri = process.env.DEV_MONGO_URI;
  if (!mongoUri || (!mongoUri.includes("127.0.0.1") && !mongoUri.includes("localhost"))) {
    console.error("❌ Blocked: DEV_MONGO_URI must point to a local MongoDB instance.");
    process.exit(1);
  }

  const email = (process.env.DEV_OWNER_EMAIL || "local5dec@gmail.com").trim().toLowerCase();
  const password = process.env.DEV_OWNER_PASSWORD || crypto.randomBytes(12).toString("base64url");

  try {
    await mongoose.connect(mongoUri);

    const existing = await User.findOne({ email });
    if (existing) {
      if (existing.role !== "owner") {
        existing.role = "owner";
        await existing.save();
        console.log(`✅ Updated existing local user (${email}) to role: "owner".`);
      } else {
        console.log(`ℹ️ Local owner account (${email}) already exists. No duplicate created.`);
      }
    } else {
      const hashedPassword = await bcrypt.hash(password, 10);
      await User.create({
        email,
        password: hashedPassword,
        name: "Local Dev Owner",
        role: "owner",
        subscriptionStatus: "active",
        subscriptionPlan: "lifetime",
      });
      console.log(`✅ Created local dev owner account: ${email}`);
      if (!process.env.DEV_OWNER_PASSWORD) {
        console.log(`🔑 Generated local-only password: ${password}`);
      } else {
        console.log("🔑 Password set from DEV_OWNER_PASSWORD in backend/.env");
      }
    }
  } catch (err) {
    console.error("❌ Seed error:", err.message);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
  }
};

run();
