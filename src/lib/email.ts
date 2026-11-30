import "server-only";
import { site } from "./site";

/**
 * Sends a transactional email through Resend (https://resend.com).
 * Needs RESEND_API_KEY and EMAIL_FROM (an address on a domain verified in Resend).
 * Without them the email is not sent and the message is logged instead, which is
 * handy in local development.
 */
export async function sendEmail({ to, subject, html, text }: { to: string; subject: string; html: string; text: string }) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) {
    console.warn(`[email] RESEND_API_KEY or EMAIL_FROM is not set, so this email was not sent.\nTo: ${to}\nSubject: ${subject}\n\n${text}`);
    return false;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: from.includes("<") ? from : `${site.name} <${from}>`, to: [to], subject, html, text }),
  });
  if (!res.ok) {
    console.error(`[email] Resend refused the email (${res.status}): ${await res.text()}`);
    return false;
  }
  return true;
}

export const emailConfigured = () => !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function passwordResetEmail(name: string, link: string) {
  const subject = `[${site.name}] Password Reset`;
  const text = `Hi ${name},

Someone has requested a password reset for your ${site.name} account.
If this was a mistake, ignore this email and nothing will happen.

To reset your password, open this link (it expires in one hour):
${link}
`;
  const html = `<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;font-size:15px;line-height:1.6;color:#1d2327;max-width:520px">
<p>Hi ${esc(name)},</p>
<p>Someone has requested a password reset for your <strong>${esc(site.name)}</strong> account. If this was a mistake, ignore this email and nothing will happen.</p>
<p><a href="${esc(link)}" style="display:inline-block;background:#3f6b2e;color:#fff;text-decoration:none;padding:10px 20px;border-radius:999px;font-weight:600">Reset your password</a></p>
<p style="color:#646970;font-size:13px">The link expires in one hour. If the button doesn't work, paste this into your browser:<br>${esc(link)}</p>
</div>`;
  return { subject, text, html };
}
