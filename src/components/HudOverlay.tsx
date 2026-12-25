import React, { useEffect, useRef } from 'react';
import {
  Volume2,
  VolumeX,
  Radio,
  Pause,
  Flame,
  Eye,
  Skull,
  Coins,
  Lock,
  Mic,
  MicOff,
} from 'lucide-react';
import {
  HazardType,
  HudSnapshot,
  RadarSnapshot,
  RadioMessage,
  WeaponSlotIndex,
} from '../types';
import { DIFFICULTIES } from '../game/difficulty';
import { getWeaponTraitLabel } from '../game/weapons';

interface HudOverlayProps {
  hud: HudSnapshot;
  radioFeed: RadioMessage[];
  ttsEnabled: boolean;
  muted: boolean;
  toastMessage: string | null;
  getRadarSnapshot: () => RadarSnapshot | null;
  onToggleTts: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onToggleViewMode: () => void;
  onSwitchWeapon: (idx: WeaponSlotIndex) => void;
}

const HAZARD_LABELS: Record<HazardType, string> = {
  none: '',
  blackout_flicker: 'Hazard: Blackout Flicker',
  heavy_fog: 'Hazard: Heavy Fog',
  blood_moon: 'Hazard: Blood Moon',
};

const RELOAD_ARC_RADIUS = 19;
const RELOAD_ARC_CIRC = 2 * Math.PI * RELOAD_ARC_RADIUS;

export const HudOverlay: React.FC<HudOverlayProps> = ({
  hud,
  radioFeed,
  ttsEnabled,
  muted,
  toastMessage,
  getRadarSnapshot,
  onToggleTts,
  onToggleMute,
  onPause,
  onToggleViewMode,
  onSwitchWeapon,
}) => {
  const radarCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (hud.viewMode !== 'fps') return;
    let rafId = 0;
    const fovRad = ((hud.fpsFov || 72) * Math.PI) / 180;

    const drawRadar = () => {
      const canvas = radarCanvasRef.current;
      const snap = getRadarSnapshot();
      if (canvas && snap) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const size = 124;
          const r = 58;
          const cx = size * 0.5;
          const cy = size * 0.5;
          const radarRange = 460;
          const scale = r / radarRange;

          ctx.clearRect(0, 0, size, size);
          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(23, 17, 13, 0.9)';
          ctx.fill();
          ctx.strokeStyle = '#3D2E25';
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.clip();

          ctx.strokeStyle = 'rgba(61, 46, 37, 0.7)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(cx, cy, r * 0.5, 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = 'rgba(251, 146, 60, 0.14)';
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.arc(
            cx,
            cy,
            r,
            -Math.PI * 0.5 - fovRad * 0.5,
            -Math.PI * 0.5 + fovRad * 0.5
          );
          ctx.closePath();
          ctx.fill();

          ctx.translate(cx, cy);
          ctx.rotate(-snap.playerAngle - Math.PI * 0.5);

          ctx.fillStyle = '#4A392F';
          for (const obs of snap.obstacles) {
            ctx.fillRect(
              (obs.x - snap.playerX) * scale,
              (obs.y - snap.playerY) * scale,
              obs.w * scale,
              obs.h * scale
            );
          }

          for (const d of snap.drops) {
            const dx = (d.x - snap.playerX) * scale;
            const dy = (d.y - snap.playerY) * scale;
            if (dx * dx + dy * dy > r * r) continue;
            ctx.fillStyle =
              d.kind === 'coin'
                ? '#FBBF24'
                : d.kind === 'scrap'
                  ? '#22D3EE'
                  : '#FDBA74';
            ctx.fillRect(dx - 2, dy - 2, 4, 4);
          }

          for (const f of snap.flares) {
            const fx = (f.x - snap.playerX) * scale;
            const fy = (f.y - snap.playerY) * scale;
            if (fx * fx + fy * fy > r * r) continue;
            ctx.fillStyle = '#FB923C';
            ctx.beginPath();
            ctx.arc(fx, fy, 3, 0, Math.PI * 2);
            ctx.fill();
          }

          for (const z of snap.zombies) {
            const zx = (z.x - snap.playerX) * scale;
            const zy = (z.y - snap.playerY) * scale;
            if (zx * zx + zy * zy > r * r) continue;
            ctx.fillStyle =
              z.kind === 'apex_boss'
                ? '#FDE047'
                : z.kind === 'brute'
                  ? '#10B981'
                  : '#EF4444';
            ctx.beginPath();
            ctx.arc(
              zx,
              zy,
              z.kind === 'apex_boss' ? 4.5 : z.kind === 'brute' ? 3.5 : 2.5,
              0,
              Math.PI * 2
            );
            ctx.fill();
          }
          ctx.restore();

          ctx.fillStyle = '#FDBA74';
          ctx.beginPath();
          ctx.moveTo(cx, cy - 4);
          ctx.lineTo(cx + 3.5, cy + 3.5);
          ctx.lineTo(cx - 3.5, cy + 3.5);
          ctx.closePath();
          ctx.fill();
        }
      }
      rafId = requestAnimationFrame(drawRadar);
    };

    rafId = requestAnimationFrame(drawRadar);
    return () => cancelAnimationFrame(rafId);
  }, [hud.viewMode, hud.fpsFov, getRadarSnapshot]);

  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const isCriticalHp = hpPct < 30;
  const activeWeapon = hud.weapons[hud.activeWeaponIndex] || hud.weapons[0];
  const activeAmmo = hud.ammoInMag[hud.activeWeaponIndex];
  const activeReserve = hud.reserveAmmo[hud.activeWeaponIndex];
  const magCapacity = Math.max(1, activeWeapon.magSize);
  const magPct = activeAmmo / magCapacity;
  const isLowMag = !hud.isReloading && magPct <= 0.25;
  const isCompletelyOut =
    !hud.isReloading && activeAmmo === 0 && !activeWeapon.isStarter && activeReserve === 0;
  const isShotgun = activeWeapon.modelKind === 'shotgun';

  const scrapEntries = Object.entries(hud.scrapInventory).filter(([, count]) => count > 0);
  const dashReady = hud.dashCooldownRemaining <= 0;
  const dashPct = dashReady
    ? 100
    : Math.max(
        0,
        Math.min(100, (1 - hud.dashCooldownRemaining / hud.dashCooldownTotal) * 100)
      );
  const crosshairGap = 7 + hud.crosshairSpread * 1.15;
  const diffLabel = DIFFICULTIES[hud.difficulty].label;
  const bossPct = hud.boss
    ? Math.max(0, Math.min(100, (hud.boss.hp / hud.boss.maxHp) * 100))
    : 0;
  const reloadStrokeOffset = RELOAD_ARC_CIRC * (1 - hud.reloadProgress);

  const bannerText = toastMessage || hud.pickupNotice;

  return (
    <div className="fixed inset-0 z-20 pointer-events-none p-4 md:p-5 flex flex-col justify-between">
      {/* FPS Center Crosshair, Reload Arc, Low-Ammo Warning & Unlock Prompt */}
      {hud.viewMode === 'fps' && hud.screen === 'PLAYING' && (
        <div className="fixed inset-0 pointer-events-none flex items-center justify-center">
          <svg
            width="72"
            height="72"
            viewBox="-36 -36 72 72"
            className="overflow-visible"
            aria-hidden="true"
          >
            {hud.isReloading && (
              <g transform="rotate(-90)">
                <circle
                  cx="0"
                  cy="0"
                  r={RELOAD_ARC_RADIUS}
                  fill="none"
                  stroke="rgba(61, 46, 37, 0.75)"
                  strokeWidth="2.5"
                />
                <circle
                  cx="0"
                  cy="0"
                  r={RELOAD_ARC_RADIUS}
                  fill="none"
                  stroke="#FB923C"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeDasharray={RELOAD_ARC_CIRC}
                  strokeDashoffset={reloadStrokeOffset}
                />
              </g>
            )}

            <g
              stroke={hud.hitmarkerActive ? '#EF4444' : 'rgba(253, 186, 116, 0.92)'}
              strokeWidth="2"
              strokeLinecap="round"
            >
              <line x1={-crosshairGap - 8} y1="0" x2={-crosshairGap} y2="0" />
              <line x1={crosshairGap} y1="0" x2={crosshairGap + 8} y2="0" />
              <line x1="0" y1={-crosshairGap - 8} x2="0" y2={-crosshairGap} />
              <line x1="0" y1={crosshairGap} x2="0" y2={crosshairGap + 8} />
            </g>
            {hud.hitmarkerActive ? (
              <g stroke="#EF4444" strokeWidth="2.2" strokeLinecap="round">
                <line x1="-12" y1="-12" x2="-5" y2="-5" />
                <line x1="12" y1="-12" x2="5" y2="-5" />
                <line x1="-12" y1="12" x2="-5" y2="5" />
                <line x1="12" y1="12" x2="5" y2="5" />
              </g>
            ) : (
              <circle cx="0" cy="0" r="1.6" fill="#FB923C" />
            )}
          </svg>

          {!hud.pointerLocked ? (
            <div className="absolute mt-24 px-3.5 py-1.5 bg-[#17110D]/92 border border-[#FB923C] rounded text-xs font-mono font-semibold text-[#FDBA74] shadow-lg">
              Click to Lock Aim · Press V for Top-Down · P / O for Settings
            </div>
          ) : hud.isReloading ? (
            <div className="absolute mt-20 px-2.5 py-0.5 bg-[#17110D]/88 border border-[#FB923C]/50 rounded text-[11px] font-mono text-[#FB923C]">
              RELOADING {Math.round(hud.reloadProgress * 100)}%
            </div>
          ) : isCompletelyOut ? (
            <div className="absolute mt-20 px-2.5 py-0.5 bg-[#17110D]/90 border border-[#EF4444] rounded text-[11px] font-mono font-bold text-[#EF4444]">
              NO AMMO · SWITCH WEAPON [1–5]
            </div>
          ) : isLowMag ? (
            <div className="absolute mt-20 px-2.5 py-0.5 bg-[#17110D]/88 border border-[#EF4444]/75 rounded text-[11px] font-mono font-bold text-[#FCA5A5] animate-pulse">
              [R] RELOAD
            </div>
          ) : null}
        </div>
      )}

      {/* Top Row */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left: Watchtower Radio Ticker */}
        <div className="pointer-events-auto w-72 md:w-88 bg-[#17110D]/90 border border-[#3D2E25] rounded-md p-3">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#2E221B]">
            <div className="flex items-center gap-2 text-xs font-mono text-[#FDBA74]">
              <Radio className="w-3.5 h-3.5 text-[#FB923C]" />
              <span>Watchtower-4</span>
            </div>
            <button
              type="button"
              onClick={onToggleTts}
              title="Toggle Watchtower AI Voice (Hotkey: T or M)"
              className={`px-2 py-0.5 text-[11px] font-mono rounded border transition-colors cursor-pointer flex items-center gap-1 whitespace-nowrap ${
                ttsEnabled
                  ? 'bg-[#FB923C]/20 border-[#FB923C] text-[#FDBA74]'
                  : 'bg-[#221914] border-[#3D2E25] text-[#A8988B] hover:text-[#F5EDE6]'
              }`}
            >
              {ttsEnabled ? <Mic className="w-3 h-3" /> : <MicOff className="w-3 h-3" />}
              Voice [T]: {ttsEnabled ? 'On' : 'Off'}
            </button>
          </div>
          <div className="mt-2 space-y-1.5 max-h-24 overflow-hidden">
            {radioFeed.length === 0 ? (
              <p className="text-xs text-[#A8988B]">Scanning shortwave band...</p>
            ) : (
              radioFeed.slice(0, 2).map((msg) => (
                <div key={msg.id} className="text-xs leading-snug">
                  <span className="font-mono text-[10px] text-[#A8988B] mr-1.5 tabular-nums">
                    [{msg.timestamp}]
                  </span>
                  <span className={msg.urgent ? 'text-[#FCA5A5]' : 'text-[#E7D8C9]'}>
                    {msg.text}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Top-Center: Level, Difficulty, Hostiles, Boss Bar & Toast */}
        <div className="flex flex-col items-center gap-2">
          <div className="bg-[#17110D]/90 border border-[#3D2E25] rounded-md px-5 py-2.5 text-center">
            <div className="flex items-center justify-center gap-3 font-mono text-xs text-[#A8988B] tabular-nums">
              <span className="text-[#FB923C] font-bold">
                LVL {String(hud.levelNumber).padStart(2, '0')}/10
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-[#F5EDE6] font-medium">{hud.levelCodename}</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#FDBA74]">{diffLabel}</span>
              <span aria-hidden="true">·</span>
              <span>
                Hostiles: <strong className="text-[#FDBA74]">{hud.enemiesRemaining}</strong>
              </span>
            </div>
            {hud.hazard !== 'none' && (
              <div className="mt-1 text-[11px] font-mono text-[#EF4444]">
                {HAZARD_LABELS[hud.hazard]}
              </div>
            )}
          </div>

          {bannerText && (
            <div className="px-3.5 py-1 bg-[#17110D]/94 border border-[#FB923C] rounded-sm text-xs font-mono font-bold text-[#FDBA74] shadow-lg tabular-nums">
              {bannerText}
            </div>
          )}

          {hud.boss && hud.boss.active && (
            <div className="w-80 sm:w-96 bg-[#17110D]/94 border border-[#EF4444] rounded-md px-4 py-2 shadow-xl">
              <div className="flex items-center justify-between text-xs font-mono mb-1 tabular-nums">
                <span className="flex items-center gap-1.5 text-[#FCA5A5] font-bold">
                  <Skull className="w-3.5 h-3.5 text-[#EF4444]" />
                  {hud.boss.name}
                </span>
                <span className="text-[#F5EDE6]">
                  {hud.boss.hp.toLocaleString()} / {hud.boss.maxHp.toLocaleString()}
                </span>
              </div>
              <div className="h-2.5 w-full bg-[#221914] rounded-sm overflow-hidden border border-[#3D2E25]">
                <div
                  className="h-full bg-[#EF4444] transition-all duration-100"
                  style={{ width: `${bossPct}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Top-Right: View Mode, Coins, Score, Utility Controls & FPS Mini-Radar */}
        <div className="flex flex-col items-end gap-3">
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleViewMode}
              title="Switch Camera View (V)"
              className="px-2.5 py-2 bg-[#17110D]/90 hover:bg-[#221914] border border-[#3D2E25] rounded-md text-xs font-mono text-[#FDBA74] flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Eye className="w-3.5 h-3.5 text-[#FB923C]" />
              <span>[V] {hud.viewMode === 'fps' ? 'FPS' : 'Top-Down'}</span>
            </button>

            <div className="bg-[#17110D]/90 border border-[#FB923C]/45 rounded-md px-3 py-1.5 text-right font-mono tabular-nums">
              <div className="text-[10px] text-[#FDBA74] flex items-center justify-end gap-1">
                <Coins className="w-2.5 h-2.5 text-[#FBBF24]" />
                Coins
              </div>
              <div className="text-sm font-bold text-[#FBBF24] leading-tight">
                {hud.coins.toLocaleString()} CR
              </div>
            </div>

            <div className="bg-[#17110D]/90 border border-[#3D2E25] rounded-md px-3 py-1.5 text-right font-mono tabular-nums">
              <div className="text-[10px] text-[#A8988B]">Score</div>
              <div className="text-sm font-bold text-[#FDBA74] leading-tight">
                {hud.score.toLocaleString()}
              </div>
            </div>

            <button
              type="button"
              onClick={onToggleMute}
              title="Mute / Unmute SFX (Hotkey: N)"
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="p-2.5 bg-[#17110D]/90 hover:bg-[#221914] border border-[#3D2E25] rounded-md text-[#D6C7B8] hover:text-[#FDBA74] transition-colors cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onPause}
              title="Pause & Live Settings (P / O / Esc)"
              aria-label="Pause game"
              className="p-2.5 bg-[#17110D]/90 hover:bg-[#221914] border border-[#3D2E25] rounded-md text-[#D6C7B8] hover:text-[#FDBA74] transition-colors cursor-pointer"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>

          {hud.viewMode === 'fps' && (
            <canvas
              ref={radarCanvasRef}
              width={124}
              height={124}
              className="w-[124px] h-[124px] pointer-events-none"
            />
          )}
        </div>
      </div>

      {/* Bottom Row */}
      <div className="flex items-end justify-between gap-4">
        {/* Bottom-Left: Health, Dash, Flares */}
        <div className="w-68 bg-[#17110D]/90 border border-[#3D2E25] rounded-md p-3.5 space-y-3">
          <div>
            <div className="flex items-center justify-between text-xs font-mono mb-1.5 tabular-nums">
              <span className={isCriticalHp ? 'text-[#EF4444] font-bold' : 'text-[#F5EDE6]'}>
                HP {hud.hp}/{hud.maxHp}
              </span>
              <span className={isCriticalHp ? 'text-[#EF4444]' : 'text-[#A8988B]'}>
                {isCriticalHp ? 'Critical' : 'Stable'}
              </span>
            </div>
            <div className="h-2.5 w-full bg-[#221914] rounded-sm overflow-hidden border border-[#3D2E25]">
              <div
                className={`h-full transition-all duration-150 ${
                  isCriticalHp ? 'bg-[#EF4444]' : 'bg-[#FB923C]'
                }`}
                style={{ width: `${hpPct}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1 border-t border-[#2E221B]">
            <div>
              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums mb-1">
                <span className="text-[#A8988B]">Dash [Space]</span>
                <span className={dashReady ? 'text-[#10B981]' : 'text-[#FDBA74]'}>
                  {dashReady ? 'Ready' : `${hud.dashCooldownRemaining}s`}
                </span>
              </div>
              <div className="h-1.5 w-full bg-[#221914] rounded-sm overflow-hidden">
                <div
                  className={`h-full ${dashReady ? 'bg-[#10B981]' : 'bg-[#FB923C]'}`}
                  style={{ width: `${dashPct}%` }}
                />
              </div>
            </div>

            <div className="flex items-center justify-between text-xs font-mono tabular-nums">
              <span className="flex items-center gap-1.5 text-[#A8988B]">
                <Flame className="w-3.5 h-3.5 text-[#EF4444]" />
                Flares [F]
              </span>
              <span className="text-[#F5EDE6] font-bold">{hud.flares}</span>
            </div>
          </div>
        </div>

        {/* Bottom-Right: Tactical Magazine Widget, Visual Cartridge Stack, 5-Slot Hotbar & Scrap */}
        <div className="pointer-events-auto flex flex-col items-end gap-2 max-w-xl">
          {scrapEntries.length > 0 && (
            <div className="flex flex-wrap justify-end gap-1.5">
              {scrapEntries.map(([name, count]) => (
                <div
                  key={name}
                  className="bg-[#17110D]/90 border border-[#3D2E25] rounded-sm px-2 py-0.5 text-[11px] font-mono text-[#22D3EE] tabular-nums"
                >
                  {name} ×{count}
                </div>
              ))}
            </div>
          )}

          <div className="bg-[#17110D]/92 border border-[#3D2E25] rounded-md p-3.5">
            {/* Active Weapon + Oversized Magazine Readout */}
            <div className="flex items-start justify-between gap-6 pb-2.5 border-b border-[#2E221B]">
              <div>
                <div className="text-sm font-semibold text-[#F5EDE6]">
                  {activeWeapon.name}
                </div>
                <div className="text-[11px] font-mono text-[#A8988B]">
                  {getWeaponTraitLabel(activeWeapon)} · {activeWeapon.damage}
                  {activeWeapon.projectilesPerShot > 1
                    ? `×${activeWeapon.projectilesPerShot}`
                    : ''}{' '}
                  DMG
                </div>
              </div>

              <div className="text-right font-mono tabular-nums">
                {hud.isReloading ? (
                  <div className="text-xs text-[#FB923C] font-bold">
                    RELOADING {Math.round(hud.reloadProgress * 100)}%
                  </div>
                ) : isCompletelyOut ? (
                  <div>
                    <div className="text-lg font-bold text-[#EF4444] leading-none">
                      NO AMMO
                    </div>
                    <div className="text-[10px] text-[#FCA5A5] mt-1">
                      Switch to loaded slot
                    </div>
                  </div>
                ) : (
                  <div className="flex items-baseline justify-end gap-1.5 leading-none">
                    <span
                      className={`text-3xl font-bold ${
                        isLowMag ? 'text-[#EF4444] animate-pulse' : 'text-[#FDBA74]'
                      }`}
                    >
                      {activeAmmo}
                    </span>
                    <span className="text-xs text-[#A8988B]">
                      / {activeWeapon.isStarter ? '∞' : activeReserve}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Visual Bullet / Shell Stack inside Stylized Magazine Frame */}
            <div className="my-2.5 px-2.5 py-2 bg-[#120D0A] border border-[#2E221B] rounded-sm flex items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1 max-w-xs">
                {Array.from({ length: magCapacity }).map((_, idx) => {
                  const loaded = idx < activeAmmo;
                  return (
                    <span
                      key={idx}
                      aria-hidden="true"
                      className={`inline-block rounded-t-sm transition-colors ${
                        isShotgun ? 'w-2.5 h-5' : magCapacity > 20 ? 'w-1.5 h-3.5' : 'w-2 h-4'
                      } ${
                        loaded
                          ? isShotgun
                            ? 'bg-[#EF4444] border-b-2 border-[#FBBF24]'
                            : isLowMag
                              ? 'bg-[#EF4444] border-t-2 border-[#FCA5A5]'
                              : 'bg-[#FB923C] border-t-2 border-[#FDBA74]'
                          : 'bg-[#2A201A] opacity-40'
                      }`}
                    />
                  );
                })}
              </div>
              <span className="text-[10px] font-mono text-[#A8988B] uppercase shrink-0 tabular-nums">
                {hud.isReloading
                  ? 'Reloading'
                  : isLowMag && (activeWeapon.isStarter || activeReserve > 0)
                    ? '[R] Reload'
                    : `Mag ${activeAmmo}/${magCapacity}`}
              </span>
            </div>

            {hud.isReloading && (
              <div className="mb-2.5 h-1.5 w-full bg-[#221914] rounded-sm overflow-hidden">
                <div
                  className="h-full bg-[#FB923C]"
                  style={{ width: `${Math.round(hud.reloadProgress * 100)}%` }}
                />
              </div>
            )}

            {/* 5-Slot Weapon Hotbar */}
            <div className="grid grid-cols-5 gap-1.5">
              {([0, 1, 2, 3, 4] as WeaponSlotIndex[]).map((slot) => {
                const wep = hud.weapons[slot];
                const isUnlocked = hud.unlockedWeapons[slot];
                const isSelected = hud.activeWeaponIndex === slot;
                const mag = hud.ammoInMag[slot];
                const res = hud.reserveAmmo[slot];
                const hasAnyAmmo = Boolean(wep && isUnlocked && (wep.isStarter || mag + res > 0));
                const recommendAlt = isCompletelyOut && !isSelected && hasAnyAmmo;

                const shortLabel =
                  slot === 4
                    ? wep
                      ? wep.name
                      : 'Forge'
                    : slot === 0
                      ? 'Pistol'
                      : slot === 1
                        ? 'Shotgun'
                        : slot === 2
                          ? 'SMG'
                          : 'Rifle';

                return (
                  <button
                    key={slot}
                    type="button"
                    disabled={!wep || !isUnlocked}
                    onClick={() => onSwitchWeapon(slot)}
                    className={`px-2 py-1.5 text-left font-mono rounded-sm border transition-colors min-w-20 ${
                      !wep || !isUnlocked
                        ? 'bg-[#120D0A] border-[#261C16] text-[#574236] cursor-not-allowed'
                        : isSelected
                          ? 'bg-[#FB923C]/20 border-[#FB923C] text-[#FDBA74] cursor-pointer'
                          : recommendAlt
                            ? 'bg-[#10B981]/15 border-[#10B981] text-[#A7F3D0] cursor-pointer'
                            : 'bg-[#221914] border-[#3D2E25] text-[#A8988B] hover:text-[#F5EDE6] cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] tabular-nums">
                      <span className="font-bold">[{slot + 1}]</span>
                      {wep && isUnlocked ? (
                        <span>
                          {mag}/{wep.isStarter ? '∞' : res}
                        </span>
                      ) : (
                        <Lock className="w-2.5 h-2.5 text-[#574236]" />
                      )}
                    </div>
                    <div className="text-[11px] truncate mt-0.5">{shortLabel}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
