/* POST /api/contact
   The contact form posts here, never to Web3Forms directly. This function checks the caller, then forwards the
   message server-side, so the Web3Forms key is a secret and not part of the page.

   Environment (Pages > Settings > Variables and Secrets):
     TURNSTILE_SECRET   Cloudflare Turnstile secret key (required)
     WEB3FORMS_KEY      Web3Forms access key (required)
     ALLOWED_ORIGINS    comma-separated origins allowed to post (default https://thylacine.site)

   Rate limiting is not done here (a Function holds no state). Turnstile makes each send cost a solved challenge,
   and a Cloudflare WAF rate limiting rule on /api/contact caps the rest. See SECURITY.md. */

const MAX_BODY = 8 * 1024;
const LIMITS = { name: 100, email: 254, message: 3000 };

const reply = (status, body, extra = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra },
  });

// Strip control characters. Newlines and tabs survive only where asked (the message body).
const line = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const para = (v, max) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u2028\u2029]/g, '').trim().slice(0, max);
const EMAIL = /^[^\s@<>()[\]\,;:"]{1,64}@[^\s@<>()[\]\,;:"]{1,190}\.[^\s@<>()[\]\,;:".]{2,}$/;

export async function onRequestPost({ request, env }) {
  if (!env.TURNSTILE_SECRET || !env.WEB3FORMS_KEY) return reply(500, { success: false, message: 'Not configured.' });

  const allowed = (env.ALLOWED_ORIGINS || 'https://thylacine.site').split(',').map((s) => s.trim());
  const origin = request.headers.get('origin');
  if (!origin || !allowed.includes(origin)) return reply(403, { success: false, message: 'Forbidden.' });

  if (!(request.headers.get('content-type') || '').toLowerCase().startsWith('application/json')) {
    return reply(415, { success: false, message: 'Unsupported.' });
  }
  const declared = Number(request.headers.get('content-length'));
  if (declared > MAX_BODY) return reply(413, { success: false, message: 'Too large.' });

  // Read at most MAX_BODY bytes, whatever the headers claim.
  const raw = await request.text();
  if (raw.length > MAX_BODY) return reply(413, { success: false, message: 'Too large.' });
  let body;
  try { body = JSON.parse(raw); } catch { return reply(400, { success: false, message: 'Bad request.' }); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return reply(400, { success: false, message: 'Bad request.' });

  // Honeypot: bots fill it. Say yes, send nothing.
  if (body.botcheck) return reply(200, { success: true });

  const name = line(body.name, LIMITS.name);
  const email = line(body.email, LIMITS.email);
  const message = para(body.message, LIMITS.message);
  if (!name || !message || !EMAIL.test(email)) return reply(422, { success: false, message: 'Please check the form.' });

  const token = typeof body['cf-turnstile-response'] === 'string' ? body['cf-turnstile-response'] : '';
  if (!token || token.length > 2048) return reply(400, { success: false, message: 'Please complete the check.' });

  const form = new FormData();
  form.append('secret', env.TURNSTILE_SECRET);
  form.append('response', token);
  const ip = request.headers.get('cf-connecting-ip');
  if (ip) form.append('remoteip', ip);
  let verdict;
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
    verdict = await r.json();
  } catch {
    return reply(502, { success: false, message: 'Could not verify. Try again.' });
  }
  if (!verdict || verdict.success !== true) return reply(403, { success: false, message: 'Check failed. Reload and try again.' });

  let up;
  try {
    up = await fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        access_key: env.WEB3FORMS_KEY,
        subject: 'New enquiry from thylacine.site',
        from_name: 'Thylacine site',
        name, email, message,
        botcheck: '',
      }),
    });
  } catch {
    return reply(502, { success: false, message: 'Could not send. Try again.' });
  }
  // Never pass the upstream's text through.
  if (!up.ok) return reply(502, { success: false, message: 'Could not send. Try again.' });
  return reply(200, { success: true });
}

// Everything that is not a POST.
export const onRequest = () => reply(405, { success: false, message: 'Method not allowed.' }, { allow: 'POST' });
