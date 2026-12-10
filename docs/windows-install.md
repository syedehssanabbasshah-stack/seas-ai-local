# Install Seas AI on Windows

Windows can stop the Seas AI installer in two places. Both are Windows
settings, not app errors.

## 1. Smart App Control says "blocked"

Smart App Control lets Windows run only apps it can vouch for. An installer
that is not code-signed is blocked. Cloudflare and GitHub deliver the same
unsigned file, so the block happens on any normal download.

**Fix, part one — remove the download mark:**

1. Put `Seas-AI-<version>-Setup.exe` in `Downloads` or `Desktop`.
2. Double-click **`Seas-AI-Unblock.cmd`** (in this folder).
3. It prints `unblocked: ...` for each installer it finds.

**Fix, part two — turn Smart App Control off (only you can do this):**

1. Open **Windows Security**.
2. Go to **App & browser control → Smart App Control → Settings**.
3. Choose **Off**. A Windows restart may be needed.

Once Smart App Control is on and then turned off, Windows can ask for a reset.
To avoid that, turn it off before you install. The app still works with
SmartScreen; that one asks "More info → Run anyway".

## 2. SmartScreen says "Windows protected your PC"

1. Click **More info**.
2. Click **Run anyway**.

## After install

1. Open **Seas AI** from the Start menu.
2. Click **SIGN IN**. The website login page opens in a small window.
3. Make an account with Google, or with email and password.
   - Google is verified, so the account is active at once.
   - Email + password waits for owner approval.
4. The app opens with your name and member ID. This is the same account and the
   same ID that the website shows in the same browser.
5. After sign-in the offline brain downloads by itself: the engine and the
   voices first, then the model (about 2 GB). The window title shows the
   percentage.
6. When the model is complete the app starts it. Answers then come from this PC
   with no internet and no API key. You can also give commands, like
   "open chrome" or "volume 30".

## Where the files go

| What | Where |
| --- | --- |
| Model, engine, voices | `%APPDATA%\Seas AI\local-ai` |
| Download log | the window title shows the percentage; a cut download resumes next start |

## Updates

The app loads the interface from Cloudflare. Every 30 seconds it asks
`version.json`. When a new deploy is live, the window reloads into it by
itself. No new installer is needed for a page or brain change. The title bar
shows the live version.
