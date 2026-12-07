/**
 * Markdown + HTML rapporter for lab-matrix (server-generert).
 */
import type { LabJudgeResult } from "./labJudge.js";

export type ReportMatrixCell = {
  cell_id: string;
  stage: string;
  variant: string;
  relation: string;
  keywords: [string, string, string];
  style?: string;
  sms_hook_count: number;
  skip_image: boolean;
  error?: string;
  /** Minimal generate snapshot */
  greeting_title?: string;
  sms_text?: string;
  image_prompt?: string;
  image_bytes?: number;
  score?: LabJudgeResult | null;
};

function meanStd(values: number[]): { mean: number; std: number } {
  if (values.length === 0) return { mean: 0, std: 0 };
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const v = values.reduce((s, x) => s + (x - mean) ** 2, 0) / values.length;
  return { mean, std: Math.sqrt(v) };
}

export function buildReportMarkdown(cells: ReportMatrixCell[], meta: { run_id: string; finished_at?: string }): string {
  const lines: string[] = [];
  lines.push(`# Lab matrix-rapport`);
  lines.push("");
  lines.push(`- **run_id:** \`${meta.run_id}\``);
  lines.push(`- **ferdig:** ${meta.finished_at ?? "—"}`);
  lines.push(`- **celler totalt:** ${cells.length}`);
  lines.push("");

  const scored = cells.filter((c) => c.score && !c.error);
  lines.push("## Per variant (snitt ± std, overall)");
  lines.push("");
  lines.push("| variant | overall | tekst-snitt* | bilde-snitt** |");
  lines.push("|---------|---------|--------------|---------------|");
  const variants = [...new Set(cells.map((c) => c.variant))].sort();
  for (const v of variants) {
    const group = scored.filter((c) => c.variant === v);
    const ovs = group.map((c) => c.score!.overall_send_likelihood);
    const textAvg = group.map(
      (c) =>
        (c.score!.text_emotional_impact +
          c.score!.text_keyword_integration +
          c.score!.text_clichefree +
          c.score!.text_naturalness) /
        4,
    );
    const imgAvg = group.map((c) => (c.score!.image_emotional_match + c.score!.image_distinctiveness) / 2);
    const o = meanStd(ovs);
    const t = meanStd(textAvg);
    const i = meanStd(imgAvg);
    lines.push(
      `| ${v} | ${o.mean.toFixed(2)} ± ${o.std.toFixed(2)} | ${t.mean.toFixed(2)} ± ${t.std.toFixed(2)} | ${i.mean.toFixed(2)} ± ${i.std.toFixed(2)} |`,
    );
  }
  lines.push("");
  lines.push("*Gjennomsnitt av tekst-aksene. **Gjennomsnitt av bilde-aksene.");
  lines.push("");

  lines.push("## Heatmap: variant × stil (overall-snitt)");
  lines.push("");
  const styles = [...new Set(scored.map((c) => c.style ?? "(auto)"))].sort();
  lines.push("| variant | " + styles.join(" | ") + " |");
  lines.push("|" + ["---"].concat(styles.map(() => "---")).join("|") + "|");
  for (const v of variants) {
    const row = [v];
    for (const st of styles) {
      const g = scored.filter((c) => c.variant === v && (c.style ?? "(auto)") === st);
      if (g.length === 0) row.push("—");
      else {
        const m = meanStd(g.map((c) => c.score!.overall_send_likelihood));
        row.push(m.mean.toFixed(1));
      }
    }
    lines.push("| " + row.join(" | ") + " |");
  }
  lines.push("");

  lines.push("## Per relasjon × variant (overall-snitt)");
  lines.push("");
  const rels = [...new Set(scored.map((c) => c.relation))].sort();
  lines.push("| variant | " + rels.join(" | ") + " |");
  lines.push("|" + ["---"].concat(rels.map(() => "---")).join("|") + "|");
  for (const v of variants) {
    const row = [v];
    for (const r of rels) {
      const g = scored.filter((c) => c.variant === v && c.relation === r);
      if (g.length === 0) row.push("—");
      else {
        const m = meanStd(g.map((c) => c.score!.overall_send_likelihood));
        row.push(m.mean.toFixed(1));
      }
    }
    lines.push("| " + row.join(" | ") + " |");
  }
  lines.push("");

  lines.push("## SMS-hook (snitt sms_clickability)");
  lines.push("");
  const hookScores = new Map<string, number[]>();
  for (const c of scored) {
    for (const h of c.score!.sms_hooks) {
      const arr = hookScores.get(h.hook_id) ?? [];
      arr.push(h.sms_clickability);
      hookScores.set(h.hook_id, arr);
    }
  }
  const hookRanked = [...hookScores.entries()]
    .map(([id, vals]) => ({ id, m: meanStd(vals) }))
    .sort((a, b) => b.m.mean - a.m.mean);
  for (const h of hookRanked) {
    lines.push(`- **${h.id}**: snitt ${h.m.mean.toFixed(2)} (n=${hookScores.get(h.id)!.length})`);
  }
  lines.push("");

  const weakest = [...scored]
    .sort((a, b) => a.score!.overall_send_likelihood - b.score!.overall_send_likelihood)
    .slice(0, 10);
  lines.push("## Topp 10 svakeste celler (overall)");
  lines.push("");
  for (const c of weakest) {
    lines.push(`### ${c.cell_id}`);
    lines.push(`- **overall:** ${c.score!.overall_send_likelihood}`);
    lines.push(`- **anbefaling:** ${c.score!.recommended_prompt_change_nb}`);
    lines.push("");
  }

  const strongest = [...scored]
    .sort((a, b) => b.score!.overall_send_likelihood - a.score!.overall_send_likelihood)
    .slice(0, 10);
  lines.push("## Topp 10 sterkeste celler (overall)");
  lines.push("");
  for (const c of strongest) {
    lines.push(`### ${c.cell_id}`);
    lines.push(`- **overall:** ${c.score!.overall_send_likelihood}`);
    lines.push(`- **tittel:** ${c.greeting_title ?? "—"}`);
    lines.push(`- **SMS:** ${(c.sms_text ?? "").slice(0, 160)}…`);
    lines.push("");
  }

  return lines.join("\n");
}

export function buildReportHtml(md: string, cells: ReportMatrixCell[]): string {
  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const simpleMd = md
    .split("\n")
    .map((line) => {
      if (line.startsWith("# ")) return `<h1 class="text-2xl font-bold mt-6 mb-2">${esc(line.slice(2))}</h1>`;
      if (line.startsWith("## ")) return `<h2 class="text-xl font-semibold mt-5 mb-2">${esc(line.slice(3))}</h2>`;
      if (line.startsWith("### ")) return `<h3 class="text-lg font-medium mt-4">${esc(line.slice(4))}</h3>`;
      if (line.startsWith("| ")) return `<tr>${line.split("|").filter(Boolean).map((c) => `<td class="border px-2 py-1 text-sm">${esc(c.trim())}</td>`).join("")}</tr>`;
      if (line.startsWith("|-")) return "";
      if (line.startsWith("- ")) return `<li class="ml-4">${esc(line.slice(2))}</li>`;
      if (line.trim() === "") return "<br/>";
      return `<p class="text-sm leading-relaxed">${esc(line)}</p>`;
    })
    .join("\n");

  const thumbs = cells
    .filter((c) => !c.error && c.score)
    .slice(0, 48)
    .map(
      (c) => `
    <div class="rounded border p-2 text-xs">
      <div class="font-semibold">${esc(c.variant)} · ${esc(c.stage)}</div>
      <div class="text-ink-500">overall ${c.score!.overall_send_likelihood}</div>
      <div class="mt-1 line-clamp-2">${esc(c.greeting_title ?? "")}</div>
    </div>`,
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="nb">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>Lab matrix rapport</title>
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="bg-slate-50 text-slate-900 p-6 max-w-5xl mx-auto">
  <article class="prose prose-slate max-w-none">${simpleMd}</article>
  <h2 class="text-xl font-semibold mt-8 mb-2">Utvalg av celler</h2>
  <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">${thumbs}</div>
</body>
</html>`;
}
