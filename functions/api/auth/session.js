import { json } from "../../../lib/cloudflare-checkout.js";
import { currentEmail } from "../../../lib/email-auth.js";

export async function onRequest({ request, env }) {
  if (request.method !== "GET") return json({ error: "Use GET." }, 405);
  return json({ email: await currentEmail(request, env) });
}
