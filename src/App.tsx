import { useCallback, useEffect, useRef, useState } from 'react';
import { User } from '@supabase/supabase-js';
import { Volume2, VolumeX, Mic, MicOff, Loader2, Music } from 'lucide-react';
import { GameEngine } from './game/engine';
import { getLevelConfig } from './game/levels';
import { CORE_WEAPONS, INITIAL_RESERVE_AMMO, MAX_RESERVE_AMMO } from './game/weapons';
import { fetchDirectorPlan, fetchRadioCallout } from './services/geminiService';
import {
  DEFAULT_PLAYER_SETTINGS,
  fetchProfile,
  getCurrentUser,
  isSupabaseConfigured,
  onAuthStateChange,
  signOutUser,
  syncProfile,
} from './services/supabaseService';
import {
  CareerStats,
  DifficultyId,
  GraphicsQuality,
  HudSnapshot,
  MapId,
  PlayerSettings,
  RadioEventType,
  RadioMessage,
  ViewMode,
  WeaponSlotIndex,
} from './types';
import { menuMusic, soundEngine } from './utils/audio';
import { AuthScreen } from './components/AuthScreen';
import { Dashboard } from './components/Dashboard';
import { HudOverlay } from './components/HudOverlay';
import { IntermissionDrawer } from './components/IntermissionDrawer';
import { GameOverOverlay } from './components/GameOverOverlay';
import { VictoryOverlay } from './components/VictoryOverlay';

const INITIAL_HUD: HudSnapshot = {
  screen: 'DASHBOARD',
  viewMode: 'topdown',
  graphicsQuality: 'medium',
  mapId: 'downtown',
  difficulty: 'tactical',
  levelNumber: 1,
  levelCodename: getLevelConfig(1).codename,
  levelBriefing: getLevelConfig(1).briefing,
  killTarget: 12,
  killsThisLevel: 0,
  levelKillCoins: 0,
  lastLevelCoinsBonus: 0,
  boss: null,
  pointerLocked: false,
  sensitivity: 1.0,
  fpsFov: 72,
  brightness: 1.0,
  hitmarkerActive: false,
  crosshairSpread: 1.8,
  hp: 100,
  maxHp: 100,
  wave: 1,
  waveTitle: getLevelConfig(1).codename,
  hazard: 'none',
  enemiesRemaining: 0,
  score: 0,
  coins: 0,
  totalKills: 0,
  shotsFired: 0,
  shotsHit: 0,
  flares: 2,
  dashCooldownRemaining: 0,
  dashCooldownTotal: 2.5,
  activeWeaponIndex: 0,
  weapons: [
    CORE_WEAPONS[0],
    CORE_WEAPONS[1],
    CORE_WEAPONS[2],
    CORE_WEAPONS[3],
  ],
  unlockedWeapons: [true, false, false, false],
  ammoInMag: [
    CORE_WEAPONS[0].magSize,
    CORE_WEAPONS[1].magSize,
    CORE_WEAPONS[2].magSize,
    CORE_WEAPONS[3].magSize,
  ],
  reserveAmmo: [...INITIAL_RESERVE_AMMO],
  maxReserveAmmo: [...MAX_RESERVE_AMMO],
  isReloading: false,
  reloadProgress: 0,
  pickupNotice: null,
  killStreak: 0,
  highScore: 0,
  career: {
    highestUnlockedLevel: 1,
    clearedLevels: {},
    totalKills: 0,
    bestAccuracy: 0,
    highScore: 0,
    coins: 0,
    unlockedWeapons: ['m9-pistol'],
    unlockAll: false,
  },
  directorPlan: null,
  directorLoading: false,
  lastWaveTelemetry: null,
};

function formatClock(): string {
  const now = new Date();
  const m = String(now.getMinutes()).padStart(2, '0');
  const s = String(now.getSeconds()).padStart(2, '0');
  return `${m}:${s}`;
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [radioFeed, setRadioFeed] = useState<RadioMessage[]>([]);
  const [ttsEnabled, setTtsEnabled] = useState(DEFAULT_PLAYER_SETTINGS.ttsEnabled);
  const [ttsVolume, setTtsVolume] = useState(DEFAULT_PLAYER_SETTINGS.ttsVolume);
  const [muted, setMuted] = useState(DEFAULT_PLAYER_SETTINGS.sfxMuted);
  const [sfxVolume, setSfxVolume] = useState(DEFAULT_PLAYER_SETTINGS.sfxVolume);
  const [musicEnabled, setMusicEnabled] = useState(DEFAULT_PLAYER_SETTINGS.musicEnabled ?? true);
  const [musicVolume, setMusicVolume] = useState(DEFAULT_PLAYER_SETTINGS.musicVolume ?? 0.45);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number>(0);

  // Auth & Cloud Sync State
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [hydratedUserId, setHydratedUserId] = useState<string | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileUsername, setProfileUsername] = useState<string | null>(null);
  const [guestMode, setGuestMode] = useState(false);
  const [authChecking, setAuthChecking] = useState(isSupabaseConfigured);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<'idle' | 'saving' | 'synced' | 'error'>(
    'idle'
  );

  // Dashboard selection state
  const [selectedLevel, setSelectedLevel] = useState<number>(1);
  const [selectedMap, setSelectedMap] = useState<MapId>('downtown');
  const [selectedDifficulty, setSelectedDifficulty] = useState<DifficultyId>('tactical');
  const [selectedWeaponIndex, setSelectedWeaponIndex] = useState<0 | 1 | 2 | 3>(0);
  const [confirmQuit, setConfirmQuit] = useState(false);

  const ttsRef = useRef(ttsEnabled);
  ttsRef.current = ttsEnabled;
  const ttsVolumeRef = useRef(ttsVolume);
  ttsVolumeRef.current = ttsVolume;
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const sfxVolumeRef = useRef(sfxVolume);
  sfxVolumeRef.current = sfxVolume;
  const musicEnabledRef = useRef(musicEnabled);
  musicEnabledRef.current = musicEnabled;
  const musicVolumeRef = useRef(musicVolume);
  musicVolumeRef.current = musicVolume;
  const hudRef = useRef(hud);
  hudRef.current = hud;
  const userRef = useRef(currentUser);
  userRef.current = currentUser;
  const hydratedUserIdRef = useRef<string | null>(hydratedUserId);
  hydratedUserIdRef.current = hydratedUserId;
  const hydratingUserIdRef = useRef<string | null>(null);
  const guestModeRef = useRef(guestMode);
  guestModeRef.current = guestMode;
  const usernameRef = useRef(profileUsername);
  usernameRef.current = profileUsername;
  const hydrationSeqRef = useRef(0);
  const prevShouldPlayMenuMusicRef = useRef<boolean | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 2000);
  }, []);

  const applyAudioFromSettings = useCallback((s: Partial<PlayerSettings> | null | undefined) => {
    const nextTts =
      typeof s?.ttsEnabled === 'boolean' ? s.ttsEnabled : DEFAULT_PLAYER_SETTINGS.ttsEnabled;
    const nextTtsVol =
      typeof s?.ttsVolume === 'number'
        ? Math.max(0, Math.min(1, s.ttsVolume))
        : DEFAULT_PLAYER_SETTINGS.ttsVolume;
    const nextMuted =
      typeof s?.sfxMuted === 'boolean' ? s.sfxMuted : DEFAULT_PLAYER_SETTINGS.sfxMuted;
    const nextSfxVol =
      typeof s?.sfxVolume === 'number'
        ? Math.max(0, Math.min(1, s.sfxVolume))
        : DEFAULT_PLAYER_SETTINGS.sfxVolume;
    const nextMusicEnabled =
      typeof s?.musicEnabled === 'boolean'
        ? s.musicEnabled
        : (DEFAULT_PLAYER_SETTINGS.musicEnabled ?? true);
    const nextMusicVol =
      typeof s?.musicVolume === 'number'
        ? Math.max(0, Math.min(1, s.musicVolume))
        : (DEFAULT_PLAYER_SETTINGS.musicVolume ?? 0.45);

    setTtsEnabled(nextTts);
    ttsRef.current = nextTts;
    setTtsVolume(nextTtsVol);
    ttsVolumeRef.current = nextTtsVol;
    setMuted(nextMuted);
    mutedRef.current = nextMuted;
    soundEngine.setMuted(nextMuted);
    setSfxVolume(nextSfxVol);
    sfxVolumeRef.current = nextSfxVol;
    soundEngine.setVolume(nextSfxVol);

    setMusicEnabled(nextMusicEnabled);
    musicEnabledRef.current = nextMusicEnabled;
    menuMusic.setEnabled(nextMusicEnabled);
    setMusicVolume(nextMusicVol);
    musicVolumeRef.current = nextMusicVol;
    menuMusic.setVolume(nextMusicVol);

    if (nextMuted && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const resetAllToFreshState = useCallback(
    (nextUser: User | null = null) => {
      hydratedUserIdRef.current = null;
      hydratingUserIdRef.current = null;
      setHydratedUserId(null);
      userRef.current = nextUser;
      setCurrentUser(nextUser);
      usernameRef.current = null;
      setProfileUsername(null);
      guestModeRef.current = false;
      setGuestMode(false);
      setCloudSyncStatus('idle');
      setSelectedLevel(1);
      const map1 = getLevelConfig(1).defaultMap;
      setSelectedMap(map1);
      setSelectedDifficulty('tactical');
      setSelectedWeaponIndex(0);
      setConfirmQuit(false);
      setRadioFeed([]);
      setToastMessage(null);
      applyAudioFromSettings(DEFAULT_PLAYER_SETTINGS);
      engineRef.current?.resetCareerToFresh();
      engineRef.current?.setPreviewMap(map1);
    },
    [applyAudioFromSettings]
  );

  const buildCurrentSettings = useCallback(
    (overrides?: Partial<PlayerSettings>): PlayerSettings => {
      const h = hudRef.current;
      return {
        ttsEnabled: overrides?.ttsEnabled ?? ttsRef.current,
        ttsVolume: overrides?.ttsVolume ?? ttsVolumeRef.current,
        sfxMuted: overrides?.sfxMuted ?? mutedRef.current,
        sfxVolume: overrides?.sfxVolume ?? sfxVolumeRef.current,
        musicEnabled: overrides?.musicEnabled ?? musicEnabledRef.current,
        musicVolume: overrides?.musicVolume ?? musicVolumeRef.current,
        sensitivity: overrides?.sensitivity ?? h.sensitivity,
        fpsFov: overrides?.fpsFov ?? h.fpsFov,
        graphicsQuality: overrides?.graphicsQuality ?? h.graphicsQuality,
        viewMode: overrides?.viewMode ?? h.viewMode,
        brightness: overrides?.brightness ?? h.brightness,
      };
    },
    []
  );

  const handleCareerSync = useCallback(
    async (career: CareerStats) => {
      const user = userRef.current;
      if (!user || !isSupabaseConfigured) return;
      if (!hydratedUserIdRef.current || hydratedUserIdRef.current !== user.id) return;
      if (guestModeRef.current) return;

      const fallbackName =
        usernameRef.current ||
        (user.user_metadata?.username as string | undefined) ||
        user.email?.split('@')[0] ||
        'Survivor';
      setCloudSyncStatus('saving');
      const ok = await syncProfile(user.id, {
        username: fallbackName,
        coins: career.coins,
        high_score: career.highScore,
        total_kills: career.totalKills,
        highest_level_cleared: Object.keys(career.clearedLevels).length,
        unlocked_weapons: career.unlockedWeapons,
        settings: career.settings || buildCurrentSettings(),
      });
      setCloudSyncStatus(ok ? 'synced' : 'error');
    },
    [buildCurrentSettings]
  );

  const commitCareerSettings = useCallback(
    (overrides?: Partial<PlayerSettings>) => {
      engineRef.current?.updateCareerSettings(buildCurrentSettings(overrides));
    },
    [buildCurrentSettings]
  );

  const hydrateFromUser = useCallback(
    async (user: User | null) => {
      if (!user) {
        ++hydrationSeqRef.current;
        resetAllToFreshState(null);
        setProfileLoading(false);
        return;
      }

      if (
        (hydratedUserIdRef.current === user.id && userRef.current?.id === user.id) ||
        hydratingUserIdRef.current === user.id
      ) {
        return;
      }

      const seq = ++hydrationSeqRef.current;
      resetAllToFreshState(user);
      hydratingUserIdRef.current = user.id;
      setProfileLoading(true);
      setCloudSyncStatus('saving');

      const profile = await fetchProfile(user);
      if (hydrationSeqRef.current !== seq) return;
      hydratingUserIdRef.current = null;

      if (!profile) {
        setCloudSyncStatus('error');
        setProfileLoading(false);
        return;
      }

      const syncedSettings = engineRef.current?.hydrateProfile(profile);
      usernameRef.current = profile.username;
      setProfileUsername(profile.username);

      const startLvl = Math.min(10, Math.max(1, (profile.highest_level_cleared || 0) + 1));
      const startMap = getLevelConfig(startLvl).defaultMap;
      setSelectedLevel(startLvl);
      setSelectedMap(startMap);
      engineRef.current?.setPreviewMap(startMap);
      setSelectedWeaponIndex(0);

      applyAudioFromSettings(syncedSettings);

      hydratedUserIdRef.current = user.id;
      setHydratedUserId(user.id);
      setProfileLoading(false);
      setCloudSyncStatus('synced');
    },
    [applyAudioFromSettings, resetAllToFreshState]
  );

  const pushRadioMessage = useCallback((text: string, urgent = false) => {
    const entry: RadioMessage = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: formatClock(),
      text,
      urgent,
    };
    setRadioFeed((prev) => [entry, ...prev].slice(0, 6));
    soundEngine.playRadioSquelch();

    if (
      ttsRef.current &&
      !mutedRef.current &&
      ttsVolumeRef.current > 0.01 &&
      typeof window !== 'undefined' &&
      'speechSynthesis' in window
    ) {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.rate = 1.06;
        utter.pitch = 0.88;
        utter.volume = ttsVolumeRef.current;
        window.speechSynthesis.speak(utter);
      } catch {
        // Ignore TTS errors in unsupported environments
      }
    }
  }, []);

  const handleRadioEvent = useCallback(
    (params: {
      event: RadioEventType;
      wave: number;
      healthPercent: number;
      weaponName?: string;
      killStreak?: number;
      hazard?: HudSnapshot['hazard'];
    }) => {
      fetchRadioCallout(params).then((callout) => {
        const urgent = params.event === 'low_hp' || params.event === 'brute_spawn';
        pushRadioMessage(callout, urgent);
      });
    },
    [pushRadioMessage]
  );

  const handleToggleTts = useCallback(() => {
    const next = !ttsRef.current;
    setTtsEnabled(next);
    ttsRef.current = next;
    if (!next && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    engineRef.current?.updateCareerSettings(buildCurrentSettings({ ttsEnabled: next }));
    showToast(next ? 'AI VOICE: ON' : 'AI VOICE: OFF');
  }, [buildCurrentSettings, showToast]);

  const handleToggleMute = useCallback(() => {
    const next = !mutedRef.current;
    setMuted(next);
    mutedRef.current = next;
    soundEngine.setMuted(next);
    if (next && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    engineRef.current?.updateCareerSettings(buildCurrentSettings({ sfxMuted: next }));
    showToast(next ? 'MASTER SFX: MUTED' : 'MASTER SFX: ON');
  }, [buildCurrentSettings, showToast]);

  const handleToggleMusic = useCallback(() => {
    const next = !musicEnabledRef.current;
    setMusicEnabled(next);
    musicEnabledRef.current = next;
    menuMusic.setEnabled(next);
    if (next) {
      void menuMusic.unlockFromUserGesture(0.9);
    }
    engineRef.current?.updateCareerSettings(buildCurrentSettings({ musicEnabled: next }));
    showToast(next ? 'MENU MUSIC: ON' : 'MENU MUSIC: OFF');
  }, [buildCurrentSettings, showToast]);

  useEffect(() => {
    soundEngine.setMuted(DEFAULT_PLAYER_SETTINGS.sfxMuted);
    soundEngine.setVolume(DEFAULT_PLAYER_SETTINGS.sfxVolume);
    menuMusic.setEnabled(DEFAULT_PLAYER_SETTINGS.musicEnabled ?? true);
    menuMusic.setVolume(DEFAULT_PLAYER_SETTINGS.musicVolume ?? 0.45);

    const mountEl = mountRef.current;
    if (!mountEl) return;

    const engine = new GameEngine(mountEl, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onWaveCleared: (telemetry, nextWave) => {
        engine.setDirectorLoading(true);
        fetchDirectorPlan(telemetry, nextWave).then((plan) => {
          engine.setDirectorPlan(plan);
        });
      },
      onRadioEvent: handleRadioEvent,
      onCareerSync: (career) => {
        void handleCareerSync(career);
      },
      onToggleTtsHotkey: handleToggleTts,
      onToggleMuteHotkey: handleToggleMute,
    });

    engineRef.current = engine;
    engine.start();

    let unsubscribeAuth = () => {};
    if (isSupabaseConfigured) {
      getCurrentUser()
        .then((user) => {
          if (user) return hydrateFromUser(user);
        })
        .finally(() => {
          setAuthChecking(false);
        });
      unsubscribeAuth = onAuthStateChange((user) => {
        if (!user) {
          void hydrateFromUser(null);
          return;
        }
        if (hydratedUserIdRef.current !== user.id) {
          void hydrateFromUser(user);
        }
      });
    } else {
      setAuthChecking(false);
    }

    return () => {
      unsubscribeAuth();
      window.clearTimeout(toastTimerRef.current);
      menuMusic.fadeOutAndSuspend(0.1);
      engine.destroy();
      engineRef.current = null;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [handleCareerSync, handleRadioEvent, handleToggleMute, handleToggleTts, hydrateFromUser]);

  // One-time browser autoplay unlock on first pointer/keyboard interaction
  useEffect(() => {
    if (menuMusic.isUnlocked()) return;

    const unlock = () => {
      const screen = hudRef.current.screen;
      const inMenu =
        screen === 'DASHBOARD' || screen === 'GAME_OVER' || screen === 'CAMPAIGN_VICTORY';
      if (inMenu) {
        menuMusic.fadeIn(1.5);
      }
      void menuMusic.unlockFromUserGesture(inMenu ? 1.5 : 0).then((ok) => {
        if (ok) {
          window.removeEventListener('pointerdown', unlock, true);
          window.removeEventListener('keydown', unlock, true);
        }
      });
    };

    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);
    return () => {
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
    };
  }, []);

  // Continuous menu music across Auth -> Dashboard, smooth fade-out into PLAYING, fade-in on return
  useEffect(() => {
    const shouldPlayMenuMusic =
      hud.screen === 'DASHBOARD' ||
      hud.screen === 'GAME_OVER' ||
      hud.screen === 'CAMPAIGN_VICTORY';

    if (prevShouldPlayMenuMusicRef.current === shouldPlayMenuMusic) {
      return;
    }
    prevShouldPlayMenuMusicRef.current = shouldPlayMenuMusic;

    if (shouldPlayMenuMusic) {
      menuMusic.fadeIn(1.5);
    } else {
      menuMusic.fadeOutAndSuspend(1.2);
    }
  }, [hud.screen]);

  useEffect(() => {
    if (hud.screen !== 'PAUSED' && confirmQuit) {
      setConfirmQuit(false);
    }
  }, [hud.screen, confirmQuit]);

  const getRadarSnapshot = useCallback(() => {
    return engineRef.current?.getRadarSnapshot() ?? null;
  }, []);

  const handleSelectLevel = (lvl: number) => {
    setSelectedLevel(lvl);
    const defMap = getLevelConfig(lvl).defaultMap;
    setSelectedMap(defMap);
    engineRef.current?.setPreviewMap(defMap);
  };

  const handleSelectMap = (mapId: MapId) => {
    setSelectedMap(mapId);
    engineRef.current?.setPreviewMap(mapId);
  };

  const handlePurchaseWeapon = (weaponId: string) => {
    const res = engineRef.current?.purchaseWeapon(weaponId);
    if (res && !res.ok && res.error) {
      showToast(res.error.toUpperCase());
      return;
    }
    const idx = CORE_WEAPONS.findIndex((w) => w.id === weaponId);
    if (idx >= 0 && idx <= 3) {
      setSelectedWeaponIndex(idx as 0 | 1 | 2 | 3);
    }
  };

  const handleDeployFromDashboard = () => {
    setRadioFeed([]);
    setConfirmQuit(false);
    engineRef.current?.launchLevel({
      level: selectedLevel,
      mapId: selectedMap,
      difficulty: selectedDifficulty,
      startingWeaponIndex: selectedWeaponIndex,
      viewMode: hud.viewMode,
    });
  };

  const handlePlayAgainLevel1 = () => {
    setRadioFeed([]);
    setConfirmQuit(false);
    setSelectedLevel(1);
    const map1 = getLevelConfig(1).defaultMap;
    setSelectedMap(map1);
    const fallbackWeapon =
      selectedWeaponIndex === 0 ||
      hud.career.unlockedWeapons.includes(CORE_WEAPONS[selectedWeaponIndex].id)
        ? selectedWeaponIndex
        : 0;
    engineRef.current?.launchLevel({
      level: 1,
      mapId: map1,
      difficulty: selectedDifficulty,
      startingWeaponIndex: fallbackWeapon,
      viewMode: hud.viewMode,
    });
  };

  const handleQuitToDashboard = () => {
    setConfirmQuit(false);
    setRadioFeed([]);
    const targetLevel = Math.min(10, hud.career.highestUnlockedLevel || 1);
    setSelectedLevel(targetLevel);
    const defMap = getLevelConfig(targetLevel).defaultMap;
    setSelectedMap(defMap);
    engineRef.current?.setPreviewMap(defMap);
    engineRef.current?.quitToDashboard();
  };

  const handleRetryLevel = () => {
    setRadioFeed([]);
    engineRef.current?.retryCurrentLevel();
  };

  const handleTogglePause = () => {
    setConfirmQuit(false);
    if (hud.screen === 'PAUSED') {
      commitCareerSettings();
    }
    engineRef.current?.togglePause();
  };

  const handleTtsVolumeChange = (val: number) => {
    const clamped = Math.max(0, Math.min(1, val));
    setTtsVolume(clamped);
    ttsVolumeRef.current = clamped;
  };

  const handleSfxVolumeChange = (val: number) => {
    const clamped = Math.max(0, Math.min(1, val));
    setSfxVolume(clamped);
    sfxVolumeRef.current = clamped;
    soundEngine.setVolume(clamped);
  };

  const handleMusicVolumeChange = (val: number) => {
    const clamped = Math.max(0, Math.min(1, val));
    setMusicVolume(clamped);
    musicVolumeRef.current = clamped;
    menuMusic.setVolume(clamped);
  };

  const handleSwitchWeapon = (idx: WeaponSlotIndex) => {
    engineRef.current?.switchWeapon(idx);
  };

  const handleDeployNextLevel = () => {
    engineRef.current?.deployNextLevel();
  };

  const handleSelectViewMode = (mode: ViewMode) => {
    engineRef.current?.setViewMode(mode);
    commitCareerSettings({ viewMode: mode });
  };

  const handleToggleViewMode = () => {
    const nextMode: ViewMode = hud.viewMode === 'topdown' ? 'fps' : 'topdown';
    engineRef.current?.toggleViewMode();
    commitCareerSettings({ viewMode: nextMode });
  };

  const handleSensitivityChange = (val: number) => {
    engineRef.current?.setSensitivity(val);
  };

  const handleFovChange = (val: number) => {
    engineRef.current?.setFpsFov(val);
  };

  const handleBrightnessChange = (val: number) => {
    engineRef.current?.setBrightness(val);
  };

  const handleQualityChange = (quality: GraphicsQuality) => {
    engineRef.current?.setGraphicsQuality(quality);
    commitCareerSettings({ graphicsQuality: quality });
  };

  const handleToggleUnlockAll = () => {
    engineRef.current?.setUnlockAll(!hud.career.unlockAll);
  };

  const handleContinueAsGuest = () => {
    hydrationSeqRef.current++;
    resetAllToFreshState(null);
    guestModeRef.current = true;
    setGuestMode(true);
    const guestSettings = engineRef.current?.enterGuestMode();
    applyAudioFromSettings(guestSettings);
  };

  const handleOpenSignIn = () => {
    hydrationSeqRef.current++;
    resetAllToFreshState(null);
  };

  const handleSignOut = async () => {
    hydrationSeqRef.current++;
    resetAllToFreshState(null);
    setProfileLoading(false);
    await signOutUser();
  };

  const profileLoadFailed =
    !authChecking &&
    !profileLoading &&
    Boolean(currentUser && hydratedUserId !== currentUser.id);
  const isWaitingForHydration = authChecking || profileLoading;
  const showAuthGate =
    hud.screen === 'DASHBOARD' &&
    !isWaitingForHydration &&
    !profileLoadFailed &&
    !currentUser &&
    !guestMode;
  const canShowDashboard =
    hud.screen === 'DASHBOARD' &&
    !isWaitingForHydration &&
    ((currentUser !== null && hydratedUserId === currentUser.id) || guestMode);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#070709]">
      <div
        ref={mountRef}
        className={`w-full h-full ${hud.screen === 'PLAYING' ? 'cursor-crosshair' : 'cursor-default'}`}
      />

      {hud.screen === 'DASHBOARD' && isWaitingForHydration && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#17110D]/72">
          <div className="bg-[#17110D]/95 border border-[#3D2E25] rounded-md px-5 py-3 flex items-center gap-3 text-xs font-mono text-[#FDBA74] shadow-xl">
            <Loader2 className="w-4 h-4 animate-spin text-[#FB923C]" />
            <span>Loading survivor profile...</span>
          </div>
        </div>
      )}

      {hud.screen === 'DASHBOARD' && profileLoadFailed && currentUser && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#17110D]/80 p-4">
          <div className="w-full max-w-sm bg-[#17110D] border border-[#3D2E25] rounded-lg p-6 text-center space-y-4 shadow-2xl">
            <p className="text-sm font-mono text-[#FCA5A5]">
              Unable to load your survivor profile from the cloud.
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  void hydrateFromUser(currentUser);
                }}
                className="px-4 py-2 bg-[#FB923C] hover:bg-[#FDBA74] text-[#17110D] text-xs font-mono font-bold rounded-sm cursor-pointer"
              >
                Retry
              </button>
              <button
                type="button"
                onClick={() => {
                  void handleSignOut();
                }}
                className="px-4 py-2 bg-[#221914] hover:bg-[#2E221B] border border-[#3D2E25] text-[#D6C7B8] text-xs font-mono rounded-sm cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {showAuthGate && (
        <AuthScreen
          musicEnabled={musicEnabled}
          onToggleMusic={handleToggleMusic}
          onAuthSuccess={(user) => {
            void hydrateFromUser(user);
          }}
          onContinueAsGuest={handleContinueAsGuest}
        />
      )}

      {canShowDashboard && (
        <Dashboard
          career={hud.career}
          selectedLevel={selectedLevel}
          selectedMap={selectedMap}
          selectedDifficulty={selectedDifficulty}
          selectedWeaponIndex={selectedWeaponIndex}
          viewMode={hud.viewMode}
          graphicsQuality={hud.graphicsQuality}
          muted={muted}
          musicEnabled={musicEnabled}
          currentUser={currentUser}
          profileUsername={profileUsername}
          cloudSyncStatus={cloudSyncStatus}
          onSelectLevel={handleSelectLevel}
          onSelectMap={handleSelectMap}
          onSelectDifficulty={setSelectedDifficulty}
          onSelectWeapon={setSelectedWeaponIndex}
          onPurchaseWeapon={handlePurchaseWeapon}
          onSelectViewMode={handleSelectViewMode}
          onSelectQuality={handleQualityChange}
          onToggleMute={handleToggleMute}
          onToggleMusic={handleToggleMusic}
          onToggleUnlockAll={handleToggleUnlockAll}
          onOpenSignIn={handleOpenSignIn}
          onSignOut={() => {
            void handleSignOut();
          }}
          onDeploy={handleDeployFromDashboard}
        />
      )}

      {(hud.screen === 'PLAYING' || hud.screen === 'PAUSED') && (
        <HudOverlay
          hud={hud}
          radioFeed={radioFeed}
          ttsEnabled={ttsEnabled}
          muted={muted}
          toastMessage={toastMessage}
          getRadarSnapshot={getRadarSnapshot}
          onToggleTts={handleToggleTts}
          onToggleMute={handleToggleMute}
          onPause={handleTogglePause}
          onToggleViewMode={handleToggleViewMode}
          onSwitchWeapon={handleSwitchWeapon}
        />
      )}

      {hud.screen === 'PAUSED' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#17110D]/82 p-4 md:p-6">
          <div className="w-full max-w-md max-h-[92vh] overflow-y-auto custom-scrollbar bg-[#17110D] border border-[#3D2E25] rounded-lg p-6 md:p-7 shadow-2xl">
            <div className="text-center">
              <p className="text-xs font-mono text-[#FB923C]">
                LVL {String(hud.levelNumber).padStart(2, '0')} · {hud.levelCodename}
              </p>
              <h2 className="font-display text-4xl font-bold text-[#F5EDE6] mt-1">
                PAUSED · LIVE SETTINGS
              </h2>
              <p className="text-xs text-[#A8988B] mt-1.5">
                Press P, O, or Esc to resume{hud.viewMode === 'fps' ? ' and lock aim' : ''}.
              </p>
            </div>

            <div className="mt-5 space-y-4 border-t border-b border-[#2E221B] py-4">
              {/* Audio & Watchtower AI Voice */}
              <div className="space-y-3 bg-[#221914] border border-[#3D2E25] rounded-md p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono text-[#D6C7B8]">
                    Watchtower AI Voice [T / M]
                  </span>
                  <button
                    type="button"
                    onClick={handleToggleTts}
                    className={`px-3 py-1 text-xs font-mono rounded-sm border transition-colors cursor-pointer flex items-center gap-1.5 ${
                      ttsEnabled
                        ? 'bg-[#FB923C] border-[#FB923C] text-[#17110D] font-bold'
                        : 'bg-[#17110D] border-[#3D2E25] text-[#A8988B] hover:text-[#F5EDE6]'
                    }`}
                  >
                    {ttsEnabled ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                    {ttsEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] font-mono mb-1 tabular-nums">
                    <span className="text-[#A8988B]">AI Voice Volume</span>
                    <span className="text-[#FDBA74]">{Math.round(ttsVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={ttsVolume}
                    onChange={(e) => handleTtsVolumeChange(parseFloat(e.target.value))}
                    onPointerUp={() => commitCareerSettings()}
                    onKeyUp={() => commitCareerSettings()}
                    className="w-full accent-[#FB923C] cursor-pointer"
                  />
                </div>

                <div className="pt-2 border-t border-[#2E221B] flex items-center justify-between gap-2">
                  <span className="text-xs font-mono text-[#D6C7B8]">Master SFX [N]</span>
                  <button
                    type="button"
                    onClick={handleToggleMute}
                    className={`px-3 py-1 text-xs font-mono rounded-sm border transition-colors cursor-pointer flex items-center gap-1.5 ${
                      !muted
                        ? 'bg-[#10B981]/20 border-[#10B981] text-[#A7F3D0] font-bold'
                        : 'bg-[#EF4444]/20 border-[#EF4444] text-[#FCA5A5] font-bold'
                    }`}
                  >
                    {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                    {muted ? 'MUTED' : 'ACTIVE'}
                  </button>
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] font-mono mb-1 tabular-nums">
                    <span className="text-[#A8988B]">Master SFX Volume</span>
                    <span className="text-[#FDBA74]">{Math.round(sfxVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={sfxVolume}
                    onChange={(e) => handleSfxVolumeChange(parseFloat(e.target.value))}
                    onPointerUp={() => commitCareerSettings()}
                    onKeyUp={() => commitCareerSettings()}
                    className="w-full accent-[#FB923C] cursor-pointer"
                  />
                </div>

                <div className="pt-2 border-t border-[#2E221B] flex items-center justify-between gap-2">
                  <span className="text-xs font-mono text-[#D6C7B8]">Menu Music</span>
                  <button
                    type="button"
                    onClick={handleToggleMusic}
                    className={`px-3 py-1 text-xs font-mono rounded-sm border transition-colors cursor-pointer flex items-center gap-1.5 ${
                      musicEnabled
                        ? 'bg-[#FB923C] border-[#FB923C] text-[#17110D] font-bold'
                        : 'bg-[#17110D] border-[#3D2E25] text-[#A8988B] hover:text-[#F5EDE6]'
                    }`}
                  >
                    <Music className="w-3.5 h-3.5" />
                    {musicEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] font-mono mb-1 tabular-nums">
                    <span className="text-[#A8988B]">Menu Music Volume</span>
                    <span className="text-[#FDBA74]">{Math.round(musicVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={musicVolume}
                    onChange={(e) => handleMusicVolumeChange(parseFloat(e.target.value))}
                    onPointerUp={() => commitCareerSettings()}
                    onKeyUp={() => commitCareerSettings()}
                    className="w-full accent-[#FB923C] cursor-pointer"
                  />
                </div>
              </div>

              {/* Camera Mode */}
              <div>
                <div className="flex items-center justify-between text-xs font-mono mb-2">
                  <span className="text-[#A8988B]">Camera Mode</span>
                  <span className="text-[#FDBA74]">[V]</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#221914] border border-[#3D2E25] rounded-md">
                  <button
                    type="button"
                    onClick={() => handleSelectViewMode('topdown')}
                    className={`py-1.5 text-xs font-mono rounded-sm transition-colors cursor-pointer ${
                      hud.viewMode === 'topdown'
                        ? 'bg-[#FB923C] text-[#17110D] font-bold'
                        : 'text-[#A8988B] hover:text-[#F5EDE6]'
                    }`}
                  >
                    Top-Down
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectViewMode('fps')}
                    className={`py-1.5 text-xs font-mono rounded-sm transition-colors cursor-pointer ${
                      hud.viewMode === 'fps'
                        ? 'bg-[#FB923C] text-[#17110D] font-bold'
                        : 'text-[#A8988B] hover:text-[#F5EDE6]'
                    }`}
                  >
                    First-Person
                  </button>
                </div>
              </div>

              {/* FPS FOV & Mouse Sensitivity */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between text-xs font-mono mb-1.5 tabular-nums">
                    <span className="text-[#A8988B]">FPS FOV</span>
                    <span className="text-[#FDBA74]">{hud.fpsFov}°</span>
                  </div>
                  <input
                    type="range"
                    min={65}
                    max={100}
                    step={1}
                    value={hud.fpsFov}
                    onChange={(e) => handleFovChange(parseInt(e.target.value, 10))}
                    onPointerUp={() => commitCareerSettings()}
                    onKeyUp={() => commitCareerSettings()}
                    className="w-full accent-[#FB923C] cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs font-mono mb-1.5 tabular-nums">
                    <span className="text-[#A8988B]">Mouse Sens</span>
                    <span className="text-[#FDBA74]">{hud.sensitivity.toFixed(1)}×</span>
                  </div>
                  <input
                    type="range"
                    min={0.3}
                    max={2.5}
                    step={0.1}
                    value={hud.sensitivity}
                    onChange={(e) => handleSensitivityChange(parseFloat(e.target.value))}
                    onPointerUp={() => commitCareerSettings()}
                    onKeyUp={() => commitCareerSettings()}
                    className="w-full accent-[#FB923C] cursor-pointer"
                  />
                </div>
              </div>

              {/* Scene Brightness */}
              <div>
                <div className="flex items-center justify-between text-xs font-mono mb-1.5 tabular-nums">
                  <span className="text-[#A8988B]">Brightness</span>
                  <span className="text-[#FDBA74]">{hud.brightness.toFixed(2)}×</span>
                </div>
                <input
                  type="range"
                  min={0.8}
                  max={1.8}
                  step={0.05}
                  value={hud.brightness}
                  onChange={(e) => handleBrightnessChange(parseFloat(e.target.value))}
                  onPointerUp={() => commitCareerSettings()}
                  onKeyUp={() => commitCareerSettings()}
                  className="w-full accent-[#FB923C] cursor-pointer"
                />
              </div>

              {/* Graphics Quality */}
              <div>
                <div className="flex items-center justify-between text-xs font-mono mb-2">
                  <span className="text-[#A8988B]">Graphics Quality</span>
                  <span className="text-[#FDBA74] uppercase">{hud.graphicsQuality}</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#221914] border border-[#3D2E25] rounded-md">
                  {(['low', 'medium', 'high'] as GraphicsQuality[]).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => handleQualityChange(preset)}
                      className={`py-1.5 text-xs font-mono capitalize rounded-sm transition-colors cursor-pointer ${
                        hud.graphicsQuality === preset
                          ? 'bg-[#FB923C] text-[#17110D] font-bold'
                          : 'text-[#A8988B] hover:text-[#F5EDE6]'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handleTogglePause}
                className="w-full py-2.5 bg-[#FB923C] hover:bg-[#FDBA74] text-[#17110D] font-semibold rounded-md transition-colors cursor-pointer"
              >
                Resume {hud.viewMode === 'fps' ? '& Lock Aim' : ''}
              </button>
              <button
                type="button"
                onClick={handleRetryLevel}
                className="w-full py-2.5 bg-[#221914] hover:bg-[#2E221B] border border-[#3D2E25] text-[#F5EDE6] text-sm font-medium rounded-md transition-colors cursor-pointer"
              >
                Restart Level
              </button>

              {!confirmQuit ? (
                <button
                  type="button"
                  onClick={() => setConfirmQuit(true)}
                  className="w-full py-2.5 bg-[#17110D] hover:bg-[#221914] border border-[#3D2E25] text-[#FCA5A5] text-xs font-mono rounded-md transition-colors cursor-pointer"
                >
                  QUIT TO DASHBOARD
                </button>
              ) : (
                <div className="p-2.5 bg-[#221914] border border-[#EF4444]/60 rounded-md space-y-2">
                  <p className="text-xs text-center text-[#FCA5A5] font-mono">
                    Abandon current sector run?
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmQuit(false)}
                      className="py-1.5 bg-[#17110D] border border-[#3D2E25] text-[#D6C7B8] text-xs font-mono rounded-sm cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleQuitToDashboard}
                      className="py-1.5 bg-[#EF4444] hover:bg-[#F87171] text-[#17110D] text-xs font-mono font-bold rounded-sm cursor-pointer"
                    >
                      Confirm Quit
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {hud.screen === 'LEVEL_CLEAR' && (
        <IntermissionDrawer
          hud={hud}
          onPurchaseWeapon={handlePurchaseWeapon}
          onDeployNextLevel={handleDeployNextLevel}
          onSaveAndQuit={handleQuitToDashboard}
        />
      )}

      {hud.screen === 'CAMPAIGN_VICTORY' && (
        <VictoryOverlay
          hud={hud}
          onPlayAgain={handlePlayAgainLevel1}
          onReturnDashboard={handleQuitToDashboard}
        />
      )}

      {hud.screen === 'GAME_OVER' && (
        <GameOverOverlay
          hud={hud}
          onRetry={handleRetryLevel}
          onQuitToDashboard={handleQuitToDashboard}
        />
      )}
    </div>
  );
}
