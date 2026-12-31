import { allowedColorsForLevel } from '../engine/types';
import type {
  BlockerPlacement,
  BlockerType,
  DifficultyTier,
  GemColor,
  GoalSpec,
  LevelConfig,
  Pos,
} from '../engine/types';
import area1Raw from './packs/area-1-throne.json';
import area2Raw from './packs/area-2-garden.json';
import area3Raw from './packs/area-3-vault.json';
import area4Raw from './packs/area-4-library.json';
import area5Raw from './packs/area-5-observatory.json';
import area6Raw from './packs/area-6-banquet.json';
import area7Raw from './packs/area-7-alchemist.json';
import area8Raw from './packs/area-8-harbor.json';
import area9Raw from './packs/area-9-clocktower.json';
import area10Raw from './packs/area-10-skycitadel.json';
import area11Raw from './packs/area-11-winterpalace.json';
import area12Raw from './packs/area-12-sunroom.json';
import area13Raw from './packs/area-13-treasury.json';
import area14Raw from './packs/area-14-armory.json';
import area15Raw from './packs/area-15-aviary.json';
import area16Raw from './packs/area-16-masquerade.json';
import area17Raw from './packs/area-17-forge.json';
import area18Raw from './packs/area-18-labyrinth.json';
import area19Raw from './packs/area-19-sanctum.json';
import area20Raw from './packs/area-20-eternalthrone.json';

const VALID_COLORS = new Set<GemColor>(['ruby', 'sapphire', 'emerald', 'topaz', 'amethyst']);
const VALID_BLOCKERS = new Set<BlockerType>(['crate', 'shield', 'frost', 'chain']);
const VALID_TIERS = new Set<DifficultyTier>(['breather', 'normal', 'tight', 'hard', 'boss']);

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const assertPos = (v: unknown, rows: number, cols: number, label: string): Pos => {
  if (!isRecord(v) || typeof v.row !== 'number' || typeof v.col !== 'number') {
    throw new Error(`Invalid position at ${label}`);
  }
  if (v.row < 0 || v.row >= rows || v.col < 0 || v.col >= cols) {
    throw new Error(`Out-of-bounds position (${v.row},${v.col}) at ${label}`);
  }
  return { row: v.row, col: v.col };
};

export const validateLevel = (raw: unknown): LevelConfig => {
  if (!isRecord(raw)) throw new Error('Level must be an object');
  if (typeof raw.id !== 'number' || raw.id < 1) throw new Error('Invalid level id');
  if (typeof raw.area !== 'number' || raw.area < 1 || raw.area > 20) throw new Error(`Invalid area for level ${raw.id}`);
  if (typeof raw.title !== 'string' || raw.title.length === 0) throw new Error(`Invalid title for level ${raw.id}`);
  if (typeof raw.difficulty !== 'string' || !VALID_TIERS.has(raw.difficulty as DifficultyTier)) {
    throw new Error(`Invalid difficulty for level ${raw.id}`);
  }
  if (typeof raw.moves !== 'number' || raw.moves < 5) throw new Error(`Invalid moves for level ${raw.id}`);
  if (typeof raw.colors !== 'number' || raw.colors < 3 || raw.colors > 5) {
    throw new Error(`Invalid colors count for level ${raw.id}`);
  }
  if (!isRecord(raw.grid)) throw new Error(`Invalid grid for level ${raw.id}`);
  const rows = raw.grid.rows;
  const cols = raw.grid.cols;
  if (typeof rows !== 'number' || typeof cols !== 'number' || rows < 6 || cols < 6) {
    throw new Error(`Invalid grid dimensions for level ${raw.id}`);
  }
  const holesRaw = Array.isArray(raw.grid.holes) ? raw.grid.holes : [];
  const holes = holesRaw.map((h, idx) => assertPos(h, rows, cols, `level ${raw.id} hole[${idx}]`));

  const blockersRaw = Array.isArray(raw.blockers) ? raw.blockers : [];
  const blockers: BlockerPlacement[] = blockersRaw.map((b, idx) => {
    if (!isRecord(b) || typeof b.type !== 'string' || !VALID_BLOCKERS.has(b.type as BlockerType)) {
      throw new Error(`Invalid blocker type at level ${raw.id} blocker[${idx}]`);
    }
    const pos = assertPos(b, rows, cols, `level ${raw.id} blocker[${idx}]`);
    const hp = b.hp === undefined ? 1 : Number(b.hp);
    if (!Number.isFinite(hp) || hp < 1 || hp > 3) {
      throw new Error(`Invalid blocker hp at level ${raw.id} blocker[${idx}]`);
    }
    return {
      type: b.type as BlockerType,
      row: pos.row,
      col: pos.col,
      hp,
    };
  });

  const crownsRaw = Array.isArray(raw.crowns) ? raw.crowns : [];
  const crowns = crownsRaw.map((c, idx) => assertPos(c, rows, cols, `level ${raw.id} crown[${idx}]`));

  if (!Array.isArray(raw.goals) || raw.goals.length === 0) {
    throw new Error(`Level ${raw.id} must have at least one goal`);
  }
  const goals: GoalSpec[] = raw.goals.map((g, idx) => {
    if (!isRecord(g) || typeof g.type !== 'string' || typeof g.count !== 'number' || g.count < 1) {
      throw new Error(`Invalid goal at level ${raw.id} goal[${idx}]`);
    }
    if (g.type === 'gem') {
      if (typeof g.color !== 'string' || !VALID_COLORS.has(g.color as GemColor)) {
        throw new Error(`Invalid gem color in goal at level ${raw.id} goal[${idx}]`);
      }
      return { type: 'gem', color: g.color as GemColor, count: g.count };
    }
    if (g.type === 'blocker') {
      if (typeof g.blockerType !== 'string' || !VALID_BLOCKERS.has(g.blockerType as BlockerType)) {
        throw new Error(`Invalid blockerType in goal at level ${raw.id} goal[${idx}]`);
      }
      return { type: 'blocker', blockerType: g.blockerType as BlockerType, count: g.count };
    }
    if (g.type === 'crown') {
      return { type: 'crown', count: g.count };
    }
    throw new Error(`Unknown goal type at level ${raw.id} goal[${idx}]`);
  });

  if (
    !Array.isArray(raw.starThresholds) ||
    raw.starThresholds.length !== 3 ||
    raw.starThresholds.some((n) => typeof n !== 'number' || n <= 0)
  ) {
    throw new Error(`Invalid starThresholds for level ${raw.id}`);
  }

  // Ensure blocker/crown/gem goals are achievable with the level's board & palette
  const palette = new Set(allowedColorsForLevel(raw.colors));
  for (const goal of goals) {
    if (goal.type === 'gem' && !palette.has(goal.color)) {
      throw new Error(`Level ${raw.id} requests ${goal.color} gems but only allows ${raw.colors} colors`);
    }
    if (goal.type === 'crown' && goal.count > crowns.length) {
      throw new Error(`Level ${raw.id} requests ${goal.count} crowns but only places ${crowns.length}`);
    }
    if (goal.type === 'blocker') {
      const available = blockers.filter((b) => b.type === goal.blockerType).length;
      if (goal.count > available) {
        throw new Error(`Level ${raw.id} requests ${goal.count} ${goal.blockerType}s but only places ${available}`);
      }
    }
  }

  return {
    id: raw.id,
    area: raw.area,
    title: raw.title,
    difficulty: raw.difficulty as DifficultyTier,
    moves: raw.moves,
    colors: raw.colors,
    grid: { rows, cols, holes },
    blockers,
    crowns,
    goals,
    starThresholds: [
      raw.starThresholds[0] as number,
      raw.starThresholds[1] as number,
      raw.starThresholds[2] as number,
    ],
  };
};

export const validatePack = (raw: unknown): ReadonlyArray<LevelConfig> => {
  if (!Array.isArray(raw)) throw new Error('Level pack must be a JSON array');
  return raw.map(validateLevel);
};

export const ALL_LEVELS: ReadonlyArray<LevelConfig> = [
  ...validatePack(area1Raw),
  ...validatePack(area2Raw),
  ...validatePack(area3Raw),
  ...validatePack(area4Raw),
  ...validatePack(area5Raw),
  ...validatePack(area6Raw),
  ...validatePack(area7Raw),
  ...validatePack(area8Raw),
  ...validatePack(area9Raw),
  ...validatePack(area10Raw),
  ...validatePack(area11Raw),
  ...validatePack(area12Raw),
  ...validatePack(area13Raw),
  ...validatePack(area14Raw),
  ...validatePack(area15Raw),
  ...validatePack(area16Raw),
  ...validatePack(area17Raw),
  ...validatePack(area18Raw),
  ...validatePack(area19Raw),
  ...validatePack(area20Raw),
].sort((a, b) => a.id - b.id);

export const getCampaignLevel = (id: number): LevelConfig | undefined =>
  ALL_LEVELS.find((lvl) => lvl.id === id);
