import React from 'react';
import { Coins } from 'lucide-react';
import { HudSnapshot } from '../types';
import { CORE_WEAPONS } from '../game/weapons';

interface GameOverOverlayProps {
  hud: HudSnapshot;
  onRetry: () => void;
  onQuitToDashboard: () => void;
}

export const GameOverOverlay: React.FC<GameOverOverlayProps> = ({
  hud,
  onRetry,
  onQuitToDashboard,
}) => {
  const accuracy =
    hud.shotsFired > 0 ? Math.round((hud.shotsHit / hud.shotsFired) * 100) : 0;

  const unlockedCount = CORE_WEAPONS.filter(
    (w, i) => i === 0 || hud.career.unlockedWeapons.includes(w.id)
  ).length;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#17110D]/88 p-6">
      <div className="w-full max-w-xl bg-[#17110D] border border-[#3D2E25] rounded-lg p-8 shadow-2xl">
        <p className="text-xs font-mono text-[#EF4444]">
          Signal Lost · Level {String(hud.levelNumber).padStart(2, '0')} Overrun
        </p>
        <h2 className="font-display text-5xl font-bold text-[#F5EDE6] mt-1">
          PERIMETER FALLEN
        </h2>

        <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-4 border-t border-b border-[#2E221B] py-5 font-mono tabular-nums">
          <div>
            <div className="text-xs text-[#A8988B]">Level Reached</div>
            <div className="text-2xl font-bold text-[#FB923C]">
              {String(hud.levelNumber).padStart(2, '0')} / 10
            </div>
          </div>
          <div>
            <div className="text-xs text-[#A8988B]">Run Kills</div>
            <div className="text-2xl font-bold text-[#F5EDE6]">{hud.totalKills}</div>
          </div>
          <div>
            <div className="text-xs text-[#A8988B]">Accuracy</div>
            <div className="text-2xl font-bold text-[#F5EDE6]">{accuracy}%</div>
          </div>
          <div>
            <div className="text-xs text-[#A8988B]">Score</div>
            <div className="text-2xl font-bold text-[#FDBA74]">
              {hud.score.toLocaleString()}
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 bg-[#221914] border border-[#3D2E25] rounded-sm px-4 py-3 font-mono text-xs tabular-nums">
          <div className="flex items-center gap-2 text-[#FBBF24]">
            <Coins className="w-4 h-4" />
            <span>
              Total Bank: <strong>{hud.coins.toLocaleString()} CR</strong>
            </span>
          </div>
          <div className="text-[#A8988B]">
            Armory Unlocked: <strong className="text-[#F5EDE6]">{unlockedCount} / 4</strong>
          </div>
        </div>

        <div className="mt-7 flex flex-wrap items-center justify-between gap-4">
          <div className="text-xs font-mono text-[#A8988B] tabular-nums">
            Best Run: {hud.highScore.toLocaleString()}
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onQuitToDashboard}
              className="px-4 py-3 bg-[#221914] hover:bg-[#2E221B] border border-[#3D2E25] text-[#D6C7B8] text-xs font-mono rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              QUIT TO DASHBOARD
            </button>
            <button
              type="button"
              onClick={onRetry}
              className="px-6 py-3 bg-[#FB923C] hover:bg-[#FDBA74] text-[#17110D] font-display text-xl font-bold tracking-wide rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              RETRY LEVEL
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
