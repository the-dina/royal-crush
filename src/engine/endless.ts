import { CAMPAIGN_LEVEL_COUNT, TOTAL_AREAS } from './castle';
import { createRng, nextInt } from './rng';
import type { BlockerPlacement, DifficultyTier, GoalSpec, LevelConfig, Pos } from './types';
import { allowedColorsForLevel, posKey } from './types';

const SAWTOOTH_CYCLE: ReadonlyArray<DifficultyTier> = [
  'breather',
  'normal',
  'tight',
  'hard',
  'breather',
  'boss',
];

const ENDLESS_TITLES: ReadonlyArray<string> = [
  'Gilded Courtyard',
  'Sapphire Spire',
  'Moonlit Terrace',
  'Emerald Archway',
  'Ruby Gallery',
  'Starlight Keep',
  'Velvet Balcony',
  'Crown Conservatory',
];

const HOLE_PATTERNS: ReadonlyArray<ReadonlyArray<Pos>> = [
  [],
  [
    { row: 0, col: 0 },
    { row: 0, col: 7 },
    { row: 7, col: 0 },
    { row: 7, col: 7 },
  ],
  [
    { row: 3, col: 0 },
    { row: 4, col: 0 },
    { row: 3, col: 7 },
    { row: 4, col: 7 },
  ],
  [
    { row: 0, col: 3 },
    { row: 0, col: 4 },
    { row: 7, col: 3 },
    { row: 7, col: 4 },
  ],
];

/**
 * Deterministic procedural level generator for Endless Mode (Level 61+).
 * Reuses the exact same 6-level sawtooth difficulty cycle as the campaign.
 */
export const generateEndlessLevel = (levelNumber: number): LevelConfig => {
  const minEndless = CAMPAIGN_LEVEL_COUNT + 1;
  const safeLevel = Math.max(minEndless, Math.floor(levelNumber));
  const idx = safeLevel - minEndless;
  const difficulty = SAWTOOTH_CYCLE[idx % SAWTOOTH_CYCLE.length]!;
  let rng = createRng((safeLevel * 2654435761) >>> 0);

  const [patternIdx, r1] = nextInt(rng, HOLE_PATTERNS.length);
  rng = r1;
  const holes = HOLE_PATTERNS[patternIdx] ?? [];
  const holeSet = new Set(holes.map(posKey));

  const [titleIdx, r2] = nextInt(rng, ENDLESS_TITLES.length);
  rng = r2;
  const title = `${ENDLESS_TITLES[titleIdx]} #${safeLevel}`;

  const colors = difficulty === 'breather' ? 4 : 5;
  const palette = allowedColorsForLevel(colors);

  const movesByTier: Record<DifficultyTier, number> = {
    breather: 26,
    normal: 24,
    tight: 22,
    hard: 21,
    boss: 23,
  };

  const blockers: BlockerPlacement[] = [];
  const occupied = new Set<string>(holeSet);
  const crowns: Pos[] = [];
  const goals: GoalSpec[] = [];

  const [themeRoll, r3] = nextInt(rng, 4);
  rng = r3;

  const crateCount =
    difficulty === 'breather' ? 6 : difficulty === 'normal' ? 10 : difficulty === 'tight' ? 12 : difficulty === 'hard' ? 14 : 16;

  // Symmetric blocker placement in rows 2..5
  const placeSymmetric = (type: BlockerPlacement['type'], pairs: number, hp: number): number => {
    let placed = 0;
    let attempts = 0;
    while (placed < pairs * 2 && attempts < 60) {
      attempts += 1;
      const [row, rr] = nextInt(rng, 4);
      rng = rr;
      const [col, rc] = nextInt(rng, 4);
      rng = rc;
      const rPos = row + 2;
      const cA = col;
      const cB = 7 - col;
      const kA = `${rPos},${cA}`;
      const kB = `${rPos},${cB}`;
      if (occupied.has(kA) || occupied.has(kB)) continue;
      occupied.add(kA);
      occupied.add(kB);
      blockers.push({ type, row: rPos, col: cA, hp });
      blockers.push({ type, row: rPos, col: cB, hp });
      placed += 2;
    }
    return placed;
  };

  if (themeRoll === 0) {
    const placed = placeSymmetric('crate', Math.ceil(crateCount / 2), difficulty === 'boss' ? 2 : 1);
    if (placed > 0) goals.push({ type: 'blocker', blockerType: 'crate', count: placed });
    const [colorIdx, rc] = nextInt(rng, palette.length);
    rng = rc;
    goals.push({
      type: 'gem',
      color: palette[colorIdx] ?? 'ruby',
      count: difficulty === 'breather' ? 18 : 26,
    });
  } else if (themeRoll === 1) {
    const placed = placeSymmetric('frost', Math.ceil(crateCount / 2), difficulty === 'hard' || difficulty === 'boss' ? 2 : 1);
    if (placed > 0) goals.push({ type: 'blocker', blockerType: 'frost', count: placed });
    const extraCrates = placeSymmetric('crate', 2, 1);
    if (extraCrates > 0) goals.push({ type: 'blocker', blockerType: 'crate', count: extraCrates });
  } else if (themeRoll === 2) {
    const crownCount = difficulty === 'breather' ? 2 : 3;
    const cols = crownCount === 2 ? [2, 5] : [1, 3, 6];
    for (const c of cols) {
      if (!holeSet.has(`0,${c}`)) {
        crowns.push({ row: 0, col: c });
        occupied.add(`0,${c}`);
      } else if (!holeSet.has(`1,${c}`)) {
        crowns.push({ row: 1, col: c });
        occupied.add(`1,${c}`);
      }
    }
    if (crowns.length > 0) goals.push({ type: 'crown', count: crowns.length });
    const crates = placeSymmetric('crate', 3, 1);
    if (crates > 0) goals.push({ type: 'blocker', blockerType: 'crate', count: crates });
  } else {
    const chains = placeSymmetric('chain', difficulty === 'breather' ? 3 : 5, 1);
    if (chains > 0) goals.push({ type: 'blocker', blockerType: 'chain', count: chains });
    const frost = placeSymmetric('frost', 3, 1);
    if (frost > 0) goals.push({ type: 'blocker', blockerType: 'frost', count: frost });
  }

  return {
    id: safeLevel,
    area: (Math.floor(idx / 6) % TOTAL_AREAS) + 1,
    title,
    difficulty,
    moves: movesByTier[difficulty],
    colors,
    grid: { rows: 8, cols: 8, holes },
    blockers,
    crowns,
    goals,
    starThresholds: [2200, 3800, 5600],
  };
};
