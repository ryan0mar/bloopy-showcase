export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function renderMarkdownLite(md: string): string {
  const esc = escapeHtml(md);
  return esc
    .split(/\n{2,}/)
    .map((para) => {
      const inner = para
        .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
        .replace(/\*([^*]+)\*/g, "<em>$1</em>")
        .replace(/\n/g, "<br/>");
      return `<p>${inner}</p>`;
    })
    .join("\n");
}

export function firstLine(md: string, max = 140): string {
  const line = md.split(/\n/).find((l) => l.trim().length > 0) ?? "";
  return line.length > max ? line.slice(0, max - 1) + "…" : line;
}
