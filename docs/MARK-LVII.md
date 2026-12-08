# Mark LVII pack

Everything from [FatihMakes/Mark-LVII](https://github.com/FatihMakes/Mark-LVII) that makes sense
inside a browser assistant, rebuilt as one self-contained module: `assets/js/mark.js` (panel styles
in `assets/css/mark.css`).

The pack mounts itself. Loading the module is the whole installation — if the page already ships the
drawer section and wires `initMark`, the pack uses those hooks; otherwise it injects its own panel,
button and hooks.

## What it adds

| Feature | How it works here |
| --- | --- |
| **Wake word** | Arms the existing speech engine on “Hey Seas”, sleeps when the room is quiet, and sends whatever follows the phrase. |
| **Routines** | Once at start-up, daily at a time, or every N minutes. Each routine either *says* a line or *does* a prompt through the normal chat pipeline. |
| **Background tasks** | The job is planned into up to four steps and run beside the chat. Every step is checkpointed to `localStorage`, so a reload resumes from the first unfinished step. Stop, resume, re-run or remove a task. |
| **Deep research** | Plans three questions, answers each with the brain, then writes a Markdown report; the panel offers it as a download. |
| **Instant acknowledgment** | A short spoken line (English or Roman Urdu, matching the request) the moment a long job starts. |
| **Memory panel** | Every stored fact with the date it was learned and a one-click forget. |
| **Voice picker** | Studio voice and rate, changeable live, stored with the rest of the settings. |

Nothing in the pack makes a network call of its own: the brain, the voice, the memory and the
checkpoints all come from the host app. The only storage is `localStorage` under `seas.mark.v1`
(routines, tasks, reports) and the app's own `seas.state.v2` / `seas.memory.v1`.

## Install in a Seas AI build

`assets/js/state.js` already loads the pack:

```js
if (typeof window !== 'undefined') {
  import('./mark.js?v=1').catch(() => {});
}
```

Open the panel with the lightning button in the voice header or **Ctrl + Shift + M**.

If the page ships the drawer section itself (as `index.html` here does), `app.js` can hand the pack
its real hooks so routine lines and task summaries animate the orb and the lips:

```js
import { initMark, renderMark } from './mark.js?v=1';
// inside start(), after bindSettings():
initMark({ send, say, addMsg, syncWake });
$('#markBtn')?.addEventListener('click', () => showView('mark'));
```

## Differences from the desktop original

Mark LVII drives a Windows/macOS/Linux machine from Python: it opens apps, types, clicks, captures
the screen and runs background Python threads. This app is a browser/Cloudflare Worker assistant, so
the pack keeps the assistant-shaped parts — wake word, routines, resumable tasks, research, memory,
voice — and leaves the desktop control to the Electron shell's existing allow-listed toolkit.
