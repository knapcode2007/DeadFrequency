import React from 'react';
import { Award, RotateCcw, LayoutDashboard, Coins } from 'lucide-react';
import { HudSnapshot } from '../types';
import { DIFFICULTIES } from '../game/difficulty';
import { CORE_WEAPONS } from '../game/weapons';

interface VictoryOverlayProps {
  hud: HudSnapshot;
  onPlayAgain: () => void;
  onReturnDashboard: () => void;
}

export const VictoryOverlay: React.FC<VictoryOverlayProps> = ({
  hud,
  onPlayAgain,
  onReturnDashboard,
}) => {
  const accuracy =
    hud.shotsFired > 0 ? Math.round((hud.shotsHit / hud.shotsFired) * 100) : 0;

  const unlockedCount = CORE_WEAPONS.filter(
    (w, i) => i === 0 || hud.career.unlockedWeapons.includes(w.id)
  ).length;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#17110D]/90 p-6">
      <div className="w-full max-w-2xl bg-[#17110D] border border-[#FB923C]/70 rounded-lg p-8 shadow-2xl">
        <div className="flex items-center gap-2 text-xs font-mono text-[#10B981]">
          <Award className="w-4 h-4" />
          <span>EXTRACTION SECURED · APEX ALPHA BRUTE ELIMINATED</span>
        </div>
        <h2 className="font-display text-5xl md:text-6xl font-bold text-[#F5EDE6] mt-1">
          CAMPAIGN COMPLETE
        </h2>
        <p className="text-sm text-[#D6C7B8] mt-2">
          All 10 blackout sectors have been cleared on{' '}
          <strong className="text-[#FDBA74] font-mono">
            {DIFFICULTIES[hud.difficulty].label}
          </strong>{' '}
          difficulty. Watchtower-4 extraction beacon is online.
        </p>

        <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-4 border-t border-b border-[#2E221B] py-5 font-mono tabular-nums">
          <div>
            <div className="text-xs text-[#A8988B]">Sectors Cleared</div>
            <div className="text-2xl font-bold text-[#10B981]">10 / 10</div>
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
            <div className="text-xs text-[#A8988B]">Final Score</div>
            <div className="text-2xl font-bold text-[#FB923C]">
              {hud.score.toLocaleString()}
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 bg-[#221914] border border-[#3D2E25] rounded-sm px-4 py-3 font-mono text-xs tabular-nums">
          <div className="flex items-center gap-2 text-[#FBBF24]">
            <Coins className="w-4 h-4" />
            <span>
              Coin Balance: <strong>{hud.coins.toLocaleString()} CR</strong>
              {hud.lastLevelCoinsBonus > 0 && (
                <span className="text-[#10B981] ml-2">
                  (+{hud.lastLevelCoinsBonus.toLocaleString()} Sector 10 Bonus)
                </span>
              )}
            </span>
          </div>
          <div className="text-[#A8988B]">
            Armory Unlocked: <strong className="text-[#F5EDE6]">{unlockedCount} / 4</strong>
          </div>
        </div>

        <div className="mt-7 flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={onReturnDashboard}
            className="px-5 py-3 bg-[#221914] hover:bg-[#2E221B] border border-[#3D2E25] text-[#F5EDE6] text-xs font-mono rounded-md transition-colors cursor-pointer flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <LayoutDashboard className="w-4 h-4 text-[#FB923C]" />
            RETURN TO DASHBOARD
          </button>

          <button
            type="button"
            onClick={onPlayAgain}
            className="px-6 py-3 bg-[#FB923C] hover:bg-[#FDBA74] text-[#17110D] font-display text-xl font-bold tracking-wide rounded-md transition-colors cursor-pointer flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-4 h-4" />
            PLAY AGAIN (LVL 01)
          </button>
        </div>
      </div>
    </div>
  );
};
