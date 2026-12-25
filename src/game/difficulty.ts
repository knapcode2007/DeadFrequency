import { DifficultyId } from '../types';

export interface DifficultyConfig {
  id: DifficultyId;
  label: string;
  summary: string;
  enemyHpMult: number;
  enemyDamageMult: number;
  enemySpeedMult: number;
  dropRateMult: number;
  flashlightRangeMult: number;
  fogDensityMult: number;
  scoreMult: number;
}

export const DIFFICULTIES: Record<DifficultyId, DifficultyConfig> = {
  recruit: {
    id: 'recruit',
    label: 'RECRUIT',
    summary: '0.75× Enemy HP · 0.70× Damage · 1.35× Drops · 1.20× Flashlight · 0.8× Score',
    enemyHpMult: 0.75,
    enemyDamageMult: 0.7,
    enemySpeedMult: 0.9,
    dropRateMult: 1.35,
    flashlightRangeMult: 1.2,
    fogDensityMult: 0.88,
    scoreMult: 0.8,
  },
  tactical: {
    id: 'tactical',
    label: 'TACTICAL',
    summary: '1.0× Standard Enemy Vitals, Speed, Drops, Fog, and Score Multipliers',
    enemyHpMult: 1.0,
    enemyDamageMult: 1.0,
    enemySpeedMult: 1.0,
    dropRateMult: 1.0,
    flashlightRangeMult: 1.0,
    fogDensityMult: 1.0,
    scoreMult: 1.0,
  },
  nightmare: {
    id: 'nightmare',
    label: 'NIGHTMARE',
    summary: '1.40× Enemy HP · 1.50× Damage · 1.15× Speed · 1.25× Fog · 1.5× Score',
    enemyHpMult: 1.4,
    enemyDamageMult: 1.5,
    enemySpeedMult: 1.15,
    dropRateMult: 0.75,
    flashlightRangeMult: 1.0,
    fogDensityMult: 1.25,
    scoreMult: 1.5,
  },
};

export const DIFFICULTY_RANK: Record<DifficultyId, number> = {
  recruit: 1,
  tactical: 2,
  nightmare: 3,
};

export function pickHigherDifficulty(
  a: DifficultyId | undefined,
  b: DifficultyId
): DifficultyId {
  if (!a) return b;
  return DIFFICULTY_RANK[a] >= DIFFICULTY_RANK[b] ? a : b;
}
