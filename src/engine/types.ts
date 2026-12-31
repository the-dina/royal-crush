export type GemColor = 'ruby' | 'sapphire' | 'emerald' | 'topaz' | 'amethyst';

export const ALL_GEM_COLORS: ReadonlyArray<GemColor> = [
  'ruby',
  'sapphire',
  'emerald',
  'topaz',
  'amethyst',
];

export type SpecialKind = 'rocket_h' | 'rocket_v' | 'propeller' | 'bomb' | 'disco';

export type BlockerType = 'crate' | 'shield' | 'frost' | 'chain';

export type DifficultyTier = 'breather' | 'normal' | 'tight' | 'hard' | 'boss';

export type GameMode = 'campaign' | 'endless' | 'zen';

export type GameStatus = 'playing' | 'won' | 'lost';

export interface Pos {
  readonly row: number;
  readonly col: number;
}

export interface GemPiece {
  readonly kind: 'gem';
  readonly id: number;
  readonly color: GemColor;
}

export interface SpecialPiece {
  readonly kind: 'special';
  readonly id: number;
  readonly special: SpecialKind;
  readonly color?: GemColor;
}

export interface CrownPiece {
  readonly kind: 'crown';
  readonly id: number;
}

export interface BlockerPiece {
  readonly kind: 'blocker';
  readonly id: number;
  readonly blockerType: 'crate' | 'shield';
  readonly hp: number;
}

export type Piece = GemPiece | SpecialPiece | CrownPiece | BlockerPiece;

export interface Cell {
  readonly active: boolean;
  readonly piece: Piece | null;
  readonly frostHp: number;
  readonly chained: boolean;
}

export interface Board {
  readonly rows: number;
  readonly cols: number;
  readonly cells: ReadonlyArray<ReadonlyArray<Cell>>;
}

export type GoalSpec =
  | { readonly type: 'gem'; readonly color: GemColor; readonly count: number }
  | { readonly type: 'blocker'; readonly blockerType: BlockerType; readonly count: number }
  | { readonly type: 'crown'; readonly count: number };

export interface GoalProgress {
  readonly spec: GoalSpec;
  readonly current: number;
  readonly target: number;
}

export interface BlockerPlacement {
  readonly type: BlockerType;
  readonly row: number;
  readonly col: number;
  readonly hp?: number;
}

export interface LevelGrid {
  readonly rows: number;
  readonly cols: number;
  readonly holes: ReadonlyArray<Pos>;
}

export interface LevelConfig {
  readonly id: number;
  readonly area: number;
  readonly title: string;
  readonly difficulty: DifficultyTier;
  readonly moves: number;
  readonly colors: number;
  readonly grid: LevelGrid;
  readonly blockers: ReadonlyArray<BlockerPlacement>;
  readonly crowns?: ReadonlyArray<Pos>;
  readonly goals: ReadonlyArray<GoalSpec>;
  readonly starThresholds: readonly [number, number, number];
}

export interface RngState {
  readonly state: number;
}

export interface GameState {
  readonly level: LevelConfig;
  readonly mode: GameMode;
  readonly board: Board;
  readonly goals: ReadonlyArray<GoalProgress>;
  readonly movesLeft: number;
  readonly score: number;
  readonly status: GameStatus;
  readonly failStreak: number;
  readonly rng: RngState;
  readonly nextPieceId: number;
  readonly cascadeCount: number;
  readonly reshuffleCount: number;
}

export type GameAction =
  | { readonly type: 'SWAP'; readonly from: Pos; readonly to: Pos }
  | { readonly type: 'ACTIVATE_SPECIAL'; readonly pos: Pos }
  | { readonly type: 'USE_HAMMER'; readonly pos: Pos }
  | { readonly type: 'USE_SHUFFLE' }
  | { readonly type: 'ADD_MOVES'; readonly count: number };

export type ComboKind =
  | 'rocket_rocket'
  | 'rocket_bomb'
  | 'bomb_bomb'
  | 'propeller_rocket'
  | 'propeller_bomb'
  | 'propeller_propeller'
  | 'disco_gem'
  | 'disco_rocket'
  | 'disco_bomb'
  | 'disco_propeller'
  | 'disco_disco';

export type DomainEvent =
  | { readonly type: 'Swapped'; readonly from: Pos; readonly to: Pos }
  | { readonly type: 'InvalidSwap'; readonly from: Pos; readonly to: Pos }
  | { readonly type: 'Matched'; readonly cells: ReadonlyArray<Pos>; readonly color: GemColor; readonly cascade: number }
  | { readonly type: 'SpecialCreated'; readonly pos: Pos; readonly special: SpecialKind; readonly color?: GemColor }
  | { readonly type: 'SpecialActivated'; readonly pos: Pos; readonly special: SpecialKind; readonly targets: ReadonlyArray<Pos> }
  | { readonly type: 'ComboActivated'; readonly from: Pos; readonly to: Pos; readonly combo: ComboKind; readonly targets: ReadonlyArray<Pos> }
  | { readonly type: 'BlockerDamaged'; readonly pos: Pos; readonly blockerType: 'crate' | 'shield'; readonly destroyed: boolean }
  | { readonly type: 'FrostCleared'; readonly pos: Pos; readonly destroyed: boolean }
  | { readonly type: 'ChainBroken'; readonly pos: Pos }
  | { readonly type: 'CrownCollected'; readonly pos: Pos }
  | { readonly type: 'PiecesFell'; readonly moves: ReadonlyArray<{ readonly pieceId: number; readonly from: Pos; readonly to: Pos }> }
  | { readonly type: 'PiecesSpawned'; readonly pieces: ReadonlyArray<{ readonly pieceId: number; readonly pos: Pos; readonly color: GemColor }> }
  | { readonly type: 'BoardReshuffled' }
  | { readonly type: 'ScoreChanged'; readonly delta: number; readonly total: number; readonly cascade: number }
  | { readonly type: 'LevelWon'; readonly stars: 1 | 2 | 3; readonly score: number; readonly movesLeft: number }
  | { readonly type: 'LevelLost'; readonly remainingGoals: number };

export interface TransitionResult {
  readonly state: GameState;
  readonly events: ReadonlyArray<DomainEvent>;
}

export interface LevelBest {
  readonly stars: number;
  readonly highScore: number;
}

export interface GameSettings {
  readonly sound: boolean;
  readonly batterySaver: boolean;
}

export interface SaveData {
  readonly schemaVersion: 1;
  readonly unlockedLevel: number;
  readonly stars: number;
  readonly coins: number;
  readonly levelBest: Readonly<Record<string, LevelBest>>;
  readonly failStreaks: Readonly<Record<string, number>>;
  readonly castleRestored: ReadonlyArray<string>;
  readonly endlessLevel: number;
  readonly settings: GameSettings;
  readonly updatedAt: number;
}

export const posKey = (p: Pos): string => `${p.row},${p.col}`;

export const parsePosKey = (key: string): Pos => {
  const parts = key.split(',');
  return { row: Number(parts[0] ?? 0), col: Number(parts[1] ?? 0) };
};

export const samePos = (a: Pos, b: Pos): boolean => a.row === b.row && a.col === b.col;

export const allowedColorsForLevel = (colorCount: number): ReadonlyArray<GemColor> => {
  const clamped = Math.max(3, Math.min(ALL_GEM_COLORS.length, colorCount));
  return ALL_GEM_COLORS.slice(0, clamped);
};

export const BOOSTER_COSTS = {
  hammer: 60,
  shuffle: 50,
  addMoves: 90,
} as const;
