import { json, requireJsonPost } from "../../../lib/cloudflare-checkout.js";
import { hmacHex, normalizeGmail, readEmailAuthBody } from "../../../lib/email-auth.js";

export async function onRequest({ request, env }) {
  if (!requireJsonPost(request)) return json({ error: "Use a same-origin JSON request." }, 405);
  if (!env.DB || !env.RESEND_API_KEY || !env.OTP_SECRET || !env.OTP_FROM) return json({ error: "Email sign-in is not configured yet." }, 503);
  let body;
  try { body = await readEmailAuthBody(request); } catch { return json({ error: "Enter a valid Gmail address." }, 400); }
  const email = normalizeGmail(body.email);
  if (!email) return json({ error: "Enter a valid Gmail address." }, 400);

  const now = Date.now();
  const existing = await env.DB.prepare("SELECT last_sent_at FROM email_otps WHERE email = ?").bind(email).first();
  if (existing && now - existing.last_sent_at < 60_000) return json({ error: "Wait a minute before requesting another code." }, 429);
  const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, "0");
  const codeHash = await hmacHex(env.OTP_SECRET, `otp:${email}:${code}`);
  const expiresAt = now + 10 * 60_000;
  await env.DB.prepare(`INSERT INTO email_otps (email, code_hash, expires_at, attempts, last_sent_at)
    VALUES (?, ?, ?, 0, ?) ON CONFLICT(email) DO UPDATE SET code_hash = excluded.code_hash,
    expires_at = excluded.expires_at, attempts = 0, last_sent_at = excluded.last_sent_at`)
    .bind(email, codeHash, expiresAt, now).run();

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: env.OTP_FROM,
      to: [email],
      subject: "Your VIZORA checkout code",
      text: `Your VIZORA verification code is ${code}. It expires in 10 minutes. If you did not request it, you can ignore this email.`,
      html: `<div style="font-family:Arial,sans-serif;color:#171717;max-width:480px;margin:auto;padding:28px"><p style="letter-spacing:3px;font-size:12px">VIZORA</p><h1 style="font-size:24px">Your checkout code</h1><p>Enter this code to continue:</p><p style="font-size:32px;font-weight:bold;letter-spacing:8px">${code}</p><p>This code expires in 10 minutes. If you did not request it, ignore this email.</p></div>`,
    }),
  });
  if (!response.ok) {
    await env.DB.prepare("DELETE FROM email_otps WHERE email = ? AND code_hash = ?").bind(email, codeHash).run();
    console.error("OTP email delivery failed", response.status);
    return json({ error: "Could not send the code. Check the email service setup and try again." }, 502);
  }
  return json({ sent: true, email });
}
