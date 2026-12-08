# Seas AI — local pack (offline brain + offline voice)

Yeh folder offline AI ka ghar hai. **Weights repo mein nahi hote** — ek dafa download
hote hain (`npm run local:setup`), phir app bina internet aur bina kisi API key ke
jawab deta hai aur bolta hai.

```
local-ai/
  manifest.json      har component: URL, exact bytes, license, kahan save hoga
  installed.json     setup ke baad banti hai (kya install hua, kab)
  models/            Qwen2.5 3B Instruct Q4_K_M  → 1.96 GB   (offline brain)
  runtime/llama/     llama.cpp llama-server      → 24 MB      (model chalata hai)
  voice/             Piper + en_US/ur_PK voices  → 143 MB     (offline voice)
```

## Install

```bash
npm run local:status     # kya already mojood hai (size ke sath)
npm run local:setup      # baqi download + unpack (resume hota hai)
```

Windows par total **~2.1 GB** (Electron shell ke sath installer ~2.3 GB):

| Component | Size | Kya karta hai |
| --- | --- | --- |
| Qwen2.5 3B Instruct (Q4_K_M, GGUF) | 1.96 GB | chat, writing, code, sawal — CPU par |
| llama.cpp `llama-server` (Windows x64 CPU) | 24 MB | model load kar ke `127.0.0.1:8787` par serve karta hai |
| Piper voice engine | 21 MB | text → speech, PC par |
| English voice `en_US-lessac-medium` | 60 MB | English awaaz |
| Urdu voice `ur_PK-fasih-medium` | 62 MB | Urdu / Roman Urdu awaaz |

Har file ka size `manifest.json` mein exact bytes ke tor par likha hai; download
adhoora reh jaye to `.part` file wahin se resume hoti hai, aur size match na ho to
script fail ho jata hai (aadhi/corrupt file kabhi install nahi hoti).

> **3D avatar ke baare mein saaf baat:** is build ka character code se draw hota hai
> (`assets/js/avatar.js` — hair physics, blinking, lip-sync), uske liye koi 500–800 MB
> ka 3D model/texture pack nahi hai. Agar aap chahte hain ke download 2.9 GB ho,
> uske liye alag se GLB avatar + texture pack chahiye hoga — woh is pack mein nahi hai.

## App ise kaise use karta hai

| Layer | File | Kya hota hai |
| --- | --- | --- |
| Brain order | `assets/js/brain.js` | skills → built-in mind → **offline brain (local pack)** → cloud worker → remote engine → local core |
| Engine client | `assets/js/local-engine.js` | `127.0.0.1:8787` se baat; PC app mein request main process se jati hai (CORS nahi) |
| Engine control | `pc.js` | `local_pack_status`, `local_engine_start`, `local_engine_stop`, `local_engine_status`, `local_ask`, `tts_local` |
| Voice | `assets/js/voice.js` | studio voice fail ho jaye to Piper se bolta hai (offline) |
| Cards | `assets/js/skills.js` | **LOCAL PACK** (status) · **LOCAL BRAIN** (model load) |

PC app mein:

1. `npm run local:setup` (ek dafa)
2. `npm start`
3. bolein **"local pack status"** → report, phir **"start local brain"** → model load
4. uske baad koi bhi sawal — status line par `SYS · offline brain` likha aayega

Engine band karna ho to `local_engine_stop` tool (ya app band kar dein).

## Notes

- Model load pehli dafa 10–60 second leta hai (CPU). Us dauran app normal cloud/mind
  par chalta rehta hai — kuch block nahi hota.
- Port badalna ho to `manifest.json` ka `port` + `assets/js/local-engine.js` ka
  `LOCAL_PORT` + `pc.js` ka `LOCAL_PORT` same rakhein.
- Agar pack kisi aur folder mein hai: `SEAS_LOCAL_AI=D:\seas-local-ai` set karein
  (ya `--dir` se install karein).
- Licenses: Qwen2.5 Apache-2.0 · llama.cpp MIT · Piper MIT · voices MIT.
