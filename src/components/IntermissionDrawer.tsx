import React from 'react';
import {
  ShieldAlert,
  ArrowRight,
  Loader2,
  LogOut,
  Coins,
  Lock,
  ShoppingBag,
  CheckCircle2,
} from 'lucide-react';
import { HudSnapshot } from '../types';
import { CORE_WEAPONS, getWeaponTraitLabel, WEAPON_UNLOCK_PRICES } from '../game/weapons';

interface IntermissionDrawerProps {
  hud: HudSnapshot;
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

export const IntermissionDrawer: React.FC<IntermissionDrawerProps> = ({
  hud,
  onPurchaseWeapon,
  onDeployNextLevel,
  onSaveAndQuit,
}) => {
  const plan = hud.directorPlan;
  const telemetry = hud.lastWaveTelemetry;
  const nextLvlLabel = String(hud.levelNumber + 1).padStart(2, '0');
  const totalEarnedThisLevel = hud.levelKillCoins + hud.lastLevelCoinsBonus;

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
              Field Debrief &amp; Armory Supply
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-4 font-mono text-xs tabular-nums text-[#A8988B]">
            <div className="flex items-center gap-2 px-3 py-1.5 bg-[#221914] border border-[#FB923C]/50 rounded-sm">
              <Coins className="w-3.5 h-3.5 text-[#FBBF24]" />
              <strong className="text-[#FBBF24]">{hud.coins.toLocaleString()} CR</strong>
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

        {/* Coins Earned Breakdown Banner */}
        <div className="mt-5 bg-[#221914] border border-[#FB923C]/35 rounded-md px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 font-mono tabular-nums">
          <div className="flex items-center gap-2.5 text-xs text-[#FDBA74]">
            <Coins className="w-4 h-4 text-[#FBBF24]" />
            <span className="font-semibold">COINS EARNED THIS SECTOR</span>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-xs">
            <span className="text-[#A8988B]">
              Kill Bounties &amp; Drops{' '}
              <strong className="text-[#F5EDE6]">+{hud.levelKillCoins.toLocaleString()} CR</strong>
            </span>
            <span className="text-[#A8988B]">
              Level Clear Bonus{' '}
              <strong className="text-[#10B981]">
                +{hud.lastLevelCoinsBonus.toLocaleString()} CR
              </strong>
            </span>
            <span className="text-[#FDBA74]">
              Total Earned{' '}
              <strong className="text-[#FBBF24]">
                +{totalEarnedThisLevel.toLocaleString()} CR
              </strong>
            </span>
          </div>
        </div>

        {/* Two-column body: Horde Director + 4-Weapon Armory Shop */}
        <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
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

          {/* 4-Weapon Armory Shop */}
          <div className="lg:col-span-7 bg-[#221914] border border-[#3D2E25] rounded-md p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2 text-xs font-mono text-[#FDBA74]">
                  <ShoppingBag className="w-4 h-4 text-[#FB923C]" />
                  <span>4-WEAPON ARMORY SHOP</span>
                </div>
                <span className="text-xs font-mono text-[#FBBF24] tabular-nums">
                  Balance: {hud.coins.toLocaleString()} CR
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {CORE_WEAPONS.map((w, idx) => {
                  const slotNum = idx + 1;
                  const unlocked = idx === 0 || hud.career.unlockedWeapons.includes(w.id);
                  const price = WEAPON_UNLOCK_PRICES[w.id] ?? 0;
                  const needed = Math.max(0, price - hud.coins);

                  return (
                    <div
                      key={w.id}
                      className={`p-3.5 rounded-sm border flex flex-col justify-between gap-3 ${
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
                        <div className="text-[11px] font-mono text-[#A8988B] mt-1">
                          {getWeaponTraitLabel(w)} · {w.damage}
                          {w.projectilesPerShot > 1 ? `×${w.projectilesPerShot}` : ''} DMG · Mag{' '}
                          {w.magSize}
                        </div>
                      </div>

                      {!unlocked ? (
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
                          {needed === 0 ? `BUY FOR ${price} COINS` : `NEED ${needed} MORE CR`}
                        </button>
                      ) : (
                        <div className="text-[11px] font-mono text-[#A8988B]">
                          {idx === 0 ? 'Standard issue · Infinite reserve' : 'Ready in field loadout'}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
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
