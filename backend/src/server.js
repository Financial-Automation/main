import "./config/environment.js";
import mongoose from "mongoose";
import { PORT, HOST } from "./config/environment.js";
import { connectDatabase, scheduleReconnect } from "./config/database.js";
import { validateGeminiConfig } from "../utils/geminiClient.js";
import app from "./app.js";

export async function startServer() {
  try {
    const connected = await connectDatabase();
    if (!connected) {
      console.warn("⚠️ Initial database connection not ready. Will retry in background.");
      scheduleReconnect();
    }
  } catch (error) {
    console.warn("⚠️ Database connection error during startup:", error.message);
    scheduleReconnect();
  }

  const server = app.listen(PORT, HOST, () => {
    console.log(`🚀 Financial Backend running on http://${HOST}:${PORT}`);
    console.log(`🌐 Production URL: https://software.saaiss.in`);
    console.log(`❤️  Health check: http://localhost:${PORT}/api/health`);
    const geminiCfg = validateGeminiConfig();
    console.log(
      `🤖 Gemini Config: configured=${geminiCfg.configured} key=${geminiCfg.keyPreview} model=${geminiCfg.configuredModel} apiVersion=${geminiCfg.apiVersion}`
    );
    for (const warning of geminiCfg.warnings) {
      console.warn(`⚠️  Gemini Config Warning: ${warning}`);
    }
    if (process.send) {
      process.send("ready");
    }
  });

  const gracefulShutdown = (signal) => {
    console.log(`\n🛑 Received ${signal}. Starting graceful shutdown...`);
    server.close(async () => {
      console.log("🏽 HTTP server closed. Closing MongoDB connection...");
      try {
        await mongoose.connection.close(false);
        console.log("🏽 MongoDB connection closed successfully.");
      } catch (err) {
        console.error("⚠️ Error closing MongoDB connection during shutdown:", err);
      }
      process.exit(0);
    });

    setTimeout(() => {
      console.error("⚠️ Forcefully shutting down after 10s timeout.");
      process.exit(1);
    }, 10000).unref();
  };

  process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
  process.on("SIGINT", () => gracefulShutdown("SIGINT"));

  server.on("error", (err) => {
    if (err.code === "EADDRINUSE") {
      console.error(`❌ Port ${PORT} is already in use. Kill the process using it and restart.`);
      console.error(`   Run: lsof -ti:${PORT} | xargs kill -9`);
      process.exit(1);
    } else {
      console.error("❌ Server error:", err);
      process.exit(1);
    }
  });

  return server;
}
