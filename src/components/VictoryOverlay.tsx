import React from 'react';
import { Award, RotateCcw, LayoutDashboard } from 'lucide-react';
import { HudSnapshot } from '../types';
import { DIFFICULTIES } from '../game/difficulty';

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

        <div className="mt-5">
          <div className="text-xs font-mono text-[#A8988B] mb-2">
            Experimental Forge Arsenal ({hud.forgedHistory.length})
          </div>
          {hud.forgedHistory.length === 0 ? (
            <p className="text-sm text-[#786557]">
              Completed using standard issue core weapons.
            </p>
          ) : (
            <ul className="space-y-1.5 max-h-28 overflow-y-auto custom-scrollbar">
              {hud.forgedHistory.map((w) => (
                <li
                  key={w.id}
                  className="flex items-center justify-between text-xs bg-[#221914] border border-[#3D2E25] rounded-sm px-3 py-1.5"
                >
                  <span className="font-medium text-[#F5EDE6]">{w.name}</span>
                  <span className="font-mono text-[#A8988B]">
                    {w.damage} DMG · {w.specialEffect.replace('_', ' ')}
                  </span>
                </li>
              ))}
            </ul>
          )}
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
