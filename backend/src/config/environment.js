import dotenv from "dotenv";
import path from "path";
import fs from "fs";
import dns from "dns";
import { fileURLToPath } from "url";

// Ensure DNS resolves MongoDB Atlas SRV records and Google APIs reliably across all network environments
try {
  dns.setServers(["8.8.8.8", "1.1.1.1"]);
  dns.setDefaultResultOrder("ipv4first");
} catch (dnsErr) {
  console.warn("DNS server configuration fallback:", dnsErr.message);
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const backendRoot = path.resolve(__dirname, "../..");
const backendEnvPath = path.resolve(backendRoot, ".env");

dotenv.config({ path: backendEnvPath });
dotenv.config({ path: path.resolve(backendRoot, "../.env") });
dotenv.config();

// Guard against blank PM2/shell overrides (e.g. GEMINI_API_KEY="") shadowing backend/.env
if (process.env.NODE_ENV !== "test" && process.env.CI !== "true" && fs.existsSync(backendEnvPath)) {
  try {
    const parsedEnv = dotenv.parse(fs.readFileSync(backendEnvPath, "utf8"));
    for (const key of ["GEMINI_API_KEY", "GEMINI_MODEL"]) {
      if ((!process.env[key] || !String(process.env[key]).trim()) && parsedEnv[key]?.trim()) {
        process.env[key] = parsedEnv[key].trim();
      }
    }
  } catch {}
}

export const PORT = process.env.PORT || 5001;
export const HOST = process.env.HOST || "0.0.0.0";
export const isDevelopment = process.env.DEV_MODE === "true";
export const blockProdFallback = process.env.BLOCK_PROD_FALLBACK !== "false";
export const mongoUri = isDevelopment
  ? process.env.DEV_MONGO_URI || "mongodb://127.0.0.1:27017/Financialautomation"
  : process.env.PRO_MONGO_URI;
