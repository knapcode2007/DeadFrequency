export type GameScreenState =
  | 'DASHBOARD'
  | 'PLAYING'
  | 'PAUSED'
  | 'LEVEL_CLEAR'
  | 'CAMPAIGN_VICTORY'
  | 'GAME_OVER';

export type ViewMode = 'topdown' | 'fps';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type MapId = 'downtown' | 'depot' | 'courtyard';

export type DifficultyId = 'recruit' | 'tactical' | 'nightmare';

export type WeaponModelKind = 'pistol' | 'shotgun' | 'smg' | 'rifle' | 'forged';

export type HazardType = 'none' | 'blackout_flicker' | 'heavy_fog' | 'blood_moon';

export type WeaponSpecialEffect =
  | 'none'
  | 'chain_lightning'
  | 'incendiary'
  | 'piercing'
  | 'knockback'
  | 'cryo_slow';

export type ZombieKind = 'walker' | 'runner' | 'brute' | 'apex_boss';

export type DropKind = 'ammo' | 'medkit' | 'flare' | 'scrap' | 'coin';

export interface WeaponSpec {
  id: string;
  name: string;
  description: string;
  damage: number;
  fireRateMs: number;
  spreadDegrees: number;
  projectilesPerShot: number;
  magSize: number;
  reloadTimeMs: number;
  projectileColor: string;
  specialEffect: WeaponSpecialEffect;
  modelKind?: WeaponModelKind;
  moveSpeedMultiplier?: number;
  pierceCount?: number;
  isStarter?: boolean;
  componentsUsed?: [string, string];
}

export interface WaveTelemetry {
  waveCompleted: number;
  accuracyPercent: number;
  damageTaken: number;
  distanceMoved: number;
  campingRatio: number;
  favoriteWeapon: string;
  healthRemaining: number;
}

export interface DirectorPlan {
  waveTitle: string;
  directorNote: string;
  walkerCount: number;
  runnerCount: number;
  bruteCount: number;
  speedMultiplier: number;
  hazard: HazardType;
  fromFallback?: boolean;
}

export type RadioEventType =
  | 'game_start'
  | 'wave_start'
  | 'low_hp'
  | 'weapon_forged'
  | 'kill_streak'
  | 'brute_spawn';

export interface RadioMessage {
  id: string;
  timestamp: string;
  text: string;
  urgent?: boolean;
}

export interface ScrapItem {
  name: string;
  count: number;
}

export interface BossHudState {
  active: boolean;
  name: string;
  hp: number;
  maxHp: number;
}

export interface PlayerSettings {
  ttsEnabled: boolean;
  ttsVolume: number;
  sfxMuted: boolean;
  sfxVolume: number;
  musicEnabled?: boolean;
  musicVolume?: number;
  sensitivity: number;
  fpsFov: number;
  graphicsQuality: GraphicsQuality;
  viewMode: ViewMode;
}

export interface CareerStats {
  highestUnlockedLevel: number;
  clearedLevels: Record<number, DifficultyId>;
  totalKills: number;
  bestAccuracy: number;
  highScore: number;
  coins: number;
  unlockedWeapons: string[];
  unlockAll: boolean;
  settings?: PlayerSettings;
}

export interface RadarSnapshot {
  playerX: number;
  playerY: number;
  playerAngle: number;
  obstacles: Array<{ x: number; y: number; w: number; h: number }>;
  zombies: Array<{ x: number; y: number; kind: ZombieKind }>;
  drops: Array<{ x: number; y: number; kind: DropKind }>;
  flares: Array<{ x: number; y: number }>;
}

export type WeaponSlotIndex = 0 | 1 | 2 | 3 | 4;

export interface HudSnapshot {
  screen: GameScreenState;
  viewMode: ViewMode;
  graphicsQuality: GraphicsQuality;
  mapId: MapId;
  difficulty: DifficultyId;
  levelNumber: number;
  levelCodename: string;
  levelBriefing: string;
  killTarget: number;
  killsThisLevel: number;
  lastLevelCoinsBonus: number;
  boss: BossHudState | null;
  pointerLocked: boolean;
  sensitivity: number;
  fpsFov: number;
  hitmarkerActive: boolean;
  crosshairSpread: number;
  hp: number;
  maxHp: number;
  wave: number;
  waveTitle: string;
  hazard: HazardType;
  enemiesRemaining: number;
  score: number;
  coins: number;
  totalKills: number;
  shotsFired: number;
  shotsHit: number;
  flares: number;
  dashCooldownRemaining: number;
  dashCooldownTotal: number;
  activeWeaponIndex: WeaponSlotIndex;
  weapons: [WeaponSpec, WeaponSpec, WeaponSpec, WeaponSpec, WeaponSpec | null];
  unlockedWeapons: [boolean, boolean, boolean, boolean, boolean];
  ammoInMag: [number, number, number, number, number];
  reserveAmmo: [number, number, number, number, number];
  maxReserveAmmo: [number, number, number, number, number];
  isReloading: boolean;
  reloadProgress: number;
  pickupNotice: string | null;
  scrapInventory: Record<string, number>;
  forgedHistory: WeaponSpec[];
  killStreak: number;
  highScore: number;
  career: CareerStats;
  directorPlan: DirectorPlan | null;
  directorLoading: boolean;
  lastWaveTelemetry: WaveTelemetry | null;
}
