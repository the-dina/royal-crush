import type { GameMode, SaveData } from './types';

export interface CastleItem {
  readonly id: string;
  readonly roomId: number;
  readonly name: string;
  readonly cost: number;
}

export interface CastleRoom {
  readonly id: number;
  readonly name: string;
  readonly subtitle: string;
  readonly levelRange: readonly [number, number];
  readonly accent: string;
  readonly items: ReadonlyArray<CastleItem>;
}

export const CAMPAIGN_LEVEL_COUNT = 120;
export const TOTAL_AREAS = 20;

export const CASTLE_ROOMS: ReadonlyArray<CastleRoom> = [
  {
    id: 1,
    name: 'Throne Hall',
    subtitle: 'Crates & Royal Gems',
    levelRange: [1, 6],
    accent: '#f5b700',
    items: [
      { id: 'throne_carpet', roomId: 1, name: 'Velvet Carpet', cost: 1 },
      { id: 'throne_seat', roomId: 1, name: 'Golden Throne', cost: 2 },
      { id: 'throne_banners', roomId: 1, name: 'Royal Banners', cost: 2 },
      { id: 'throne_chandelier', roomId: 1, name: 'Crystal Chandelier', cost: 3 },
    ],
  },
  {
    id: 2,
    name: 'Royal Garden',
    subtitle: 'Frost Tiles',
    levelRange: [7, 12],
    accent: '#32d583',
    items: [
      { id: 'garden_fountain', roomId: 2, name: 'Marble Fountain', cost: 2 },
      { id: 'garden_hedges', roomId: 2, name: 'Trimmed Hedges', cost: 2 },
      { id: 'garden_roses', roomId: 2, name: 'Crown Rosebeds', cost: 2 },
      { id: 'garden_gazebo', roomId: 2, name: 'Sunlit Gazebo', cost: 3 },
    ],
  },
  {
    id: 3,
    name: 'Crown Vault',
    subtitle: 'Falling Crowns',
    levelRange: [13, 18],
    accent: '#46a5ff',
    items: [
      { id: 'vault_door', roomId: 3, name: 'Gilded Vault Door', cost: 2 },
      { id: 'vault_pedestals', roomId: 3, name: 'Jewel Pedestals', cost: 2 },
      { id: 'vault_scepter', roomId: 3, name: 'Star Scepter', cost: 3 },
      { id: 'vault_crown', roomId: 3, name: 'Imperial Crown', cost: 3 },
    ],
  },
  {
    id: 4,
    name: 'Grand Library',
    subtitle: 'Golden Chains',
    levelRange: [19, 24],
    accent: '#a78bfa',
    items: [
      { id: 'library_shelves', roomId: 4, name: 'Oak Bookshelves', cost: 2 },
      { id: 'library_globe', roomId: 4, name: 'Brass Globe', cost: 2 },
      { id: 'library_desk', roomId: 4, name: 'Royal Writing Desk', cost: 3 },
      { id: 'library_window', roomId: 4, name: 'Stained Rose Window', cost: 3 },
    ],
  },
  {
    id: 5,
    name: 'Starlight Observatory',
    subtitle: 'Royal Shields',
    levelRange: [25, 30],
    accent: '#ff6b8b',
    items: [
      { id: 'obs_dome', roomId: 5, name: 'Gilded Star Dome', cost: 3 },
      { id: 'obs_telescope', roomId: 5, name: 'Grand Telescope', cost: 3 },
      { id: 'obs_orrery', roomId: 5, name: 'Planet Orrery', cost: 3 },
      { id: 'obs_beacon', roomId: 5, name: 'Skyline Beacon', cost: 4 },
    ],
  },
  {
    id: 6,
    name: 'Grand Banquet Hall',
    subtitle: 'Feast & Crates',
    levelRange: [31, 36],
    accent: '#f97316',
    items: [
      { id: 'banquet_table', roomId: 6, name: 'Gilded Feast Table', cost: 2 },
      { id: 'banquet_candelabras', roomId: 6, name: 'Gold Candelabras', cost: 3 },
      { id: 'banquet_tapestries', roomId: 6, name: 'Royal Tapestries', cost: 3 },
      { id: 'banquet_feast', roomId: 6, name: 'Golden Feastware', cost: 4 },
    ],
  },
  {
    id: 7,
    name: "Alchemist's Tower",
    subtitle: 'Chains & Frost',
    levelRange: [37, 42],
    accent: '#14b8a6',
    items: [
      { id: 'alch_shelves', roomId: 7, name: 'Potion Shelves', cost: 2 },
      { id: 'alch_cauldron', roomId: 7, name: 'Starlit Cauldron', cost: 3 },
      { id: 'alch_lantern', roomId: 7, name: 'Emerald Lantern', cost: 3 },
      { id: 'alch_grimoire', roomId: 7, name: 'Gilded Grimoire', cost: 4 },
    ],
  },
  {
    id: 8,
    name: 'Royal Harbor',
    subtitle: 'Harbor Crowns',
    levelRange: [43, 48],
    accent: '#38bdf8',
    items: [
      { id: 'harbor_lanterns', roomId: 8, name: 'Harbor Lanterns', cost: 2 },
      { id: 'harbor_pier', roomId: 8, name: 'Marble Pier', cost: 3 },
      { id: 'harbor_galleon', roomId: 8, name: 'Golden Galleon', cost: 3 },
      { id: 'harbor_lighthouse', roomId: 8, name: 'Crown Lighthouse', cost: 4 },
    ],
  },
  {
    id: 9,
    name: 'Gilded Clocktower',
    subtitle: 'Shields & Gears',
    levelRange: [49, 54],
    accent: '#fbbf24',
    items: [
      { id: 'clock_gears', roomId: 9, name: 'Brass Clockwork', cost: 3 },
      { id: 'clock_pendulum', roomId: 9, name: 'Sun Pendulum', cost: 3 },
      { id: 'clock_face', roomId: 9, name: 'Grand Dial Face', cost: 3 },
      { id: 'clock_bells', roomId: 9, name: 'Royal Carillon', cost: 4 },
    ],
  },
  {
    id: 10,
    name: 'Sky Citadel',
    subtitle: 'Grand Finale',
    levelRange: [55, 60],
    accent: '#ec4899',
    items: [
      { id: 'sky_terraces', roomId: 10, name: 'Cloud Terraces', cost: 3 },
      { id: 'sky_spires', roomId: 10, name: 'Crystal Spires', cost: 3 },
      { id: 'sky_bridge', roomId: 10, name: 'Prism Skybridge', cost: 4 },
      { id: 'sky_beacon', roomId: 10, name: 'Empress Crown Spire', cost: 4 },
    ],
  },
  {
    id: 11,
    name: 'Crystal Winter Palace',
    subtitle: 'Frost & Crates',
    levelRange: [61, 66],
    accent: '#60a5fa',
    items: [
      { id: 'winter_icicles', roomId: 11, name: 'Icicle Arches', cost: 2 },
      { id: 'winter_hearth', roomId: 11, name: 'Sapphire Hearth', cost: 3 },
      { id: 'winter_mirrors', roomId: 11, name: 'Frost Mirrors', cost: 3 },
      { id: 'winter_throne', roomId: 11, name: 'Glacier Throne', cost: 4 },
    ],
  },
  {
    id: 12,
    name: 'Golden Sunroom',
    subtitle: 'Chains & Sunbeams',
    levelRange: [67, 72],
    accent: '#facc15',
    items: [
      { id: 'sun_arch', roomId: 12, name: 'Amber Glass Arch', cost: 2 },
      { id: 'sun_palms', roomId: 12, name: 'Royal Palms', cost: 3 },
      { id: 'sun_dial', roomId: 12, name: 'Golden Sundial', cost: 3 },
      { id: 'sun_canopy', roomId: 12, name: 'Solar Canopy', cost: 4 },
    ],
  },
  {
    id: 13,
    name: 'Sunken Treasury',
    subtitle: 'Deep Crowns',
    levelRange: [73, 78],
    accent: '#2dd4bf',
    items: [
      { id: 'treasury_pillars', roomId: 13, name: 'Coral Pillars', cost: 2 },
      { id: 'treasury_chests', roomId: 13, name: 'Gilded Chests', cost: 3 },
      { id: 'treasury_pearls', roomId: 13, name: 'Pearl Urns', cost: 3 },
      { id: 'treasury_trident', roomId: 13, name: 'Crown Trident', cost: 4 },
    ],
  },
  {
    id: 14,
    name: 'Royal Armory',
    subtitle: 'Shields & Crates',
    levelRange: [79, 84],
    accent: '#f87171',
    items: [
      { id: 'armory_racks', roomId: 14, name: 'Halberd Racks', cost: 3 },
      { id: 'armory_shields', roomId: 14, name: 'Heraldic Shields', cost: 3 },
      { id: 'armory_banner', roomId: 14, name: 'Crimson Standard', cost: 3 },
      { id: 'armory_armor', roomId: 14, name: 'Gilded Plate Armor', cost: 4 },
    ],
  },
  {
    id: 15,
    name: 'Emerald Aviary',
    subtitle: 'Frost & Crowns',
    levelRange: [85, 90],
    accent: '#34d399',
    items: [
      { id: 'aviary_dome', roomId: 15, name: 'Glass Trellis Dome', cost: 2 },
      { id: 'aviary_trees', roomId: 15, name: 'Songbird Trees', cost: 3 },
      { id: 'aviary_perches', roomId: 15, name: 'Jade Perches', cost: 3 },
      { id: 'aviary_phoenix', roomId: 15, name: 'Golden Phoenix', cost: 4 },
    ],
  },
  {
    id: 16,
    name: 'Masquerade Ballroom',
    subtitle: 'Chains & Shields',
    levelRange: [91, 96],
    accent: '#c084fc',
    items: [
      { id: 'ball_floor', roomId: 16, name: 'Checkered Marble', cost: 3 },
      { id: 'ball_masks', roomId: 16, name: 'Velvet Mask Crest', cost: 3 },
      { id: 'ball_organ', roomId: 16, name: 'Pipe Organ', cost: 3 },
      { id: 'ball_chandelier', roomId: 16, name: 'Prism Chandelier', cost: 4 },
    ],
  },
  {
    id: 17,
    name: 'Ruby Starforge',
    subtitle: 'Armored Forge',
    levelRange: [97, 102],
    accent: '#fb7185',
    items: [
      { id: 'forge_anvil', roomId: 17, name: 'Starlight Anvil', cost: 3 },
      { id: 'forge_bellows', roomId: 17, name: 'Brass Bellows', cost: 3 },
      { id: 'forge_crucible', roomId: 17, name: 'Ruby Crucible', cost: 4 },
      { id: 'forge_crownblade', roomId: 17, name: 'Sovereign Blade', cost: 4 },
    ],
  },
  {
    id: 18,
    name: 'Moonlit Labyrinth',
    subtitle: 'Mazes & Chains',
    levelRange: [103, 108],
    accent: '#818cf8',
    items: [
      { id: 'laby_hedges', roomId: 18, name: 'Indigo Hedges', cost: 3 },
      { id: 'laby_lanterns', roomId: 18, name: 'Moon Lanterns', cost: 3 },
      { id: 'laby_statue', roomId: 18, name: 'Griffin Statue', cost: 3 },
      { id: 'laby_portal', roomId: 18, name: 'Starlight Portal', cost: 4 },
    ],
  },
  {
    id: 19,
    name: 'Celestial Sanctum',
    subtitle: 'Crowns & Shields',
    levelRange: [109, 114],
    accent: '#38bdf8',
    items: [
      { id: 'sanctum_altar', roomId: 19, name: 'Astral Altar', cost: 3 },
      { id: 'sanctum_rings', roomId: 19, name: 'Orbiting Rings', cost: 3 },
      { id: 'sanctum_scrolls', roomId: 19, name: 'Star Scrolls', cost: 4 },
      { id: 'sanctum_star', roomId: 19, name: 'North Star Core', cost: 4 },
    ],
  },
  {
    id: 20,
    name: 'Eternal Crown Spire',
    subtitle: 'Grand Royal Finale',
    levelRange: [115, 120],
    accent: '#f59e0b',
    items: [
      { id: 'eternal_steps', roomId: 20, name: 'Golden Stairway', cost: 3 },
      { id: 'eternal_pillars', roomId: 20, name: 'Imperial Pillars', cost: 4 },
      { id: 'eternal_halo', roomId: 20, name: 'Celestial Halo', cost: 4 },
      { id: 'eternal_crown', roomId: 20, name: 'Eternal Crown', cost: 5 },
    ],
  },
];

export const ALL_CASTLE_ITEMS: ReadonlyArray<CastleItem> = CASTLE_ROOMS.flatMap((r) => r.items);

export const findCastleItem = (itemId: string): CastleItem | undefined =>
  ALL_CASTLE_ITEMS.find((item) => item.id === itemId);

export const totalCastleCost = (restoredIds: ReadonlyArray<string>): number => {
  const unique = new Set(restoredIds);
  let total = 0;
  for (const id of unique) {
    total += findCastleItem(id)?.cost ?? 0;
  }
  return total;
};

export const createDefaultSave = (nowTs: number): SaveData => ({
  schemaVersion: 1,
  unlockedLevel: 1,
  stars: 0,
  coins: 120,
  levelBest: {},
  failStreaks: {},
  castleRestored: [],
  endlessLevel: CAMPAIGN_LEVEL_COUNT + 1,
  settings: {
    sound: true,
    batterySaver: false,
  },
  updatedAt: nowTs,
});

export const canRestoreItem = (save: SaveData, itemId: string): boolean => {
  const item = findCastleItem(itemId);
  if (!item) return false;
  if (save.castleRestored.includes(itemId)) return false;
  return save.stars >= item.cost;
};

export const restoreItem = (save: SaveData, itemId: string, nowTs: number): SaveData => {
  if (!canRestoreItem(save, itemId)) return save;
  const item = findCastleItem(itemId)!;
  return {
    ...save,
    stars: save.stars - item.cost,
    coins: save.coins + 25,
    castleRestored: [...save.castleRestored, itemId],
    updatedAt: nowTs,
  };
};

export const applyLevelWin = (
  save: SaveData,
  levelId: number,
  starsEarned: 1 | 2 | 3,
  score: number,
  mode: GameMode,
  nowTs: number
): SaveData => {
  if (mode === 'zen') {
    return { ...save, updatedAt: nowTs };
  }

  const key = String(levelId);
  const prevBest = save.levelBest[key];
  const prevStars = prevBest?.stars ?? 0;
  const deltaStars = Math.max(0, starsEarned - prevStars);
  const coinReward = 35 + starsEarned * 15 + (prevBest ? 0 : 20);

  const nextBest = {
    ...save.levelBest,
    [key]: {
      stars: Math.max(prevStars, starsEarned),
      highScore: Math.max(prevBest?.highScore ?? 0, score),
    },
  };

  const nextStreaks = { ...save.failStreaks, [key]: 0 };

  if (mode === 'endless') {
    return {
      ...save,
      stars: save.stars + Math.max(1, deltaStars),
      coins: save.coins + coinReward,
      levelBest: nextBest,
      failStreaks: nextStreaks,
      endlessLevel: Math.max(save.endlessLevel, levelId + 1),
      updatedAt: nowTs,
    };
  }

  const nextUnlocked = Math.min(CAMPAIGN_LEVEL_COUNT, Math.max(save.unlockedLevel, levelId + 1));
  return {
    ...save,
    unlockedLevel: nextUnlocked,
    stars: save.stars + deltaStars,
    coins: save.coins + coinReward,
    levelBest: nextBest,
    failStreaks: nextStreaks,
    updatedAt: nowTs,
  };
};

export const applyLevelLoss = (
  save: SaveData,
  levelId: number,
  mode: GameMode,
  nowTs: number
): SaveData => {
  if (mode === 'zen') return save;
  const key = String(levelId);
  const prev = save.failStreaks[key] ?? 0;
  return {
    ...save,
    failStreaks: {
      ...save.failStreaks,
      [key]: prev + 1,
    },
    updatedAt: nowTs,
  };
};

export const spendCoins = (save: SaveData, amount: number, nowTs: number): SaveData | null => {
  if (amount < 0 || save.coins < amount) return null;
  return {
    ...save,
    coins: save.coins - amount,
    updatedAt: nowTs,
  };
};

export const updateSettings = (
  save: SaveData,
  patch: Partial<SaveData['settings']>,
  nowTs: number
): SaveData => ({
  ...save,
  settings: { ...save.settings, ...patch },
  updatedAt: nowTs,
});
