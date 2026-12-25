import React from 'react';
import { HudSnapshot } from '../types';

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

        <div className="mt-5">
          <div className="text-xs font-mono text-[#A8988B] mb-2">
            Forged Weapons Used ({hud.forgedHistory.length})
          </div>
          {hud.forgedHistory.length === 0 ? (
            <p className="text-sm text-[#786557]">
              Only the core 4 firearms were deployed this run.
            </p>
          ) : (
            <ul className="space-y-1.5 max-h-32 overflow-y-auto custom-scrollbar">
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
