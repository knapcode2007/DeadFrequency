import { HazardType, MapId } from '../types';

export interface LevelConfig {
  level: number;
  codename: string;
  defaultMap: MapId;
  briefing: string;
  walkers: number;
  runners: number;
  brutes: number;
  speedMultiplier: number;
  hazard: HazardType;
  hasBoss?: boolean;
}

export const CAMPAIGN_LEVELS: LevelConfig[] = [
  {
    level: 1,
    codename: 'First Blackout',
    defaultMap: 'downtown',
    briefing: 'Sweep the wet intersection and clear the initial Walker drift.',
    walkers: 12,
    runners: 0,
    brutes: 0,
    speedMultiplier: 0.96,
    hazard: 'none',
  },
  {
    level: 2,
    codename: 'Static on the Wire',
    defaultMap: 'downtown',
    briefing: 'Fast sprinting Runners have entered Sector 4—keep sightlines open.',
    walkers: 12,
    runners: 6,
    brutes: 0,
    speedMultiplier: 1.0,
    hazard: 'none',
  },
  {
    level: 3,
    codename: 'Grid Collapse',
    defaultMap: 'downtown',
    briefing: 'Substation surges cause Blackout Flicker across your beam.',
    walkers: 14,
    runners: 8,
    brutes: 0,
    speedMultiplier: 1.04,
    hazard: 'blackout_flicker',
  },
  {
    level: 4,
    codename: 'Lockdown Yard',
    defaultMap: 'depot',
    briefing: 'Shipping corridors hide heavy footsteps. First Brute sighted.',
    walkers: 15,
    runners: 8,
    brutes: 1,
    speedMultiplier: 1.05,
    hazard: 'none',
  },
  {
    level: 5,
    codename: 'Supply Run',
    defaultMap: 'depot',
    briefing: 'Flanking Runner packs converging around cargo stacks. High coin bounties cached.',
    walkers: 14,
    runners: 14,
    brutes: 1,
    speedMultiplier: 1.08,
    hazard: 'blackout_flicker',
  },
  {
    level: 6,
    codename: 'Containment Breach',
    defaultMap: 'depot',
    briefing: 'Thick chemical fog cuts beam visibility while dual Brutes breach.',
    walkers: 18,
    runners: 10,
    brutes: 2,
    speedMultiplier: 1.1,
    hazard: 'heavy_fog',
  },
  {
    level: 7,
    codename: 'Ashen Grounds',
    defaultMap: 'courtyard',
    briefing: 'Open stone courtyard exposed on all flanks—use columns and fountain cover.',
    walkers: 22,
    runners: 14,
    brutes: 2,
    speedMultiplier: 1.12,
    hazard: 'none',
  },
  {
    level: 8,
    codename: 'Blood Moon Rising',
    defaultMap: 'courtyard',
    briefing: 'Crimson haze accelerates aggressive Runner waves across the plaza.',
    walkers: 22,
    runners: 18,
    brutes: 2,
    speedMultiplier: 1.18,
    hazard: 'blood_moon',
  },
  {
    level: 9,
    codename: 'Last Stand',
    defaultMap: 'courtyard',
    briefing: 'Sustained mixed assault before extraction beacon alignment.',
    walkers: 26,
    runners: 18,
    brutes: 3,
    speedMultiplier: 1.22,
    hazard: 'heavy_fog',
  },
  {
    level: 10,
    codename: 'Dead Frequency',
    defaultMap: 'courtyard',
    briefing: 'Eliminate the Apex Alpha Brute and its escort pack to clear extraction.',
    walkers: 16,
    runners: 14,
    brutes: 1,
    speedMultiplier: 1.2,
    hazard: 'blood_moon',
    hasBoss: true,
  },
];

export function getLevelConfig(levelNum: number): LevelConfig {
  const idx = Math.max(0, Math.min(CAMPAIGN_LEVELS.length - 1, levelNum - 1));
  return CAMPAIGN_LEVELS[idx];
}
