# PRISM RUSH (v2.0)

A full-stack **iOS Liquid Glass** reflex & combo arcade game built with **React 19**, **Vite**, **Express 5**, and built-in **SQLite** (`node:sqlite`) — playable on **Web / PWA**, **Windows Desktop (Electron `.exe`)**, and **Android (Capacitor)**.

🎮 **Live Web Demo:** https://prism-rush-alpha.vercel.app  
📦 **Releases & Downloads:** https://github.com/ShankVerse/prism-rush/releases/latest

![Stack](https://img.shields.io/badge/Frontend-React%2019%20%2B%20Vite-38bdf8)
![Backend](https://img.shields.io/badge/Backend-Express%205-c084fc)
![Database](https://img.shields.io/badge/Database-SQLite%20(node%3Asqlite)-34d399)
![Desktop](https://img.shields.io/badge/Windows-Electron%2045-60a5fa)
![Mobile](https://img.shields.io/badge/Android-Capacitor-fbbf24)

![Prism Rush Preview](assets/prism-rush-hero.jpg)

---

## Downloads

| Platform | Download | Notes |
| --- | --- | --- |
| **Windows (Portable)** | [Prism-Rush-Portable.exe](https://github.com/ShankVerse/prism-rush/releases/latest/download/Prism-Rush-Portable.exe) | Zero install, offline play + permanent local SQLite DB |
| **Windows (Setup)** | [Releases Page](https://github.com/ShankVerse/prism-rush/releases/latest) | One-click NSIS installer (`Prism-Rush-Setup.exe`) |
| **Web App (PWA)** | [prism-rush-alpha.vercel.app](https://prism-rush-alpha.vercel.app) | Click **Get App → Install** or browser Install icon |
| **Android** | [Prism-Rush-Android.apk](https://github.com/ShankVerse/prism-rush/releases/latest/download/Prism-Rush-Android.apk) | Android 8+ • Built automatically via GitHub Actions; enable “Install unknown apps” when sideloading |

---

## Key Features

- **60 FPS iOS Liquid Glass UI (`src/styles/glass.css`, `src/components/ui/`):**
  - Reusable `GlassPanel`, `GlassButton` (pointer-tracking specular sheen, `scale(0.94)` press squash, procedural pop & haptic feedback), `GlassModal` (`<dialog>` spring transitions), and `SegmentedControl`.
  - Pure CSS compositor-driven timing rings (`@keyframes ringShrink`), `scaleX` progress bars, isolated aurora backdrop (`contain: strict`), pooled Canvas particle bursts (DPR capped at `2`), memoized 4×4 cells, and zero `backdrop-filter` on individual grid tiles.
  - 3 selectable themes (**Aurora**, **Prism Dusk**, **Obsidian Ice**) plus `prefers-reduced-motion` and `prefers-reduced-transparency` support.
- **7 Game Modes:**
  1. **Blitz** — Time Attack with selectable **30s / 60s / 90s** duration; Gold prisms add `+2s`.
  2. **Survival** — Endless Chaos (3 lives), **Clutch Mode** at 1 life, and multi-phase **Boss Waves** with weak-point tiles.
  3. **Daily Seed** — Deterministic UTC-date sequence via Mulberry32 PRNG (`src/utils/seededRandom.js`).
  4. **One Life** — Sudden death with `2×` score multiplier.
  5. **Puzzle Rush** — Seeded micro-objectives for bonus points.
  6. **Rhythm Rush** — Beat-synced spawns with selectable **96 / 120 / 144 BPM** and live beat streak.
  7. **Adaptive Practice** — Dynamically scales pace to your reflexes (unranked; never affects leaderboards or Daily Seed).
- **Gameplay Depth:**
  - Shrinking **Precision Timing Ring** (`PERFECT` `1.5×`, `GREAT` `1.2×`, `GOOD` `1.0×`) and `NEAR MISS` feedback.
  - **Prism Fever Overhaul:** Transmutes active Void Shards into safe Golden Prisms during `2×` Fever.
  - **Evolution Tiers:** `Normal` → `Charged (II)` → `Overloaded (III)` → `Legendary (★)`.
  - **Special Prisms & Fusions:** `Nova` (orthogonal chain capped at `chainDepth <= 1`), `Echo`, `Chrono` (`+2.5s`), plus `Nova+Echo`, `Chrono+Gold`, and `Nova+Chrono` fusions.
  - **7 Dynamic Events:** `Grid Rotation`, `Color Distortion` (retains distinct SVG glyphs), `Position Swap`, `Double Spawn`, `Time Warp`, `Golden Rush`, and `Void Invasion`.
  - **Interactive Tutorial:** Skippable 3-step onboarding for first-time players + instant zero-delay restart (`R`).
- **Full Procedural Web Audio (`src/utils/audio.js`):**
  - Separate **Music** and **SFX** gain buses + persisted sliders, ambient synth pad, Rhythm Rush BPM metronome, Boss intensity filter, evolution/fusion/event/achievement SFX, and strict node/loop teardown (`osc.onended` disconnect + `stopAllLoops()`).
- **Progression, Retention & Social (`server/db.js`, `CollectionModal.jsx`):**
  - Server-computed **XP, Levels, Milestones (`5, 10, 20, 30, 50`)**, and **Prestige** reset.
  - **UTC Daily Login Streak** with auto **Streak Freeze**, **Comeback Bonus**, **Earned Reward Chest**, **3 Daily Session Goals**, and **Mystery Portal**.
  - **Collection Book** (14 prisms, evolutions, fusions, bosses), **Prism DNA** archetype, **Country Tag**, earned **Titles**, and **Profile Frames**.
  - **Live Ghost Pace Bar**, **Rival Duel Links** (`?seed=...&rival=...`), Run Highlights, and one-click **Copy Result** share card.
- **Auth & Zero Data Loss:**
  - **Google Sign-In** (Google Identity Services + server token verification + HMAC HTTP-only/Bearer session + atomic **Guest → Google** merge) on Web/PWA.
  - **Refresh-Safe Continue:** Throttled `localStorage` run auto-save (`requestIdleCallback` + `pagehide` / `visibilitychange` / `beforeunload`) with deterministic `rngStepCount` resume and a crisp **3 · 2 · 1** countdown.

---

## Tech Stack

- **Runtime:** Node.js **`24.x`** (uses built-in `node:sqlite`)
- **Frontend:** React 19, Vite 6, Lucide Icons, Pure CSS Liquid Glass, Canvas 2D, Web Audio API
- **Backend:** Express 5, CORS, Sliding-Window Rate Limiter, HMAC Sessions
- **Database:** Built-in SQLite (`node:sqlite` — local `data/game.db`, Electron `userData/game.db`, Vercel `/tmp/game.db`)
- **Desktop:** Electron 45 + `electron-builder` (Portable & NSIS Windows `.exe`)
- **Mobile:** Capacitor (`@capacitor/android`, `@capacitor/haptics`, `@capacitor/status-bar`)

---

## Environment Variables

| Variable | Side | Description |
| --- | --- | --- |
| `VITE_GOOGLE_CLIENT_ID` | Frontend (build-time) | Google OAuth 2.0 Client ID for GIS button |
| `GOOGLE_CLIENT_ID` | Backend | Same Client ID for server ID-token verification |
| `SESSION_SECRET` | Backend (optional) | HMAC secret for session tokens (CSPRNG fallback if unset) |
| `VITE_API_BASE_URL` | Frontend (optional) | Override API origin (defaults to `""` on Web, Vercel URL on Capacitor) |
| `PRISM_DB_PATH` | Backend (optional) | Override SQLite file path (used by Electron desktop) |

---

## Local Development & Builds

```bash
git clone https://github.com/ShankVerse/prism-rush.git
cd prism-rush
npm install
```

> **Windows PowerShell:** Use `npm.cmd` and `npx.cmd` if script execution policy blocks `npm.ps1`.

| Command | Description |
| --- | --- |
| `npm run dev` | Runs Express API (`:3000`) + Vite HMR (`:5173`) together |
| `npm run build` | Builds production bundle into `dist/` |
| `npm start` | Builds `dist/` (`prestart`) and starts Express + SQLite at `http://localhost:3000` |
| `npm run win:dev` | Launches Electron desktop app with embedded Express + SQLite |
| `npm run win:build` | Builds `release/Prism-Rush-Portable.exe` & `release/Prism-Rush-Setup.exe` |
| `npm run android:sync` | Builds `dist/` and syncs to `android/` via Capacitor |
| `npm run android:open` | Opens `android/` in Android Studio |

### Automated Android APK Build (GitHub Actions)

Every push to `main` touching `src/`, `public/`, `android/`, `capacitor.config.json`, `package.json`, or `.github/workflows/android-apk.yml` (and manual **workflow_dispatch**) automatically builds `release/Prism-Rush-Android.apk` on Ubuntu using **Node.js 24** + **Java 21 (Temurin)**, uploads it as the `Prism-Rush-Android-APK` workflow artifact, and attaches it to the `v2.0.0` GitHub Release.

Watch or trigger builds at: **https://github.com/ShankVerse/prism-rush/actions**

---

## Controls

- **Mouse / Touch:** Tap active prisms on `pointerdown`
- **Keyboard:** `1–4` (Row 1), `Q–R` (Row 2), `A–F` (Row 3), `Z–V` (Row 4)
- **Actions:** `Enter` Start / Play Again · `Space` / `P` Pause / Resume · `R` Instant Restart

---

## Project Structure

```text
prism-rush/
├── api/index.js                   # Vercel Serverless Express entrypoint
├── electron/                      # Windows desktop app (embedded Express + SQLite)
│   ├── main.cjs
│   └── preload.cjs
├── android/                       # Capacitor Android project
├── public/                        # PWA manifest, Service Worker & generated icons
│   ├── manifest.json
│   ├── sw.js
│   └── icons/
├── scripts/
│   ├── dev.js                     # Unified Vite + Express dev runner
│   └── generate-icons.js          # Zero-dep PNG/ICO icon generator
├── server/
│   ├── index.js                   # Express 5 API, auth, CORS & rate limiting
│   └── db.js                      # node:sqlite schema, migrations, progression & duels
├── src/
│   ├── App.jsx                    # Game engine, auto-save, 3-2-1 resume & auth
│   ├── main.jsx                   # Entrypoint + PWA SW registration
│   ├── game/constants.js          # Modes, evolution, fusions, bosses & events
│   ├── styles/glass.css           # iOS Liquid Glass 60 FPS design system
│   ├── components/
│   │   ├── ui/                    # GlassPanel, GlassButton, GlassModal, SegmentedControl
│   │   ├── GameHud.jsx            # Score/combo/boss/event/ghost HUD
│   │   ├── PrismGrid.jsx          # Memoized 4×4 board & overlays
│   │   ├── ParticleCanvas.jsx     # Pooled Canvas shard burst overlay
│   │   ├── LeaderboardPanel.jsx   # Filtered mode rankings & live feed
│   │   ├── ProfileModal.jsx       # Google Sign-In, avatar, themes & volume sliders
│   │   ├── CollectionModal.jsx    # Journey, Collection Book, Prism DNA & frames
│   │   ├── DownloadsModal.jsx     # Windows / PWA / Android download hub
│   │   ├── ContinueRunModal.jsx   # Refresh-safe unfinished run prompt
│   │   ├── GoogleSignInButton.jsx # GSI wrapper with native fallback
│   │   ├── TutorialOverlay.jsx    # Skippable 3-step tutorial
│   │   └── PrismIcon.jsx          # Accessible prism glyphs
│   └── utils/
│       ├── api.js                 # Cross-platform REST & auth client
│       ├── audio.js               # Procedural Web Audio API synth engine
│       ├── haptics.js             # Capacitor Haptics + Web vibrate
│       └── seededRandom.js        # Mulberry32 PRNG with step tracking
├── capacitor.config.json
├── vercel.json
└── package.json
```

---

## API Reference

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Server & SQLite table status |
| `GET` | `/api/auth/me` | Current session player & Google config status |
| `POST` | `/api/auth/google` | Verify Google ID token & merge guest progress |
| `POST` | `/api/auth/logout` | Clear session cookie |
| `POST` | `/api/player` | Create/load guest or handle profile |
| `POST` | `/api/player/rehydrate` | Rehydrate cached player after serverless cold start |
| `GET` | `/api/player/:id/stats` | Full stats, progression, collection, DNA & goals |
| `PATCH` | `/api/player/:id/preferences` | Save theme, sound, music/sfx volume, keycaps, motion |
| `PATCH` | `/api/player/:id/cosmetics` | Save country tag, earned title, and profile frame |
| `POST` | `/api/player/:id/claim-daily` | Claim UTC daily streak reward (idempotent) |
| `POST` | `/api/player/:id/claim-chest` | Open earned reward chest at 100% |
| `POST` | `/api/player/:id/claim-goal` | Claim completed daily session goal |
| `POST` | `/api/player/:id/prestige` | Prestige reset at Level 10+ |
| `POST` | `/api/scores` | Submit run, ghost timeline, highlights & collection |
| `GET` | `/api/leaderboard` | Ranked scores (`mode`, `timeframe`, `country`, `friends`) |
| `GET` | `/api/daily` | Today's UTC date, deterministic seed & stats |
| `GET` | `/api/duel/:scoreId` | Rival duel seed & ghost pace timeline |
| `GET` | `/api/activity` | Recent global activity feed |
| `GET` | `/api/achievements` | Achievement badge definitions |
| `GET` | `/api/collection` | Collection Book & profile frame definitions |

---

## Hosting Note (Vercel SQLite)

On **Vercel Serverless Functions**, `/tmp/game.db` is **ephemeral** and resets on cold starts. Client profile caching + `/api/player/rehydrate` keep the app crash-free, and the **Windows Desktop `.exe`** stores data permanently in your user folder. For permanent cloud SQLite persistence, deploy this Node `24.x` + `node:sqlite` server to a persistent-disk host such as **Render**, **Fly.io**, or **Railway**.
