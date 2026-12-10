/**
 * Shared, branded HTML layout for platform emails (Loop).
 * Table-based with inline styles so it renders consistently in Gmail, Outlook and mobile clients.
 */

const APP_BASE_URL = (process.env.APP_BASE_URL || "https://loop.kdsquares.com").replace(/\/$/, "");

/** Absolute URL — email clients can't load relative images. Served from the frontend's /public/brand folder. */
export const EMAIL_LOGO_URL = `${APP_BASE_URL}/brand/loop-email-logo.png`;

const NAVY = "#0a1f4f";
const BLUE = "#1a7fe0";

export function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}

/** A boxed list of label/value rows, e.g. login details. Values are escaped. */
export function detailsBox(rows: Array<{ label: string; value: string; mono?: boolean }>): string {
  const body = rows
    .map(
      (r) => `<tr>
  <td style="padding:8px 0;font-size:13px;color:#64748b;width:38%;vertical-align:top;">${escapeHtml(r.label)}</td>
  <td style="padding:8px 0;font-size:15px;font-weight:600;color:${NAVY};vertical-align:top;word-break:break-all;${r.mono ? "font-family:'SFMono-Regular',Consolas,Menlo,monospace;letter-spacing:0.5px;" : ""}">${escapeHtml(r.value)}</td>
</tr>`,
    )
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f8fd;border:1px solid #dbe7f6;border-radius:12px;margin:20px 0;">
<tr><td style="padding:12px 20px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${body}</table></td></tr>
</table>`;
}

export function renderEmail(opts: {
  title: string;                 // <title> and preheader fallback
  preheader?: string;            // preview text shown in the inbox list
  heading: string;
  bodyHtml: string;              // already-safe HTML (escape dynamic values with escapeHtml)
  button?: { label: string; url: string };
  footerNote?: string;
}): string {
  const button = opts.button
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:26px 0 8px;"><tr><td style="border-radius:10px;background:${BLUE};">
<a href="${escapeHtml(opts.button.url)}" style="display:inline-block;padding:14px 32px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:10px;">${escapeHtml(opts.button.label)}</a>
</td></tr></table>
<p style="margin:12px 0 0;font-size:12px;color:#94a3b8;">Button not working? Copy this link into your browser:<br/><a href="${escapeHtml(opts.button.url)}" style="color:${BLUE};word-break:break-all;">${escapeHtml(opts.button.url)}</a></p>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta name="color-scheme" content="light" />
<title>${escapeHtml(opts.title)}</title>
</head>
<body style="margin:0;padding:0;background:#eef2f8;font-family:'Segoe UI',Helvetica,Arial,sans-serif;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(opts.preheader ?? opts.title)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef2f8;padding:32px 12px;">
<tr><td align="center">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(10,31,79,0.08);">
    <tr><td style="height:5px;background:linear-gradient(90deg,${NAVY},${BLUE});font-size:0;line-height:0;">&nbsp;</td></tr>
    <tr><td align="center" style="padding:30px 40px 6px;">
      <img src="${EMAIL_LOGO_URL}" alt="Loop" width="150" style="display:block;border:0;outline:none;height:auto;max-width:150px;" />
    </td></tr>
    <tr><td style="padding:18px 40px 36px;color:#334155;font-size:15px;line-height:1.65;">
      <h1 style="margin:0 0 14px;font-size:22px;line-height:1.3;color:${NAVY};font-weight:700;">${escapeHtml(opts.heading)}</h1>
      ${opts.bodyHtml}
      ${button}
    </td></tr>
    <tr><td style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:20px 40px;text-align:center;">
      ${opts.footerNote ? `<p style="margin:0 0 8px;font-size:12px;color:#64748b;">${opts.footerNote}</p>` : ""}
      <p style="margin:0;font-size:12px;color:#94a3b8;">Loop &middot; School management, made simple.</p>
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`;
}
