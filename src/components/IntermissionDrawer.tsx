import React, { useMemo, useState } from 'react';
import {
  Wrench,
  ShieldAlert,
  ArrowRight,
  Loader2,
  LogOut,
  Coins,
  Lock,
  ShoppingBag,
  CheckCircle2,
} from 'lucide-react';
import { HudSnapshot, WeaponSpec } from '../types';
import { forgeWeapon } from '../services/geminiService';
import { CORE_WEAPONS, WEAPON_UNLOCK_PRICES } from '../game/weapons';

interface IntermissionDrawerProps {
  hud: HudSnapshot;
  onEquipForged: (weapon: WeaponSpec) => void;
  onPurchaseWeapon: (weaponId: string) => void;
  onDeployNextLevel: () => void;
  onSaveAndQuit: () => void;
}

const HAZARD_DESCRIPTIONS: Record<string, string> = {
  none: 'Standard Blackout',
  blackout_flicker: 'Blackout Flicker (Flashlight surges)',
  heavy_fog: 'Heavy Fog (Reduced beam reach)',
  blood_moon: 'Blood Moon (Crimson haze)',
};

const EFFECT_LABEL: Record<string, string> = {
  chain_lightning: 'Chain Lightning',
  incendiary: 'Incendiary Burn',
  piercing: 'Armor Piercing',
  knockback: 'Heavy Knockback',
  cryo_slow: 'Cryo Slow',
};

export const IntermissionDrawer: React.FC<IntermissionDrawerProps> = ({
  hud,
  onEquipForged,
  onPurchaseWeapon,
  onDeployNextLevel,
  onSaveAndQuit,
}) => {
  const [selected, setSelected] = useState<string[]>([]);
  const [modIdea, setModIdea] = useState('');
  const [forging, setForging] = useState(false);
  const [justForged, setJustForged] = useState<WeaponSpec | null>(null);
  const [forgeNote, setForgeNote] = useState<string | null>(null);

  const scrapList = useMemo(() => {
    return Object.entries(hud.scrapInventory).filter(([, count]) => count > 0);
  }, [hud.scrapInventory]);

  const handleToggleComponent = (name: string, availableCount: number) => {
    const selectedCountForName = selected.filter((s) => s === name).length;
    if (selected.length < 2 && selectedCountForName < availableCount) {
      setSelected([...selected, name]);
    } else if (selectedCountForName > 0) {
      const idx = selected.lastIndexOf(name);
      const next = [...selected];
      next.splice(idx, 1);
      setSelected(next);
    } else if (selected.length === 2) {
      setSelected([selected[1], name]);
    }
  };

  const handleForge = async () => {
    if (selected.length !== 2 || forging) return;
    setForging(true);
    setForgeNote(null);
    const pair: [string, string] = [selected[0], selected[1]];
    const { weapon, fromFallback } = await forgeWeapon(pair, modIdea.trim(), hud.levelNumber);
    setForging(false);
    setJustForged(weapon);
    setSelected([]);
    setModIdea('');
    onEquipForged(weapon);
    if (fromFallback) {
      setForgeNote('Forged via local workshop schematics.');
    }
  };

  const plan = hud.directorPlan;
  const telemetry = hud.lastWaveTelemetry;
  const nextLvlLabel = String(hud.levelNumber + 1).padStart(2, '0');

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#17110D]/88 p-4 md:p-6">
      <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto custom-scrollbar bg-[#17110D] border border-[#3D2E25] rounded-lg p-6 md:p-8 shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#2E221B] pb-5">
          <div>
            <p className="text-xs font-mono text-[#10B981]">
              LEVEL {String(hud.levelNumber).padStart(2, '0')} CLEARED · {hud.levelCodename}
            </p>
            <h2 className="font-display text-3xl md:text-4xl font-bold text-[#F5EDE6] mt-1">
              Field Debrief &amp; Weapon Forge
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-4 font-mono text-xs tabular-nums text-[#A8988B]">
            <div className="flex items-center gap-2 px-3 py-1.5 bg-[#221914] border border-[#FB923C]/50 rounded-sm">
              <Coins className="w-3.5 h-3.5 text-[#FBBF24]" />
              <strong className="text-[#FBBF24]">{hud.coins.toLocaleString()} CR</strong>
              {hud.lastLevelCoinsBonus > 0 && (
                <span className="text-[11px] text-[#10B981]">
                  (+{hud.lastLevelCoinsBonus} Bonus)
                </span>
              )}
            </div>

            {telemetry && (
              <>
                <div>
                  Accuracy <strong className="text-[#F5EDE6]">{telemetry.accuracyPercent}%</strong>
                </div>
                <div>
                  Damage <strong className="text-[#F5EDE6]">{telemetry.damageTaken}</strong>
                </div>
                <div>
                  Vitals <strong className="text-[#FDBA74]">{telemetry.healthRemaining} HP</strong>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Two-column body */}
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* AI Horde Director Panel */}
          <div className="lg:col-span-5 bg-[#221914] border border-[#3D2E25] rounded-md p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs font-mono text-[#FDBA74] mb-3">
                <ShieldAlert className="w-4 h-4 text-[#FB923C]" />
                <span>Adaptive Horde Director</span>
              </div>

              {hud.directorLoading || !plan ? (
                <div className="py-8 flex items-center gap-3 text-sm text-[#A8988B]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#FB923C]" />
                  <span>Analyzing combat telemetry for Level {nextLvlLabel}...</span>
                </div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <div className="text-xs font-mono text-[#A8988B]">
                      Next Deployment · Level {nextLvlLabel}
                    </div>
                    <div className="font-display text-2xl font-bold text-[#F5EDE6]">
                      {plan.waveTitle}
                    </div>
                  </div>

                  <p className="text-sm text-[#D6C7B8] leading-relaxed">{plan.directorNote}</p>

                  <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[#2E221B] font-mono tabular-nums">
                    <div>
                      <div className="text-[11px] text-[#A8988B]">Walkers</div>
                      <div className="text-lg font-bold text-[#F5EDE6]">{plan.walkerCount}</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#A8988B]">Runners</div>
                      <div className="text-lg font-bold text-[#FB923C]">{plan.runnerCount}</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#A8988B]">Brutes</div>
                      <div className="text-lg font-bold text-[#10B981]">{plan.bruteCount}</div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#2E221B] text-xs font-mono space-y-1 text-[#A8988B]">
                    <div>
                      Condition:{' '}
                      <span className="text-[#FDBA74]">
                        {HAZARD_DESCRIPTIONS[plan.hazard] || 'Standard Blackout'}
                      </span>
                    </div>
                    <div>
                      Horde Pace:{' '}
                      <span className="text-[#F5EDE6] tabular-nums">
                        {plan.speedMultiplier.toFixed(2)}×
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Improvised Weapon Forge -> Slot [5] */}
          <div className="lg:col-span-7 bg-[#221914] border border-[#3D2E25] rounded-md p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2 text-xs font-mono text-[#22D3EE]">
                  <Wrench className="w-4 h-4" />
                  <span>Improvised Weapon Forge (Slot [5])</span>
                </div>
                <span className="text-xs font-mono text-[#A8988B] tabular-nums">
                  Selected: {selected.length}/2
                </span>
              </div>

              {scrapList.length === 0 ? (
                <p className="text-sm text-[#A8988B] py-4">
                  No scrap components remaining in inventory. Scavenge drops during the next
                  sector to forge a custom weapon.
                </p>
              ) : (
                <>
                  <p className="text-xs text-[#A8988B] mb-3">
                    Select any 2 scavenged components to craft a custom experimental weapon into
                    Slot [5].
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {scrapList.map(([name, count]) => {
                      const selCount = selected.filter((s) => s === name).length;
                      const isSel = selCount > 0;
                      return (
                        <button
                          key={name}
                          type="button"
                          onClick={() => handleToggleComponent(name, count)}
                          className={`px-3 py-1.5 text-xs font-mono rounded-sm border transition-colors cursor-pointer tabular-nums ${
                            isSel
                              ? 'bg-[#22D3EE]/15 border-[#22D3EE] text-[#F5EDE6]'
                              : 'bg-[#17110D] border-[#3D2E25] text-[#D6C7B8] hover:border-[#574236]'
                          }`}
                        >
                          {name} ({count}){selCount > 0 ? ` · ×${selCount}` : ''}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-4 flex flex-col sm:flex-row gap-2.5">
                    <input
                      type="text"
                      maxLength={48}
                      value={modIdea}
                      onChange={(e) => setModIdea(e.target.value)}
                      placeholder="Optional mod idea (e.g., overclocked burst)"
                      className="flex-1 bg-[#17110D] border border-[#3D2E25] focus:border-[#FB923C] rounded-sm px-3 py-2 text-sm text-[#F5EDE6] placeholder:text-[#786557] outline-none"
                    />
                    <button
                      type="button"
                      disabled={selected.length !== 2 || forging}
                      onClick={handleForge}
                      className={`px-4 py-2 text-sm font-semibold rounded-sm transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-2 ${
                        selected.length === 2 && !forging
                          ? 'bg-[#22D3EE] hover:bg-[#67E8F9] text-[#17110D] cursor-pointer'
                          : 'bg-[#2E221B] text-[#786557] cursor-not-allowed'
                      }`}
                    >
                      {forging ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Forging...
                        </>
                      ) : (
                        'Forge Weapon'
                      )}
                    </button>
                  </div>
                </>
              )}

              {(justForged || hud.weapons[4]) && (
                <div className="mt-5 pt-4 border-t border-[#2E221B]">
                  {(() => {
                    const wep = justForged || hud.weapons[4]!;
                    return (
                      <div className="bg-[#17110D] border border-[#3D2E25] rounded-sm p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-xl font-bold text-[#F5EDE6]">
                            {wep.name}
                          </span>
                          <span
                            className="text-xs font-mono font-semibold"
                            style={{ color: wep.projectileColor }}
                          >
                            {EFFECT_LABEL[wep.specialEffect] || wep.specialEffect}
                          </span>
                        </div>
                        <p className="text-xs text-[#A8988B] mt-1">{wep.description}</p>
                        <div className="mt-3 grid grid-cols-4 gap-2 text-xs font-mono tabular-nums text-[#D6C7B8]">
                          <div>
                            <span className="text-[#A8988B] block text-[10px]">Damage</span>
                            {wep.damage}
                            {wep.projectilesPerShot > 1 ? `×${wep.projectilesPerShot}` : ''}
                          </div>
                          <div>
                            <span className="text-[#A8988B] block text-[10px]">Cadence</span>
                            {Math.round(60000 / wep.fireRateMs)} RPM
                          </div>
                          <div>
                            <span className="text-[#A8988B] block text-[10px]">Magazine</span>
                            {wep.magSize}
                          </div>
                          <div>
                            <span className="text-[#A8988B] block text-[10px]">Reload</span>
                            {(wep.reloadTimeMs / 1000).toFixed(1)}s
                          </div>
                        </div>
                        {forgeNote && (
                          <p className="mt-2 text-[11px] font-mono text-[#A8988B]">{forgeNote}</p>
                        )}
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Intermission Armory Quick-Buy Strip */}
        <div className="mt-5 bg-[#221914] border border-[#3D2E25] rounded-md p-4">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2 text-xs font-mono text-[#FDBA74]">
              <ShoppingBag className="w-4 h-4 text-[#FB923C]" />
              <span>FIELD ARMORY SUPPLY (SLOTS 2–4)</span>
            </div>
            <span className="text-xs font-mono text-[#FBBF24] tabular-nums">
              Balance: {hud.coins.toLocaleString()} CR
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {CORE_WEAPONS.slice(1).map((w, i) => {
              const slotNum = i + 2;
              const unlocked = hud.career.unlockedWeapons.includes(w.id);
              const price = WEAPON_UNLOCK_PRICES[w.id] ?? 0;
              const needed = Math.max(0, price - hud.coins);

              return (
                <div
                  key={w.id}
                  className={`p-3 rounded-sm border flex flex-col justify-between gap-2.5 ${
                    unlocked
                      ? 'bg-[#17110D] border-[#10B981]/45'
                      : 'bg-[#17110D] border-[#3D2E25]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between text-[10px] font-mono">
                      <span className="text-[#FB923C]">SLOT [{slotNum}]</span>
                      {unlocked ? (
                        <span className="flex items-center gap-1 text-[#10B981]">
                          <CheckCircle2 className="w-3 h-3" />
                          OWNED
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 text-[#FBBF24]">
                          <Lock className="w-3 h-3" />
                          {price} CR
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-semibold text-[#F5EDE6] mt-0.5">{w.name}</div>
                  </div>

                  {!unlocked && (
                    <button
                      type="button"
                      disabled={needed > 0}
                      onClick={() => onPurchaseWeapon(w.id)}
                      className={`w-full py-1.5 px-2.5 rounded-sm text-[11px] font-mono font-bold transition-colors whitespace-nowrap ${
                        needed === 0
                          ? 'bg-[#FBBF24] hover:bg-[#FDE047] text-[#17110D] cursor-pointer'
                          : 'bg-[#221914] border border-[#3D2E25] text-[#8E7A6B] cursor-not-allowed'
                      }`}
                    >
                      {needed === 0
                        ? `BUY FOR ${price} COINS`
                        : `NEED ${needed} MORE CR`}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer CTA */}
        <div className="mt-6 pt-5 border-t border-[#2E221B] flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={onSaveAndQuit}
            className="px-4 py-2.5 bg-[#221914] hover:bg-[#2E221B] border border-[#3D2E25] text-[#D6C7B8] text-xs font-mono rounded-md transition-colors cursor-pointer flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            SAVE &amp; QUIT TO DASHBOARD
          </button>

          <button
            type="button"
            onClick={onDeployNextLevel}
            className="px-6 py-3 bg-[#FB923C] hover:bg-[#FDBA74] text-[#17110D] font-display text-xl font-bold tracking-wide rounded-md transition-colors cursor-pointer flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            NEXT LEVEL (LVL {nextLvlLabel})
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
};
