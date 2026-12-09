# Seas AI 3.9.0 — Deploy Guide (CMD / PowerShell)

> ⚠️ **Yeh folder ab sirf launcher hai.** Site Cloudflare **Pages** project `seas-ai-agent`
> par jati hai, is liye deploy ka sahi tareeqa hai: repo root se `npm run deploy`
> (ya yahan `deploy.cmd` / `deploy.ps1`, jo wahi command chalate hain).
> Worker par deploy: `npm run deploy:worker` (ya `npx wrangler deploy`) — `wrangler.toml` mein
> entry point `dist-web/_worker.js` set hai, is liye yeh ab kaam karta hai.
> Pages par deploy: `npx wrangler pages deploy dist-web --project-name seas-ai-agent`

Yeh folder **poora** Cloudflare par chalta hai: Seas AI app + access portal (`/access`),
member dashboard (`/dashboard`) aur chhupa admin console (`/panel-9f4c/`).

> **3.9.0 mein naya:** **ElevenLabs hata diya** — studio voice ab free hai (koi key nahi).
> Settings > VOICE mein nayi voice list: Auto, Urdu, Urdu clear (slow), English US/UK/AU/IN,
> Hindi, Arabic aur Device voice. Test Your Voice button Urdu + English dono sunata hai aur
> batata hai kaunsi engine boli. `GEMINI_API_KEY` ho to wohi best voice, warna free native voice.
> **Continue with Google** ab ek click mein usi Google account se sign in karta hai jo browser
> mein pehle se open hai (One Tap, warna Google ka account chooser), aur sign-in ke foran baad
> **isi ID par password rakhne** ka option aata hai (skip bhi kar sakte hain).

> **3.8.0 mein naya:** Download section ab sirf admin ki upload ki hui files dikhata hai
> (Windows/macOS/Linux ke purane fixed cards hata diye) — admin panel ke **Products Filemanager**
> se jo file publish hogi, wahi website par `/download/<id>` se utarti hai.
> Sign-in page par **Continue with Google / Continue with Apple / Continue with email**
> (email 6-digit code se, koi password nahi). Admin console: 15 minute inactivity par khud
> sign out, duplicate tab mein panel nahi khulta, aur email/password browser mein save nahi hote.
> Member OTP ab sirf email par jata hai (WhatsApp channel hata diya).

> **3.7.0 mein naya:** poora admin panel — Orders & Payments (payment proof verify, licence +
> download delivery, invoice), Users Control (contact cards, credentials reset, manual OTP),
> Create New & Staff (roles + permissions), Products & Code, AI & Web Pricing (USD prices,
> exchange rates, add-ons, batch fees), Web & App Services, Company Accounts, Finance & Payouts,
> Moderation & Reviews, Posts & Articles, Live & Quotes (homepage cards + website quote form),
> Monthly Sales Report (CSV), Features & Updates, Products Filemanager (apni setup files upload
> karein — website ke Download section mein live), Support Tickets, Audit Log aur Settings.
> Staff sirf us ke role ki sections dekhta hai. Admin credential change abhi bhi owner email
> ke 6-digit code se hota hai.
>
> **3.6.0 mein naya:** site par Home / About / Pricing / Download / Blog / Guide / Contact,
> teen plans (Starter free, Basic $15, Power $39, Lifetime $149), 45 currencies ka
> selector aur 8 languages (اردو, العربية, हिन्दी, Español, Français, 中文, Türkçe).
> Download button `/SEAS-AI-AGENT-App.zip` se app ki portable copy deta hai.
> Prices/billing sirf display hain — koi payment gateway is build mein nahi hai.

> **404 kyun aa raha tha?**
> `odd-shape-1387.syedarida1673.workers.dev/access?mode=signin` par 404 ka matlab sirf yeh hai ke
> us worker par **code** deploy nahi hua (sirf static files upload hui thin, ya worker khali tha).
> `/access` ek route hai jo `_worker.js` banata hai — file upload karne se route khud nahi banta.
> Neeche diye steps worker code ko deploy karte hain, is liye `/access` khul jayega.

---

## 0) Pehle yeh check karein (1 minute)

Browser mein kholein:

```
https://odd-shape-1387.syedarida1673.workers.dev/api/site-config
```

| Jawab | Matlab | Kya karein |
| --- | --- | --- |
| JSON (curly brackets) | Worker chal raha hai | Aage barhein |
| `404` / HTML error | Worker code deploy nahi hua | Neeche Step 1 ya Step 2 |

---

## 1) Sab se aasan tareeqa — Dashboard se paste (2 minute)

1. Cloudflare Dashboard → **Workers & Pages** → `odd-shape-1387` → **Edit code**.
2. Puraani lines select karein (`Ctrl+A`) aur delete karein.
3. Is folder ki `_worker.js` file Notepad mein kholein → `Ctrl+A` → `Ctrl+C`.
4. Cloudflare editor mein `Ctrl+V` → **Deploy**.
5. `Ctrl+Shift+R` se page hard refresh karein.

Phir bhi "KV / portal setup" ka message aaye to Step 3 (KV binding) zaroori hai.

---

## 2) CMD ya PowerShell se deploy (recommended)

### Zaroori cheez
- **Node.js LTS** installed ho (`node -v` chale). Nahi to https://nodejs.org se install karein.

### CMD (Command Prompt)

```bat
cd /d "C:\path\to\folder-jisme-index.html-hai"
node -v
npx wrangler login
npx wrangler whoami
npm run deploy
```

### PowerShell (Windows PowerShell ya Terminal)

```powershell
cd "C:\path\to\folder-jisme-index.html-hai"
node -v
npx wrangler login
npx wrangler whoami
npm run deploy
```

`wrangler login` browser kholta hai — apna Cloudflare account allow karein, phir terminal
khud wapas aa jata hai.

`npm run deploy` kya karta hai:
- `npm run web:build` se `dist-web/` banata hai (index.html, _worker.js, assets, appfiles).
- `npx wrangler pages deploy dist-web --project-name seas-ai-agent` se woh folder
  Cloudflare Pages par upload karta hai → `/`, `/access`, `/dashboard`, `/panel-9f4c/`, `/api/*` sab live.

> **Naam zaroori hai:** `wrangler.toml` mein `name` wohi rakhein jo Cloudflare dashboard par
> worker ka naam hai. Wohi naam rakhne se URL `odd-shape-1387.syedarida1673.workers.dev` hi rehta hai.
> Naya naam likha to URL badal jayega.

### Ek click wala shortcut

- **CMD:** `deploy.cmd` par double click (ya `deploy.cmd` likh kar Enter).
- **PowerShell:** `powershell -ExecutionPolicy Bypass -File .\deploy.ps1`

---

## 3) Member database (KV) — ek hi dafa

Portal members KV mein rehte hain. KV ke baghair sign up/sign in kaam nahi karega.

### CMD / PowerShell dono mein

```bat
npx wrangler kv namespace create seas-portal
```

Output aisa aayega:

```
[[kv_namespaces]]
binding = "PORTAL"
id = "a1b2c3d4e5f6..."
```

1. `wrangler.toml` kholein.
2. Neeche wala hissa un-comment karein aur `id` ki jagah apna id paste karein:

```toml
[[kv_namespaces]]
binding = "PORTAL"
id = "a1b2c3d4e5f6..."
```

3. Dobara deploy karein:

```bat
npx wrangler deploy
```

**Dashboard se karna ho to:** Storage & Databases → KV → Create namespace (`seas-portal`) →
apne Worker → Settings → Bindings → Add → KV namespace → Variable name: `PORTAL` → wohi namespace → Save → Deploy.

---

## 4) Test (deploy ke baad)

| URL | Kya aana chahiye |
| --- | --- |
| `/` | Seas AI app (sign-in gate ke sath) |
| `/api/site-config` | JSON |
| `/access` | Sign in / Sign up card (cyan gradient buttons) |
| `/dashboard` | Sign in ke baad member ID card |
| `/panel-9f4c/` | Admin console ka lock screen |

Pehla test:
1. `/access` → **Sign up** → naam, email, password → ID ban jayegi (status *pending*).
2. `/panel-9f4c/` → admin username + password → **Members → Pending approval → Approve**.
3. `/access` → usi email/password se **Sign in** → seedha Seas AI app khul jayega.

---

## 5) Optional secrets (sirf zaroorat par)

```bat
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put OWNER_EMAIL
```

- `GEMINI_API_KEY` — behtar studio voice ke liye (Workers AI binding ho to brain ke liye zaroorat nahi).
- `OWNER_EMAIL` — owner/admin ka email (default: `syedehssanabbasshah@gmail.com`).

Sign-in sirf email + password se hota hai — na koi mail service key chahiye, na Google/Apple OAuth.

Har command value maangega — paste karke Enter. Value chat mein kabhi na likhein.

---

## 6) Masle aur unka hal

| Nazar aa raha hai | Wajah | Hal |
| --- | --- | --- |
| `/access` par 404 | Worker code deploy nahi hua | Step 1 ya Step 2 |
| "Storage is not connected" / KV ka message | KV binding missing | Step 3 |
| Sign up ke baad sign in par "admin approval ka intezar" | Member pending hai | `/panel-9f4c/` → Approve |
| Purana design dikh raha hai | Browser cache | `Ctrl+Shift+R` |
| `wrangler deploy` par "not authenticated" | Login nahi hua | `npx wrangler login` |
| `wrangler deploy` par "name already exists" | Doosre account ka worker | `wrangler.toml` mein apna worker naam likhein |
| Admin login ghalat | Default creds badle ja chuke | KV mein `admin:cred` hai; console se reset karein ya KV se key delete karein |
| Sign in ke baad "Sign-in nahi ho saka / Portal se tasdeeq nahi hui" | 3.4.x tak app apne hi worker ko dobara `fetch` kar ke ticket verify karta tha; production par woh round trip fail ho jata tha (local par chalta tha) | 3.5.0 ka `_worker.js` deploy karein — ab ticket usi worker ke andar KV se verify hota hai |
| Sign in par "Server error. Thori der baad try karein." | 3.4.0 tak password hashing 210,000 iterations par thi, jo Cloudflare Workers reject karta hai (max 100,000) | 3.5.0 ka `_worker.js` deploy karein (Step 1 ya Step 2) |

---

## 7) Files is folder mein

```
index.html          app ka static shell (root par hona zaroori hai)
_worker.js          poora server: app + portal + admin + APIs
wrangler.toml       worker naam + KV binding
deploy.cmd          CMD ke liye one-click deploy
deploy.ps1          PowerShell ke liye one-click deploy
assets/ appfiles/   app ke static files
DEPLOY-GUIDE.md     yeh guide
```
