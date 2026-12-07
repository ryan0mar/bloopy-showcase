/**
 * Vent til Hono-backend svarer på /healthz før Vite startes.
 * Unngår ECONNREFUSED i proxy når `tsx watch server/index.ts` er tregere enn Vite.
 */
import { config } from "dotenv";
import http from "node:http";
import { URL } from "node:url";

config();

const serverBase = (process.env.VITE_DEV_SERVER ?? `http://127.0.0.1:${process.env.PORT ?? 8787}`).replace(
  /\/$/,
  "",
);
const healthUrl = new URL("/healthz", serverBase);
const timeoutMs = Number(process.env.BACKEND_WAIT_TIMEOUT_MS ?? 90_000);
const pollMs = Number(process.env.BACKEND_WAIT_POLL_MS ?? 250);
const logEveryMs = 5000;

function poke() {
  return new Promise((resolve) => {
    const port = healthUrl.port ? Number(healthUrl.port) : healthUrl.protocol === "https:" ? 443 : 80;
    const req = http.request(
      {
        hostname: healthUrl.hostname,
        port,
        path: `${healthUrl.pathname}${healthUrl.search}`,
        method: "GET",
        timeout: 2500,
      },
      (res) => {
        res.resume();
        resolve(res.statusCode === 200);
      },
    );
    req.on("error", () => resolve(false));
    req.on("timeout", () => {
      req.destroy();
      resolve(false);
    });
    req.end();
  });
}

const start = Date.now();
let lastLog = 0;

while (Date.now() - start < timeoutMs) {
  if (await poke()) {
    console.log(`[wait-backend] ${healthUrl.origin} er klar (${Date.now() - start} ms)`);
    process.exit(0);
  }
  const now = Date.now();
  if (now - lastLog > logEveryMs) {
    console.log(`[wait-backend] venter på ${healthUrl.origin} … (${Math.round((now - start) / 1000)} s)`);
    lastLog = now;
  }
  await new Promise((r) => setTimeout(r, pollMs));
}

console.error(`[wait-backend] Timeout etter ${timeoutMs} ms — sjekk at server lytter på ${healthUrl.origin}`);
process.exit(1);
