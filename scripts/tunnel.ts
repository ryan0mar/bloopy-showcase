#!/usr/bin/env tsx
/**
 * Starter cloudflared Quick Tunnel mot lokal Vite (5173) og printer URL-en
 * tydelig når den er klar. Bruker ikke konto — null signup, ny URL ved hver
 * start.
 *
 * Bruk:
 *   npm run tunnel
 *   # kopier URL som printes, sett som PUBLIC_BASE_URL + SERVER_BASE_URL i .env
 */

import { spawn } from "node:child_process";

const PORT = Number(process.env.TUNNEL_PORT ?? 5173);
const URL_REGEX = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/;

function colour(code: number, s: string): string {
  return `\x1b[${code}m${s}\x1b[0m`;
}

async function main() {
  console.log(colour(36, `\n◆ Starter cloudflared → http://localhost:${PORT} …`));
  console.log(colour(90, "  (lar terminalen stå åpen — URL dør når du Ctrl+C her)"));

  const child = spawn(
    "cloudflared",
    ["tunnel", "--url", `http://localhost:${PORT}`, "--no-autoupdate"],
    { stdio: ["ignore", "pipe", "pipe"] },
  );

  let announced = false;

  function handleChunk(chunk: Buffer) {
    const text = chunk.toString();
    process.stdout.write(colour(90, text));
    if (!announced) {
      const match = text.match(URL_REGEX);
      if (match) {
        announced = true;
        const url = match[0];
        console.log("\n" + colour(32, "✓ Tunnel live:"));
        console.log("  " + colour(1, url));
        console.log("\n" + colour(33, "Kopier denne til .env:"));
        console.log(`  PUBLIC_BASE_URL=${url}`);
        console.log(`  SERVER_BASE_URL=${url}`);
        console.log("\n" + colour(33, "Restart så `npm run dev` slik at Hono leser ny URL.\n"));
      }
    }
  }

  child.stdout.on("data", handleChunk);
  child.stderr.on("data", handleChunk);

  child.on("close", (code) => {
    console.log(colour(31, `\n✗ cloudflared exited (code ${code}). Kjør scriptet på nytt for ny URL.`));
    process.exit(code ?? 0);
  });

  child.on("error", (err) => {
    const missing = (err as NodeJS.ErrnoException).code === "ENOENT";
    if (missing) {
      console.error(colour(31, "\n✗ cloudflared er ikke installert."));
      console.error(colour(33, "  Installer med: brew install cloudflared"));
    } else {
      console.error(err);
    }
    process.exit(1);
  });
}

main();
