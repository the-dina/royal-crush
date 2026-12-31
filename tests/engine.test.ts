import { describe, expect, it } from 'vitest';
import { findAllValidMoves, reshuffleBoard } from '../src/engine/board';
import { chooseBotMove } from '../src/engine/bot';
import { ALL_CASTLE_ITEMS, applyLevelLoss, applyLevelWin, CAMPAIGN_LEVEL_COUNT, createDefaultSave, restoreItem } from '../src/engine/castle';
import { generateEndlessLevel } from '../src/engine/endless';
import { findMatchGroups } from '../src/engine/matcher';
import { computeSpawnWeights } from '../src/engine/mercy';
import { initGame, reduceGame } from '../src/engine/reducer';
import { createRng } from '../src/engine/rng';
import { classifyCombo, resolveSpecialCombo } from '../src/engine/specials';
import { mergeSaves } from '../src/engine/sync';
import type { Board, Cell, GemColor, LevelConfig } from '../src/engine/types';
import { ALL_LEVELS } from '../src/levels/schema';

const makeBoardFromColors = (grid: ReadonlyArray<ReadonlyArray<GemColor>>): Board => ({
  rows: grid.length,
  cols: grid[0]!.length,
  cells: grid.map((row, r) =>
    row.map(
      (color, c): Cell => ({
        active: true,
        piece: { kind: 'gem', id: r * 10 + c + 1, color },
        frostHp: 0,
        chained: false,
      })
    )
  ),
});

describe('Pure FP Engine', () => {
  it('is 100% deterministic for identical seed and move sequence', () => {
    const level = ALL_LEVELS[0]!;
    let a = initGame(level, 'campaign', 123456, 0);
    let b = initGame(level, 'campaign', 123456, 0);

    for (let i = 0; i < 8; i += 1) {
      const moveA = chooseBotMove(a);
      const moveB = chooseBotMove(b);
      expect(moveA).toEqual(moveB);
      if (!moveA || !moveB) break;
      a = reduceGame(a, moveA).state;
      b = reduceGame(b, moveB).state;
      expect(a).toEqual(b);
    }
  });

  it('detects 4-in-line rocket, 5-in-line disco, L/T bomb, and 2x2 propeller', () => {
    const b4 = makeBoardFromColors([
      ['ruby', 'ruby', 'ruby', 'ruby', 'emerald'],
      ['sapphire', 'topaz', 'emerald', 'amethyst', 'ruby'],
      ['emerald', 'sapphire', 'topaz', 'ruby', 'amethyst'],
      ['topaz', 'emerald', 'amethyst', 'sapphire', 'topaz'],
    ]);
    const g4 = findMatchGroups(b4);
    expect(g4[0]?.spawnSpecial).toBe('rocket_v');

    const b5 = makeBoardFromColors([
      ['ruby', 'ruby', 'ruby', 'ruby', 'ruby'],
      ['sapphire', 'topaz', 'emerald', 'amethyst', 'topaz'],
    ]);
    expect(findMatchGroups(b5)[0]?.spawnSpecial).toBe('disco');

    const bL = makeBoardFromColors([
      ['ruby', 'ruby', 'ruby', 'emerald'],
      ['ruby', 'sapphire', 'topaz', 'amethyst'],
      ['ruby', 'emerald', 'amethyst', 'sapphire'],
    ]);
    expect(findMatchGroups(bL)[0]?.spawnSpecial).toBe('bomb');

    const bSq = makeBoardFromColors([
      ['ruby', 'ruby', 'emerald', 'topaz'],
      ['ruby', 'ruby', 'sapphire', 'amethyst'],
      ['topaz', 'emerald', 'amethyst', 'sapphire'],
    ]);
    expect(findMatchGroups(bSq)[0]?.spawnSpecial).toBe('propeller');
  });

  it('resolves special+special combo matrix cleanly', () => {
    expect(classifyCombo('rocket_h', 'rocket_v')).toBe('rocket_rocket');
    expect(classifyCombo('rocket_h', 'bomb')).toBe('rocket_bomb');
    expect(classifyCombo('bomb', 'bomb')).toBe('bomb_bomb');
    expect(classifyCombo('disco', 'disco')).toBe('disco_disco');
    expect(classifyCombo('disco', 'rocket_v')).toBe('disco_rocket');
    expect(classifyCombo('propeller', 'bomb')).toBe('propeller_bomb');

    const board = makeBoardFromColors(
      Array.from({ length: 6 }, () => ['ruby', 'sapphire', 'emerald', 'topaz', 'amethyst', 'ruby'])
    );
    const [combo, targets] = resolveSpecialCombo(
      board,
      [],
      { row: 2, col: 2 },
      { row: 2, col: 3 },
      'bomb',
      'bomb',
      createRng(42)
    );
    expect(combo).toBe('bomb_bomb');
    expect(targets.length).toBeGreaterThanOrEqual(20);
  });

  it('shifts Mercy RNG weights positively when failStreak >= 2 and stays uniform at 0', () => {
    const board = makeBoardFromColors([
      ['ruby', 'sapphire', 'emerald', 'topaz'],
      ['sapphire', 'emerald', 'topaz', 'ruby'],
    ]);
    const goals = [{ spec: { type: 'gem' as const, color: 'ruby' as const, count: 10 }, current: 0, target: 10 }];
    const uniform = computeSpawnWeights(board, ['ruby', 'sapphire', 'emerald', 'topaz'], goals, 0, 15);
    expect(uniform.every(([, w]) => w === 1.0)).toBe(true);

    const merciful = computeSpawnWeights(board, ['ruby', 'sapphire', 'emerald', 'topaz'], goals, 3, 15);
    const rubyWeight = merciful.find(([c]) => c === 'ruby')![1];
    const emeraldWeight = merciful.find(([c]) => c === 'emerald')![1];
    expect(rubyWeight).toBeGreaterThan(emeraldWeight);
    expect(rubyWeight).toBeLessThanOrEqual(1.8);
  });

  it('recovers from deadlocks via deterministic reshuffle', () => {
    const level: LevelConfig = {
      id: 99,
      area: 1,
      title: 'Reshuffle Test',
      difficulty: 'normal',
      moves: 10,
      colors: 5,
      grid: { rows: 6, cols: 6, holes: [] },
      blockers: [],
      goals: [{ type: 'gem', color: 'ruby', count: 10 }],
      starThresholds: [100, 200, 300],
    };
    const state = initGame(level, 'campaign', 77, 0);
    const [reshuffled] = reshuffleBoard(state.board, createRng(99));
    expect(findAllValidMoves(reshuffled).length).toBeGreaterThan(0);
  });

  it('keeps moves unlimited in Zen mode', () => {
    const level = ALL_LEVELS[0]!;
    let state = initGame(level, 'zen', 555, 0);
    const startMoves = state.movesLeft;
    const move = chooseBotMove(state);
    expect(move).not.toBeNull();
    state = reduceGame(state, move!).state;
    expect(state.movesLeft).toBe(startMoves);
    expect(state.status).not.toBe('lost');
  });

  it('generates deterministic Endless levels following sawtooth tiers', () => {
    const start = CAMPAIGN_LEVEL_COUNT + 1;
    const lStartA = generateEndlessLevel(start);
    const lStartB = generateEndlessLevel(start);
    expect(lStartA).toEqual(lStartB);
    expect(lStartA.difficulty).toBe('breather');
    expect(generateEndlessLevel(start + 1).difficulty).toBe('normal');
    expect(generateEndlessLevel(start + 2).difficulty).toBe('tight');
    expect(generateEndlessLevel(start + 3).difficulty).toBe('hard');
    expect(generateEndlessLevel(start + 4).difficulty).toBe('breather');
    expect(generateEndlessLevel(start + 5).difficulty).toBe('boss');
    expect(ALL_CASTLE_ITEMS).toHaveLength(80);
    expect(start).toBe(121);
  });

  it('handles castle restoration and monotonic mergeSaves cleanly', () => {
    const s0 = createDefaultSave(1000);
    const s1 = applyLevelWin(s0, 1, 3, 4500, 'campaign', 2000);
    expect(s1.unlockedLevel).toBe(2);
    expect(s1.stars).toBe(3);

    const s2 = restoreItem(s1, 'throne_carpet', 3000);
    expect(s2.stars).toBe(2);
    expect(s2.castleRestored).toContain('throne_carpet');

    // Device B progressed to level 2 with 2 stars while offline
    const deviceB = applyLevelWin(s0, 1, 2, 3000, 'campaign', 1500);
    const deviceB2 = applyLevelWin(deviceB, 2, 2, 3500, 'campaign', 2500);
    const deviceB3 = applyLevelLoss(deviceB2, 3, 'campaign', 2600);

    const mergedAB = mergeSaves(s2, deviceB3);
    const mergedBA = mergeSaves(deviceB3, s2);
    expect(mergedAB.unlockedLevel).toBe(3);
    expect(mergedAB.levelBest['1']?.stars).toBe(3);
    expect(mergedAB.levelBest['2']?.stars).toBe(2);
    expect(mergedAB.castleRestored).toContain('throne_carpet');
    expect(mergedAB.stars).toBe(4); // (3 + 2 earned) - 1 spent
    expect(mergedAB.unlockedLevel).toBe(mergedBA.unlockedLevel);
    expect(mergedAB.stars).toBe(mergedBA.stars);
    expect(mergedAB.castleRestored).toEqual(mergedBA.castleRestored);
    // Idempotent
    expect(mergeSaves(mergedAB, mergedAB)).toEqual(mergedAB);
  });
});
