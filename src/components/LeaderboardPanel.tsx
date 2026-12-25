import React, { useCallback, useEffect, useState } from 'react';
import { Trophy, RefreshCw } from 'lucide-react';
import { CareerStats } from '../types';
import {
  fetchTopLeaderboard,
  isSupabaseConfigured,
  LeaderboardEntry,
} from '../services/supabaseService';

interface LeaderboardPanelProps {
  career: CareerStats;
  currentUsername: string | null;
}

export const LeaderboardPanel: React.FC<LeaderboardPanelProps> = ({
  career,
  currentUsername,
}) => {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadLeaderboard = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    setLoading(true);
    setErrorMsg(null);
    const res = await fetchTopLeaderboard(10);
    setLoading(false);
    if (res.error) {
      setErrorMsg(res.error);
    } else {
      setEntries(res.entries);
    }
  }, []);

  useEffect(() => {
    loadLeaderboard();
  }, [loadLeaderboard]);

  const localCleared = Object.keys(career.clearedLevels).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-mono text-xs text-[#FDBA74]">
          <Trophy className="w-4 h-4 text-[#FB923C]" />
          <span>TOP SURVIVORS LEADERBOARD</span>
        </div>

        {isSupabaseConfigured && (
          <button
            type="button"
            disabled={loading}
            onClick={loadLeaderboard}
            className="px-2.5 py-1 bg-[#221914] hover:bg-[#2E221B] border border-[#3D2E25] rounded-sm text-[11px] font-mono text-[#D6C7B8] flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin text-[#FB923C]' : ''}`} />
            Refresh
          </button>
        )}
      </div>

      {!isSupabaseConfigured ? (
        <div className="bg-[#221914] border border-[#3D2E25] rounded-md p-5 space-y-3">
          <p className="text-xs text-[#D6C7B8] leading-relaxed">
            Global leaderboard is currently offline. Your best run and campaign progress are saved
            locally on this device.
          </p>
          <div className="border-t border-[#2E221B] pt-3 grid grid-cols-3 gap-3 font-mono text-xs tabular-nums">
            <div>
              <span className="text-[#A8988B] block text-[10px]">Local Best Score</span>
              <strong className="text-[#FB923C] text-base">
                {career.highScore.toLocaleString()}
              </strong>
            </div>
            <div>
              <span className="text-[#A8988B] block text-[10px]">Levels Cleared</span>
              <strong className="text-[#F5EDE6] text-base">{localCleared}/10</strong>
            </div>
            <div>
              <span className="text-[#A8988B] block text-[10px]">Total Kills</span>
              <strong className="text-[#F5EDE6] text-base">
                {career.totalKills.toLocaleString()}
              </strong>
            </div>
          </div>
        </div>
      ) : errorMsg ? (
        <div className="bg-[#221914] border border-[#EF4444]/50 rounded-md p-4 text-xs text-[#FCA5A5]">
          {errorMsg}
        </div>
      ) : loading && entries.length === 0 ? (
        <div className="bg-[#221914] border border-[#3D2E25] rounded-md p-6 text-center text-xs font-mono text-[#A8988B]">
          Loading survivor rankings...
        </div>
      ) : entries.length === 0 ? (
        <div className="bg-[#221914] border border-[#3D2E25] rounded-md p-6 text-center text-xs font-mono text-[#A8988B]">
          No survivor records posted yet. Clear a sector to claim Rank #1.
        </div>
      ) : (
        <div className="overflow-x-auto bg-[#221914] border border-[#3D2E25] rounded-md">
          <table className="w-full text-left border-collapse font-mono text-xs tabular-nums">
            <thead>
              <tr className="border-b border-[#2E221B] text-[10px] text-[#A8988B] uppercase">
                <th className="py-2.5 px-3">Rank</th>
                <th className="py-2.5 px-3">Callsign</th>
                <th className="py-2.5 px-3 text-right">High Score</th>
                <th className="py-2.5 px-3 text-right">Cleared</th>
                <th className="py-2.5 px-3 text-right">Kills</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((row, idx) => {
                const isCurrent =
                  currentUsername &&
                  row.username.toLowerCase() === currentUsername.toLowerCase();
                return (
                  <tr
                    key={row.id}
                    className={`border-b border-[#2E221B]/70 last:border-b-0 ${
                      isCurrent ? 'bg-[#FB923C]/12 text-[#F5EDE6]' : 'text-[#D6C7B8]'
                    }`}
                  >
                    <td className="py-2 px-3 font-bold text-[#FB923C]">#{idx + 1}</td>
                    <td className="py-2 px-3 font-sans font-semibold truncate max-w-[140px]">
                      {row.username}
                    </td>
                    <td className="py-2 px-3 text-right font-bold text-[#FDBA74]">
                      {row.high_score.toLocaleString()}
                    </td>
                    <td className="py-2 px-3 text-right text-[#10B981]">
                      {Math.min(10, row.highest_level_cleared)}/10
                    </td>
                    <td className="py-2 px-3 text-right">{row.total_kills.toLocaleString()}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
