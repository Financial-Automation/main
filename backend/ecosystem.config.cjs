const fs = require('fs');
const path = require('path');

let fileEnv = {};
try {
  const dotenv = require('dotenv');
  const envPath = path.resolve(__dirname, '.env');
  if (fs.existsSync(envPath)) {
    fileEnv = dotenv.parse(fs.readFileSync(envPath, 'utf8'));
  }
} catch {}

const resolvedGeminiApiKey = (process.env.GEMINI_API_KEY || fileEnv.GEMINI_API_KEY || '').trim();
const resolvedGeminiModel = (process.env.GEMINI_MODEL || fileEnv.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim();

module.exports = {
  apps: [{
    name: 'financial-backend',
    script: 'server.js',
    instances: process.env.WEB_CONCURRENCY || 'max',
    exec_mode: 'cluster',
    autorestart: true,
    watch: false,
    max_memory_restart: '1G',
    wait_ready: true,
    listen_timeout: 10000,
    kill_timeout: 5000,
    env_production: {
      NODE_ENV: 'production',
      PORT: process.env.PORT || fileEnv.PORT || 5001,
      DEV_MODE: 'false',
      PRO_MONGO_URI: process.env.PRO_MONGO_URI || fileEnv.PRO_MONGO_URI || 'mongodb+srv://devsynth01_db_user:UcgRRYzXdhNUX7LH@cluster0.eil2puq.mongodb.net/Financialautomation?retryWrites=true&w=majority',
      JWT_SECRET: process.env.JWT_SECRET || fileEnv.JWT_SECRET || '0069cff5788a79456b669c22226ae865030898099c7b76467ae1cbdf12cdbea29a4fb839215600cb3af802cde900104e85ce421ff2a02a33920282359c3825c4',
      RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID || fileEnv.RAZORPAY_KEY_ID || 'rzp_live_RWuD5WAyVeoZep',
      RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET || fileEnv.RAZORPAY_KEY_SECRET || 'IkgmVjTFl76wpRfpni8TBnLR',
      OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY || fileEnv.OPENROUTER_API_KEY || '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',
      ...(resolvedGeminiApiKey ? { GEMINI_API_KEY: resolvedGeminiApiKey } : {}),
      GEMINI_MODEL: resolvedGeminiModel,
      APP_URL: process.env.APP_URL || fileEnv.APP_URL || 'https://software.saaiss.in'
    },
    env: {
      NODE_ENV: 'production',
      PORT: process.env.PORT || fileEnv.PORT || 5001,
      DEV_MODE: 'false',
      PRO_MONGO_URI: process.env.PRO_MONGO_URI || fileEnv.PRO_MONGO_URI || 'mongodb+srv://devsynth01_db_user:UcgRRYzXdhNUX7LH@cluster0.eil2puq.mongodb.net/Financialautomation?retryWrites=true&w=majority',
      JWT_SECRET: process.env.JWT_SECRET || fileEnv.JWT_SECRET || '0069cff5788a79456b669c22226ae865030898099c7b76467ae1cbdf12cdbea29a4fb839215600cb3af802cde900104e85ce421ff2a02a33920282359c3825c4',
      RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID || fileEnv.RAZORPAY_KEY_ID || 'rzp_live_RWuD5WAyVeoZep',
      RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET || fileEnv.RAZORPAY_KEY_SECRET || 'IkgmVjTFl76wpRfpni8TBnLR',
      OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY || fileEnv.OPENROUTER_API_KEY || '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',
      ...(resolvedGeminiApiKey ? { GEMINI_API_KEY: resolvedGeminiApiKey } : {}),
      GEMINI_MODEL: resolvedGeminiModel,
      APP_URL: process.env.APP_URL || fileEnv.APP_URL || 'https://software.saaiss.in'
    },
    error_file: './logs/pm2-error.log',
    out_file: './logs/pm2-out.log',
    log_date_format: 'YYYY-MM-DD HH:mm:ss'
  }]
}

