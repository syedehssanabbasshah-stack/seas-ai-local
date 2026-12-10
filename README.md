# SEAS AI · Generation 3

A sci-fi AI character that lives in your PC — a voice, a personality and a memory of you, in one
page. Choose the **female** character or the **male** character (hair, eyes, blush and mood are
drawn live on canvas, with three looks: Light hologram, Anime character, Dot cloud), talk with your
voice, and let it remember what you tell it.

## Built-in mind (no key needed)

Seas ships with an offline mind that always answers, even with no API key and no network: maths and
percentages, unit and temperature conversion, date arithmetic, world time zones, word/character
count, base64 and slugify, a small knowledge base, device diagnostics, a morning briefing and a
25-minute focus mode. It is the third layer of `assets/js/brain.js` — skills first, then the mind,
then the offline pack, then the cloud/remote brain for open conversation.

Try **“Jarvis, brief me”**, **“focus mode”**, **“10 km to miles”**, **“what date is in 10 days”**,
**“what time is it in London”** or **“Jarvis, commands”** for the full surface.

## Offline pack (local LLM + local voice)

A real brain lives on the PC: Qwen2.5 3B Instruct (Q4_K_M, **1.96 GB**), the llama.cpp
`llama-server` that runs it (**24 MB**), and Piper with English + Urdu voices (**143 MB**) —
**about 2.1 GB**. After that the app answers and speaks with no internet and no API key.

**Nothing to type.** The moment the app window opens it checks the pack and, if the brain is
missing, starts the download by itself in the background — no terminal, no command, no key. The
engine and the voices land first (a minute), the model follows, and the chat keeps one line
updated with the percentage (the window title carries it too). A cut download resumes next
time, and `llama-server` is started automatically as soon as the model file is complete.

| You want | How |
| --- | --- |
| install everything and open the app | double-click `setup.cmd` (Windows) or `setup.sh` (macOS/Linux), or `npm run setup` |
| just open the app — it downloads the brain itself | `npm start` |
| watch the download in a terminal instead (optional) | `npm run local:setup` |
| see what is on disk | `npm run local:status` |
| force a reload of the model | say **“start local brain”** |

On a fresh clone the whole PC path is:

```bash
git clone https://github.com/syedehssanabbasshah-stack/seas-ai-local.git
cd seas-ai-local
npm install   # Electron 45 + builder
npm start     # app opens and downloads the offline brain by itself
```

`setup.cmd` / `setup.sh` do the `npm install` for you and then start the app, so a double-click is
the only step on a new PC (Node.js 20+ installed once).

The header then reads **SYS · offline brain** and stops using the cloud for chat. Untracked
folders (`local-ai/models`, `local-ai/runtime`, `local-ai/voice`, `*.gguf`) are ignored by git, so a
pull never touches the downloaded pack.

The order in `assets/js/brain.js` is now skills → built-in mind → **offline pack**
(`llama.cpp` on `127.0.0.1:8787`) → cloud worker → remote engine → local core, and the voice falls
back to Piper when the studio voice cannot be reached. Sizes, licenses and file layout:
[local-ai/README.md](local-ai/README.md).

> Model weights are downloaded, never committed — that is why the repo stays small while the
> installed app is large. The character is drawn in code (`assets/js/avatar.js`), so this build
> has no separate 500–800 MB 3D model/texture pack.

The same page runs in three places and always looks the same:

| Where | What runs |
| --- | --- |
| **Cloudflare Pages** | `index.html` + `_worker.js` — the site, with the cloud brain and the voice |
| **Desktop app** (Electron) | loads that same Cloudflare page, so a change published there shows up in the PC app |
| **Bundled fallback** | the identical `index.html` shipped in the installer, used when the cloud is offline |

## Install from GitHub

```bash
git clone https://github.com/syedehssanabbasshah-stack/seas-ai-local.git
cd seas-ai-local
npm install        # Electron 45 once, ~275 MB
npm start          # desktop app (downloads the offline brain itself)
```

**Code → Download ZIP** works the same way — or double-click `setup.cmd` on Windows. For the
browser build instead, run `npm run web:preview` and open <http://localhost:3002>.

## Installers

Everything below is attached to every tagged release (**Releases** page):

| Platform | File | Install |
| --- | --- | --- |
| Windows 10/11 x64 | `Seas-AI-<version>-Setup.exe` | Run it, pick the folder, finish. |
| Linux x64 | `Seas-AI-<version>-x86_64.AppImage` | `chmod +x Seas-AI-*.AppImage`, run it. |
| Cloudflare Pages | `Seas-AI-Cloudflare-<version>.zip` | Unzip, then **Workers & Pages → your project → Create deployment → Upload assets**. |

### Windows 11: “Smart App Control blocked an app that may be unsafe”

The installer is **not code-signed**, so Smart App Control refuses it and there is no “Run anyway”.
Either run it from source (`npm install` + `npm start`, works today) or sign the build by adding
`CSC_LINK` (base64 `.pfx` or a URL to it) and `CSC_KEY_PASSWORD` as repository secrets — the CI
workflow then signs `Seas AI.exe` and the installer automatically.

## Cloudflare Pages → one UI for web and desktop

The site is what ships to Cloudflare, and the desktop app **loads that page**, so anything you
publish there is in the PC app too — no reinstall. The app asks `version.json` every 30 seconds and
reloads the window as soon as the build changes. `cloud.json` holds the address:

```json
{ "url": "https://seas-ai-local.syedarida1673.workers.dev/", "clearCache": true }
```

With a `url` the app clears the HTTP cache and loads it, so a fresh deploy is never hidden behind a
stale file. The build also carries the access portal (`/access`, `/api/signin`), so the sign-in
screen in the PC app really opens the form. With an empty `url`, `npm start -- --local`, or the site being unreachable, the app
opens its bundled copy instead. Only the bundled origin and the configured cloud origin keep the
window controls and the desktop toolkit.

### The worker (`_worker.js`)

`_worker.js` turns the Pages project into the app's backend. Routes:

| Route | What it does |
| --- | --- |
| `POST /api/brain` | streaming chat; Gemini, Workers AI and any OpenAI-compatible provider, plus council mode that merges several brains |
| `POST /api/tool/tts` | the character's cloud voice (male `Charon`, female `Kore`), native Urdu/English |
| `POST /api/tool/stt` | speech-to-text in Urdu, English or a mix (Whisper fallback) |
| `GET /api/tool/news` | headlines from five world feeds |
| `POST /api/tool/search` · `websearch` · `read_page` | live web research |
| `POST /api/tool/image` | image generation (Gemini or Flux) |
| `POST /api/tool/youtube` | finds a playable video |
| `POST /api/tool/see` | visual intelligence — the brain reads a screenshot (needs `GEMINI_API_KEY`) |
| `POST /api/tool/frame_check` | can a page be shown inside the app |
| `GET /SEAS-AI-AGENT-App.zip` | builds the PC copy on the fly, already pointing at the live site |

Fair use is built in: per-IP requests per minute, a daily limit, two simultaneous requests, and a
global safety valve.

### Bindings that switch features on

**Cloudflare dashboard → your Pages project → Settings → Bindings / Variables:**

| Binding | Type | Turns on |
| --- | --- | --- |
| `AI` | Workers AI | the free brain (`/api/brain`), Whisper STT, Flux images |
| `GEMINI_API_KEY` | Secret | the character's voice (`/api/tool/tts`), Gemini chat, STT and search |

Optional: `ACCESS_CODE` (visitors must enter a code), `ALLOWED_ORIGINS` (extra CORS origins),
`DAILY_PER_IP`, `RATE_PER_MIN`, `MAX_INFLIGHT_PER_IP`, and `LLM_API_KEY` + `LLM_BASE_URL` +
`LLM_MODEL_FAST` / `LLM_MODEL_SMART` for an OpenAI-compatible provider. `GET /api/status` reports
what is connected.

### Build and publish

```bash
npm run web:build     # → dist-web/  (index.html, _worker.js, sw.js, manifest, appfiles, headers)
npm run web:preview   # http://localhost:3002 to check it
npm run web:zip       # → dist-cloudflare/Seas-AI-Cloudflare-<version>.zip
```

Then deploy from a machine — either as a **Worker** or to **Pages**:

```bash
npm run deploy:worker  # build + `wrangler deploy` (Worker, one entry point)
npm run deploy         # build + `wrangler pages deploy` (Pages, uploads dist-web)
```

`wrangler.toml` is a Worker config: `main = "dist-web/_worker.js"` and
`[build] command = "node scripts/web-build.mjs"`. So the one file that holds the app and the
access portal is the entry point, and `npx wrangler deploy` works — from Cloudflare's Git build
too, which is why a push now deploys on its own.

On Windows, `deploy.cmd` (or `deploy.ps1`) does the same: check Node, log in, build, upload.

#### Automatic deploy from GitHub (recommended)

`.github/workflows/deploy-pages.yml` builds and publishes the site on every push to `main`. Add two
repository secrets under **Settings → Secrets and variables → Actions**:

| Secret | Where to get it |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | Cloudflare → **My Profile → API Tokens → Create token** → *Cloudflare Pages: Edit* |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare → **Workers & Pages** → Account ID on the overview page |

The workflow runs `npm run web:build` (Node only, no Electron download) and then
`wrangler pages deploy dist-web --project-name=seas-ai-agent --branch=main`, so
`https://seas-ai-local.syedarida1673.workers.dev/` always matches `main`.

Only the page and `_worker.js` live in the cloud. The ~2 GB GGUF model, `llama-server` and Piper
cannot run on Cloudflare, so they stay on the PC: the app asks the local engine on
`127.0.0.1:8787` first and falls back to the cloud brain when it is not running.

> **Windows install:** if Windows says Smart App Control blocked the installer, run
> `Seas-AI-Unblock.cmd`, then turn Smart App Control off in Windows Security. Steps are in
> [docs/windows-install.md](docs/windows-install.md).

> **Sign in:** in the PC app, SIGN IN opens the website login page in a small window. The same
> account and member ID work in the browser. The offline model starts downloading only after
> sign-in, so nobody waits for 2 GB before having an account.

> **Members need one KV namespace.** Create it as `seas-portal` and keep it in `wrangler.toml`
> under `[[kv_namespaces]]` as `PORTAL`. `wrangler deploy` sends this file as the full binding
> list, so a KV binding that is only in the dashboard is removed by the next deploy. Variables
> and secrets are different: `keep_vars = true` keeps the dashboard ones.

Or unzip the release's Cloudflare zip and use **Create deployment → Upload assets**. Cloudflare
does not accept a zip directly: unzip it first.

> The page itself is one large `index.html`. If you edit it on the live site, the
> **Sync the web app page** workflow (`Sync the web app page` → *Run workflow*) copies the published
> page back into the repo, so the installers and the Pages build keep the same file.

## The character

The core panel draws a real character, not an icon. Pick **FEMALE** or **MALE** in the panel, and switch
between three looks:

| Look | What it is |
| --- | --- |
| **HOLO** | light-line hologram — violet and pink for the female, ice blue for the male |
| **CHARACTER** | the anime figure: hair with strand physics, catch-lights in the eyes, headset, blush |
| **DOTS** | the same face as a cloud of light points |

Hair swings on a wind simulation, the body breathes, the eyes follow the pointer, blinking is random, and
the mouth is driven by the speech envelope while the voice talks — listening draws sound waves, thinking
draws dots. All of it lives in `assets/js/avatar.js`; the choice is kept in `state.look` and `state.gender`,
and the gender also picks the voice (male `Charon`, female `Kore` on the cloud voice).

## What the character can do

- **Talk** — mic in, spoken answer out; the language follows what you speak (Urdu / English /
  Roman Urdu), with a male or a female voice.
- **Remember** — name, plans, the things you care about, stored in `localStorage` on your device.
- **Three looks** — Light hologram, Anime character, Dot cloud; plus mood, blinking, lip-sync.
- **Agent Town** — the multi-agent simulation that runs beside the chat.
- **News desk** — world headlines, refreshed from five feeds.
- **Research** — live search, page reading and a short answer with sources.
- **Images and video** — prompt an image, or ask for a YouTube video that plays inside the app.
- **PC check** — reports what the desktop shell allows on this machine.
- **Screen vision** — “what is on my screen” captures the screen and the vision model reads it back
  (apps, window titles, error text) in the PC app.
- **Video in the conversation** — paste a YouTube link and the player opens right inside the reply;
  SEAS WATCH next to it has the transcript, timestamped notes and deep analysis.

## Ultron ops pack (same version, 4.3.0)

The useful tools from [AbuZar-Ansarii/Ultron](https://github.com/AbuZar-Ansarii/Ultron) are rebuilt
here in plain JavaScript and Node — no Python, no OpenCV, no extra package. Say the line below in
the chat:

| Say | What happens |
| --- | --- |
| **“system status”** / **“cpu usage”** | Live CPU %, memory, disk, uptime, process count, heaviest apps |
| **“processes”** / **“kill chrome”** | Top processes by memory; close one by name (Windows/OS guard rails) |
| **“network audit”** / **“ping google.com”** / **“is github.com down”** | DNS, ping latency, HTTPS answer, local IP, listening ports |
| **“purge temp files”** / **“empty recycle bin”** | Removes temp files older than 24 h, and can empty the Recycle Bin |
| **“coding mode”**, **“gaming mode”**, **“research mode”**, **“chill mode”**, **“creative mode”**, **“cyber mode”** | Opens the apps and sites for that workspace (desktop) or the main site (browser) |
| **“sonar”**, **“red alert”**, **“repulsor”**, **“holo boot”** | A short procedural HUD sound, made with the Web Audio API |

These run on the PC app where they need the machine, and the chat says so in the browser build.
The Ultron parts that need hardware or vendor keys — OpenCV hand tracking, Bluetooth/BLE recon,
Android ADB, Home Assistant lights, biometric Face ID and the Python self-evolution engine — are
not ported. They need a camera model, a phone bridge and smart-home credentials, not a web page.

## Mark LVII pack

The ideas from [FatihMakes/Mark-LVII](https://github.com/FatihMakes/Mark-LVII) that make sense in a
browser, rebuilt in `assets/js/mark.js` and opened from the lightning button in the voice header
(or **Ctrl + Shift + M**):

- **Wake word** — “Hey Seas” stays armed, sleeps when the room is quiet, and takes the command that
  follows the phrase.
- **Routines** — once at start-up, daily at a time, or every N minutes; each one either *says* a
  line or *does* a prompt through the normal brain.
- **Background tasks** — a long job is planned into up to four steps and run beside the chat. Every
  step is checkpointed to `localStorage`, so a reload resumes where it stopped; stop, resume or
  remove any task.
- **Deep research** — plans three questions, answers each, then writes a Markdown report you can
  download from the panel.
- **Instant acknowledgment** — a short spoken line in your language the moment a long job starts.
- **Memory panel** — every stored fact, when it was learned, and a one-click forget.
- **Voice picker** — studio voice and rate, changeable live.

Everything in the pack runs on the device; `mark.js` makes no network calls of its own.

The desktop shell keeps the allow-listed PC toolkit in the main process (`pc.js`): apps, sound,
files, screenshots, windows and power actions. It is reachable only from the trusted shell origin,
never from a page loaded in the window, so a prompt injection cannot become a shell command.

## Files

```
index.html              the whole Generation-3 app (characters, voice, memory, Agent Town)
_worker.js              Cloudflare Worker backend: brain, voice, STT, news, search, image, YouTube
sw.js                   service worker (offline shell)
manifest.webmanifest    PWA manifest (assets/favicon.svg is the icon)
appfiles/               files inside the in-app PC download (local server, launchers, readme)
main.js                 Electron main process (app:// scheme, cloud-first loading, permissions, pc IPC)
pc.js                   desktop control toolkit: apps, sound, files, screenshots, power
preload.js              contextBridge window-control + PC-control API
assets/js/desktop.js    renderer bridge to the PC layer (browser-safe fallback)
cloud.json              cloud URL — the desktop app loads the Cloudflare build (empty = bundled)
scripts/web-build.mjs   collects the app + worker + icons into dist-web/ for Cloudflare Pages
scripts/cloudflare-zip.mjs  packs dist-web/ into dist-cloudflare/Seas-AI-Cloudflare-<version>.zip
web/_headers            Cloudflare Pages headers (no-cache HTML, cached assets)
web/_redirects          serves the SVG icon for the icon paths the page asks for
wrangler.toml           Cloudflare Worker config (entry: dist-web/_worker.js)
assets/js, assets/css   the modular shell — mark.js is the Mark LVII pack (wake word, routines, tasks)
.github/workflows/      installers + release, the Cloudflare zip, and the page sync
```

## Privacy

Memory, transcript, to-dos and settings stay in `localStorage` on your device. What you say or type
goes to the AI to be answered — through your own Cloudflare deployment. The app uploads no files
unless you attach one.
