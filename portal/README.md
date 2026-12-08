# Seas AI · Access Portal

Public site (sign-up / sign-in / member dashboard) plus the **unlisted owner console**.
It is a separate Cloudflare Pages project from the Seas AI app, so it can live on its own
domain and issue IDs to new members.

```
portal/
  index.html            landing page (what the ID gives you, support, join steps)
  access.html           sign up + sign in (the owner console signs in here too)
  dashboard.html        member card with the issued access ID
  assets/portal.css     shared styling (public pages + console)
  assets/portal.js      public page logic
  admin/                owner console source (NOT published at /admin)
  _worker.js            API + routing (Cloudflare Pages advanced mode worker)
```

`npm run portal:build` publishes `portal/` to `dist-portal/` and moves `portal/admin/`
to **`/panel-9f4c/`**. `npm run portal:zip` writes
`dist-cloudflare/Seas-AI-Portal-<version>.zip`.

## What it does

| Area | Behaviour |
| --- | --- |
| Sign up | Name + email + password → ID `SEAS-XXXX-XXXX`, status **pending** until the owner approves |
| Sign in | Email + password. Approved members are sent straight into the AI app (no second login) |
| Admin sign in | Same form: type the admin username in the email field and the admin password → the owner console opens at `/panel-9f4c/` |
| Dashboard | Member card with ID, copy button, join date, sign in time, support contacts, AI button through the signed handoff |
| Console | Overview with pending count, member list, **Approve** / Reject, suspend/activate, reissue ID, sign-up window, app link |
| Security tab | Sends a 6-digit code to the owner email, then lets you set a new admin username/password |

Nothing on the public site links to the console. Admin credentials and member passwords are
stored only as PBKDF2/SHA-256 digests.

## Sign-in flow

1. Member signs up → status `pending`, ID issued, cannot enter the AI app yet.
2. Owner opens `/panel-9f4c/`, finds the request in **Members → Pending approval**, presses **Approve**.
3. Member signs in on `/access` → the portal mints a one-time ticket (3 minutes, single use)
   and redirects to the AI app: `AI_URL/portal-login?t=<ticket>`.
4. The AI app trades that ticket for its own session cookie and opens signed in. Nobody can
   reach the AI without that session, and suspending a member kills their AI access.

## Deploy the portal (about 5 minutes)

1. **Upload** — Cloudflare Dashboard → Workers & Pages → **Create → Pages → Upload assets**,
   project name e.g. `seas-ai-portal`, and upload `Seas-AI-Portal-<version>.zip`.
   The zip already contains `_worker.js`, so the `/api/*` routes go live with the same upload.
2. **KV** — Pages project → Settings → Functions → **KV namespace bindings** → add binding
   named **`PORTAL`** (create the namespace first under Storage → KV).
   Redeploy once after adding the binding.
3. **Secrets/variables** (Pages → Settings → Variables and Secrets):
   - `OWNER_EMAIL` — optional, defaults to `syedehssanabbasshah@gmail.com`.
   - `AI_URL` — the Seas AI app origin, e.g. `https://seas-ai-agent.pages.dev`. Members are
     forwarded here after sign in, so it must be the real app URL.
4. **Console** — open `https://<your-portal>/panel-9f4c/` and sign in with the owner credentials
   (or use the normal sign-in form with the same username/password).

## Deploy the AI app side of the handoff

The AI project needs one variable and a fresh deployment of the current build:

1. Cloudflare → the Seas AI Pages project → Settings → Variables and Secrets → add
   **`PORTAL_URL`** = your portal origin (e.g. `https://seas-ai-portal.pages.dev`).
2. Upload the current `Seas-AI-Cloudflare-<version>.zip` (it contains `/portal-login` and
   the portal-session gate) and redeploy.
3. With `PORTAL_URL` set, `requireLogin` defaults to on: every `/api/*` call needs a member
   session, and the in-app gate offers **Continue with Seas ID**.

## Changing the admin credentials

Console → **Security** → *Send code to owner email* → check the 6-digit code in the owner
inbox → enter it with the new username and/or password → *Save new credentials*.
Old admin sessions are destroyed immediately and you sign in again.

## Local development

```bash
npm run portal:build
npx wrangler dev --config dist-portal/wrangler.toml --port 3010
```

`dist-portal/wrangler.toml` binds KV `PORTAL` locally (fake id is fine for `wrangler dev`).

## Data model (KV `PORTAL`)

| Key | Value |
| --- | --- |
| `u:<email>` | member record incl. password salt/hash, id, status (`pending`/`active`/`suspended`), dates |
| `i:<id>` | access ID → email index |
| `s:<token>` | session (`kind: user` or `kind: admin`) with TTL |
| `t:<ticket>` | one-time AI handoff ticket, 3 minutes |
| `admin:cred` | admin digests after a credential change |
| `otp:<admin session>` | hashed 6-digit code, 10 min TTL, 5 attempts |
| `cfg` | `{ signupOpen, aiUrl }` |
| `rl:<bucket>` | short-lived rate-limit counters |

The console lists up to 500 members in one pass (KV `list` page limit). Beyond that,
move members to D1.
