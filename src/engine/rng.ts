import type { RngState } from './types';

export const createRng = (seed: number): RngState => ({
  state: seed >>> 0,
});

/** Mulberry32 pure deterministic PRNG step. */
export const nextUint32 = (rng: RngState): readonly [number, RngState] => {
  const nextState = (rng.state + 0x6d2b79f5) >>> 0;
  let t = nextState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0);
  return [value, { state: nextState }];
};

export const nextFloat = (rng: RngState): readonly [number, RngState] => {
  const [value, nextRng] = nextUint32(rng);
  return [value / 4294967296, nextRng];
};

export const nextInt = (rng: RngState, maxExclusive: number): readonly [number, RngState] => {
  if (maxExclusive <= 1) {
    return [0, rng];
  }
  const [value, nextRng] = nextUint32(rng);
  return [value % maxExclusive, nextRng];
};

export const weightedPick = <T>(
  rng: RngState,
  entries: ReadonlyArray<readonly [T, number]>
): readonly [T, RngState] => {
  const first = entries[0];
  if (!first) {
    throw new Error('weightedPick requires at least one entry');
  }
  const totalWeight = entries.reduce((sum, [, weight]) => sum + Math.max(0, weight), 0);
  if (totalWeight <= 0) {
    return [first[0], rng];
  }
  const [roll, nextRng] = nextFloat(rng);
  const target = roll * totalWeight;
  let acc = 0;
  for (const [item, weight] of entries) {
    acc += Math.max(0, weight);
    if (target < acc) {
      return [item, nextRng];
    }
  }
  return [entries[entries.length - 1]?.[0] ?? first[0], nextRng];
};

export const shuffle = <T>(
  rng: RngState,
  items: ReadonlyArray<T>
): readonly [ReadonlyArray<T>, RngState] => {
  const copy = [...items];
  let currentRng = rng;
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const [j, nextRng] = nextInt(currentRng, i + 1);
    currentRng = nextRng;
    const temp = copy[i];
    copy[i] = copy[j] as T;
    copy[j] = temp as T;
  }
  return [copy, currentRng];
};
