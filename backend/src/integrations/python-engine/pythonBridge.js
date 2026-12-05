import { spawn } from "child_process";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DISPATCHER_PATH = path.resolve(__dirname, "../../../python-engine/dispatcher.py");
const DEFAULT_TIMEOUT_MS = 5000;

function runOnce(requestPayload, timeoutMs = DEFAULT_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    const py = spawn("python3", [DISPATCHER_PATH], { stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    let settled = false;

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        py.kill("SIGKILL");
        reject(new Error(`Python calculation engine timed out after ${timeoutMs}ms`));
      }
    }, timeoutMs);

    py.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });

    py.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });

    py.on("error", (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(new Error(`Failed to start Python calculation engine: ${err.message}`));
      }
    });

    py.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);

      if (!stdout.trim()) {
        return reject(new Error(`Python engine exited (${code}) with empty output. ${stderr}`.trim()));
      }

      try {
        const parsed = JSON.parse(stdout);
        if (!parsed.ok) {
          const errMsg = parsed.error?.message || "Python calculation failed";
          return reject(new Error(errMsg));
        }
        resolve(parsed.data);
      } catch (parseErr) {
        reject(new Error(`Malformed Python engine output: ${parseErr.message}`));
      }
    });

    py.stdin.write(JSON.stringify(requestPayload));
    py.stdin.end();
  });
}

export async function callPythonEngine(engine, action, payload, options = {}) {
  const timeoutMs = options.timeoutMs || DEFAULT_TIMEOUT_MS;
  const req = { engine, action, version: "1.0.0", payload };
  try {
    return await runOnce(req, timeoutMs);
  } catch (err) {
    if (/Failed to start|empty output/i.test(err.message)) {
      return await runOnce(req, timeoutMs);
    }
    throw err;
  }
}
