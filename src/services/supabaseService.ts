import { createClient, SupabaseClient, User } from '@supabase/supabase-js';
import { PlayerSettings } from '../types';

const FALLBACK_SUPABASE_URL = '';
const FALLBACK_SUPABASE_KEY = '';

const SUPABASE_URL =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || FALLBACK_SUPABASE_URL;
const SUPABASE_ANON_KEY =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || FALLBACK_SUPABASE_KEY;

export const isSupabaseConfigured = Boolean(
  SUPABASE_URL &&
    SUPABASE_ANON_KEY &&
    /^https?:\/\//i.test(SUPABASE_URL) &&
    !SUPABASE_URL.includes('YOUR_SUPABASE')
);

let supabase: SupabaseClient | null = null;
if (isSupabaseConfigured) {
  try {
    supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  } catch {
    supabase = null;
  }
}

export const DEFAULT_PLAYER_SETTINGS: PlayerSettings = {
  ttsEnabled: false,
  ttsVolume: 0.7,
  sfxMuted: false,
  sfxVolume: 0.85,
  musicEnabled: true,
  musicVolume: 0.45,
  sensitivity: 1.0,
  fpsFov: 72,
  graphicsQuality: 'medium',
  viewMode: 'topdown',
  brightness: 1.0,
};

export const DEFAULT_FRESH_PROFILE = {
  coins: 0,
  high_score: 0,
  total_kills: 0,
  highest_level_cleared: 0,
  best_accuracy: 0,
  unlocked_weapons: ['m9-pistol'] as string[],
  settings: { ...DEFAULT_PLAYER_SETTINGS },
};

export interface ProfileRecord {
  id: string;
  username: string;
  coins: number;
  high_score: number;
  total_kills: number;
  highest_level_cleared: number;
  best_accuracy: number;
  unlocked_weapons: string[];
  settings: Partial<PlayerSettings> | null;
}

export interface LeaderboardEntry {
  id: string;
  username: string;
  high_score: number;
  highest_level_cleared: number;
  total_kills: number;
}

function normalizeUnlockedWeapons(raw: unknown): string[] {
  const list = Array.isArray(raw)
    ? raw.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    : [];
  const mapped = list.map((w) => (w === 'pistol' ? 'm9-pistol' : w));
  if (!mapped.includes('m9-pistol')) {
    mapped.unshift('m9-pistol');
  }
  return Array.from(new Set(mapped));
}

export async function getCurrentUser(): Promise<User | null> {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase.auth.getSession();
    if (error) return null;
    return data.session?.user ?? null;
  } catch {
    return null;
  }
}

export function onAuthStateChange(callback: (user: User | null) => void): () => void {
  if (!supabase) return () => {};
  const { data } = supabase.auth.onAuthStateChange((_event, session) => {
    callback(session?.user ?? null);
  });
  return () => data.subscription.unsubscribe();
}

export async function signUpWithEmail(params: {
  username: string;
  email: string;
  password: string;
}): Promise<{ user: User | null; needsConfirmation?: boolean; error?: string }> {
  if (!supabase) {
    return {
      user: null,
      error: 'Cloud accounts are currently unavailable. You can continue as a Guest.',
    };
  }
  const cleanName = params.username.trim().slice(0, 24) || 'Survivor';
  const { data, error } = await supabase.auth.signUp({
    email: params.email.trim(),
    password: params.password,
    options: {
      data: { username: cleanName },
    },
  });

  if (error) {
    return { user: null, error: error.message };
  }

  const user = data.user ?? data.session?.user ?? null;
  if (user && data.session) {
    try {
      await supabase.from('profiles').upsert(
        {
          id: user.id,
          username: cleanName,
          coins: DEFAULT_FRESH_PROFILE.coins,
          high_score: DEFAULT_FRESH_PROFILE.high_score,
          total_kills: DEFAULT_FRESH_PROFILE.total_kills,
          highest_level_cleared: DEFAULT_FRESH_PROFILE.highest_level_cleared,
          unlocked_weapons: [...DEFAULT_FRESH_PROFILE.unlocked_weapons],
          settings: { ...DEFAULT_FRESH_PROFILE.settings },
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id', ignoreDuplicates: true }
      );
    } catch {
      // Profile sync/init will complete via fetchProfile
    }
    return { user };
  }

  return { user, needsConfirmation: true };
}

export async function signInWithEmail(params: {
  email: string;
  password: string;
}): Promise<{ user: User | null; error?: string }> {
  if (!supabase) {
    return {
      user: null,
      error: 'Cloud accounts are currently unavailable. You can continue as a Guest.',
    };
  }
  const { data, error } = await supabase.auth.signInWithPassword({
    email: params.email.trim(),
    password: params.password,
  });

  if (error) {
    return { user: null, error: error.message };
  }
  return { user: data.user ?? data.session?.user ?? null };
}

export async function signOutUser(): Promise<void> {
  if (!supabase) return;
  try {
    await supabase.auth.signOut();
  } catch {
    // ignore signout error
  }
}

export async function fetchProfile(user: User): Promise<ProfileRecord | null> {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    if (error) return null;

    if (!data) {
      const fallbackName =
        (user.user_metadata?.username as string | undefined) ||
        user.email?.split('@')[0] ||
        'Survivor';
      const initial: ProfileRecord = {
        id: user.id,
        username: fallbackName,
        coins: DEFAULT_FRESH_PROFILE.coins,
        high_score: DEFAULT_FRESH_PROFILE.high_score,
        total_kills: DEFAULT_FRESH_PROFILE.total_kills,
        highest_level_cleared: DEFAULT_FRESH_PROFILE.highest_level_cleared,
        best_accuracy: DEFAULT_FRESH_PROFILE.best_accuracy,
        unlocked_weapons: [...DEFAULT_FRESH_PROFILE.unlocked_weapons],
        settings: { ...DEFAULT_FRESH_PROFILE.settings },
      };

      const { error: insertError } = await supabase.from('profiles').upsert(
        {
          id: initial.id,
          username: initial.username,
          coins: initial.coins,
          high_score: initial.high_score,
          total_kills: initial.total_kills,
          highest_level_cleared: initial.highest_level_cleared,
          unlocked_weapons: initial.unlocked_weapons,
          settings: initial.settings,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id', ignoreDuplicates: true }
      );
      if (insertError) return null;

      const { data: createdRow } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .maybeSingle();

      if (createdRow) {
        return {
          id: createdRow.id,
          username: createdRow.username || fallbackName,
          coins: Math.max(0, Number(createdRow.coins) || 0),
          high_score: Math.max(0, Number(createdRow.high_score) || 0),
          total_kills: Math.max(0, Number(createdRow.total_kills) || 0),
          highest_level_cleared: Math.max(0, Number(createdRow.highest_level_cleared) || 0),
          best_accuracy: Math.max(
            0,
            Math.min(100, Number((createdRow as Record<string, unknown>).best_accuracy) || 0)
          ),
          unlocked_weapons: normalizeUnlockedWeapons(createdRow.unlocked_weapons),
          settings: (createdRow.settings as Partial<PlayerSettings>) || {
            ...DEFAULT_PLAYER_SETTINGS,
          },
        };
      }
      return initial;
    }

    return {
      id: data.id,
      username: data.username || 'Survivor',
      coins: Math.max(0, Number(data.coins) || 0),
      high_score: Math.max(0, Number(data.high_score) || 0),
      total_kills: Math.max(0, Number(data.total_kills) || 0),
      highest_level_cleared: Math.max(0, Number(data.highest_level_cleared) || 0),
      best_accuracy: Math.max(
        0,
        Math.min(100, Number((data as Record<string, unknown>).best_accuracy) || 0)
      ),
      unlocked_weapons: normalizeUnlockedWeapons(data.unlocked_weapons),
      settings: (data.settings as Partial<PlayerSettings>) || null,
    };
  } catch {
    return null;
  }
}

export async function syncProfile(
  userId: string,
  payload: Omit<ProfileRecord, 'id' | 'best_accuracy'>
): Promise<boolean> {
  if (!supabase || !userId) return false;
  try {
    const { error } = await supabase.from('profiles').upsert(
      {
        id: userId,
        username: payload.username,
        coins: Math.max(0, Math.round(payload.coins)),
        high_score: Math.max(0, Math.round(payload.high_score)),
        total_kills: Math.max(0, Math.round(payload.total_kills)),
        highest_level_cleared: Math.max(0, Math.round(payload.highest_level_cleared)),
        unlocked_weapons: normalizeUnlockedWeapons(payload.unlocked_weapons),
        settings: payload.settings || {},
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
    return !error;
  } catch {
    return false;
  }
}

export async function fetchTopLeaderboard(
  limit = 10
): Promise<{ entries: LeaderboardEntry[]; error?: string }> {
  if (!supabase) {
    return { entries: [] };
  }
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, username, high_score, highest_level_cleared, total_kills')
      .order('high_score', { ascending: false })
      .limit(limit);

    if (error) {
      return { entries: [], error: error.message };
    }
    return {
      entries: (data || []).map((row) => ({
        id: String(row.id),
        username: String(row.username || 'Survivor'),
        high_score: Number(row.high_score) || 0,
        highest_level_cleared: Number(row.highest_level_cleared) || 0,
        total_kills: Number(row.total_kills) || 0,
      })),
    };
  } catch {
    return { entries: [], error: 'Unable to reach leaderboard.' };
  }
}
