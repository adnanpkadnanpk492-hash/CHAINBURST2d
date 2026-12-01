# Detonaut: Chain Reaction Survivors

**Detonaut: Chain Reaction Survivors** is a 100% client-side, zero-dependency-asset top-down 2D geometric arena survivor-roguelite built with Vite, TypeScript, HTML5 Canvas, and the Web Audio API. Pair elemental modifiers to trigger 7 escalating combo chain reactions, survive 5 minutes, and defeat **The Core**.

---

## Features

- **100% Client-Side & Self-Contained**: No backend, no API keys, no external images, audio files, web fonts, or network requests at runtime.
- **7 Elemental Chain-Reaction Combos** (recorded in the Codex when discovered):
  1. **Napalm** (Ignite + Volatile) — Explosions leave burning ground pools.
  2. **Shatter** (Frost + Volatile) — Frozen enemies explode for 2x damage.
  3. **Storm** (Static + Splinter) — Splinter shards become chaining lightning bolts.
  4. **Plasma** (Ignite + Static) — Burning enemies spark plasma chains to other burning foes.
  5. **Superconductor** (Frost + Static) — Frozen enemies carry lightning chains much farther with bonus hops.
  6. **Cluster** (Splinter + Volatile) — Splinter shards explode on impact.
  7. **Thermal Shock** (Ignite + Frost) — Burning + chilled enemies burst in a freezing shockwave.
- **Color-Blind Friendly Geometry**: Distinct shape + color per tag (Fire = orange triangle, Frost = blue diamond, Shock = yellow bolt, Explosive = red circle, Split = white star).
- **Daily Challenge & Free Run**: Daily mode uses a deterministic UTC `YYYYMMDD` seed with separate spawn/offer RNG streams vs cosmetic RNG so every player gets the exact same wave order and upgrade offers.
- **Meta Progression Shop**: Earn Credits each run to unlock 6 permanent upgrades (Max HP, Move Speed, Starting Reroll, Extra XP, 4th Upgrade Choice, and 4th Weapon Slot unlocking **Nova Lance**).
- **Controls**: WASD / Arrow Keys, Gamepad left stick, or floating Touch Joystick on the left half of the screen. `1`–`4` select upgrades, `Esc` / `P` pauses, `M` mutes.

---

## How to Run Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

### Developer Debug Overlay

Append `?debug=1` to the URL (e.g., `http://localhost:3000/?debug=1`) to show live FPS, entity pool counts, a **Jump to 4:30** button for testing the boss ramp, **+Level**, and **5:00 Boss** triggers.

### Running Unit Tests

```bash
npx tsx --test src/game/game.test.ts
```

---

## How to Build for Production

```bash
npm install
npm run build
```

This generates a standalone static bundle in `dist/` with relative asset paths (`base: './'` in `vite.config.ts`), ready to run from any subfolder or iframe.

To preview the built bundle locally:

```bash
npm run preview
```

---

## Deploying to Vercel via GitHub

This repository includes a preconfigured `vercel.json` and `engines.node` (`22.x`) so Vercel builds cleanly out of the box:

1. Push this project to a GitHub repository.
2. In [Vercel](https://vercel.com/new), click **Add New → Project** and import your GitHub repo.
3. Keep the defaults detected from `vercel.json` (**Framework**: Vite, **Build Command**: `npm run build`, **Output Directory**: `dist`). No environment variables are required.
4. Click **Deploy** — future pushes to your main branch will automatically redeploy.

---

## How to Tune Balance (`src/game/config.ts`)

Every gameplay tuning constant lives in `src/game/config.ts`:

- **`PLAYER_CONFIG`**: Base HP (`100`), base speed (`180 px/s`), invulnerability window (`0.5s`), base magnet radius (`60`).
- **`WEAPONS`**: Per-level damage, cooldowns, projectile/blade/chain counts, and range for `pulse_blaster`, `orbit_blades`, `arc_caster`, and `nova_lance`.
- **`MODIFIERS`**: Per-level burn DPS, slow/freeze durations, lightning arc damage/jumps, explosion blast damage/radius, and splinter shard count.
- **`SPAWN_CONFIG`**: Start/peak spawn rate (`1.15/s` to `8.0/s` at `4:30`), HP scaling per minute (`+24%/min`), elite wave interval (`65s`), and spitter attack tokens.
- **`BOSS_CONFIG`**: Spawn time (`300s`), radial bullet ring telegraph duration (`0.72s`), bullet counts, and swarmer wave cadence across Phases 1–3.
- **`xpNeededForLevel(level)`**: Curve controlling early level-up cadence and total level-ups per 5-minute run.
- **`BUDGETS`**: Hard caps for enemies (`250`), particles (`520`), per-frame effects (`48`), and chain depth (`3`) to guarantee 60 FPS during massive chain reactions.

---

## Uploading to itch.io (Step-by-Step)

1. **Build the production bundle**:
   ```bash
   npm install
   npm run build
   ```
2. **Zip the contents of `dist/`** (make sure `index.html` is at the root of the zip, not nested inside a `dist/` folder):
   - **macOS / Linux**:
     ```bash
     cd dist && zip -r ../detonaut-itch.zip . && cd ..
     ```
   - **Windows (PowerShell)**:
     ```powershell
     Compress-Archive -Path dist\* -DestinationPath detonaut-itch.zip -Force
     ```
3. **Create a new project on itch.io**:
   - Go to [itch.io/game/new](https://itch.io/game/new).
   - Set **Kind of project** to **HTML**.
   - Upload `detonaut-itch.zip` and check **"This file will be played in the browser"**.
4. **Configure Embed Options**:
   - **Viewport dimensions**: `1280 × 720` (or enable **"Automatically start on page load"** and **"Fullscreen button"**).
   - Enable **"Mobile friendly"** (Detonaut adapts to both portrait and landscape touch screens and blocks scroll/zoom gestures on the canvas).
5. **Save & View Page** — verify the game loads cleanly inside itch.io's iframe with zero external network requests.
