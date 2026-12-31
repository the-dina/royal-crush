import { describe, expect, it } from 'vitest';
import { ALL_LEVELS, validateLevel } from '../src/levels/schema';

describe('Handcrafted JSON level packs', () => {
  it('loads 120 unique sequential campaign levels across 20 rooms', () => {
    expect(ALL_LEVELS).toHaveLength(120);
    ALL_LEVELS.forEach((level, idx) => {
      expect(level.id).toBe(idx + 1);
      expect(level.area).toBe(Math.floor(idx / 6) + 1);
      expect(level.goals.length).toBeGreaterThanOrEqual(1);
      expect(level.starThresholds[0]).toBeLessThan(level.starThresholds[1]);
      expect(level.starThresholds[1]).toBeLessThan(level.starThresholds[2]);
    });
  });

  it('follows the 6-level sawtooth difficulty pattern in every room', () => {
    const expected = ['breather', 'normal', 'tight', 'hard', 'breather', 'boss'];
    for (let area = 0; area < 20; area += 1) {
      const slice = ALL_LEVELS.slice(area * 6, area * 6 + 6).map((l) => l.difficulty);
      expect(slice).toEqual(expected);
    }
  });

  it('rejects gem goals outside the level color palette', () => {
    expect(() =>
      validateLevel({
        id: 99,
        area: 1,
        title: 'Bad Palette',
        difficulty: 'breather',
        moves: 15,
        colors: 4,
        grid: { rows: 8, cols: 8, holes: [] },
        blockers: [],
        goals: [{ type: 'gem', color: 'amethyst', count: 10 }],
        starThresholds: [100, 200, 300],
      })
    ).toThrow(/amethyst/);
  });
});
