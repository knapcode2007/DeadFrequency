import {
  DirectorPlan,
  HazardType,
  RadioEventType,
  WaveTelemetry,
} from '../types';

const VALID_HAZARDS: HazardType[] = [
  'none',
  'blackout_flicker',
  'heavy_fog',
  'blood_moon',
];

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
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
