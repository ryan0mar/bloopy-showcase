#!/usr/bin/env npx tsx
/**
 * CLI for Lab matrix — POST /api/lab/matrix, poller status, laster ned rapport.
 *
 * Bruk: LAB_ENABLED=1 på serveren. Valgfritt: LAB_API_BASE=http://127.0.0.1:8787/api
 *
 * Gjenoppta avbrutt run:
 *   npm run lab:matrix -- --resume mou5n0t3-24ba3f89 --max-cost-ore 5000
 *   npm run lab:matrix -- --resume <run_id> --retry-failed   # kjør feilede celler på nytt
 */
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

type LabMatrixStage = "A" | "B" | "C" | "D" | "E" | "all";

type MatrixRun = {
  run_id: string;
  stage: string;
  status: string;
  total: number;
  done: number;
  log: string[];
  error?: string;
};

function arg(name: string, def?: string): string | undefined {
  const i = process.argv.indexOf(name);
  if (i === -1) return def;
  return process.argv[i + 1] ?? def;
}

function hasFlag(name: string): boolean {
  return process.argv.includes(name);
}

async function fetchWithRetry(
  url: string,
  init: RequestInit,
  label: string,
  maxAttempts = 40,
  delayMs = 3000,
): Promise<Response> {
  let lastErr: unknown;
  for (let a = 1; a <= maxAttempts; a++) {
    try {
      return await fetch(url, init);
    } catch (e) {
      lastErr = e;
      if (a === maxAttempts) break;
      console.warn(`\n${label} feilet (forsøk ${a}/${maxAttempts}), venter ${delayMs / 1000}s…`);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  throw lastErr;
}

async function main() {
  const apiBase = (process.env.LAB_API_BASE ?? "http://127.0.0.1:8787/api").replace(/\/$/, "");
  const resumeId = arg("--resume");
  const stage = (arg("--stage", "A") ?? "A") as LabMatrixStage;
  const maxCostOre = Number(arg("--max-cost-ore", String(5000)));
  const outDirArg = arg("--out");
  const force = hasFlag("--force-regenerate");
  const retryFailed = hasFlag("--retry-failed");

  if (!resumeId && !["A", "B", "C", "D", "E", "all"].includes(stage)) {
    console.error("Ugyldig --stage. Bruk A | B | C | D | E | all");
    process.exit(1);
  }

  console.log(`API: ${apiBase}`);

  let run_id: string;
  if (resumeId) {
    console.log(`Gjenopptar run_id=${resumeId}, max_cost_ore=${maxCostOre}, retry_failed=${retryFailed}`);
    const startRes = await fetchWithRetry(
      `${apiBase}/lab/matrix/resume`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          run_id: resumeId,
          max_cost_ore: maxCostOre,
          force_regenerate: force,
          retry_failed: retryFailed,
        }),
      },
      "POST /lab/matrix/resume",
    );
    if (!startRes.ok) {
      console.error(await startRes.text());
      process.exit(1);
    }
    run_id = resumeId;
  } else {
    console.log(`Stage: ${stage}, max_cost_ore: ${maxCostOre}`);
    const startRes = await fetchWithRetry(
      `${apiBase}/lab/matrix`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          stage,
          max_cost_ore: maxCostOre,
          force_regenerate: force,
        }),
      },
      "POST /lab/matrix",
    );
    if (!startRes.ok) {
      console.error(await startRes.text());
      process.exit(1);
    }
    run_id = (await startRes.json() as { run_id: string }).run_id;
  }
  console.log(`run_id: ${run_id}`);

  const outDir = resolve(outDirArg ?? join(process.cwd(), "lab-runs", run_id));
  await mkdir(outDir, { recursive: true });

  for (;;) {
    const stRes = await fetchWithRetry(
      `${apiBase}/lab/matrix/${encodeURIComponent(run_id)}`,
      { method: "GET" },
      `GET /lab/matrix/${run_id}`,
      60,
      2000,
    );
    if (!stRes.ok) {
      console.error("Poll feilet", await stRes.text());
      process.exit(1);
    }
    const st = (await stRes.json()) as MatrixRun;
    process.stdout.write(`\rStatus: ${st.status}  ${st.done}/${st.total}   `);
    if (st.status !== "running") {
      console.log("");
      await writeFile(join(outDir, "run.json"), JSON.stringify(st, null, 2), "utf8");
      if (st.status === "completed" || st.status === "aborted_budget") {
        const mdRes = await fetchWithRetry(
          `${apiBase}/lab/matrix/${encodeURIComponent(run_id)}/report.md`,
          { method: "GET" },
          "GET report.md",
          10,
          2000,
        );
        if (mdRes.ok) {
          const md = await mdRes.text();
          await writeFile(join(outDir, "report.md"), md, "utf8");
          console.log(`Skrev ${join(outDir, "report.md")}`);
        }
        const htmlRes = await fetchWithRetry(
          `${apiBase}/lab/matrix/${encodeURIComponent(run_id)}/report.html`,
          { method: "GET" },
          "GET report.html",
          10,
          2000,
        );
        if (htmlRes.ok) {
          const html = await htmlRes.text();
          await writeFile(join(outDir, "report.html"), html, "utf8");
          console.log(`Skrev ${join(outDir, "report.html")}`);
        }
      }
      if (st.error) console.error("Feil:", st.error);
      if (st.status === "failed" || st.status === "aborted_budget") process.exit(1);
      break;
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
