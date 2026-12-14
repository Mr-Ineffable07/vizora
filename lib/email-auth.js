const SESSION_COOKIE = "vizora_session";
const SESSION_SECONDS = 60 * 60 * 24 * 30;

export async function readEmailAuthBody(request) {
  const raw = await request.text();
  if (raw.length > 2000) throw new Error("invalid_request");
  try { return JSON.parse(raw); } catch { throw new Error("invalid_request"); }
}

export function normalizeGmail(value) {
  const email = String(value || "").trim().toLowerCase();
  if (email.length > 254 || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@(?:gmail\.com|googlemail\.com)$/.test(email)) return null;
  return email;
}

export async function hmacHex(secret, message) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function cookieValue(request, name) {
  const cookies = request.headers.get("Cookie") || "";
  const match = cookies.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : "";
}

export async function currentEmail(request, env) {
  if (!env.DB || !env.OTP_SECRET) return null;
  const token = cookieValue(request, SESSION_COOKIE);
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const tokenHash = await hmacHex(env.OTP_SECRET || "", `session:${token}`);
  const row = await env.DB.prepare("SELECT email FROM auth_sessions WHERE token_hash = ? AND expires_at > ?")
    .bind(tokenHash, Date.now()).first();
  return row?.email || null;
}

export async function createSession(env, email, secure) {
  const tokenBytes = crypto.getRandomValues(new Uint8Array(32));
  const token = [...tokenBytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  const tokenHash = await hmacHex(env.OTP_SECRET, `session:${token}`);
  const expiresAt = Date.now() + SESSION_SECONDS * 1000;
  await env.DB.prepare("DELETE FROM auth_sessions WHERE expires_at <= ?").bind(Date.now()).run();
  await env.DB.prepare("INSERT INTO auth_sessions (token_hash, email, expires_at) VALUES (?, ?, ?)")
    .bind(tokenHash, email, expiresAt).run();
  const cookie = `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_SECONDS}${secure ? "; Secure" : ""}`;
  return { cookie, expiresAt };
}

export async function clearSession(request, env) {
  const token = cookieValue(request, SESSION_COOKIE);
  if (token && env.DB && env.OTP_SECRET) {
    const tokenHash = await hmacHex(env.OTP_SECRET, `session:${token}`);
    await env.DB.prepare("DELETE FROM auth_sessions WHERE token_hash = ?").bind(tokenHash).run();
  }
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${new URL(request.url).protocol === "https:" ? "; Secure" : ""}`;
}
