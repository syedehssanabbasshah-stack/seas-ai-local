# Code signing Seas AI for Windows

Windows 11 **Smart App Control** blocks `Seas AI.exe` unless the file carries a valid
Authenticode signature from a publisher it trusts. There is no "Run anyway" button, so an
unsigned installer is unusable on those PCs. The release workflow in this repo signs both
`Seas AI.exe` and `Seas-AI-<version>-Setup.exe` as soon as a certificate is configured.

Signing does not need any code change: the build already reads the certificate from
environment variables that the workflow fills from repository secrets.

## What the pipeline does

`windows` job in `.github/workflows/build-installers.yml`:

1. **Check code signing certificate** — reads the secrets, reports on the run summary
   whether the build is signed, and fails early when the repository variable
   `REQUIRE_CODE_SIGNING` is `true` and no certificate is configured.
2. **Build installer** — `electron-builder` signs every `.exe` it produces
   (`Seas AI.exe`, the uninstaller and the NSIS installer) with `CSC_LINK` +
   `CSC_KEY_PASSWORD`, and adds an RFC 3161 timestamp so signatures stay valid after
   the certificate expires.
3. **Sign build output (signtool)** — runs after the build. It imports the certificate
   from the secret and signs every `.exe` that is not validly signed with `signtool`
   (`/fd SHA256`, `/tr http://timestamp.digicert.com /td SHA256`). It signs the app in
   `dist/win-unpacked` first, rebuilds the NSIS installer from those signed files
   (`--prepackaged`), then signs the installer. Smart App Control checks the installed
   `Seas AI.exe`, so signing only the installer is not enough. The temporary `.pfx` is
   deleted in the same step.
4. **Verify Authenticode signature** — runs `Get-AuthenticodeSignature` on every `.exe`.
   When a certificate was configured, any file whose status is not `Valid` fails the job,
   and so does a signature with no timestamp. An unsigned or half-signed build can
   therefore never reach a release.

## Which certificate you need

A **self-signed** certificate does not help: Smart App Control only trusts certificates
that chain to a public CA in the Microsoft Trusted Root Program, or a Microsoft-run
signing service. Since 1 June 2023 the CA/Browser Forum requires the private key of every
publicly trusted code signing certificate to live in a FIPS 140-2 Level 2 (or equivalent)
hardware module, so a brand-new CA certificate is usually **not** a downloadable `.pfx`
any more. That leaves three practical routes.

### Option A — CA cloud signing (OV or EV certificate)

Buy an OV/EV code signing certificate from a public CA and keep the private key in the
CA's cloud HSM, which the build reaches through a signing adapter instead of a `.pfx`.

- Vendors: SSL.com (eSigner), Certum (SimplySign), DigiCert (KeyLocker), Sectigo,
  GoGetSSL, GlobalSign. Cost is roughly **$200–$700 per year**, EV costs more and gives
  no SmartScreen advantage over OV since March 2024.
- Identity validation is manual: legal name, address, phone call-back, business
  documents (or an individual/IV certificate for a person). Plan for 1–5 business days.
- Cloud signing means **no hardware token on the runner**, but the adapter is
  vendor-specific: install the vendor's signing client on the Windows runner and
  authenticate it with the vendor credentials stored as secrets. Some vendors ship a
  Signtool-compatible CryptoAPI/KSP adapter, so `electron-builder` signs unchanged;
  others need their own CLI step after the build.
- Use this route if you want a classic certificate and your CA supports CI signing.

### Option B — Azure Artifact Signing (formerly Trusted Signing)

Microsoft's own signing service, aimed at exactly this case and the cheapest way to get a
trusted signature.

- **$9.99/month** (Basic, 5,000 signatures) or $99.99/month (Premium). Requires a paid
  Azure subscription; trial/sponsored subscriptions are not accepted.
- **Eligibility (checked November 2026):** organizations in the USA, Canada, the EU and
  the UK (with at least three years of verifiable tax history), or individual developers
  in the USA and Canada only. If you are outside those regions this option is not
  available.
- No certificate file and no token: Microsoft validates your identity, keeps the key in
  its HSM, issues short-lived certificates, and the workflow signs with
  `azure/trusted-signing-action` or the `AZURE_TENANT_ID` / `AZURE_CLIENT_ID` /
  `AZURE_CLIENT_SECRET` credentials that `electron-builder` understands. Wire it in the
  `windows` job after the build, replacing or preceding the `CSC_LINK` step.

### Option C — free for open source

- **SignPath Foundation** signs open-source projects for free through a GitHub App.
  Apply at <https://signpath.org/>; approval depends on the project's licence and
  activity.
- **Certum Open Source Code Signing** is a low-cost certificate for public OSS projects.

### Option D — legacy `.pfx` certificate

If you already own a `.pfx` (a certificate issued before June 2023, or one a CA still
delivers as a file), the workflow signs with it today, no changes needed. Follow the
steps below.

## Turning signing on in this repository

The workflow accepts three secret names for the same certificate, so any one pair works:
`WINDOWS_CERTIFICATE` / `WINDOWS_CERTIFICATE_PASSWORD` (used by the `signtool` step),
`CSC_LINK` / `CSC_KEY_PASSWORD` (the `electron-builder` default) and
`WIN_CSC_LINK` / `WIN_CSC_KEY_PASSWORD` (Windows-specific override). Add **two** secrets in
*Settings → Secrets and variables → Actions → New repository secret*:

| Secret | Value |
| --- | --- |
| `WINDOWS_CERTIFICATE` (or `CSC_LINK`, or `WIN_CSC_LINK`) | base64 of the `.pfx`, or an `https://` URL to it |
| `WINDOWS_CERTIFICATE_PASSWORD` (or `CSC_KEY_PASSWORD`, or `WIN_CSC_KEY_PASSWORD`) | the `.pfx` password |

Create the base64 value on your own machine — never in the repo:

```bash
# Linux / macOS / Git Bash
base64 -w0 seas-ai-codesign.pfx > csc-link.b64
```

```powershell
# Windows PowerShell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("seas-ai-codesign.pfx")) |
  Set-Content -NoNewline csc-link.b64
```

Paste the **contents of `csc-link.b64`** into `WINDOWS_CERTIFICATE` (it is one long line)
and the `.pfx` password into `WINDOWS_CERTIFICATE_PASSWORD`. Then either push a tag or run
the workflow manually with a tag input:

```bash
git tag v3.2.1 && git push origin v3.2.1
```

The run summary now shows a table with the signature status and publisher of every
`.exe`. To stop unsigned builds from ever being released, create the repository variable
`REQUIRE_CODE_SIGNING` = `true` (*Settings → Secrets and variables → Actions → Variables*);
the `windows` job then fails before building when the certificate is missing.

## Storing the certificate securely

A code signing key lets anyone sign malware in your name, so treat it like a password —
or stronger.

- **Only in GitHub secrets.** Never commit a `.pfx`, `.p12`, `.b64` dump or password;
  keep `*.pfx` / `*.p12` in `.gitignore`, and never paste the certificate or its password
  into an issue, a chat, a commit message or a build log.
- **Keep an offline backup.** Store the `.pfx` and its password in a password manager or
  an encrypted archive kept offline — losing them means buying a new certificate.
- **Use the narrowest scope that works.** Repository secrets are readable by *any*
  workflow on the repository, so never add a workflow that runs untrusted pull-request
  code. For stronger control, create an environment named `release` with required
  reviewers and store the two secrets as *environment* secrets, then add
  `environment: release` to the `windows` job; only approved runs get the certificate.
- **Protect the account, not just the key.** 2FA on GitHub and on the CA portal, and
  enable secret scanning with push protection on the repository.
- **Rotate before expiry.** Certificates issued from 1 March 2026 must not be valid for
  more than **460 days**; renew with the CA, replace `CSC_LINK` and `CSC_KEY_PASSWORD`,
  and keep the timestamping the workflow already applies so previously released builds
  stay verifiable.
- **If it leaks:** revoke the certificate at the CA first (that is what stops abuse),
  delete and re-create the secrets, re-issue the certificate, and re-release the current
  version so downloads carry the new signature.

## Verifying a release

Users (and you) can check a download on Windows:

```powershell
Get-AuthenticodeSignature .\Seas-AI-3.2.1-Setup.exe | Format-List Status, StatusMessage, SignerCertificate
```

`Status` must be `Valid` and the signer must be the publisher name on the certificate.
`NotSigned` means the file is the old unsigned build. The signature is also printed in
the `Verify Authenticode signature` step of the workflow run for each release.

## Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| Build log: `Signing certificate found` but `Sign build output (signtool)` fails on `FromBase64String` | The secret holds a file path or has line breaks. Paste the base64 text, not the `.pfx` path. |
| Build log: `no code signing certificate configured, signing is skipped` | `CSC_LINK` / `CSC_KEY_PASSWORD` are empty — the secret names are wrong or the secret was added to the wrong repository. |
| `Verify Authenticode signature` fails with a certificate configured | The `.pfx` is missing its intermediate certificates, or the timestamp server was unreachable. Export the `.pfx` again including the full chain. |
| `Error: Cannot find certificate` / `pfx` parse error | `CSC_KEY_PASSWORD` is wrong, or `CSC_LINK` contains line breaks, quotes or the file path instead of the base64 content. |
| Signing works, Smart App Control still blocks | The installed file is the old unsigned one, or only the installer was signed — check the workflow summary table lists every `.exe` as `Valid`. |
| Signature `Valid` but SmartScreen still warns | SmartScreen reputation builds over time for a new certificate; the warning becomes "unknown publisher" only for unsigned files, and disappears as downloads accumulate. |
| CA says there is no `.pfx` to download | Expected for certificates issued after June 2023: the key is in a token or cloud HSM. Use the CA's CI signing adapter, or Options B/C above. |
