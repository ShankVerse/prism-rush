# PRISM RUSH

A full-stack glassmorphic reflex & combo arcade game built with **React 19**, **Vite**, **Express 5**, and **SQLite** (`node:sqlite`).

🎮 **Live Demo:** https://prism-rush-alpha.vercel.app

![Stack](https://img.shields.io/badge/Frontend-React%2019%20%2B%20Vite-38bdf8)
![Backend](https://img.shields.io/badge/Backend-Express%205-c084fc)
![Database](https://img.shields.io/badge/Database-SQLite%20(node%3Asqlite)-34d399)

---

## Features

- **Glassmorphic UI/UX**: Translucent frosted-glass cards, specular borders, animated ambient aurora backdrop, and 3 switchable themes (**Aurora**, **Prism Dusk**, **Obsidian Ice**).
- **3 Game Modes**:
  - **Blitz (45s)**: Fast-paced score rush where Golden Prisms add `+2s`.
  - **Survival (3 Lives)**: Rising spawn tempo; miss a prism or hit a Void Shard and lose a life.
  - **Daily Seed**: Deterministic UTC-date seeded pattern so every player competes on the same board each day.
- **Combo & Fever System**: Chain hits to scale multipliers (`×1` → `×5`) and charge **Prism Fever** for 6 seconds of `2×` points.
- **Synthesized Web Audio**: Procedural crystalline chimes that pitch up with your combo (no external audio assets required).
- **Full-Stack Persistence (SQLite)**:
  - Player profiles, avatars, accent colors, and UI/audio preferences persisted in `data/game.db`.
  - Server-side score validation, ranked mode leaderboards, recent global activity feed, and 8 unlockable achievement badges.

---

## Prerequisites

- **Node.js `>= 22.5.0`** (uses built-in `node:sqlite`; tested on Node `v26.15.1`)
- **npm**

---

## Quick Start (Clone & Play)

```bash
git clone https://github.com/ShankVerse/prism-rush.git
cd prism-rush
npm install
npm start
```

> **Windows PowerShell note:** If `npm` is blocked by execution policy (`npm.ps1 cannot be loaded`), use `npm.cmd install` and `npm.cmd start`.

`npm start` automatically builds the Vite frontend (`prestart` → `dist/`) and launches the Express + SQLite server at:

**http://localhost:3000**

The SQLite database (`data/game.db`) is created and seeded automatically on first launch.

---

## Development Mode (Hot Reload)

Run both the Express API (`:3000`) and Vite dev server (`:5173` with `/api` proxy) together:

```bash
npm run dev
```

Open **http://localhost:5173** during development.

---

## Deploy to Vercel

This repository is pre-configured for **Vercel** (`vercel.json` + `api/index.js` serverless Express entrypoint):

1. Go to [vercel.com/new](https://vercel.com/new) and import `ShankVerse/prism-rush`.
2. Vercel automatically detects `vercel.json`:
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
   - **Serverless API:** `/api/*` routes to `api/index.js` (using `/tmp/game.db` on Vercel serverless instances)
3. Click **Deploy**.

---

## Controls

- **Mouse / Touch**: Click or tap active prisms on the 4×4 grid.
- **Keyboard**:
  - `1 2 3 4` (Row 1)
  - `Q W E R` (Row 2)
  - `A S D F` (Row 3)
  - `Z X C V` (Row 4)
  - `Enter`: Start / Play Again
  - `Space` or `P`: Pause / Resume

---

## Project Structure

```text
prism-rush/
├── index.html
├── package.json
├── vite.config.js
├── scripts/
│   └── dev.js                     # Runs Vite + Express watcher together
├── server/
│   ├── index.js                   # Express API + static dist/ server
│   └── db.js                      # SQLite schema, seeding & transactions
├── src/
│   ├── main.jsx
│   ├── App.jsx                    # Game loop, modes, Fever & HUD
│   ├── components/
│   │   ├── LeaderboardPanel.jsx   # Ranked mode leaderboards & live feed
│   │   ├── PrismIcon.jsx          # Prism glyphs
│   │   └── ProfileModal.jsx       # Player hub, themes, settings & badges
│   ├── styles/
│   │   └── glass.css              # Glassmorphism & aurora theme system
│   └── utils/
│       ├── api.js                 # REST API client
│       ├── audio.js               # Web Audio API synth engine
│       └── seededRandom.js        # Mulberry32 PRNG for Daily Seed
└── data/                          # Auto-generated SQLite DB (gitignored)
```

---

## API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Server status and SQLite table counts |
| `POST` | `/api/player` | Create or load a player profile by handle |
| `GET` | `/api/player/:id/stats` | Player totals, mode bests, history & badges |
| `PATCH` | `/api/player/:id/preferences` | Save theme, sound, keycaps & motion settings |
| `POST` | `/api/scores` | Submit run, compute rank, PB & unlock badges |
| `GET` | `/api/leaderboard?mode=blitz` | Top players for `blitz`, `survival`, or `daily` |
| `GET` | `/api/daily` | Today's UTC date, seed & daily stats |
| `GET` | `/api/activity` | Recent global runs |
