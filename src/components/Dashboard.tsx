import React, { useState } from 'react';
import {
  Volume2,
  VolumeX,
  Lock,
  CheckCircle2,
  Unlock,
  Crosshair,
  MapPin,
  Shield,
  ArrowRight,
  Coins,
  LogOut,
  LogIn,
  Trophy,
  ShoppingBag,
  Music,
} from 'lucide-react';
import { User } from '@supabase/supabase-js';
import {
  CareerStats,
  DifficultyId,
  GraphicsQuality,
  MapId,
  ViewMode,
  WeaponSpec,
} from '../types';
import { CAMPAIGN_LEVELS } from '../game/levels';
import { MAP_DEFINITIONS } from '../game/maps';
import { DIFFICULTIES } from '../game/difficulty';
import {
  CORE_WEAPONS,
  getWeaponTraitLabel,
  WEAPON_UNLOCK_PRICES,
} from '../game/weapons';
import { LeaderboardPanel } from './LeaderboardPanel';

interface DashboardProps {
  career: CareerStats;
  selectedLevel: number;
  selectedMap: MapId;
  selectedDifficulty: DifficultyId;
  selectedWeaponIndex: 0 | 1 | 2 | 3;
  viewMode: ViewMode;
  graphicsQuality: GraphicsQuality;
  muted: boolean;
  musicEnabled: boolean;
  currentUser: User | null;
  profileUsername: string | null;
  cloudSyncStatus: 'idle' | 'saving' | 'synced' | 'error';
  onSelectLevel: (level: number) => void;
  onSelectMap: (mapId: MapId) => void;
  onSelectDifficulty: (diff: DifficultyId) => void;
  onSelectWeapon: (idx: 0 | 1 | 2 | 3) => void;
  onPurchaseWeapon: (weaponId: string) => void;
  onSelectViewMode: (mode: ViewMode) => void;
  onSelectQuality: (q: GraphicsQuality) => void;
  onToggleMute: () => void;
  onToggleMusic: () => void;
  onToggleUnlockAll: () => void;
  onOpenSignIn: () => void;
  onSignOut: () => void;
  onDeploy: () => void;
}

const MAP_ORDER: MapId[] = ['downtown', 'depot', 'courtyard'];
const DIFF_ORDER: DifficultyId[] = ['recruit', 'tactical', 'nightmare'];

function statPercent(value: number, max: number): number {
  return Math.max(8, Math.min(100, Math.round((value / max) * 100)));
}

function effectiveDps(w: WeaponSpec): number {
  return (w.damage * w.projectilesPerShot * 1000) / w.fireRateMs;
}

export const Dashboard: React.FC<DashboardProps> = ({
  career,
  selectedLevel,
  selectedMap,
  selectedDifficulty,
  selectedWeaponIndex,
  viewMode,
  graphicsQuality,
  muted,
  musicEnabled,
  currentUser,
  profileUsername,
  cloudSyncStatus,
  onSelectLevel,
  onSelectMap,
  onSelectDifficulty,
  onSelectWeapon,
  onPurchaseWeapon,
  onSelectViewMode,
  onSelectQuality,
  onToggleMute,
  onToggleMusic,
  onToggleUnlockAll,
  onOpenSignIn,
  onSignOut,
  onDeploy,
}) => {
  const [centerTab, setCenterTab] = useState<'campaign' | 'leaderboard'>('campaign');

  const levelsClearedCount = Object.keys(career.clearedLevels).length;
  const inspectedWeapon = CORE_WEAPONS[selectedWeaponIndex];
  const inspectedUnlocked =
    selectedWeaponIndex === 0 || career.unlockedWeapons.includes(inspectedWeapon.id);
  const inspectedPrice = WEAPON_UNLOCK_PRICES[inspectedWeapon.id] ?? 0;
  const coinsNeeded = Math.max(0, inspectedPrice - career.coins);
  const activeDiff = DIFFICULTIES[selectedDifficulty];
  const activeLevelCfg = CAMPAIGN_LEVELS[selectedLevel - 1] || CAMPAIGN_LEVELS[0];
  const displayCallsign =
    profileUsername || currentUser?.email?.split('@')[0] || 'Survivor';

  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between p-4 md:p-6 overflow-y-auto custom-scrollbar bg-gradient-to-b from-[#17110D]/72 via-[#17110D]/52 to-[#17110D]/82">
      {/* Top Command Header */}
      <header className="mx-auto w-full max-w-7xl bg-[#17110D]/92 border border-[#3D2E25] rounded-lg px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 shadow-2xl">
        <div className="flex items-baseline gap-4">
          <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-[#F5EDE6] leading-none">
            DEAD FREQUENCY
          </h1>
          <span className="hidden sm:inline font-mono text-xs text-[#FB923C] tracking-wider uppercase">
            10-Sector Campaign
          </span>
        </div>

        {/* Career Stats + Coin Balance Strip */}
        <div className="flex flex-wrap items-center gap-4 md:gap-5 font-mono text-xs tabular-nums text-[#A8988B]">
          <div className="flex items-center gap-1.5 text-[#FBBF24]">
            <Coins className="w-3.5 h-3.5 text-[#FBBF24]" />
            <strong>{career.coins.toLocaleString()}</strong>
            <span className="text-[10px] text-[#FDBA74]">CR</span>
          </div>
          <div>
            Cleared <strong className="text-[#FDBA74]">{levelsClearedCount}/10</strong>
          </div>
          <div>
            Kills <strong className="text-[#F5EDE6]">{career.totalKills.toLocaleString()}</strong>
          </div>
          <div>
            Best Accuracy <strong className="text-[#F5EDE6]">{career.bestAccuracy}%</strong>
          </div>
          <div>
            High Score <strong className="text-[#FB923C]">{career.highScore.toLocaleString()}</strong>
          </div>
        </div>

        {/* Account Action & Utility Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {currentUser ? (
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono text-[#F5EDE6] font-medium whitespace-nowrap">
                {displayCallsign}
              </span>
              <button
                type="button"
                onClick={onSignOut}
                className="px-2.5 py-1.5 bg-[#221914] hover:bg-[#2E221B] border border-[#3D2E25] rounded-md text-[11px] font-mono text-[#D6C7B8] hover:text-[#FCA5A5] flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenSignIn}
              className="px-3 py-1.5 bg-[#221914] hover:bg-[#2E221B] border border-[#3D2E25] hover:border-[#FB923C] rounded-md text-xs font-mono text-[#FDBA74] flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogIn className="w-3.5 h-3.5 text-[#FB923C]" />
              Sign In
            </button>
          )}

          <div className="flex items-center p-0.5 bg-[#221914] border border-[#3D2E25] rounded-md">
            {(['low', 'medium', 'high'] as GraphicsQuality[]).map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => onSelectQuality(q)}
                className={`px-2 py-1 text-[11px] font-mono uppercase rounded-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  graphicsQuality === q
                    ? 'bg-[#FB923C] text-[#17110D] font-bold'
                    : 'text-[#A8988B] hover:text-[#F5EDE6]'
                }`}
              >
                {q === 'medium' ? 'Med' : q}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onToggleMusic}
            aria-label={musicEnabled ? 'Turn menu music off' : 'Turn menu music on'}
            className={`px-2.5 py-1.5 rounded-md border text-[11px] font-mono flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              musicEnabled
                ? 'bg-[#221914] border-[#FB923C]/70 text-[#FDBA74] hover:border-[#FB923C]'
                : 'bg-[#221914] border-[#3D2E25] text-[#A8988B] hover:text-[#F5EDE6]'
            }`}
          >
            <Music className={`w-3.5 h-3.5 ${musicEnabled ? 'text-[#FB923C]' : ''}`} />
            <span>{musicEnabled ? 'Music ON' : 'Music OFF'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="p-2 bg-[#221914] hover:bg-[#2E221B] border border-[#3D2E25] rounded-md text-[#D6C7B8] hover:text-[#FDBA74] transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Dashboard Grid */}
      <main className="mx-auto w-full max-w-7xl my-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left/Center Campaign & Leaderboard Panel */}
        <section className="lg:col-span-8 bg-[#17110D]/92 border border-[#3D2E25] rounded-lg p-5 flex flex-col justify-between gap-5 shadow-2xl">
          {/* Top Panel Mode Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2E221B] pb-3">
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#221914] border border-[#3D2E25] rounded-md">
              <button
                type="button"
                onClick={() => setCenterTab('campaign')}
                className={`px-3 py-1.5 text-xs font-mono rounded-sm transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                  centerTab === 'campaign'
                    ? 'bg-[#FB923C] text-[#17110D] font-bold'
                    : 'text-[#A8988B] hover:text-[#F5EDE6]'
                }`}
              >
                <Shield className="w-3.5 h-3.5" />
                Campaign Sectors
              </button>
              <button
                type="button"
                onClick={() => setCenterTab('leaderboard')}
                className={`px-3 py-1.5 text-xs font-mono rounded-sm transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                  centerTab === 'leaderboard'
                    ? 'bg-[#FB923C] text-[#17110D] font-bold'
                    : 'text-[#A8988B] hover:text-[#F5EDE6]'
                }`}
              >
                <Trophy className="w-3.5 h-3.5" />
                Top Survivors
              </button>
            </div>

            {centerTab === 'campaign' && (
              <button
                type="button"
                onClick={onToggleUnlockAll}
                className={`px-2.5 py-1 text-[11px] font-mono rounded-sm border transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                  career.unlockAll
                    ? 'bg-[#FB923C]/20 border-[#FB923C] text-[#FDBA74]'
                    : 'bg-[#221914] border-[#3D2E25] text-[#A8988B] hover:text-[#F5EDE6]'
                }`}
              >
                {career.unlockAll ? (
                  <Unlock className="w-3 h-3" />
                ) : (
                  <Lock className="w-3 h-3" />
                )}
                Unlock All Levels
              </button>
            )}
          </div>

          {centerTab === 'leaderboard' ? (
            <div className="flex-1">
              <LeaderboardPanel career={career} currentUsername={profileUsername} />
            </div>
          ) : (
            <>
              {/* 10-Level Grid */}
              <div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {CAMPAIGN_LEVELS.map((lvl) => {
                    const unlocked =
                      career.unlockAll || lvl.level <= career.highestUnlockedLevel;
                    const clearedDiff = career.clearedLevels[lvl.level];
                    const isSelected = selectedLevel === lvl.level;
                    const mapShort =
                      lvl.defaultMap === 'downtown'
                        ? 'Downtown'
                        : lvl.defaultMap === 'depot'
                          ? 'Depot'
                          : 'Courtyard';

                    return (
                      <button
                        key={lvl.level}
                        type="button"
                        disabled={!unlocked}
                        onClick={() => onSelectLevel(lvl.level)}
                        className={`text-left p-2.5 rounded-md border transition-colors relative ${
                          !unlocked
                            ? 'bg-[#120D0A]/80 border-[#261C16] text-[#635145] cursor-not-allowed'
                            : isSelected
                              ? 'bg-[#FB923C]/18 border-[#FB923C] text-[#F5EDE6] cursor-pointer'
                              : 'bg-[#221914]/90 border-[#3D2E25] text-[#D6C7B8] hover:border-[#786557] cursor-pointer'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 font-mono text-[11px] tabular-nums">
                          <span
                            className={
                              isSelected
                                ? 'text-[#FB923C] font-bold'
                                : unlocked
                                  ? 'text-[#FDBA74]'
                                  : 'text-[#635145]'
                            }
                          >
                            LVL {String(lvl.level).padStart(2, '0')}
                          </span>
                          {clearedDiff ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981]" />
                          ) : !unlocked ? (
                            <Lock className="w-3 h-3 text-[#635145]" />
                          ) : null}
                        </div>
                        <div className="mt-1 text-xs font-semibold truncate">{lvl.codename}</div>
                        <div className="mt-1 flex items-center justify-between gap-1 text-[10px] font-mono text-[#A8988B]">
                          <span>{mapShort}</span>
                          {clearedDiff && (
                            <span className="uppercase text-[#10B981]">
                              {clearedDiff.slice(0, 3)}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2.5 text-xs text-[#A8988B]">
                  <strong className="text-[#F5EDE6] font-mono">
                    LVL {String(activeLevelCfg.level).padStart(2, '0')} Briefing:
                  </strong>{' '}
                  {activeLevelCfg.briefing}
                </p>
              </div>

              {/* 3-Map Selector Cards */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <div className="flex items-center gap-2 font-mono text-xs text-[#FDBA74]">
                    <MapPin className="w-4 h-4 text-[#FB923C]" />
                    <span>3D ARENA PREVIEW &amp; DEPLOYMENT MAP</span>
                  </div>
                  <span className="text-[11px] font-mono text-[#A8988B]">
                    Live 3D background updates on select
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {MAP_ORDER.map((id) => {
                    const mapDef = MAP_DEFINITIONS[id];
                    const active = selectedMap === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onSelectMap(id)}
                        className={`text-left p-3 rounded-md border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#FB923C]/16 border-[#FB923C] text-[#F5EDE6]'
                            : 'bg-[#221914]/90 border-[#3D2E25] text-[#D6C7B8] hover:border-[#786557]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-lg font-bold tracking-wide leading-tight">
                            {mapDef.name}
                          </span>
                          {active && (
                            <span className="text-[10px] font-mono font-bold text-[#FB923C] uppercase">
                              Active
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono text-[#FDBA74] mt-0.5">
                          {mapDef.tagline}
                        </div>
                        <p className="text-xs text-[#A8988B] mt-1.5 leading-snug">
                          {mapDef.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* Difficulty Selector */}
          <div className="pt-3 border-t border-[#2E221B]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#221914] border border-[#3D2E25] rounded-md w-full sm:w-auto">
                {DIFF_ORDER.map((d) => {
                  const cfg = DIFFICULTIES[d];
                  const active = selectedDifficulty === d;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => onSelectDifficulty(d)}
                      className={`px-4 py-1.5 text-xs font-mono rounded-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#FB923C] text-[#17110D] font-bold'
                          : 'text-[#A8988B] hover:text-[#F5EDE6]'
                      }`}
                    >
                      {cfg.label}
                    </button>
                  );
                })}
              </div>

              <div className="text-xs font-mono text-[#D6C7B8] tabular-nums">
                {activeDiff.summary}
              </div>
            </div>
          </div>
        </section>

        {/* Right Armory Shop & Launch Panel */}
        <aside className="lg:col-span-4 bg-[#17110D]/92 border border-[#3D2E25] rounded-lg p-5 flex flex-col justify-between gap-5 shadow-2xl">
          <div>
            <div className="flex items-center justify-between gap-2 font-mono text-xs text-[#FDBA74] mb-3">
              <div className="flex items-center gap-2">
                <Crosshair className="w-4 h-4 text-[#FB923C]" />
                <span>ARMORY SHOP (KEYS 1–4)</span>
              </div>
              <span className="text-[#FBBF24] tabular-nums">
                {career.unlockedWeapons.length}/4 Unlocked
              </span>
            </div>

            {/* 4 Core Weapons Switcher */}
            <div className="grid grid-cols-2 gap-2">
              {CORE_WEAPONS.map((w, idx) => {
                const active = selectedWeaponIndex === idx;
                const unlocked = idx === 0 || career.unlockedWeapons.includes(w.id);
                const price = WEAPON_UNLOCK_PRICES[w.id] ?? 0;

                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => onSelectWeapon(idx as 0 | 1 | 2 | 3)}
                    className={`text-left p-2.5 rounded-md border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#FB923C]/18 border-[#FB923C] text-[#F5EDE6]'
                        : unlocked
                          ? 'bg-[#221914]/90 border-[#3D2E25] text-[#D6C7B8] hover:border-[#786557]'
                          : 'bg-[#120D0A]/90 border-[#2E221B] text-[#8E7A6B] hover:border-[#574236]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 text-[10px] font-mono tabular-nums">
                      <span className="text-[#FB923C]">SLOT [{idx + 1}]</span>
                      {unlocked ? (
                        <span className="text-[#10B981]">OWNED</span>
                      ) : (
                        <span className="flex items-center gap-1 text-[#FBBF24]">
                          <Lock className="w-2.5 h-2.5" />
                          {price} CR
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-semibold truncate mt-0.5">{w.name}</div>
                  </button>
                );
              })}
            </div>

            {/* Inspected Weapon Card & Purchase CTA */}
            <div className="mt-3.5 bg-[#221914] border border-[#3D2E25] rounded-md p-4">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="font-display text-2xl font-bold text-[#F5EDE6]">
                  {inspectedWeapon.name}
                </h2>
                <span
                  className="text-xs font-mono font-semibold whitespace-nowrap"
                  style={{ color: inspectedWeapon.projectileColor }}
                >
                  {getWeaponTraitLabel(inspectedWeapon)}
                </span>
              </div>
              <p className="text-xs text-[#A8988B] mt-1 leading-relaxed">
                {inspectedWeapon.description}
              </p>

              {/* Stat Bars */}
              <div className="mt-4 space-y-2.5 font-mono text-[11px] tabular-nums">
                <div>
                  <div className="flex justify-between text-[#D6C7B8] mb-1">
                    <span>Damage / Shot</span>
                    <span className="text-[#FDBA74]">
                      {inspectedWeapon.damage}
                      {inspectedWeapon.projectilesPerShot > 1
                        ? `×${inspectedWeapon.projectilesPerShot}`
                        : ''}
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-[#17110D] rounded-sm overflow-hidden">
                    <div
                      className="h-full bg-[#FB923C]"
                      style={{
                        width: `${statPercent(
                          inspectedWeapon.damage * inspectedWeapon.projectilesPerShot,
                          105
                        )}%`,
                      }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-[#D6C7B8] mb-1">
                    <span>Fire Rate</span>
                    <span className="text-[#FDBA74]">
                      {Math.round(60000 / inspectedWeapon.fireRateMs)} RPM
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-[#17110D] rounded-sm overflow-hidden">
                    <div
                      className="h-full bg-[#FDBA74]"
                      style={{
                        width: `${statPercent(60000 / inspectedWeapon.fireRateMs, 650)}%`,
                      }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-[#D6C7B8] mb-1">
                    <span>Magazine &amp; Reload</span>
                    <span className="text-[#FDBA74]">
                      {inspectedWeapon.magSize} ·{' '}
                      {(inspectedWeapon.reloadTimeMs / 1000).toFixed(1)}s
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-[#17110D] rounded-sm overflow-hidden">
                    <div
                      className="h-full bg-[#22D3EE]"
                      style={{
                        width: `${statPercent(effectiveDps(inspectedWeapon), 200)}%`,
                      }}
                    />
                  </div>
                </div>
              </div>

              {!inspectedUnlocked && (
                <div className="mt-4 pt-3 border-t border-[#2E221B]">
                  <button
                    type="button"
                    disabled={coinsNeeded > 0}
                    onClick={() => onPurchaseWeapon(inspectedWeapon.id)}
                    className={`w-full py-2 px-3 rounded-sm text-xs font-mono font-bold transition-colors flex items-center justify-center gap-2 whitespace-nowrap ${
                      coinsNeeded === 0
                        ? 'bg-[#FBBF24] hover:bg-[#FDE047] text-[#17110D] cursor-pointer'
                        : 'bg-[#17110D] border border-[#3D2E25] text-[#8E7A6B] cursor-not-allowed'
                    }`}
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    {coinsNeeded === 0
                      ? `BUY FOR ${inspectedPrice} COINS`
                      : `BUY FOR ${inspectedPrice} COINS (NEED ${coinsNeeded} MORE)`}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Camera Toggle & Deploy CTA */}
          <div className="space-y-3 pt-2 border-t border-[#2E221B]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-mono text-[#A8988B]">Default Camera [V]</span>
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#221914] border border-[#3D2E25] rounded-md">
                <button
                  type="button"
                  onClick={() => onSelectViewMode('fps')}
                  className={`px-3 py-1 text-xs font-mono rounded-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    viewMode === 'fps'
                      ? 'bg-[#FB923C] text-[#17110D] font-bold'
                      : 'text-[#A8988B] hover:text-[#F5EDE6]'
                  }`}
                >
                  First-Person
                </button>
                <button
                  type="button"
                  onClick={() => onSelectViewMode('topdown')}
                  className={`px-3 py-1 text-xs font-mono rounded-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    viewMode === 'topdown'
                      ? 'bg-[#FB923C] text-[#17110D] font-bold'
                      : 'text-[#A8988B] hover:text-[#F5EDE6]'
                  }`}
                >
                  Top-Down
                </button>
              </div>
            </div>

            <button
              type="button"
              disabled={!inspectedUnlocked}
              onClick={onDeploy}
              className={`w-full py-3.5 px-5 font-display text-2xl font-bold tracking-wide rounded-md transition-all flex items-center justify-center gap-2 whitespace-nowrap ${
                inspectedUnlocked
                  ? 'bg-[#FB923C] hover:bg-[#FDBA74] active:scale-[0.99] text-[#17110D] cursor-pointer'
                  : 'bg-[#2E221B] text-[#786557] cursor-not-allowed'
              }`}
            >
              {inspectedUnlocked ? (
                <>
                  DEPLOY TO LEVEL {String(selectedLevel).padStart(2, '0')}
                  <ArrowRight className="w-5 h-5" />
                </>
              ) : (
                'UNLOCK WEAPON OR SELECT OWNED SLOT'
              )}
            </button>
          </div>
        </aside>
      </main>

      {/* Bottom Controls Legend + Unobtrusive Cloud Sync Corner Status */}
      <footer className="mx-auto w-full max-w-7xl bg-[#17110D]/88 border border-[#3D2E25] rounded-md px-5 py-2.5 flex flex-wrap items-center justify-between gap-x-5 gap-y-1 text-xs font-mono text-[#A8988B]">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <span>
            <strong className="text-[#FDBA74]">WASD</strong> Move
          </span>
          <span>
            <strong className="text-[#FDBA74]">Click</strong> Fire
          </span>
          <span>
            <strong className="text-[#FDBA74]">1–4 / Wheel</strong> Weapons
          </span>
          <span>
            <strong className="text-[#FDBA74]">R</strong> Reload
          </span>
          <span>
            <strong className="text-[#FDBA74]">Space</strong> Dash
          </span>
          <span>
            <strong className="text-[#FDBA74]">F</strong> Flare
          </span>
          <span>
            <strong className="text-[#FDBA74]">V</strong> FPS / Top-Down
          </span>
          <span>
            <strong className="text-[#FDBA74]">T / N</strong> Voice / SFX
          </span>
          <span>
            <strong className="text-[#FDBA74]">P / O / Esc</strong> Settings
          </span>
        </div>

        {currentUser && (
          <div className="flex items-center gap-1.5 text-[11px] font-mono whitespace-nowrap shrink-0">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                cloudSyncStatus === 'saving'
                  ? 'bg-[#FB923C]'
                  : cloudSyncStatus === 'error'
                    ? 'bg-[#EF4444]'
                    : 'bg-[#10B981]'
              }`}
              aria-hidden="true"
            />
            <span
              className={
                cloudSyncStatus === 'saving'
                  ? 'text-[#FDBA74]'
                  : cloudSyncStatus === 'error'
                    ? 'text-[#FCA5A5]'
                    : 'text-[#A7F3D0]'
              }
            >
              {cloudSyncStatus === 'saving'
                ? 'Saving...'
                : cloudSyncStatus === 'error'
                  ? 'Sync Retrying'
                  : 'Cloud Synced'}
            </span>
          </div>
        )}
      </footer>
    </div>
  );
};
