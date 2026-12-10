## Install in one step — no commands

1. Run `Seas-AI-<version>-Setup.exe` (or the AppImage on Linux) and finish the wizard.
2. Open **Seas AI**.
3. That is all. The window opens immediately and downloads the offline brain
   (Qwen2.5 3B, about 2.1 GB) by itself in the background — one line in the chat
   keeps the percentage up to date. A cut download resumes on the next start, and
   the local model is loaded automatically as soon as the file is complete, so the
   first answer already comes from this PC with no internet and no API key.

From a source clone the same thing is `npm install` + `npm start` (or double-click
`setup.cmd` on Windows, which also installs the dependencies).

## What is new in 4.3.0 — Ultron ops pack

The useful tools from [AbuZar-Ansarii/Ultron](https://github.com/AbuZar-Ansarii/Ultron) are rebuilt
in plain JavaScript and Node. Say these lines in the chat:

| Say | What happens |
| --- | --- |
| **“system status”** / **“cpu usage”** | Live CPU %, memory, disk, uptime, process count, heaviest apps |
| **“processes”** / **“kill chrome”** | Top processes by memory; close one by name |
| **“network audit”** / **“ping google.com”** / **“is github.com down”** | DNS, ping latency, HTTPS answer, local IP, listening ports |
| **“purge temp files”** / **“empty recycle bin”** | Temp files older than 24 h, and the Recycle Bin |
| **“coding mode”**, **“gaming mode”**, **“research mode”**, **“chill mode”**, **“creative mode”**, **“cyber mode”** | Opens the apps and sites for that workspace |
| **“sonar”**, **“red alert”**, **“repulsor”**, **“holo boot”** | A short HUD sound from the Web Audio API |

Also in 4.3.0: sign in from inside the app with the website account, the offline brain download
starts after sign-in, the version label comes from `package.json`, and every new deploy reaches
the app within 30 seconds.

Features that need extra hardware or vendor keys are not ported: OpenCV hand tracking, Bluetooth
recon, Android ADB, Home Assistant lights and biometric Face ID.

## Downloads in this release

| File | For |
| --- | --- |
| `Seas-AI-<version>-Setup.exe` | Windows 10/11 x64 installer |
| `Seas-AI-<version>-x86_64.AppImage` | Linux x64 |
| `Seas-AI-Cloudflare-<version>.zip` | Web build for Cloudflare Pages |

---

# Windows: "Smart App Control blocked an app that may be unsafe"

Windows 11 shows this box for `Seas AI.exe` because the installer is **not code-signed**.
Nothing is corrupt: Smart App Control only runs apps that are signed by a trusted
publisher or already have a good reputation, and it has **no "Run anyway" button**.

The blocked path is the installed copy, so you can fix it without downloading anything
again.

## Fix it on this PC (about 2 minutes)

1. Start menu → **Windows Security**.
2. **App & browser control** → **Smart App Control settings**.
3. Set it to **Off**, confirm, then launch `Seas AI` (or run
   `Seas-AI-<version>-Setup.exe` again).

What to expect:

- Microsoft does not allow Smart App Control to be switched back on without resetting
  Windows. Windows Security will keep saying the device is "less protected" — that is
  the normal consequence of turning it off, not an error.
- If the exe was downloaded with a browser, also open its **Properties → General →
  Unblock** before running.

## If you want to keep Smart App Control on

Use a build Windows already trusts:

- **Web app (nothing to install):** https://seas-ai-local.syedarida1673.workers.dev/
- **From source:** `npm install` then `npm start` in the repo — Electron is signed by
  GitHub/Microsoft tooling, so nothing is blocked.

## Fix it for every user (code signing)

The build workflow signs `Seas AI.exe` and the installer automatically as soon as two
repository secrets exist. How to obtain a certificate, which kinds Smart App Control
accepts, and how to store it safely is in [code-signing.md](code-signing.md).

| Secret | Value |
| --- | --- |
| `CSC_LINK` | base64 of your `.pfx`, or an https URL to it |
| `CSC_KEY_PASSWORD` | the `.pfx` password |

A self-signed certificate does **not** help: Smart App Control needs a certificate from
a public CA (OV/EV code signing, normally delivered through the CA's cloud HSM because
private keys may no longer be exported since June 2023), a signing service such as
Azure Artifact Signing, or a free service for open-source projects such as
SignPath Foundation.

The `windows` job records the Authenticode status and publisher of every `.exe` on the
run summary, and fails if a configured certificate did not validly sign a file — so an
unsigned build is never released by accident. Setting the repository variable
`REQUIRE_CODE_SIGNING` to `true` makes unsigned builds fail instead of shipping. Once the
secrets are set, the next tagged build ships a signed `Seas AI.exe` and
`Seas-AI-<version>-Setup.exe` that Smart App Control accepts.

## Verify a download

Every release is built by GitHub Actions from the tagged commit. On Windows, check a
download with:

```powershell
Get-AuthenticodeSignature .\Seas-AI-<version>-Setup.exe | Format-List Status, StatusMessage
```

`Status` must be `Valid`; `NotSigned` means it is a build from before signing was
enabled. The same status is printed in the `Verify Authenticode signature` step of the
workflow run.
