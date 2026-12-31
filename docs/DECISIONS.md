# Architecture Decision Records (ADRs)

## ADR-001: Frontend Stack

- **Decision**: Use React + TypeScript (`strict`) + Vite + `vite-plugin-pwa`.
- **Context**: Royal Crush needs to run offline on both phone (touch) and Mac (mouse/trackpad), stay easy to maintain and debug over time, and bundle cleanly as an installable PWA.
- **Rationale**:
  - React keeps menus, castle builder rooms, HUD, and modals clean and declarative.
  - TypeScript `strict` enforces `readonly` immutability and discriminated unions at compile time.
  - `vite-plugin-pwa` automates offline precaching and Home Screen installation.
- **Trade-off**: Adds ~45 KB over Vanilla TS/JS and requires a Node/Vite build step, with negligible gameplay battery impact once the board renders outside React.

## ADR-002: Strict Functional Programming Architecture

- **Decision**: Apply **Functional Core, Imperative Shell**.
- **Context**: Match-3 cascades, special combos, mercy RNG, and Monte Carlo bot simulation become brittle when mixed with mutable state or UI timers.
- **Rationale**:
  - `src/engine/` is pure, immutable (`readonly`), and deterministic via an explicit seeded `RngState`.
  - Transitions follow `applyMove(state, move) -> { state, events }`, decoupling game rules from rendering and audio.
  - The imperative shell (`src/renderer/`, `src/ui/`, `src/audio/`, `src/storage/`) performs all side effects from emitted `DomainEvent[]`.

## ADR-003: Battery & Performance Strategy

- **Decision**: Use on-demand 2D Canvas rendering, procedural vector art, Web Audio API SFX, and a Battery Saver toggle.
- **Context**: The game is designed for travel, where battery life and 100% offline reliability matter.
- **Rationale**:
  - Stop `requestAnimationFrame` completely when no animations are running (0% CPU/GPU while thinking).
  - Avoid WebGL, continuous idle animations, and heavy CSS `backdrop-filter` blurs.
  - Procedural Canvas/SVG sprites and Web Audio synthesis require zero external network assets or large media files.
  - A Battery Saver (reduced motion) toggle shortens/simplifies animations and particles further.

## ADR-004: Theme, Modes & Content Structure

- **Decision**: Build **Royal Crush** with 20 restorable castle rooms, 120 handcrafted JSON levels, Endless Mode (Level 121+), and Relaxed/Zen Mode.
- **Context**: Players need both structured progression (hours of curated play) and unlimited offline replayability on long trips.
- **Rationale**:
  - **Royal Campaign**: 120 plain JSON levels (6 per castle room) awarding stars to restore castle decorations.
  - **Endless Mode**: Deterministic seeded procedural generator reusing the exact same pure FP engine and sawtooth math.
  - **Relaxed / Zen Mode**: Generous moves / low-pressure play for unwinding.
  - Data-driven JSON levels make editing, testing, and adding future packs straightforward.

## ADR-005: Game Math & Automated Balance Testing

- **Decision**: Use a 6-level sawtooth difficulty cycle, bounded deterministic Mercy RNG, deadlock reshuffling, and a Bun Monte Carlo bot simulator.
- **Context**: Match-3 games feel best when challenging enough to be rewarding without permanently blocking the player.
- **Rationale**:
  - **Sawtooth curve** per 6-level room: `breather → normal → tight → hard → breather → boss`.
  - **Mercy RNG**: Pure weight function keyed on `failStreak` gives a bounded spawn bias toward helpful colors after repeated failures so players never stay stuck.
  - **Deadlock protection**: Pure move-availability detector triggers a deterministic fair reshuffle when no valid swaps exist.
  - **Monte Carlo validation**: `scripts/simulate.ts` loads every JSON level and runs automated bot playthroughs to verify win-rate bands, near-miss feel, and zero soft-locks.

## ADR-006: Cloudflare Workers Hosting, Simple Auth & D1 Cloud Sync

- **Decision**: Host the static PWA via Cloudflare Workers Static Assets (`wrangler.jsonc`) with a tiny 2-table D1 database (`users`, `saves`) for optional account-based cloud sync.
- **Context**: Home Screen PWA installation requires HTTPS, and players may want to sync progress between phone and Mac when online while keeping full offline play on trips.
- **Rationale**:
  - `localStorage` remains the primary offline-first store so airplane mode always works.
  - Public registration is disabled (personal deployment). Accounts are provisioned strictly via CLI (`bun run create-user -- <username> <passphrase> --remote`) using Web Crypto PBKDF2-SHA256 salted password hashes, and login issues HMAC-SHA256 signed `HttpOnly` cookies.
  - When online and signed in, `mergeSaves(local, remote)` (pure FP in `src/engine/sync.ts`) performs a monotonic union of unlocked levels, best stars/scores, and restored castle items so offline progress is never overwritten.
