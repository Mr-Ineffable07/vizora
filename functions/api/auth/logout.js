import { json, requireJsonPost } from "../../../lib/cloudflare-checkout.js";
import { clearSession } from "../../../lib/email-auth.js";

export async function onRequest({ request, env }) {
  if (!requireJsonPost(request)) return json({ error: "Use a same-origin JSON request." }, 405);
  return json({ signedOut: true }, 200, { "Set-Cookie": await clearSession(request, env) });
}
