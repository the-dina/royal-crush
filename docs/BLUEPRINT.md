# Royal Crush — Implementation Blueprint

## 1. Directory Structure

```text
royal-crush/
├── AGENTS.md                         # Single source of truth for agent rules
├── CLAUDE.md -> AGENTS.md            # Symlink
├── GEMINI.md -> AGENTS.md            # Symlink
├── docs/
│   ├── DECISIONS.md                  # ADRs
│   └── BLUEPRINT.md                  # This document
├── src/
│   ├── engine/                       # 100% pure FP core (zero side effects / DOM / React)
│   │   ├── types.ts                  # Readonly state, Board, Piece, Special, Event unions
│   │   ├── rng.ts                    # Pure seeded PRNG (RngState -> [value, nextRng])
│   │   ├── board.ts                  # Grid helpers, valid moves, deadlock check, reshuffle
│   │   ├── matcher.ts                # Pattern detection (3, 4, 2x2, L/T, 5)
│   │   ├── specials.ts               # Rocket, Propeller, Bomb, Disco & combo matrix
│   │   ├── cascade.ts                # Clear -> gravity -> spawn -> settle loop
│   │   ├── mercy.ts                  # Bounded failStreak-aware spawn weight function
│   │   ├── reducer.ts                # Pure state transition: (state, action) -> { state, events }
│   │   ├── endless.ts                # Deterministic procedural level generator (Level 121+)
│   │   ├── castle.ts                 # 20-room castle restoration rules & star spending
│   │   ├── sync.ts                   # Pure monotonic mergeSaves(local, remote)
│   │   └── bot.ts                    # Heuristic player bot for Monte Carlo simulation
│   ├── levels/
│   │   ├── schema.ts                 # Level & pack types + runtime validator
│   │   └── packs/
│   │       ├── area-1-throne.json    # Levels 1–6 (Wooden Crates)
│   │       ├── area-2-garden.json    # Levels 7–12 (Frost Tiles)
│   │       ├── area-3-vault.json     # Levels 13–18 (Falling Royal Crowns)
│   │       ├── area-4-library.json   # Levels 19–24 (Golden Chains)
│   │       ├── area-5-observatory.json # Levels 25–30 (Royal Shields + combined)
│   │       ├── area-6-banquet.json   # Levels 31–36 (Grand Banquet Hall)
│   │       ├── area-7-alchemist.json # Levels 37–42 (Alchemist's Tower)
│   │       ├── area-8-harbor.json    # Levels 43–48 (Royal Harbor)
│   │       ├── area-9-clocktower.json # Levels 49–54 (Gilded Clocktower)
│   │       ├── area-10-skycitadel.json # Levels 55–60 (Sky Citadel)
│   │       ├── area-11-winterpalace.json .. area-20-eternalthrone.json # Levels 61–120
│   ├── renderer/                     # On-demand 2D Canvas shell
│   │   ├── canvasBoard.ts            # Event-driven animation loop (0% idle CPU)
│   │   ├── sprites.ts                # Procedural gem, blocker, and special drawing
│   │   └── input.ts                  # Unified pointer (touch + mouse) drag/tap handling
│   ├── audio/
│   │   └── synth.ts                  # Web Audio API procedural SFX
│   ├── storage/
│   │   ├── persistence.ts            # Versioned localStorage save + JSON export/import
│   │   └── cloudSync.ts              # Offline-safe /api/auth/* & /api/save client
│   └── ui/                           # Thin React shell
│       ├── App.tsx                   # Mode switching, game loop wiring, settings
│       ├── CastleView.tsx            # 5-room castle restoration & level picker
│       ├── HudBar.tsx                # Moves, goals, boosters, Battery Saver & audio toggles
│       ├── Modals.tsx                # Win/Loss, Pause, Settings, Save backup modals
│       └── styles.css                # Lightweight royal theme styles (no heavy blurs)
├── worker/                           # Cloudflare Workers API shell
│   ├── crypto.ts                     # Web Crypto PBKDF2 + HMAC session cookies
│   └── index.ts                      # /api/auth/*, /api/save + ASSETS fallback
├── migrations/
│   └── 0001_init.sql                 # D1 tables: users, saves
├── wrangler.jsonc                    # Workers Static Assets + D1 binding config
├── scripts/
│   ├── create-user.ts                # CLI-only D1 user provisioning (`bun run create-user`)
│   ├── deploy-init.ts                # One-time Cloudflare + D1 setup (`bun run deploy:init`)
│   ├── deploy.ts                     # Usual verified deploy (`bun run deploy`)
│   └── simulate.ts                   # Bun Monte Carlo balance validator (`bun run sim`)
└── tests/                            # Vitest unit tests for pure engine & level schemas
```

## 2. Core Gameplay & Royal Power-Ups

### Gems (Color + Distinct Shape for Accessibility)
- **Ruby Heart** (red)
- **Sapphire Shield** (blue)
- **Emerald Leaf** (green)
- **Topaz Crown** (gold/yellow)
- **Amethyst Orb** (purple)
- Early and `breather` levels use **4 colors**; standard/hard levels use **5 colors**.

### Special Pieces
- **4-in-a-line** → **Royal Rocket** (Horizontal or Vertical): clears full row or column.
- **2×2 square** → **Crown Propeller**: flies to a priority objective tile (blocker, goal, or crown lane) and clears it + adjacent cross.
- **L or T shape** → **Royal Bomb**: clears a 3×3 area.
- **5-in-a-line** → **Disco Crown**: clears all gems of the swapped color.

### Special + Special Combo Matrix
| Combo | Effect |
| --- | --- |
| Rocket + Rocket | Full row + full column cross clear |
| Rocket + Bomb | 3-row + 3-column mega cross clear |
| Bomb + Bomb | 5×5 area blast |
| Propeller + Rocket | Flies to priority objective and fires a cross/line Rocket there |
| Propeller + Bomb | Flies to priority objective and triggers a 3×3 Bomb there |
| Propeller + Propeller | Launches 3 targeted Propellers |
| Disco + Gem | Clears all gems of that color |
| Disco + Rocket | Turns all gems of dominant/random color into Rockets and fires them |
| Disco + Bomb | Turns all gems of dominant/random color into Bombs and detonates them |
| Disco + Propeller | Turns all gems of dominant/random color into Propellers and launches them |
| Disco + Disco | Full board sweep (damages every blocker layer once) |

### 5 Castle Rooms & Progressive Mechanics
1. **Throne Hall (Levels 1–6)**: Gems + Wooden Crates (1–2 HP, break on adjacent match or blast).
2. **Royal Garden (Levels 7–12)**: Frost Tiles (underlay cleared by matching/blasting on the cell).
3. **Crown Vault (Levels 13–18)**: Falling Royal Crowns (sink collectibles to bottom exit lanes).
4. **Grand Library (Levels 19–24)**: Golden Chains (lock a gem in place until matched or blasted).
5. **Starlight Observatory (Levels 25–30)**: Royal Shields (multi-hit armored blockers) + combined puzzles.

### Earnable Coin Boosters (No Paywalls)
Earned solely via level wins, star milestones, and combo bonuses:
- **Royal Hammer**: Clear/damage one chosen tile without spending a move.
- **Royal Shuffle**: Deterministically reshuffle movable gems without spending a move.
- **+5 Moves**: Offered on loss using earned coins.

## 3. Mathematical Balance Model

### Sawtooth Difficulty Curve (Per 6-Level Room)
Target automated bot win-rate bands (at `failStreak = 0`):

| Position | Tier | Target Bot Win Rate |
| --- | --- | --- |
| 1 | `breather` | 75–90% |
| 2 | `normal` | 55–75% |
| 3 | `tight` | 45–65% |
| 4 | `hard` | 25–45% |
| 5 | `breather` | 75–90% |
| 6 | `boss` | 20–35% |

### Bounded Deterministic Mercy RNG (`src/engine/mercy.ts`)
- Base spawn weight for every allowed gem color is `1.0`.
- When `failStreak >= 2`, compute bonus:
  `bonus = min(0.45, 0.12 * (failStreak - 1))`
- Apply `bonus` to gem colors that help remaining collection goals or form near-matches near remaining blockers.
- At `failStreak >= 4`, slightly raise special-friendly cluster odds while staying 100% deterministic via `RngState`.

### Deadlock Detection & Reshuffle
- After every cascade settles, check for at least one valid swap (including any special piece activation).
- If none exist, run a deterministic reshuffle preserving goals, blockers, and special pieces, retrying with `nextRng` until a valid move exists (with fallback single-color pairing guarantee to eliminate infinite loops).

### Monte Carlo Validation (`scripts/simulate.ts`)
- Runs **200 bot playthroughs per level** at both `failStreak = 0` and `failStreak = 3`.
- Reports: pass rate vs. target tier band, mean moves left on win, near-miss rate (losses within 1–2 objective units), and reshuffle/soft-lock count.
- Fails with non-zero exit code if any level drifts outside its configured band or soft-locks.

## 4. JSON Level Schema

Each file in `src/levels/packs/` holds an array of levels matching this shape:

```json
{
  "id": 1,
  "area": 1,
  "title": "Welcome to the Throne",
  "difficulty": "breather",
  "moves": 22,
  "colors": 4,
  "grid": {
    "rows": 8,
    "cols": 8,
    "holes": []
  },
  "blockers": [
    { "type": "crate", "row": 3, "col": 3, "hp": 1 },
    { "type": "crate", "row": 3, "col": 4, "hp": 1 }
  ],
  "goals": [
    { "type": "blocker", "blockerType": "crate", "count": 2 },
    { "type": "gem", "color": "ruby", "count": 16 }
  ],
  "starThresholds": [1200, 2200, 3200]
}
```

## 5. PWA, Touch/Mouse UX & Battery Architecture

- **Offline precaching**: `vite-plugin-pwa` caches HTML, JS, CSS, manifest, and inline SVG icons for full offline startup.
- **Responsive input**: Unified pointer events with `touch-action: none` on the canvas supporting both swipe and click/tap-to-swap, plus `viewport-fit=cover` safe-area padding for notched phones.
- **Idle-zero rendering**: `canvasBoard.ts` renders on state/event changes and stops `requestAnimationFrame` as soon as active tween queues empty.
- **Battery Saver toggle**: Reduces particle counts, shortens transition durations, and disables screen shake.
- **Persistence**: Versioned `localStorage` payload (`schemaVersion`, stars, coins, castle room upgrades, unlocked level, per-level best scores, `failStreak`, Endless seed/level, settings) with JSON export/import backup.

## 6. 4-Phase Build Plan

1. **Phase 1 — Foundation & Pure FP Engine**: Scaffold Vite + React + TypeScript (`strict`) + `vite-plugin-pwa` + Vitest. Implement `src/engine/` (`types`, `rng`, `board`, `matcher`, `specials`, `cascade`, `mercy`, `reducer`, `castle`, `bot`) with comprehensive unit tests.
2. **Phase 2 — Levels, Endless Mode & Math Tuning**: Implement `src/levels/schema.ts`, author 30 JSON levels across 5 rooms, build `src/engine/endless.ts`, create `scripts/simulate.ts` (`bun run sim`), and tune moves/goals until every level meets its sawtooth win-rate band.
3. **Phase 3 — Renderer, Audio & React UI**: Build on-demand 2D Canvas renderer + procedural sprites + pointer input, Web Audio SFX synth, `localStorage` persistence with backup, and React screens (Castle Builder, Campaign, Endless, Zen Mode, HUD, Modals, Battery Saver toggle).
4. **Phase 4 — Verification, Cloudflare Deploy & Travel Prep**: Add Cloudflare Worker + D1 sync (`migrations/0001_init.sql`, `worker/`, `wrangler.jsonc`). Run `bun run test`, `bun run sim`, worker type-check, and `bun run build`; verify offline PWA assets and provide quick run/deploy instructions.
