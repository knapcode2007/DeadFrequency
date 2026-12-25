# Dead Frequency

A 3D PBR noir-apocalypse zombie survival shooter built with React, TypeScript, Three.js, Tailwind CSS, the Web Audio API, Express, and the Gemini API (`@google/genai`).

Battle through a 10-level blackout campaign across three rain-slicked 3D arenas, switching seamlessly between tactical **Top-Down** and immersive **First-Person (FPS)** perspectives at any time.

---

## Key Features

- **Unified 3D PBR Engine & Instant `V`-Key View Toggle**
  - Powered by Three.js with real-time soft shadows, ACES Filmic tone mapping, dynamic volumetric flashlight cones, rain particles, puddles, muzzle flashes, shell casings, and post-processing bloom/damage vignette.
  - Switch on the fly between an angled tactical **Top-Down** view and **First-Person** Pointer Lock mode (complete with 3D weapon viewmodels, magazine reload animations, recoil kick, and a live FPS mini-radar).
- **10-Level Blackout Campaign & 3 Selectable Maps**
  - Progress through 10 escalating sectors culminating in the Level 10 **Apex Alpha Brute** boss encounter, with dynamic hazards (`Blackout Flicker`, `Heavy Fog`, and `Blood Moon`).
  - Three distinct 3D arenas: **Blackout Downtown**, **Quarantine Depot**, and **St. Jude Courtyard**.
  - Three difficulty tiers: **Recruit**, **Tactical**, and **Nightmare**.
- **Coin Economy & 4-Weapon Armory**
  - Earn Credits (`CR`) from direct kill bounties, physical spinning Coin pickups (`+15–25 CR`), Brute **Gold Coin Stashes** (`+75 CR`), Boss stashes (`+300 CR`), and Level Clear bonuses (`level × 75 CR`), scaled by difficulty.
  - Unlock and equip firearms in the Command Dashboard or between sectors on the Level Clear Armory Supply screen.
- **Gemini AI Adaptive Horde Director & Watchtower-4 Radio**
  - **Adaptive Horde Director (`/api/director`):** Analyzes per-level player telemetry (accuracy, damage taken, camping ratio, movement distance, favorite weapon) to dynamically shape upcoming wave compositions, speed, and hazards.
  - **Watchtower-4 Radio (`/api/radio`):** Generates tense, context-aware tactical callouts on mission start, low HP, kill streaks, and Brute spawns—paired with optional browser speech synthesis (`[T]`/`[M]`).
  - Includes deterministic local fallbacks if the AI endpoint is unavailable.
- **Procedural Web Audio & Hybrid Menu Music**
  - Zero external asset dependencies required: procedural gunshot transients, shotgun pump-racks, shell/reload foley, coin chimes, and zombie impact SFX.
  - Atmospheric **Menu Music Controller** across Sign In and Command Dashboard that supports an optional custom `/audio/menu-theme.mp3` track or falls back to a synthesized dark-noir ambient loop, smoothly fading out on deployment.
- **Cloud Profiles & Offline Guest Mode**
  - Optional Supabase email/password authentication and cloud sync for coins, high scores, kills, unlocked weapons, settings, and global leaderboard—or click **Continue as Guest** for local browser persistence.

---

## Core Arsenal

| Slot | Weapon | Unlock Cost | Magazine | Role & Trait |
| :--- | :--- | :--- | :--- | :--- |
| `[1]` | **M9 Tactical Pistol** | Starter (Free) | 15 (Infinite Reserve) | High mobility sidearm |
| `[2]` | **M870 Breach Shotgun** | 300 CR | 6 shells | 7-pellet buckshot with heavy knockback |
| `[3]` | **Vector-9 SMG** | 550 CR | 32 rounds | Full-auto rapid fire for Runner packs |
| `[4]` | **MK-14 Marksman Rifle** | 900 CR | 10 rounds | High-caliber rounds piercing 2 targets |

---

## Controls

| Input | Action |
| :--- | :--- |
| `W` `A` `S` `D` / Arrow Keys | Move |
| Mouse Aim + Left Click | Aim & Fire (click canvas in FPS mode to lock pointer) |
| `1`–`4` or Mouse Wheel | Switch Unlocked Weapons |
| `R` | Reload Magazine |
| `Space` | Tactical Dash |
| `F` | Throw Emergency Flare (illuminates & burns nearby zombies) |
| `V` | Toggle Top-Down / First-Person Camera |
| `T` / `M` | Toggle Watchtower-4 AI Voice |
| `N` | Mute / Unmute Master SFX |
| `P` / `O` / `Esc` | Pause & Live Settings (FOV, Sensitivity, Audio, Quality) |

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Lucide Icons, Three.js
- **Backend:** Express (`server.ts`) + `@google/genai` (`gemini-2.5-flash` via Interactions API)
- **Audio:** Web Audio API procedural SFX & ambient synth engine (`src/utils/audio.ts`)
- **Auth & Cloud Persistence (Optional):** Supabase (`@supabase/supabase-js`)

---

## Getting Started

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Create a `.env` file based on `.env.example`:

```env
# Required for Gemini Adaptive Horde Director & Watchtower-4 Radio
GEMINI_API_KEY="your_gemini_api_key"

# Optional hosting URL
APP_URL="http://localhost:3000"

# Optional Supabase client configuration for Cloud Accounts & Leaderboard
# Leave unset to play in Offline / Guest Mode
VITE_SUPABASE_URL=""
VITE_SUPABASE_ANON_KEY=""
```

### 3. Run in Development

Starts the Express server with Vite middleware on port `3000`:

```bash
npm run dev
```

Open `http://localhost:3000` in your browser.

### 4. Type Check & Production Build

```bash
npm run lint
npm run build
npm start
```

---

## Project Structure

```text
├── server.ts                  # Express server, Vite dev middleware, /api/director & /api/radio
├── index.html                 # App entry HTML & metadata
├── src/
│   ├── App.tsx                # Top-level state machine, Auth/Cloud sync, Pause Settings
│   ├── types.ts               # Shared TypeScript interfaces and HUD snapshot types
│   ├── components/
│   │   ├── AuthScreen.tsx     # Sign In / Create Account / Guest Mode gate
│   │   ├── Dashboard.tsx      # Command Dashboard, Level/Map/Difficulty select & 4-Weapon Armory
│   │   ├── HudOverlay.tsx     # Tactical HUD, FPS crosshair/radar, magazine & 4-slot hotbar
│   │   ├── IntermissionDrawer.tsx # Level Clear debrief, Coins earned, Director & Armory Shop
│   │   ├── GameOverOverlay.tsx    # Run summary & retry screen
│   │   └── VictoryOverlay.tsx     # Level 10 campaign completion screen
│   ├── game/
│   │   ├── engine.ts          # Three.js renderer, dual cameras, AI/physics, drops & campaign loop
│   │   ├── models.ts          # Procedural 3D meshes (player, FPS viewmodels, zombies, drops)
│   │   ├── maps.ts            # 3D arena layouts, lighting presets & obstacles
│   │   ├── levels.ts          # 10-level campaign progression definitions
│   │   ├── weapons.ts         # Core 4 firearm specs, unlock prices & reserve ammo constants
│   │   └── difficulty.ts      # Recruit, Tactical & Nightmare multipliers
│   ├── services/
│   │   ├── geminiService.ts   # Client wrappers & fallbacks for /api/director and /api/radio
│   │   └── supabaseService.ts # Auth, profile hydration/sync & leaderboard queries
│   └── utils/
│       ├── audio.ts           # Procedural Web Audio SFX & MenuMusicController
│       └── textures.ts        # Procedural canvas PBR normal/roughness/albedo textures
```
