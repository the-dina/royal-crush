# AGENTS.md — Royal Crush

Single source of truth for coding agents working in this repository (`CLAUDE.md` and `GEMINI.md` symlink here).

## Project Summary

**Royal Crush** is an offline-first, battery-friendly, touch + mouse Match-3 PWA with a 20-room Royal Castle builder meta-game, 120 handcrafted JSON levels, deterministic Endless Mode (Level 121+), and Relaxed/Zen Mode.

- **Stack**: React + TypeScript (`strict`) + Vite + `vite-plugin-pwa`
- **Docs**: See [docs/DECISIONS.md](docs/DECISIONS.md) and [docs/BLUEPRINT.md](docs/BLUEPRINT.md).

## Strict Functional Programming (Functional Core, Imperative Shell)

`src/engine/` MUST be 100% pure functional programming:

- **Immutability**: All state types use `readonly` / `ReadonlyArray`. Never mutate objects or arrays in place.
- **No side effects**: Zero calls to `Math.random()`, `Date.now()`, DOM/Canvas APIs, `localStorage`, timers, network, or logging inside `src/engine/`.
- **Explicit deterministic PRNG**: Pass `RngState` in and return `[value, nextRng]`.
- **Pure transitions**: State updates return `{ state, events }` (`DomainEvent[]`). Animations, particles, and SFX are driven solely by emitted `events`.
- **Data over classes**: Prefer plain `readonly` data structures, discriminated unions, and pure functions over classes or inheritance.

### Dependency Direction

- `src/ui/`, `src/renderer/`, `src/audio/`, `src/storage/`, and `worker/` may import from `src/engine/` and `src/levels/`.
- `src/engine/` MUST NEVER import from React, browser APIs, `src/renderer/`, `src/audio/`, `src/storage/`, `src/ui/`, or `worker/`.

## Data-Driven Levels & Math Verification

- Handcrafted levels live as plain JSON files under `src/levels/packs/`, validated against `src/levels/schema.ts`.
- Any change to level JSON files, board rules, specials, or mercy RNG MUST be verified with the Monte Carlo bot simulator (`bun run sim`) to confirm target win-rate bands, near-miss feel, and zero soft-locks.

## Battery & Offline PWA Rules

- **Event-driven 2D Canvas ONLY**: Stop `requestAnimationFrame` completely once animations settle (0% idle CPU/GPU while waiting for input).
- **No heavy effects**: No WebGL, no continuous idle animations, and no heavy CSS `backdrop-filter` blurs during gameplay. Provide a Battery Saver (reduced motion) toggle.
- **Zero external runtime assets**: No CDN scripts, fonts, images, or remote audio. Render all art procedurally via 2D Canvas/SVG and synthesize all SFX with the Web Audio API.

## Planned Verification Commands

- `bun run test` — Run Vitest unit tests (engine determinism, matches, specials, combos, reshuffle, mercy RNG, endless generator, castle progression).
- `bun run sim` — Run the Bun Monte Carlo bot simulator against every JSON level pack.
- `bun run build` — Run TypeScript strict check + Vite production PWA build.
- `bunx tsc -p tsconfig.worker.json --noEmit` — Type-check the Cloudflare Worker shell.
- `bun run deploy:init` — One-time Cloudflare setup (login, D1 create & migrate, initial deploy, `SESSION_SECRET`, personal user).
- `bun run deploy` — Usual deploy (tests, worker type-check, build, safe D1 migrate, `bunx wrangler deploy`).

## Rules

- Do not bypass or weaken TypeScript `strict` settings or engine purity checks.
- Keep commits and changes scoped to the active phase in `docs/BLUEPRINT.md`.
