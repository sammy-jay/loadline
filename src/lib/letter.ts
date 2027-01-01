import { APP_NAME } from "@/lib/app";
const safe = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const FONT = "font-family:Figtree,Inter,-apple-system,'Segoe UI',Helvetica,Arial,sans-serif";
const INK = "#0c2437", MUTED = "#526778", BLUE = "#0277bd", LINE = "#dde7ef";
const TONE = { red: ["#fdeeec", "#b42318"], yellow: ["#fdf4dc", "#8a5a00"], blue: ["#e6f3fc", "#075985"], green: ["#e6f4ec", "#17734a"], grey: ["#f1f5f8", MUTED] } as const;

export type Row = { title: string; sub?: string; pill?: string; tone?: keyof typeof TONE; right?: string; href?: string };
export type Part = { text: string } | { figures: { label: string; value: string }[] } | { title: string; rows: Row[]; more?: string } | { button: string; href: string };
/** What an app email holds. The same parts make the plain text and the designed version. */
export type LetterModel = { company?: string; heading: string; parts: Part[]; foot?: string };

const button = (label: string, href: string) => `<a href="${safe(href)}" style="display:inline-block;padding:11px 18px;border-radius:8px;background:${BLUE};color:#ffffff;font-weight:600;font-size:14px;line-height:18px;text-decoration:none">${safe(label)}</a>`;
function partHtml(p: Part): string {
  if ("text" in p) return `<p style="margin:0 0 18px;font-size:15px;line-height:23px;color:${INK}">${safe(p.text)}</p>`;
  if ("button" in p) return `<div style="margin:6px 0 22px">${button(p.button, p.href)}</div>`;
  if ("figures" in p) {
    const w = Math.floor(100 / p.figures.length);
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;border:1px solid ${LINE};border-radius:10px"><tr>${p.figures.map((f, n) => `<td width="${w}%" valign="top" style="padding:13px 14px;${n ? `border-left:1px solid ${LINE};` : ""}"><div style="font-size:12px;line-height:16px;color:${MUTED}">${safe(f.label)}</div><div style="padding-top:4px;font-size:17px;line-height:22px;font-weight:600;color:${INK}">${safe(f.value)}</div></td>`).join("")}</tr></table>`;
  }
  const row = (r: Row) => {
    const [back, ink] = TONE[r.tone ?? "grey"], title = r.href ? `<a href="${safe(r.href)}" style="color:${INK};text-decoration:none;font-weight:600">${safe(r.title)}</a>` : `<span style="font-weight:600">${safe(r.title)}</span>`;
    return `<tr><td style="padding:11px 12px 11px 0;border-top:1px solid ${LINE};font-size:14px;line-height:20px;color:${INK}">${title}${r.sub ? `<div style="font-size:13px;line-height:19px;color:${MUTED}">${safe(r.sub)}</div>` : ""}</td><td align="right" valign="top" style="padding:11px 0;border-top:1px solid ${LINE};font-size:13px;line-height:20px;color:${INK};white-space:nowrap">${r.pill ? `<span style="display:inline-block;padding:1px 9px;border-radius:11px;background:${back};color:${ink};font-size:12px;font-weight:600">${safe(r.pill)}</span>` : ""}${r.right ? `<div style="font-weight:600">${safe(r.right)}</div>` : ""}</td></tr>`;
  };
  return `<h2 style="margin:0 0 8px;font-size:15px;line-height:21px;font-weight:600;color:${INK}">${safe(p.title)}</h2><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;border-bottom:1px solid ${LINE}">${p.rows.map(row).join("")}</table>${p.more ? `<p style="margin:-14px 0 24px;font-size:13px;line-height:19px;color:${MUTED}">${safe(p.more)}</p>` : ""}`;
}
const page = (inner: string, foot: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"></head><body style="margin:0;padding:0;background:#e8f1f8"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e8f1f8"><tr><td align="center" style="padding:28px 14px;${FONT}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid #d3e0ea;border-radius:14px"><tr><td style="padding:22px 26px 0;font-size:15px;line-height:20px;font-weight:700;color:#0f4c75">${APP_NAME}</td></tr><tr><td style="padding:18px 26px 8px">${inner}</td></tr></table><div style="max-width:600px;padding:16px 26px 0;font-size:12px;line-height:18px;color:${MUTED};text-align:left">${foot}</div></td></tr></table></body></html>`;

/** Turns a letter written as plain text into the same one with a little design. A link on its own line becomes a button. */
export function letterHtml(body: string) {
  const inner = body.replace(new RegExp(`\\n+${APP_NAME}\\s*$`), "").split(/\n{2,}/).map((block) => `<p style="margin:0 0 18px;font-size:15px;line-height:23px;color:${INK}">${block.split("\n").map((l) => (/^https?:\/\/\S+$/.test(l) ? `<span style="display:block;padding:12px 0 6px">${button("Open the link", l)}</span><span style="display:block;font-size:12px;line-height:18px;color:${MUTED};word-break:break-all">${safe(l)}</span>` : safe(l).replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}" style="color:#075985">${u}</a>`))).join("<br>")}</p>`).join("").replace(/<br>(<span style="display:block;padding)/g, "$1");
  return page(inner, `Sent with ${APP_NAME}.`);
}
export function letterOf(m: LetterModel): { html: string; body: string } {
  const html = page(`${m.company ? `<div style="font-size:13px;line-height:18px;color:${MUTED}">${safe(m.company)}</div>` : ""}<h1 style="margin:2px 0 14px;font-size:22px;line-height:28px;font-weight:600;color:${INK}">${safe(m.heading)}</h1>${m.parts.map(partHtml).join("")}`, safe(m.foot ?? `Sent with ${APP_NAME}.`).replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}" style="color:#075985">${u}</a>`));
  const plain = (p: Part) => ("text" in p ? p.text : "button" in p ? `${p.button}: ${p.href}` : "figures" in p ? p.figures.map((f) => `${f.label}: ${f.value}`).join("\n")
    : `${p.title}\n${p.rows.map((r) => `- ${[r.pill, r.title].filter(Boolean).join(": ")}${r.sub || r.right ? `\n  ${[r.right, r.sub].filter(Boolean).join(", ")}` : ""}`).join("\n")}${p.more ? `\n${p.more}` : ""}`);
  return { html, body: [m.heading, ...m.parts.map(plain), m.foot, APP_NAME].filter(Boolean).join("\n\n") };
}
