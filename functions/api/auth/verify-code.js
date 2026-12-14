import { json, requireJsonPost } from "../../../lib/cloudflare-checkout.js";
import { createSession, hmacHex, normalizeGmail, readEmailAuthBody } from "../../../lib/email-auth.js";

export async function onRequest({ request, env }) {
  if (!requireJsonPost(request)) return json({ error: "Use a same-origin JSON request." }, 405);
  if (!env.DB || !env.OTP_SECRET) return json({ error: "Email sign-in is not configured yet." }, 503);
  let body;
  try { body = await readEmailAuthBody(request); } catch { return json({ error: "Enter the email and six digit code." }, 400); }
  const email = normalizeGmail(body.email);
  const code = String(body.code || "").trim();
  if (!email || !/^\d{6}$/.test(code)) return json({ error: "Enter the email and six digit code." }, 400);
  const row = await env.DB.prepare("SELECT code_hash, expires_at, attempts FROM email_otps WHERE email = ?").bind(email).first();
  if (!row || row.expires_at < Date.now() || row.attempts >= 5) {
    await env.DB.prepare("DELETE FROM email_otps WHERE email = ?").bind(email).run();
    return json({ error: "That code expired. Request a new one." }, 400);
  }
  const codeHash = await hmacHex(env.OTP_SECRET, `otp:${email}:${code}`);
  if (codeHash !== row.code_hash) {
    const attempts = row.attempts + 1;
    await env.DB.prepare("UPDATE email_otps SET attempts = ? WHERE email = ?").bind(attempts, email).run();
    return json({ error: attempts >= 5 ? "Too many attempts. Request a new code." : "That code did not match. Try again." }, 400);
  }
  await env.DB.prepare("DELETE FROM email_otps WHERE email = ?").bind(email).run();
  const session = await createSession(env, email, new URL(request.url).protocol === "https:");
  return json({ verified: true, email }, 200, { "Set-Cookie": session.cookie });
}
