import {
  DirectorPlan,
  HazardType,
  RadioEventType,
  WaveTelemetry,
  WeaponSpecialEffect,
  WeaponSpec,
} from '../types';

export const STARTER_PISTOL: WeaponSpec = {
  id: 'starter-pistol',
  name: '9mm Service Sidearm',
  description: 'Reliable blackout-issue pistol with steady recoil and fast reloads.',
  damage: 24,
  fireRateMs: 240,
  spreadDegrees: 2.5,
  projectilesPerShot: 1,
  magSize: 14,
  reloadTimeMs: 1150,
  projectileColor: '#FDBA74',
  specialEffect: 'none',
  isStarter: true,
};

export const SCRAP_CATALOG = [
  'Car Battery',
  'Copper Coil',
  'Nail Gun Core',
  'Propane Valve',
  'Saw Blade',
  'Liquid Nitrogen Canister',
  'Flare Igniter',
] as const;

const VALID_EFFECTS: WeaponSpecialEffect[] = [
  'chain_lightning',
  'incendiary',
  'piercing',
  'knockback',
  'cryo_slow',
];

const VALID_HAZARDS: HazardType[] = [
  'none',
  'blackout_flicker',
  'heavy_fog',
  'blood_moon',
];

const EFFECT_DEFAULT_COLORS: Record<WeaponSpecialEffect, string> = {
  none: '#FDBA74',
  chain_lightning: '#22D3EE',
  incendiary: '#FB923C',
  piercing: '#10B981',
  knockback: '#FDBA74',
  cryo_slow: '#38BDF8',
};

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function clampWeaponStats(
  raw: Partial<WeaponSpec>,
  components: [string, string]
): WeaponSpec {
  const effect: WeaponSpecialEffect = VALID_EFFECTS.includes(
    raw.specialEffect as WeaponSpecialEffect
  )
    ? (raw.specialEffect as WeaponSpecialEffect)
    : 'knockback';

  let damage = Math.round(clamp(Number(raw.damage) || 28, 12, 90));
  let fireRateMs = Math.round(clamp(Number(raw.fireRateMs) || 220, 100, 720));
  const spreadDegrees = Number(clamp(Number(raw.spreadDegrees) || 4, 0.5, 20).toFixed(1));
  const projectilesPerShot = Math.round(clamp(Number(raw.projectilesPerShot) || 1, 1, 5));
  const magSize = Math.round(clamp(Number(raw.magSize) || 14, 4, 45));
  const reloadTimeMs = Math.round(clamp(Number(raw.reloadTimeMs) || 1350, 750, 2300));

  // Cap max theoretical DPS so AI-forged weapons stay thrilling without breaking wave pacing
  const MAX_THEORETICAL_DPS = 235;
  const currentDps = (damage * projectilesPerShot) / (fireRateMs / 1000);
  if (currentDps > MAX_THEORETICAL_DPS) {
    const scale = MAX_THEORETICAL_DPS / currentDps;
    damage = Math.max(12, Math.round(damage * scale));
    const adjustedDps = (damage * projectilesPerShot) / (fireRateMs / 1000);
    if (adjustedDps > MAX_THEORETICAL_DPS) {
      fireRateMs = Math.min(
        720,
        Math.round(((damage * projectilesPerShot) / MAX_THEORETICAL_DPS) * 1000)
      );
    }
  }

  const rawColor = typeof raw.projectileColor === 'string' ? raw.projectileColor.trim() : '';
  const projectileColor = /^#[0-9a-fA-F]{6}$/.test(rawColor)
    ? rawColor
    : EFFECT_DEFAULT_COLORS[effect];

  return {
    id: `forged-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name:
      typeof raw.name === 'string' && raw.name.trim().length > 1
        ? raw.name.trim().slice(0, 36)
        : 'Improvised Scrap Rig',
    description:
      typeof raw.description === 'string' && raw.description.trim().length > 3
        ? raw.description.trim().slice(0, 140)
        : `Jury-rigged from ${components[0]} and ${components[1]} for blackout defense.`,
    damage,
    fireRateMs,
    spreadDegrees,
    projectilesPerShot,
    magSize,
    reloadTimeMs,
    projectileColor,
    specialEffect: effect,
    componentsUsed: components,
  };
}

function buildFallbackDirectorPlan(telemetry: WaveTelemetry, nextWave: number): DirectorPlan {
  const highAccuracy = telemetry.accuracyPercent >= 62;
  const camping = telemetry.campingRatio >= 0.45;
  const bruised = telemetry.healthRemaining < 45 || telemetry.damageTaken > 40;

  let hazard: HazardType = 'none';
  if (nextWave >= 2) {
    if (camping) hazard = 'heavy_fog';
    else if (nextWave % 3 === 0) hazard = 'blood_moon';
    else if (nextWave % 2 === 0) hazard = 'blackout_flicker';
  }

  const walkerCount = 6 + nextWave * 3;
  const runnerCount = Math.max(1, Math.floor(nextWave * 1.5) + (highAccuracy || camping ? 2 : 0));
  const bruteCount = nextWave >= 2 ? Math.floor(nextWave / 2) : 0;
  const speedMultiplier = clamp(
    bruised ? 0.96 : 1.0 + nextWave * 0.04 + (camping ? 0.06 : 0),
    0.9,
    1.45
  );

  const titles = [
    'Blackout Rush',
    'Static Surge',
    'Amber Crossfire',
    'Broken Perimeter',
    'Grid Collapse',
    'Crimson Sector',
  ];

  const directorNote = camping
    ? 'Target held static ground; dispatching fast flankers under reduced visibility.'
    : highAccuracy
      ? 'High marksmanship logged; weaving runners are pushing forward to break sightlines.'
      : 'Horde pressure escalating across the grid with heavier vanguard units.';

  return {
    waveTitle: titles[(nextWave - 1) % titles.length],
    directorNote,
    walkerCount,
    runnerCount,
    bruteCount,
    speedMultiplier: Number(speedMultiplier.toFixed(2)),
    hazard,
    fromFallback: true,
  };
}

function buildFallbackWeapon(components: [string, string], modIdea?: string): WeaponSpec {
  const joined = `${components[0]} ${components[1]} ${modIdea || ''}`.toLowerCase();

  let specialEffect: WeaponSpecialEffect = 'knockback';
  let name = 'Scrap-Rigged Carbine';
  let description = `Welded ${components[0]} and ${components[1]} into a heavy close-quarters repeater.`;
  let damage = 32;
  let fireRateMs = 210;
  let spreadDegrees = 5;
  let projectilesPerShot = 1;
  let magSize = 18;
  let reloadTimeMs = 1350;

  if (joined.includes('nitrogen') || joined.includes('cryo') || joined.includes('freeze')) {
    specialEffect = 'cryo_slow';
    name = 'Frost-Line Carbine';
    description = 'Pressurized cryo rounds chill and bog down charging infected.';
    damage = 28;
    fireRateMs = 190;
    magSize = 20;
  } else if (joined.includes('battery') || joined.includes('coil') || joined.includes('arc')) {
    specialEffect = 'chain_lightning';
    name = 'Arc-Coil Repeater';
    description = 'Overvolted copper discharge arcs jagged lightning between nearby targets.';
    damage = 25;
    fireRateMs = 185;
    magSize = 22;
  } else if (joined.includes('propane') || joined.includes('flare') || joined.includes('burn')) {
    specialEffect = 'incendiary';
    name = 'Cinder Scattergun';
    description = 'Ignited pellets spray burning shrapnel across tight chokepoints.';
    damage = 18;
    fireRateMs = 460;
    spreadDegrees = 13;
    projectilesPerShot = 4;
    magSize = 8;
    reloadTimeMs = 1650;
  } else if (joined.includes('saw') || joined.includes('nail') || joined.includes('pierce')) {
    specialEffect = 'piercing';
    name = 'Rivet Raildriver';
    description = 'High-velocity steel spikes punch cleanly through multiple infected.';
    damage = 46;
    fireRateMs = 340;
    spreadDegrees = 1.5;
    magSize = 10;
    reloadTimeMs = 1500;
  }

  return clampWeaponStats(
    {
      name,
      description,
      damage,
      fireRateMs,
      spreadDegrees,
      projectilesPerShot,
      magSize,
      reloadTimeMs,
      projectileColor: EFFECT_DEFAULT_COLORS[specialEffect],
      specialEffect,
    },
    components
  );
}

const FALLBACK_RADIO: Record<RadioEventType, string[]> = {
  game_start: [
    'Grid power is dead across Sector 4; sweep your beam and watch the alleyways.',
    'Blackout confirmed, survivor. Conserve your flares and keep moving.',
  ],
  wave_start: [
    'Multiple heat signatures converging on your block—stay off the corners.',
    'Movement on all avenues; keep your flashlight sweeping wide.',
  ],
  low_hp: [
    'Your vitals are dropping fast—pop a flare and fall back toward cover!',
    'Critical trauma on telemetry; break contact and find a medkit now!',
  ],
  weapon_forged: [
    'Workshop spark looks solid from up here—test that rig on the next push.',
    'Nice field engineering; put that custom hardware to work.',
  ],
  kill_streak: [
    'Clean streak down there—keep the lane clear and watch your flanks.',
    'You are shredding that pack; stay sharp for fast runners behind them.',
  ],
  brute_spawn: [
    'Heavy seismic footsteps inbound—do not let a Brute corner you!',
    'Massive silhouette breaching the perimeter; aim and keep distance.',
  ],
};

function pickFallbackRadio(event: RadioEventType): string {
  const pool = FALLBACK_RADIO[event] || FALLBACK_RADIO.wave_start;
  return pool[Math.floor(Math.random() * pool.length)];
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

export async function fetchDirectorPlan(
  telemetry: WaveTelemetry,
  nextWave: number
): Promise<DirectorPlan> {
  try {
    const raw = await postJson<Partial<DirectorPlan>>('/api/director', {
      telemetry,
      nextWave,
    });

    const hazard: HazardType = VALID_HAZARDS.includes(raw.hazard as HazardType)
      ? (raw.hazard as HazardType)
      : 'none';

    return {
      waveTitle:
        typeof raw.waveTitle === 'string' && raw.waveTitle.trim()
          ? raw.waveTitle.trim().slice(0, 32)
          : `Wave ${nextWave} Assault`,
      directorNote:
        typeof raw.directorNote === 'string' && raw.directorNote.trim()
          ? raw.directorNote.trim().slice(0, 180)
          : 'Horde adapting to your movement and firing cadence.',
      walkerCount: Math.round(clamp(Number(raw.walkerCount) || 6 + nextWave * 3, 4, 48)),
      runnerCount: Math.round(clamp(Number(raw.runnerCount) || nextWave * 2, 0, 26)),
      bruteCount: Math.round(clamp(Number(raw.bruteCount) || Math.floor(nextWave / 2), 0, 8)),
      speedMultiplier: Number(clamp(Number(raw.speedMultiplier) || 1.0, 0.9, 1.45).toFixed(2)),
      hazard,
      fromFallback: false,
    };
  } catch {
    return buildFallbackDirectorPlan(telemetry, nextWave);
  }
}

export async function forgeWeapon(
  components: [string, string],
  modIdea: string,
  wave: number
): Promise<{ weapon: WeaponSpec; fromFallback: boolean }> {
  try {
    const raw = await postJson<Partial<WeaponSpec>>('/api/forge', {
      components,
      modIdea,
      wave,
    });
    return {
      weapon: clampWeaponStats(raw, components),
      fromFallback: false,
    };
  } catch {
    return {
      weapon: buildFallbackWeapon(components, modIdea),
      fromFallback: true,
    };
  }
}

export async function fetchRadioCallout(params: {
  event: RadioEventType;
  wave: number;
  healthPercent: number;
  weaponName?: string;
  killStreak?: number;
  hazard?: HazardType;
}): Promise<string> {
  try {
    const res = await postJson<{ callout?: string }>('/api/radio', params);
    if (res.callout && res.callout.trim().length > 0) {
      return res.callout.trim();
    }
    return pickFallbackRadio(params.event);
  } catch {
    return pickFallbackRadio(params.event);
  }
}
