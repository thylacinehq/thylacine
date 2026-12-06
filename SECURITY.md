# Security

The site is static files plus one Function, `functions/api/contact.js`. That is the whole attack surface.

## What protects it

| Layer | What it does | Where |
|---|---|---|
| Content Security Policy | Only this origin's scripts, styles, fonts and images run. No inline script, no `eval`. Blocks injected code from executing. | `_headers` |
| Clickjacking and sniffing | `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `nosniff`. | `_headers` |
| Transport | HSTS for a year, `upgrade-insecure-requests`. | `_headers` |
| Referrer and device APIs | Strict referrer policy. Camera, microphone, location and the rest switched off. | `_headers` |
| Form endpoint | Origin check, JSON only, 8 KB cap, field limits, control characters stripped, honeypot, Turnstile verified server-side. | `functions/api/contact.js` |
| Secrets | The Web3Forms key and the Turnstile secret live in Cloudflare, not in the page. | Pages variables |
| Errors | The Function never passes an upstream error to the visitor. | `functions/api/contact.js` |

## One-time setup (needs the Cloudflare dashboard)

1. **Turnstile**: Cloudflare dashboard > Turnstile > Add site. Hostname `thylacine.site`, mode Managed. Put the **site key** in `index.html` (`data-sitekey`). Keep the **secret key** for step 2.
2. **Secrets**: Workers & Pages > thylacine > Settings > Variables and Secrets, as encrypted secrets for Production:
   - `TURNSTILE_SECRET` = the Turnstile secret key
   - `WEB3FORMS_KEY` = the Web3Forms access key
3. **Rate limit**: Security > WAF > Rate limiting rules > Create. If incoming requests match `URI Path equals /api/contact`, count by IP, then block. Use the tightest window your plan allows (about 5 requests per 10 seconds is a sane start). Turnstile is the real throttle: every send costs a solved challenge.
4. **www redirect**: Rules > Redirect Rules: host `www.thylacine.site` to `https://thylacine.site` as a 301.
5. Rotate the Web3Forms key once after cutover, because the old key sat in the page markup during development.

Until steps 1 and 2 are done the Function answers `500 Not configured` and the form shows the email fallback. It fails closed.

## What this cannot promise

No site is unhackable. This one has no database, no login, no user data to steal and no server code beyond one small Function, so the realistic risks are spam through the form, a compromised Cloudflare or GitHub account, and a bad dependency. Turn on two-factor on Cloudflare, GitHub and the Web3Forms account. There are no npm dependencies to poison.

## Checking it

Headers: `curl -sI https://thylacine.site/`. CSP violations show in the browser console. `node` tests for the Function are in the session notes, not shipped.
