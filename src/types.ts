export type GameMode = 'race' | 'deathmatch';

export type PowerupType = 'chappal' | 'bomb' | 'nitro' | 'shield';

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
}

export interface HudSnapshot {
  mode: GameMode;
  timeRemaining: number;
  elapsedTime: number;
  speedKmh: number;
  boost: number;
  hasParcel: boolean;
  parcelHolderName: string | null;
  parcelHolderIsPlayer: boolean;
  powerup: PowerupType | null;
  deliveries: Array<{ id: string; name: string; color: string; score: number; isPlayer: boolean }>;
  statusText: string;
  statusTone: 'yellow' | 'green' | 'red';
}

export interface MatchResult {
  mode: GameMode;
  playerWon: boolean;
  winnerName: string;
  reason: string;
  standings: Array<{ name: string; color: string; score: number; isPlayer: boolean; label: string }>;
}

export const WORLD_HALF = 104;
export const ROAD_LINES = [-64, 0, 64] as const;
export const ROAD_WIDTH = 16;
export const ROAD_HALF = ROAD_WIDTH / 2;
export const LANE_OFFSET = 3.6;

export const RACE_TARGET_DELIVERIES = 2;
export const DEATHMATCH_DURATION = 75;

export const RIDER_BRANDS = [
  { id: 'player', name: 'YOU (Bhomato)', color: '#ff3b5c', accent: '#ffd23f' },
  { id: 'bot-1', name: 'Thwiggy Raju', color: '#ff8a00', accent: '#ffffff' },
  { id: 'bot-2', name: 'Blinkshit Bro', color: '#f7d51d', accent: '#1a1a1a' },
  { id: 'bot-3', name: 'Zeptoh Anna', color: '#7b4dff', accent: '#2ee59d' },
  { id: 'bot-4', name: 'Chai Express', color: '#00c2a8', accent: '#ffffff' },
] as const;

export const POWERUP_META: Record<PowerupType, { icon: string; name: string }> = {
  chappal: { icon: '🩴', name: 'CHAPPAL' },
  bomb: { icon: '🧨', name: 'SUTLI BOMB' },
  nitro: { icon: '🔥', name: 'NITRO' },
  shield: { icon: '🛡️', name: 'SHIELD' },
};

export const PARCEL_SPOTS: ReadonlyArray<{ x: number; z: number }> = [
  { x: 0, z: 0 },
  { x: -64, z: 0 },
  { x: 64, z: 0 },
  { x: 0, z: -64 },
  { x: 0, z: 64 },
  { x: -64, z: -64 },
  { x: 64, z: 64 },
  { x: -64, z: 64 },
  { x: 64, z: -64 },
];
