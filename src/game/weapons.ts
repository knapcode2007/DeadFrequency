import { WeaponSpec } from '../types';

export const CORE_WEAPONS: [WeaponSpec, WeaponSpec, WeaponSpec, WeaponSpec] = [
  {
    id: 'm9-pistol',
    name: 'M9 Tactical Pistol',
    description: 'Semi-auto blackout sidearm with crisp handling, infinite reserve mags, and rapid mobility.',
    damage: 28,
    fireRateMs: 240,
    spreadDegrees: 1.8,
    projectilesPerShot: 1,
    magSize: 15,
    reloadTimeMs: 1000,
    projectileColor: '#FDBA74',
    specialEffect: 'none',
    modelKind: 'pistol',
    moveSpeedMultiplier: 1.08,
    pierceCount: 1,
    isStarter: true,
  },
  {
    id: 'm870-shotgun',
    name: 'M870 Breach Shotgun',
    description: 'Pump-action 12-gauge firing 7 buckshot pellets with heavy stopping knockback.',
    damage: 14,
    fireRateMs: 820,
    spreadDegrees: 13.5,
    projectilesPerShot: 7,
    magSize: 6,
    reloadTimeMs: 2000,
    projectileColor: '#FB923C',
    specialEffect: 'knockback',
    modelKind: 'shotgun',
    moveSpeedMultiplier: 0.95,
    pierceCount: 1,
  },
  {
    id: 'vector-9-smg',
    name: 'Vector-9 SMG',
    description: 'Full-auto submachine gun with high cyclic rate for shredding flanking Runner packs.',
    damage: 16,
    fireRateMs: 95,
    spreadDegrees: 5.8,
    projectilesPerShot: 1,
    magSize: 32,
    reloadTimeMs: 1400,
    projectileColor: '#FDE047',
    specialEffect: 'none',
    modelKind: 'smg',
    moveSpeedMultiplier: 1.02,
    pierceCount: 1,
  },
  {
    id: 'mk14-rifle',
    name: 'MK-14 Marksman Rifle',
    description: 'High-caliber precision carbine whose rounds punch cleanly through 2 lined-up targets.',
    damage: 68,
    fireRateMs: 480,
    spreadDegrees: 0.5,
    projectilesPerShot: 1,
    magSize: 10,
    reloadTimeMs: 1800,
    projectileColor: '#34D399',
    specialEffect: 'piercing',
    modelKind: 'rifle',
    moveSpeedMultiplier: 0.93,
    pierceCount: 2,
  },
];

export const WEAPON_UNLOCK_PRICES: Record<string, number> = {
  'm9-pistol': 0,
  'm870-shotgun': 300,
  'vector-9-smg': 550,
  'mk14-rifle': 900,
};

export const INITIAL_RESERVE_AMMO: [number, number, number, number, number] = [
  999, // Pistol infinite
  36,  // Shotgun shells
  160, // SMG 9mm
  40,  // Rifle 7.62mm
  0,   // Forged slot
];

export const MAX_RESERVE_AMMO: [number, number, number, number, number] = [
  999,
  72,
  320,
  80,
  220,
];

export const AMMO_DROP_AMOUNTS: [number, number, number, number, number] = [
  0,
  12,
  48,
  16,
  28,
];

export function getWeaponTraitLabel(w: WeaponSpec): string {
  switch (w.specialEffect) {
    case 'knockback':
      return w.projectilesPerShot > 1 ? '7-Pellet Knockback' : 'Heavy Knockback';
    case 'piercing':
      return `Pierces ${w.pierceCount ?? 2} Targets`;
    case 'chain_lightning':
      return 'Chain Arc';
    case 'incendiary':
      return 'Incendiary Burn';
    case 'cryo_slow':
      return 'Cryo Slow';
    default:
      return w.fireRateMs <= 120 ? 'Full-Auto Rapid' : 'High Mobility';
  }
}
