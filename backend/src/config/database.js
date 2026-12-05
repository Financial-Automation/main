import mongoose from "mongoose";
import { isDevelopment, blockProdFallback, mongoUri } from "./environment.js";

export async function connectDatabase() {
  console.log(`🔧 Environment: ${isDevelopment ? "Development" : "Production"}`);
  console.log(`🔧 Primary MongoDB: ${isDevelopment ? "Local Database" : "Cloud Database"}`);
  console.log(`🛡️  Fail-Closed Guard (BLOCK_PROD_FALLBACK): ${blockProdFallback ? "Enabled" : "Disabled"}`);

  const mongoOptions = {
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 45000,
  };

  try {
    await mongoose.connect(mongoUri, mongoOptions);
    console.log("✅ MongoDB Connected Successfully");
    console.log(`📍 Database: ${mongoose.connection.host}`);
    return true;
  } catch (err) {
    console.error(`❌ Primary MongoDB Connection Failed: ${err.message}`);
    if (isDevelopment && !blockProdFallback && process.env.PRO_MONGO_URI) {
      await mongoose.connect(process.env.PRO_MONGO_URI, mongoOptions);
      console.log("✅ Fallback Cloud MongoDB Connected");
      return true;
    }
    return false;
  }
}

export function scheduleReconnect(delayMs = 5000) {
  console.log(`🔄 Scheduling MongoDB reconnect in ${delayMs / 1000} seconds...`);
  setTimeout(() => {
    connectDatabase().catch(() => {});
  }, delayMs).unref();
}
