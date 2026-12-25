import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import {
  BossHudState,
  CareerStats,
  DifficultyId,
  DirectorPlan,
  DropKind,
  GameScreenState,
  GraphicsQuality,
  HazardType,
  HudSnapshot,
  MapId,
  PlayerSettings,
  RadarSnapshot,
  RadioEventType,
  ViewMode,
  WaveTelemetry,
  WeaponSlotIndex,
  WeaponSpec,
  ZombieKind,
} from '../types';
import {
  DEFAULT_FRESH_PROFILE,
  DEFAULT_PLAYER_SETTINGS,
  ProfileRecord,
} from '../services/supabaseService';
import { soundEngine } from '../utils/audio';
import { createPbrTextureBundle, PbrTextureBundle } from '../utils/textures';
import { DIFFICULTIES, pickHigherDifficulty } from './difficulty';
import { getLevelConfig } from './levels';
import { buildMapScene, BuiltMapHandle, MAP_DEFINITIONS } from './maps';
import {
  createDropGroup,
  createFlareGroup,
  createFpsWeaponRig,
  createPlayerGroup,
  createZombieGroup,
  FpsWeaponRig,
  ObstacleDef,
  PlayerMeshRig,
  toSimX,
  toSimY,
  toWorldX,
  toWorldZ,
  WORLD_H,
  WORLD_SCALE,
  WORLD_W,
  ZombieRig,
} from './models';
import {
  AMMO_DROP_AMOUNTS,
  CORE_WEAPONS,
  INITIAL_RESERVE_AMMO,
  MAX_RESERVE_AMMO,
  WEAPON_UNLOCK_PRICES,
} from './weapons';

const PLAYER_RADIUS = 16;
const FPS_FOV_DEG = DEFAULT_PLAYER_SETTINGS.fpsFov;
const TOPDOWN_FOV_DEG = 46;
const GUEST_PROFILE_KEY = 'dead_frequency_guest_profile';

const MAX_RAIN = 1500;
const MAX_PARTICLES = 240;
const MAX_SHELLS = 70;
const MAX_BLOOD_DECALS = 90;
const MAX_FLARE_LIGHTS = 4;

// Pre-allocated scratch math objects (zero per-frame GC)
const _v3B = new THREE.Vector3();
const _v3A = new THREE.Vector3();
const _m4 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _scaleV = new THREE.Vector3();
const _colScratch = new THREE.Color();
const _ndc = new THREE.Vector2();
const _aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.1);
const _upAxis = new THREE.Vector3(0, 1, 0);

const VignetteDamageShader = {
  uniforms: {
    tDiffuse: { value: null },
    uDamagePulse: { value: 0.0 },
    uChromatic: { value: 0.0012 },
    uVignette: { value: 0.42 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uDamagePulse;
    uniform float uChromatic;
    uniform float uVignette;
    varying vec2 vUv;

    void main() {
      vec2 center = vUv - vec2(0.5);
      float dist = length(center);
      float ca = uChromatic + uDamagePulse * 0.0065;
      vec2 dir = dist > 0.0001 ? center / dist : vec2(0.0);

      float r = texture2D(tDiffuse, vUv + dir * ca * dist).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - dir * ca * dist).b;
      vec3 col = vec3(r, g, b);

      float vig = smoothstep(0.38, 0.92, dist);
      col *= 1.0 - vig * uVignette;

      float pain = smoothstep(0.25, 0.85, dist) * uDamagePulse * 0.65;
      col = mix(col, vec3(0.85, 0.08, 0.08), pain);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

interface Zombie {
  id: number;
  kind: ZombieKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  knockVx: number;
  knockVy: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  angle: number;
  hitFlash: number;
  burnTimer: number;
  burnTickAcc: number;
  chillTimer: number;
  lungePhase: number;
  attackCooldown: number;
  slamCooldown: number;
  slamWindup: number;
  summoned70: boolean;
  summoned35: boolean;
  rig: ZombieRig;
}

interface DeadCorpse {
  rig: ZombieRig;
  age: number;
  maxAge: number;
  fallDir: number;
  sideTilt: number;
}

interface Bullet {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  damage: number;
  color: string;
  effect: WeaponSpec['specialEffect'];
  pierceLeft: number;
  hitIds: Set<number>;
  life: number;
  mesh: THREE.Mesh;
}

interface Flare {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  burnAcc: number;
  group: THREE.Group;
}

interface DropItem {
  id: number;
  kind: DropKind;
  x: number;
  y: number;
  coinValue?: number;
  bobPhase: number;
  life: number;
  group: THREE.Group;
}

interface Particle3D {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  gravity: number;
  color: THREE.Color;
}

interface ShellCasing {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  rz: number;
  settled: boolean;
}

interface LightningArc {
  line: THREE.Line;
  life: number;
  maxLife: number;
}

interface SplashRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  maxAge: number;
  active: boolean;
}

export interface LaunchLevelOptions {
  level: number;
  mapId: MapId;
  difficulty: DifficultyId;
  startingWeaponIndex: 0 | 1 | 2 | 3;
  viewMode: ViewMode;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onWaveCleared: (telemetry: WaveTelemetry, nextWave: number) => void;
  onRadioEvent: (params: {
    event: RadioEventType;
    wave: number;
    healthPercent: number;
    weaponName?: string;
    killStreak?: number;
    hazard?: HazardType;
  }) => void;
  onCareerSync?: (career: CareerStats) => void;
  onToggleTtsHotkey?: () => void;
  onToggleMuteHotkey?: () => void;
}

function detectSoftwareWebGL(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      const renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(renderer);
    }
  } catch {
    // ignore probe error
  }
  return false;
}

function defaultCareerStats(): CareerStats {
  return {
    highestUnlockedLevel: 1,
    clearedLevels: {},
    totalKills: DEFAULT_FRESH_PROFILE.total_kills,
    bestAccuracy: DEFAULT_FRESH_PROFILE.best_accuracy,
    highScore: DEFAULT_FRESH_PROFILE.high_score,
    coins: DEFAULT_FRESH_PROFILE.coins,
    unlockedWeapons: [...DEFAULT_FRESH_PROFILE.unlocked_weapons],
    unlockAll: false,
    settings: { ...DEFAULT_PLAYER_SETTINGS },
  };
}

export class GameEngine {
  private mountEl: HTMLElement;
  private callbacks: EngineCallbacks;

  // Three.js core
  private renderer: THREE.WebGLRenderer;
  private glContext: WebGLRenderingContext | WebGL2RenderingContext;
  private isSoftwareGl = false;
  private contextLost = false;
  private scene: THREE.Scene;
  private pmremGenerator: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget;
  private textures: PbrTextureBundle;

  // Current 3D map handle & collision AABBs
  private currentMap: BuiltMapHandle | null = null;
  private mapId: MapId = 'downtown';
  private obstacles: ObstacleDef[] = MAP_DEFINITIONS.downtown.obstacles;

  // Cameras
  private topDownCamera: THREE.PerspectiveCamera;
  private fpsCamera: THREE.PerspectiveCamera;
  private raycaster = new THREE.Raycaster();
  private dashboardOrbitAngle = 0.45;

  // Post-processing
  private composer: EffectComposer | null = null;
  private renderPass: RenderPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private vignettePass: ShaderPass | null = null;

  // Lighting & Atmosphere
  private fog: THREE.FogExp2;
  private hemiLight: THREE.HemisphereLight;
  private moonLight: THREE.DirectionalLight;
  private topDownFillLight: THREE.DirectionalLight;
  private playerHaloLight: THREE.PointLight;
  private bloodMoonOrb: THREE.Mesh;
  private flashlight: THREE.SpotLight;
  private flashlightTarget = new THREE.Object3D();
  private beamCone: THREE.Mesh;
  private beamConeMat: THREE.MeshBasicMaterial;
  private muzzlePointLight: THREE.PointLight;
  private flareLights: THREE.PointLight[] = [];

  // Rain & Splashes
  private rainLines: THREE.LineSegments;
  private rainGeo: THREE.BufferGeometry;
  private rainPosAttr: THREE.BufferAttribute;
  private rainSeeds: Float32Array;
  private splashes: SplashRing[] = [];
  private splashCursor = 0;

  // Pooled Instanced Particles & Entities
  private particleInstanced: THREE.InstancedMesh;
  private particles: Particle3D[] = [];
  private shells: ShellCasing[] = [];
  private bloodDecals: THREE.Mesh[] = [];
  private deadCorpses: DeadCorpse[] = [];
  private arcs: LightningArc[] = [];
  private sharedBulletGeo = new THREE.BoxGeometry(0.065, 0.065, 0.92);
  private sharedShellGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.09, 6);
  private sharedShellMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.28,
    metalness: 0.9,
  });
  private sharedBloodGeo = new THREE.CircleGeometry(0.75, 14);
  private sharedBloodMat = new THREE.MeshStandardMaterial({
    color: 0x3b0707,
    roughness: 0.18,
    metalness: 0.05,
    transparent: true,
    opacity: 0.85,
  });

  // Player & Viewmodel rigs
  private playerRig: PlayerMeshRig;
  private fpsWeaponRig: FpsWeaponRig;
  private topDownReticle: THREE.Group;

  // Loop & Quality state
  private rafId = 0;
  private fenceTimerId = 0;
  private lastTime = 0;
  private hudSyncAcc = 0;
  private running = false;
  private graphicsQuality: GraphicsQuality = 'medium';

  // Campaign & Mode State
  private screen: GameScreenState = 'DASHBOARD';
  private viewMode: ViewMode = 'topdown';
  private pointerLocked = false;
  private sensitivity = 1.0;
  private fpsFov = FPS_FOV_DEG;
  private brightness = DEFAULT_PLAYER_SETTINGS.brightness ?? 1.0;
  private intentionalUnlock = false;
  private difficulty: DifficultyId = 'tactical';
  private levelNumber = 1;
  private levelCodename = getLevelConfig(1).codename;
  private levelBriefing = getLevelConfig(1).briefing;
  private killTarget = 12;
  private killsThisLevel = 0;
  private levelKillCoins = 0;
  private lastLevelCoinsBonus = 0;
  private pickupNotice: string | null = null;
  private pickupNoticeTimer = 0;
  private hazard: HazardType = 'none';
  private speedMultiplier = 1.0;
  private directorPlan: DirectorPlan | null = null;
  private directorLoading = false;
  private lastWaveTelemetry: WaveTelemetry | null = null;
  private career: CareerStats = defaultCareerStats();
  private guestPersistenceEnabled = false;

  private spawnQueue: ZombieKind[] = [];
  private spawnTimer = 0;
  private bruteAlertedThisWave = false;

  // Player state
  private player = {
    x: WORLD_W / 2,
    y: WORLD_H / 2,
    angle: 0,
    pitch: 0,
    hp: 100,
    maxHp: 100,
    speed: 245,
    dashTimer: 0,
    dashCooldown: 0,
    dashCooldownTotal: 2.5,
    dashDx: 1,
    dashDy: 0,
    invulnTimer: 0,
    flares: 2,
  };

  // Weapons & Ammo (4 core firearms)
  private weapons: [WeaponSpec, WeaponSpec, WeaponSpec, WeaponSpec] = [
    CORE_WEAPONS[0],
    CORE_WEAPONS[1],
    CORE_WEAPONS[2],
    CORE_WEAPONS[3],
  ];
  private activeWeaponIndex: WeaponSlotIndex = 0;
  private ammoInMag: [number, number, number, number] = [
    CORE_WEAPONS[0].magSize,
    CORE_WEAPONS[1].magSize,
    CORE_WEAPONS[2].magSize,
    CORE_WEAPONS[3].magSize,
  ];
  private reserveAmmo: [number, number, number, number] = [...INITIAL_RESERVE_AMMO];
  private fireCooldown = 0;
  private isReloading = false;
  private reloadTimer = 0;
  private muzzleFlashTimer = 0;
  private emptyClickCooldown = 0;

  // FPS Viewmodel & Hitmarker state
  private walkBobTime = 0;
  private walkBobAmount = 0;
  private recoilKick = 0;
  private weaponSwayX = 0;
  private weaponSwayY = 0;
  private hitmarkerTimer = 0;
  private damagePulse = 0;

  // Progression
  private score = 0;
  private totalKills = 0;
  private killStreak = 0;
  private streakTimer = 0;
  private lowHpRadioSent = false;
  private streakRadioSentAt = 0;

  // Level telemetry
  private waveShotsFired = 0;
  private waveShotsHit = 0;
  private totalShotsFired = 0;
  private totalShotsHit = 0;
  private waveDamageTaken = 0;
  private waveDistanceMoved = 0;
  private waveElapsed = 0;
  private waveCampingTime = 0;
  private campAnchorX = WORLD_W / 2;
  private campAnchorY = WORLD_H / 2;
  private campCheckTimer = 0;
  private weaponUsageCount: [number, number, number, number] = [0, 0, 0, 0];

  // Dynamic entities
  private nextId = 1;
  private zombies: Zombie[] = [];
  private bullets: Bullet[] = [];
  private flares: Flare[] = [];
  private drops: DropItem[] = [];

  // Camera & Juice
  private camWorldX = 0;
  private camWorldZ = 0;
  private shakeX = 0;
  private shakeZ = 0;
  private shakeTrauma = 0;
  private globalTime = 0;
  private flickerTimer = 0;
  private flickerDim = 1;

  // Input state
  private keys = new Set<string>();
  private mouseClientX = 0;
  private mouseClientY = 0;
  private mouseWorldX = WORLD_W / 2 + 160;
  private mouseWorldY = WORLD_H / 2;
  private mouseDown = false;

  constructor(mountEl: HTMLElement, callbacks: EngineCallbacks) {
    this.mountEl = mountEl;
    this.callbacks = callbacks;

    this.career = defaultCareerStats();
    this.guestPersistenceEnabled = false;

    const width = Math.max(1, mountEl.clientWidth || window.innerWidth);
    const height = Math.max(1, mountEl.clientHeight || window.innerHeight);

    const testCanvas = document.createElement('canvas');
    const probeGl = testCanvas.getContext('webgl2') || testCanvas.getContext('webgl');
    this.isSoftwareGl = probeGl ? detectSoftwareWebGL(probeGl) : false;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.glContext = this.renderer.getContext();

    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(width, height);
    this.renderer.domElement.className = 'block w-full h-full outline-none';
    this.mountEl.innerHTML = '';
    this.mountEl.appendChild(this.renderer.domElement);

    // Scene & Fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x07080c);
    this.fog = new THREE.FogExp2(0x07080c, 0.04);
    this.scene.fog = this.fog;

    // RoomEnvironment PMREM reflections
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envRT = this.pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.42;

    // Procedural PBR Textures
    const maxAniso = this.isSoftwareGl
      ? 1
      : Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.textures = createPbrTextureBundle(maxAniso);

    // Dual Cameras
    const aspect = width / height;
    this.topDownCamera = new THREE.PerspectiveCamera(TOPDOWN_FOV_DEG, aspect, 0.5, 165);
    this.topDownCamera.position.set(22, 17.5, 14);
    this.topDownCamera.lookAt(0, 1.4, 0);

    this.fpsCamera = new THREE.PerspectiveCamera(this.fpsFov, aspect, 0.08, 125);
    this.fpsCamera.position.set(0, 1.65, 0);
    this.scene.add(this.fpsCamera);

    // Lighting
    this.hemiLight = new THREE.HemisphereLight(0x3b5378, 0x0d0b0a, 0.36);
    this.scene.add(this.hemiLight);

    this.moonLight = new THREE.DirectionalLight(0x5d7ca8, 0.3);
    this.moonLight.position.set(-18, 32, -14);
    this.scene.add(this.moonLight);

    this.topDownFillLight = new THREE.DirectionalLight(0xaec8ec, 0);
    this.topDownFillLight.position.set(16, 38, 18);
    this.scene.add(this.topDownFillLight);

    this.playerHaloLight = new THREE.PointLight(0xffd7a8, 0, 22, 1.4);
    this.scene.add(this.playerHaloLight);

    this.bloodMoonOrb = new THREE.Mesh(
      new THREE.SphereGeometry(2.6, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xdc2626, fog: false })
    );
    this.bloodMoonOrb.position.set(-36, 22, -38);
    this.bloodMoonOrb.visible = false;
    this.scene.add(this.bloodMoonOrb);

    // Tactical Flashlight
    this.flashlight = new THREE.SpotLight(0xffe4c4, 110, 46, Math.PI * 0.22, 0.55, 1.45);
    this.flashlight.castShadow = !this.isSoftwareGl;
    this.flashlight.shadow.bias = -0.0005;
    this.flashlight.shadow.normalBias = 0.025;
    this.flashlight.shadow.camera.near = 0.5;
    this.flashlight.shadow.camera.far = 44;
    this.scene.add(this.flashlight);
    this.scene.add(this.flashlightTarget);
    this.flashlight.target = this.flashlightTarget;

    const coneLen = 22;
    const coneGeo = new THREE.CylinderGeometry(0.08, 4.6, coneLen, 24, 1, true);
    coneGeo.translate(0, -coneLen * 0.5, 0);
    coneGeo.rotateX(-Math.PI * 0.5);
    this.beamConeMat = new THREE.MeshBasicMaterial({
      color: 0xfdba74,
      transparent: true,
      opacity: 0.048,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.beamCone = new THREE.Mesh(coneGeo, this.beamConeMat);
    this.scene.add(this.beamCone);

    this.muzzlePointLight = new THREE.PointLight(0xfb923c, 0, 14, 1.8);
    this.scene.add(this.muzzlePointLight);

    for (let i = 0; i < MAX_FLARE_LIGHTS; i++) {
      const fl = new THREE.PointLight(0xff3b1f, 0, 22, 1.55);
      this.scene.add(fl);
      this.flareLights.push(fl);
    }

    // Load initial preview map (Blackout Downtown)
    this.loadMap('downtown');

    // Player Rig & FPS Weapon Rig
    this.playerRig = createPlayerGroup(this.textures);
    this.scene.add(this.playerRig.root);

    this.fpsWeaponRig = createFpsWeaponRig(this.textures);
    this.fpsCamera.add(this.fpsWeaponRig.root);
    this.syncActiveWeaponVisuals();

    // Top-Down 3D Aim Reticle Ring
    this.topDownReticle = this.createTopDownReticle();
    this.scene.add(this.topDownReticle);

    // Rain & Splash Pool
    const { lines, geo, posAttr, seeds } = this.createRainSystem();
    this.rainLines = lines;
    this.rainGeo = geo;
    this.rainPosAttr = posAttr;
    this.rainSeeds = seeds;
    this.scene.add(this.rainLines);
    this.initSplashPool();

    // Instanced 3D Particle Pool
    const pGeo = new THREE.SphereGeometry(1, 6, 6);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleInstanced = new THREE.InstancedMesh(pGeo, pMat, MAX_PARTICLES);
    this.particleInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleInstanced.frustumCulled = false;
    this.scene.add(this.particleInstanced);

    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        size: 0.08,
        gravity: 9.8,
        color: new THREE.Color(0xffffff),
      });
      _m4.makeScale(0, 0, 0);
      this.particleInstanced.setMatrixAt(i, _m4);
      this.particleInstanced.setColorAt(i, _colScratch.setHex(0xffffff));
    }
    this.particleInstanced.instanceMatrix.needsUpdate = true;
    if (this.particleInstanced.instanceColor) {
      this.particleInstanced.instanceColor.needsUpdate = true;
    }

    this.sharedBloodGeo.rotateX(-Math.PI * 0.5);

    // Post-Processing Composer (skipped on software WebGL)
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.renderPass = new RenderPass(this.scene, this.getActiveCamera());
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.6, 0.36, 0.9);
      const outputPass = new OutputPass();
      this.vignettePass = new ShaderPass(VignetteDamageShader);

      this.composer.addPass(this.renderPass);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(outputPass);
      this.composer.addPass(this.vignettePass);
    }

    this.applyQualitySettings();
    this.syncCameraViewVisibility();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.topDownCamera);
      this.renderer.compile(this.scene, this.fpsCamera);
    }

    this.bindInputs();
    this.emitHud();
  }

  private applyPlayerSettingsInMemory(settings: Partial<PlayerSettings> | null | undefined): void {
    const resolved: PlayerSettings = {
      ttsEnabled:
        typeof settings?.ttsEnabled === 'boolean'
          ? settings.ttsEnabled
          : DEFAULT_PLAYER_SETTINGS.ttsEnabled,
      ttsVolume:
        typeof settings?.ttsVolume === 'number'
          ? Math.max(0, Math.min(1, settings.ttsVolume))
          : DEFAULT_PLAYER_SETTINGS.ttsVolume,
      sfxMuted:
        typeof settings?.sfxMuted === 'boolean'
          ? settings.sfxMuted
          : DEFAULT_PLAYER_SETTINGS.sfxMuted,
      sfxVolume:
        typeof settings?.sfxVolume === 'number'
          ? Math.max(0, Math.min(1, settings.sfxVolume))
          : DEFAULT_PLAYER_SETTINGS.sfxVolume,
      musicEnabled:
        typeof settings?.musicEnabled === 'boolean'
          ? settings.musicEnabled
          : DEFAULT_PLAYER_SETTINGS.musicEnabled,
      musicVolume:
        typeof settings?.musicVolume === 'number'
          ? Math.max(0, Math.min(1, settings.musicVolume))
          : DEFAULT_PLAYER_SETTINGS.musicVolume,
      sensitivity:
        typeof settings?.sensitivity === 'number'
          ? Number(Math.min(2.5, Math.max(0.3, settings.sensitivity)).toFixed(2))
          : DEFAULT_PLAYER_SETTINGS.sensitivity,
      fpsFov:
        typeof settings?.fpsFov === 'number'
          ? Math.round(Math.min(100, Math.max(65, settings.fpsFov)))
          : DEFAULT_PLAYER_SETTINGS.fpsFov,
      graphicsQuality:
        settings?.graphicsQuality === 'low' ||
        settings?.graphicsQuality === 'medium' ||
        settings?.graphicsQuality === 'high'
          ? settings.graphicsQuality
          : DEFAULT_PLAYER_SETTINGS.graphicsQuality,
      viewMode:
        settings?.viewMode === 'fps' || settings?.viewMode === 'topdown'
          ? settings.viewMode
          : DEFAULT_PLAYER_SETTINGS.viewMode,
      brightness:
        typeof settings?.brightness === 'number'
          ? Number(Math.min(1.8, Math.max(0.8, settings.brightness)).toFixed(2))
          : DEFAULT_PLAYER_SETTINGS.brightness ?? 1.0,
    };

    this.career.settings = resolved;
    this.sensitivity = resolved.sensitivity;
    this.fpsFov = resolved.fpsFov;
    this.brightness = resolved.brightness ?? 1.0;
    this.fpsCamera.fov = this.fpsFov;
    this.fpsCamera.updateProjectionMatrix();
    this.updateExposure();

    if (this.graphicsQuality !== resolved.graphicsQuality) {
      this.graphicsQuality = resolved.graphicsQuality;
      this.applyQualitySettings();
    }
    if (this.viewMode !== resolved.viewMode) {
      this.viewMode = resolved.viewMode;
      this.syncCameraViewVisibility();
    }
  }

  public resetCareerToFresh(): void {
    this.guestPersistenceEnabled = false;
    this.career = defaultCareerStats();
    this.applyPlayerSettingsInMemory(DEFAULT_PLAYER_SETTINGS);
    this.emitHud();
  }

  public enterGuestMode(): PlayerSettings {
    this.career = defaultCareerStats();
    this.guestPersistenceEnabled = true;
    try {
      const rawGuest = localStorage.getItem(GUEST_PROFILE_KEY);
      if (rawGuest) {
        const parsed = JSON.parse(rawGuest) as Partial<CareerStats>;
        const rawWeapons = Array.isArray(parsed.unlockedWeapons)
          ? parsed.unlockedWeapons
              .filter((w): w is string => typeof w === 'string' && w.trim().length > 0)
              .map((w) => (w === 'pistol' ? 'm9-pistol' : w))
          : [];
        const unlocked = Array.from(new Set(['m9-pistol', ...rawWeapons]));
        this.career = {
          highestUnlockedLevel: Math.max(1, Math.min(10, parsed.highestUnlockedLevel || 1)),
          clearedLevels: parsed.clearedLevels || {},
          totalKills: Math.max(0, parsed.totalKills || 0),
          bestAccuracy: Math.max(0, Math.min(100, parsed.bestAccuracy || 0)),
          highScore: Math.max(0, parsed.highScore || 0),
          coins: Math.max(0, Number(parsed.coins) || 0),
          unlockedWeapons: unlocked,
          unlockAll: Boolean(parsed.unlockAll),
          settings: parsed.settings,
        };
      }
    } catch {
      this.career = defaultCareerStats();
    }
    this.applyPlayerSettingsInMemory(this.career.settings);
    this.emitHud();
    return { ...(this.career.settings || DEFAULT_PLAYER_SETTINGS) };
  }

  private saveCareer(): void {
    if (!this.guestPersistenceEnabled) return;
    try {
      localStorage.setItem(GUEST_PROFILE_KEY, JSON.stringify(this.career));
    } catch {
      // ignore storage errors
    }
  }

  public getCareerSnapshot(): CareerStats {
    return {
      ...this.career,
      clearedLevels: { ...this.career.clearedLevels },
      unlockedWeapons: [...this.career.unlockedWeapons],
      settings: this.career.settings ? { ...this.career.settings } : undefined,
    };
  }

  public isWeaponSlotUnlocked(slot: WeaponSlotIndex): boolean {
    if (slot === 0) return true;
    const wep = CORE_WEAPONS[slot];
    return this.career.unlockedWeapons.includes(wep.id);
  }

  public purchaseWeapon(weaponId: string): { ok: boolean; error?: string } {
    const price = WEAPON_UNLOCK_PRICES[weaponId];
    if (typeof price !== 'number') {
      return { ok: false, error: 'Unknown firearm' };
    }
    if (this.career.unlockedWeapons.includes(weaponId)) {
      return { ok: false, error: 'Already unlocked' };
    }
    if (this.career.coins < price) {
      return { ok: false, error: `Need ${price - this.career.coins} more Coins` };
    }

    this.career.coins -= price;
    this.career.unlockedWeapons = Array.from(new Set([...this.career.unlockedWeapons, weaponId]));
    soundEngine.init();
    soundEngine.playUnlockChime();
    this.saveCareer();
    this.callbacks.onCareerSync?.(this.getCareerSnapshot());
    this.emitHud();
    return { ok: true };
  }

  public hydrateProfile(profile: ProfileRecord): PlayerSettings {
    this.guestPersistenceEnabled = false;
    const normalizedCloudWeapons = profile.unlocked_weapons.map((w) =>
      w === 'pistol' ? 'm9-pistol' : w
    );
    const unlockedWeapons = Array.from(new Set(['m9-pistol', ...normalizedCloudWeapons]));
    const highestCleared = Math.max(0, Math.min(10, Math.round(profile.highest_level_cleared || 0)));
    const nextCleared: CareerStats['clearedLevels'] = {};
    for (let l = 1; l <= highestCleared; l++) {
      nextCleared[l] = 'tactical';
    }

    this.career = {
      coins: Math.max(0, Math.round(profile.coins || 0)),
      highScore: Math.max(0, Math.round(profile.high_score || 0)),
      totalKills: Math.max(0, Math.round(profile.total_kills || 0)),
      bestAccuracy: Math.max(0, Math.min(100, Math.round(profile.best_accuracy || 0))),
      highestUnlockedLevel: Math.min(10, Math.max(1, highestCleared + 1)),
      clearedLevels: nextCleared,
      unlockedWeapons,
      unlockAll: false,
    };

    this.applyPlayerSettingsInMemory(profile.settings);
    this.emitHud();
    return { ...(this.career.settings || DEFAULT_PLAYER_SETTINGS) };
  }

  public updateCareerSettings(settings: PlayerSettings): void {
    this.career.settings = { ...settings };
    this.saveCareer();
    this.callbacks.onCareerSync?.(this.getCareerSnapshot());
    this.emitHud();
  }

  public setUnlockAll(unlock: boolean): void {
    this.career.unlockAll = unlock;
    this.saveCareer();
    this.emitHud();
  }

  public setPreviewMap(mapId: MapId): void {
    this.mapId = mapId;
    this.loadMap(mapId);
    this.emitHud();
  }

  private loadMap(mapId: MapId): void {
    if (this.currentMap && this.currentMap.mapId === mapId) {
      return;
    }
    if (this.currentMap) {
      this.scene.remove(this.currentMap.group);
      this.currentMap.dispose();
      this.currentMap = null;
    }
    const built = buildMapScene(mapId, this.textures);
    this.currentMap = built;
    this.scene.add(built.group);

    const def = MAP_DEFINITIONS[mapId];
    this.obstacles = def.obstacles;
    (this.scene.background as THREE.Color).setHex(def.bgHex);
    this.fog.color.setHex(def.bgHex);
    const isTopDownActive = this.screen !== 'DASHBOARD' && this.viewMode === 'topdown';
    this.fog.density = isTopDownActive ? def.fogDensity * 0.3 : def.fogDensity;
    this.hemiLight.color.setHex(isTopDownActive ? 0x6b88b4 : def.hemiSkyHex);
    this.hemiLight.groundColor.setHex(isTopDownActive ? 0x3b2616 : def.hemiGroundHex);
    this.hemiLight.intensity = isTopDownActive ? 1.2 : def.hemiIntensity;
    this.moonLight.color.setHex(isTopDownActive ? 0x8eb2e6 : def.moonHex);
    this.moonLight.intensity = isTopDownActive ? 0.55 : def.moonIntensity;
  }

  private createTopDownReticle(): THREE.Group {
    const group = new THREE.Group();
    const ringGeo = new THREE.RingGeometry(0.32, 0.4, 24);
    ringGeo.rotateX(-Math.PI * 0.5);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xfdba74,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthTest: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    const dotGeo = new THREE.CircleGeometry(0.08, 12);
    dotGeo.rotateX(-Math.PI * 0.5);
    const dot = new THREE.Mesh(dotGeo, ringMat);
    group.add(ring, dot);
    group.position.y = 0.08;
    return group;
  }

  private createRainSystem() {
    const positions = new Float32Array(MAX_RAIN * 6);
    const seeds = new Float32Array(MAX_RAIN * 3);
    for (let i = 0; i < MAX_RAIN; i++) {
      const rx = (Math.random() - 0.5) * 48;
      const ry = Math.random() * 16;
      const rz = (Math.random() - 0.5) * 48;
      seeds[i * 3] = rx;
      seeds[i * 3 + 1] = ry;
      seeds[i * 3 + 2] = rz;

      positions[i * 6] = rx;
      positions[i * 6 + 1] = ry;
      positions[i * 6 + 2] = rz;
      positions[i * 6 + 3] = rx - 0.06;
      positions[i * 6 + 4] = ry - 0.52;
      positions[i * 6 + 5] = rz - 0.04;
    }

    const geo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(positions, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', posAttr);

    const mat = new THREE.LineBasicMaterial({
      color: 0x8ea4c4,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const lines = new THREE.LineSegments(geo, mat);
    lines.frustumCulled = false;
    return { lines, geo, posAttr, seeds };
  }

  private initSplashPool(): void {
    const geo = new THREE.RingGeometry(0.06, 0.11, 12);
    geo.rotateX(-Math.PI * 0.5);
    for (let i = 0; i < 20; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x9db4d4,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = 0.025;
      mesh.visible = false;
      this.scene.add(mesh);
      this.splashes.push({ mesh, mat, age: 0, maxAge: 0.28, active: false });
    }
  }

  private getActiveCamera(): THREE.PerspectiveCamera {
    if (this.screen === 'DASHBOARD') {
      return this.topDownCamera;
    }
    return this.viewMode === 'fps' ? this.fpsCamera : this.topDownCamera;
  }

  private updateExposure(): void {
    const onDash = this.screen === 'DASHBOARD';
    const baseExposure = onDash ? 1.25 : this.viewMode === 'topdown' ? 1.4 : 1.1;
    this.renderer.toneMappingExposure = Number((baseExposure * this.brightness).toFixed(3));
  }

  private syncCameraViewVisibility(): void {
    const onDash = this.screen === 'DASHBOARD';
    const isFps = !onDash && this.viewMode === 'fps';
    this.playerRig.root.visible = !onDash && !isFps;
    this.playerRig.aimLaser.visible = !onDash && !isFps && this.screen === 'PLAYING';
    this.topDownReticle.visible = !onDash && !isFps && this.screen === 'PLAYING';
    this.fpsWeaponRig.root.visible = isFps;
    this.beamCone.visible = !onDash && !this.isSoftwareGl && this.graphicsQuality !== 'low';
    if (onDash) {
      this.flashlight.intensity = 0;
      this.playerHaloLight.intensity = 0;
    }
    this.updateExposure();
    if (this.renderPass) {
      this.renderPass.camera = this.getActiveCamera();
    }
  }

  private applyQualitySettings(): void {
    const q = this.graphicsQuality;
    const width = Math.max(1, this.mountEl.clientWidth || window.innerWidth);
    const height = Math.max(1, this.mountEl.clientHeight || window.innerHeight);

    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.flashlight.castShadow = false;
      this.rainGeo.setDrawRange(0, 260 * 2);
      this.beamCone.visible = false;
    } else {
      const dprCap = q === 'high' ? 2 : q === 'medium' ? 1.5 : 1;
      const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
      this.renderer.setPixelRatio(dpr);
      this.renderer.setSize(width, height);

      const shadowSize = q === 'high' ? 2048 : q === 'medium' ? 1024 : 512;
      this.renderer.shadowMap.enabled = true;
      this.flashlight.castShadow = true;
      if (this.flashlight.shadow.mapSize.x !== shadowSize) {
        this.flashlight.shadow.mapSize.set(shadowSize, shadowSize);
        if (this.flashlight.shadow.map) {
          this.flashlight.shadow.map.dispose();
          this.flashlight.shadow.map = null;
        }
      }

      const rainCount = q === 'high' ? 1500 : q === 'medium' ? 900 : 350;
      this.rainGeo.setDrawRange(0, rainCount * 2);

      if (this.bloomPass) {
        this.bloomPass.enabled = q !== 'low';
      }
      if (this.composer) {
        this.composer.setPixelRatio(dpr);
        this.composer.setSize(width, height);
      }
      this.beamCone.visible = this.screen !== 'DASHBOARD' && q !== 'low';
    }
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();

    const tick = (now: number) => {
      if (!this.running) return;
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0), 0.05);

      if (!this.contextLost) {
        this.update(dt);
        this.render();
      }

      if (this.isSoftwareGl) {
        this.afterDraw(() => {
          if (this.running) {
            this.rafId = requestAnimationFrame(tick);
          }
        });
      } else {
        this.rafId = requestAnimationFrame(tick);
      }
    };

    this.rafId = requestAnimationFrame(tick);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.glContext;
    if (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext) {
      try {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (sync) {
          gl.flush();
          const poll = () => {
            if (!this.running) {
              gl.deleteSync(sync);
              return;
            }
            const status = gl.clientWaitSync(sync, 0, 0);
            if (status === gl.WAIT_FAILED) {
              gl.deleteSync(sync);
              cb();
              return;
            }
            if (status === gl.TIMEOUT_EXPIRED) {
              this.fenceTimerId = window.setTimeout(poll, 4);
              return;
            }
            gl.deleteSync(sync);
            cb();
          };
          this.fenceTimerId = window.setTimeout(poll, 4);
          return;
        }
      } catch {
        // Fallback below
      }
    }
    this.fenceTimerId = window.setTimeout(cb, 80);
  }

  public destroy(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    window.clearTimeout(this.fenceTimerId);
    this.unbindInputs();
    this.clearDynamicEntities();

    if (this.currentMap) {
      this.scene.remove(this.currentMap.group);
      this.currentMap.dispose();
      this.currentMap = null;
    }

    this.textures.dispose();
    this.envRT.dispose();
    this.pmremGenerator.dispose();
    this.sharedBulletGeo.dispose();
    this.sharedShellGeo.dispose();
    this.sharedShellMat.dispose();
    this.sharedBloodGeo.dispose();
    this.sharedBloodMat.dispose();
    this.rainGeo.dispose();
    this.beamCone.geometry.dispose();
    this.beamConeMat.dispose();
    this.particleInstanced.geometry.dispose();
    (this.particleInstanced.material as THREE.Material).dispose();
    this.composer?.dispose();
    this.renderer.dispose();
  }

  public setGraphicsQuality(quality: GraphicsQuality): void {
    if (this.graphicsQuality === quality) return;
    this.graphicsQuality = quality;
    if (this.career.settings) {
      this.career.settings.graphicsQuality = quality;
    }
    this.applyQualitySettings();
    this.emitHud();
  }

  public setViewMode(mode: ViewMode): void {
    if (this.viewMode === mode) return;
    this.viewMode = mode;
    if (this.career.settings) {
      this.career.settings.viewMode = mode;
    }

    this.syncCameraViewVisibility();
    this.updateAtmosphereColors(1);
    this.updateFlashlight();

    if (this.screen === 'PLAYING') {
      if (mode === 'fps') {
        this.requestPointerLock();
      } else {
        this.exitPointerLockSafely();
      }
    }
    this.emitHud();
  }

  public toggleViewMode(): void {
    this.setViewMode(this.viewMode === 'topdown' ? 'fps' : 'topdown');
  }

  public setSensitivity(val: number): void {
    this.sensitivity = Number(Math.min(2.5, Math.max(0.3, val)).toFixed(2));
    if (this.career.settings) {
      this.career.settings.sensitivity = this.sensitivity;
    }
    this.emitHud();
  }

  public setFpsFov(fov: number): void {
    this.fpsFov = Math.round(Math.min(100, Math.max(65, fov)));
    this.fpsCamera.fov = this.fpsFov;
    this.fpsCamera.updateProjectionMatrix();
    if (this.career.settings) {
      this.career.settings.fpsFov = this.fpsFov;
    }
    this.emitHud();
  }

  public setBrightness(val: number): void {
    this.brightness = Number(Math.min(1.8, Math.max(0.8, val)).toFixed(2));
    if (this.career.settings) {
      this.career.settings.brightness = this.brightness;
    }
    this.updateExposure();
    this.emitHud();
  }

  public requestPointerLock(): void {
    if (this.viewMode !== 'fps' || this.screen !== 'PLAYING') return;
    const dom = this.renderer.domElement;
    try {
      if (document.pointerLockElement !== dom && dom.requestPointerLock) {
        const res = dom.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      }
    } catch {
      // ignore pointer lock errors if not triggered by user gesture
    }
  }

  private exitPointerLockSafely(): void {
    const dom = this.renderer.domElement;
    try {
      if (document.pointerLockElement === dom && document.exitPointerLock) {
        this.intentionalUnlock = true;
        document.exitPointerLock();
      }
    } catch {
      this.intentionalUnlock = false;
    }
  }

  public getRadarSnapshot(): RadarSnapshot {
    return {
      playerX: this.player.x,
      playerY: this.player.y,
      playerAngle: this.player.angle,
      obstacles: this.obstacles.map((o) => ({ x: o.x, y: o.y, w: o.w, h: o.h })),
      zombies: this.zombies.map((z) => ({ x: z.x, y: z.y, kind: z.kind })),
      drops: this.drops.map((d) => ({ x: d.x, y: d.y, kind: d.kind })),
      flares: this.flares.map((f) => ({ x: f.x, y: f.y })),
    };
  }

  private clearDynamicEntities(): void {
    for (const z of this.zombies) this.scene.remove(z.rig.root);
    this.zombies = [];

    for (const c of this.deadCorpses) this.scene.remove(c.rig.root);
    this.deadCorpses = [];

    for (const b of this.bullets) {
      this.scene.remove(b.mesh);
      (b.mesh.material as THREE.Material).dispose();
    }
    this.bullets = [];

    for (const f of this.flares) this.scene.remove(f.group);
    this.flares = [];

    for (const d of this.drops) this.scene.remove(d.group);
    this.drops = [];

    for (const s of this.shells) this.scene.remove(s.mesh);
    this.shells = [];

    for (const bd of this.bloodDecals) this.scene.remove(bd);
    this.bloodDecals = [];

    for (const a of this.arcs) {
      this.scene.remove(a.line);
      a.line.geometry.dispose();
      (a.line.material as THREE.Material).dispose();
    }
    this.arcs = [];

    for (const fl of this.flareLights) fl.intensity = 0;

    for (const p of this.particles) p.active = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      _m4.makeScale(0, 0, 0);
      this.particleInstanced.setMatrixAt(i, _m4);
    }
    this.particleInstanced.instanceMatrix.needsUpdate = true;
  }

  public quitToDashboard(): void {
    this.exitPointerLockSafely();
    this.mouseDown = false;
    this.keys.clear();
    this.clearDynamicEntities();
    this.spawnQueue = [];
    this.isReloading = false;
    this.reloadTimer = 0;
    this.muzzleFlashTimer = 0;
    this.damagePulse = 0;
    this.hitmarkerTimer = 0;
    this.hazard = 'none';
    this.directorPlan = null;
    this.directorLoading = false;
    this.screen = 'DASHBOARD';
    this.loadMap(this.mapId);
    this.syncCameraViewVisibility();
    this.emitHud();
  }

  public launchLevel(opts: LaunchLevelOptions): void {
    soundEngine.init();
    this.clearDynamicEntities();

    this.mapId = opts.mapId;
    this.loadMap(opts.mapId);
    this.difficulty = opts.difficulty;
    this.viewMode = opts.viewMode;
    if (this.career.settings) {
      this.career.settings.viewMode = opts.viewMode;
    }

    this.levelNumber = Math.max(1, Math.min(10, opts.level));
    this.directorPlan = null;
    this.directorLoading = false;
    this.lastWaveTelemetry = null;

    this.weapons = [
      CORE_WEAPONS[0],
      CORE_WEAPONS[1],
      CORE_WEAPONS[2],
      CORE_WEAPONS[3],
    ];
    this.activeWeaponIndex = this.isWeaponSlotUnlocked(opts.startingWeaponIndex)
      ? opts.startingWeaponIndex
      : 0;
    this.levelKillCoins = 0;
    this.lastLevelCoinsBonus = 0;
    this.pickupNotice = null;
    this.pickupNoticeTimer = 0;
    this.ammoInMag = [
      CORE_WEAPONS[0].magSize,
      CORE_WEAPONS[1].magSize,
      CORE_WEAPONS[2].magSize,
      CORE_WEAPONS[3].magSize,
    ];
    this.reserveAmmo = [...INITIAL_RESERVE_AMMO];

    this.score = 0;
    this.totalKills = 0;
    this.totalShotsFired = 0;
    this.totalShotsHit = 0;
    this.killStreak = 0;
    this.streakTimer = 0;
    this.lowHpRadioSent = false;
    this.streakRadioSentAt = 0;
    this.player.hp = 100;
    this.player.maxHp = 100;
    this.player.flares = 2;

    this.beginLevel(this.levelNumber, null, true);

    this.callbacks.onRadioEvent({
      event: 'game_start',
      wave: this.levelNumber,
      healthPercent: 100,
    });
  }

  public retryCurrentLevel(): void {
    const startSlot = this.activeWeaponIndex;
    this.launchLevel({
      level: this.levelNumber,
      mapId: this.mapId,
      difficulty: this.difficulty,
      startingWeaponIndex: startSlot,
      viewMode: this.viewMode,
    });
  }

  public deployNextLevel(): void {
    if (this.screen !== 'LEVEL_CLEAR' || this.levelNumber >= 10) return;
    const nextLevel = this.levelNumber + 1;
    const nextCfg = getLevelConfig(nextLevel);
    const plan = this.directorPlan;

    this.clearDynamicEntities();
    this.mapId = nextCfg.defaultMap;
    this.loadMap(nextCfg.defaultMap);

    // Partial health & reserve ammo restock between campaign levels
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + 35);
    if (this.player.hp >= 40) this.lowHpRadioSent = false;
    this.player.flares = Math.min(6, Math.max(this.player.flares, 2));
    this.reserveAmmo[1] = Math.min(MAX_RESERVE_AMMO[1], Math.max(this.reserveAmmo[1], 24));
    this.reserveAmmo[2] = Math.min(MAX_RESERVE_AMMO[2], Math.max(this.reserveAmmo[2], 112));
    this.reserveAmmo[3] = Math.min(MAX_RESERVE_AMMO[3], Math.max(this.reserveAmmo[3], 28));

    this.beginLevel(nextLevel, plan, false);

    this.callbacks.onRadioEvent({
      event: 'wave_start',
      wave: this.levelNumber,
      healthPercent: (this.player.hp / this.player.maxHp) * 100,
      hazard: this.hazard,
    });
  }

  private beginLevel(levelNum: number, plan: DirectorPlan | null, isFreshLaunch: boolean): void {
    const cfg = getLevelConfig(levelNum);
    const spawnPt = MAP_DEFINITIONS[this.mapId].playerSpawn;

    this.levelNumber = levelNum;
    this.levelCodename = cfg.codename;
    this.levelBriefing = cfg.briefing;
    this.hazard = plan?.hazard && levelNum > 1 ? plan.hazard : cfg.hazard;
    this.speedMultiplier = plan?.speedMultiplier
      ? Number(((cfg.speedMultiplier + plan.speedMultiplier) * 0.5).toFixed(2))
      : cfg.speedMultiplier;

    this.player.x = spawnPt.x;
    this.player.y = spawnPt.y;
    this.player.angle = -Math.PI * 0.5;
    this.player.pitch = 0;
    this.player.dashTimer = 0;
    this.player.dashCooldown = 0;
    this.player.invulnTimer = 0.6;

    this.camWorldX = toWorldX(this.player.x);
    this.camWorldZ = toWorldZ(this.player.y);

    this.fireCooldown = 0;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.muzzleFlashTimer = 0;
    this.walkBobTime = 0;
    this.walkBobAmount = 0;
    this.recoilKick = 0;
    this.hitmarkerTimer = 0;
    this.damagePulse = 0;
    this.killsThisLevel = 0;
    this.levelKillCoins = 0;

    if (!isFreshLaunch) {
      // Top off magazines cleanly at mission start
      for (let i = 0; i < 4; i++) {
        this.ammoInMag[i] = CORE_WEAPONS[i].magSize;
      }
    }

    const walkers = plan
      ? Math.max(cfg.walkers - 2, Math.min(cfg.walkers + 4, plan.walkerCount))
      : cfg.walkers;
    const runners = plan
      ? Math.max(cfg.runners - 2, Math.min(cfg.runners + 4, plan.runnerCount))
      : cfg.runners;
    const brutes = plan
      ? Math.max(cfg.brutes, Math.min(cfg.brutes + 1, plan.bruteCount))
      : cfg.brutes;

    this.setupWaveQueue(walkers, runners, brutes, Boolean(cfg.hasBoss));
    this.killTarget = this.spawnQueue.length;
    this.resetWaveTelemetry();
    this.syncActiveWeaponVisuals();

    this.screen = 'PLAYING';
    this.directorPlan = null;
    this.lastTime = performance.now();
    this.syncCameraViewVisibility();
    if (this.viewMode === 'fps') {
      this.requestPointerLock();
    }
    this.emitHud();
  }

  private syncActiveWeaponVisuals(): void {
    const wep = this.weapons[this.activeWeaponIndex] || CORE_WEAPONS[0];
    const kind = wep.modelKind || 'pistol';
    this.fpsWeaponRig.setActiveWeapon(kind, wep.projectileColor, wep.specialEffect);
    this.playerRig.weaponBarrelMat.color.set(wep.projectileColor);
    this.playerRig.weaponBarrelMat.emissive.set(wep.projectileColor);
  }

  public togglePause(): void {
    if (this.screen === 'PLAYING') {
      this.screen = 'PAUSED';
      this.mouseDown = false;
      this.keys.clear();
      this.exitPointerLockSafely();
      this.syncCameraViewVisibility();
      this.emitHud();
    } else if (this.screen === 'PAUSED') {
      this.screen = 'PLAYING';
      this.lastTime = performance.now();
      this.syncCameraViewVisibility();
      if (this.viewMode === 'fps') {
        this.requestPointerLock();
      }
      this.emitHud();
    }
  }

  public setDirectorLoading(loading: boolean): void {
    this.directorLoading = loading;
    this.emitHud();
  }

  public setDirectorPlan(plan: DirectorPlan): void {
    this.directorPlan = plan;
    this.directorLoading = false;
    this.emitHud();
  }

  public switchWeapon(index: WeaponSlotIndex): void {
    if (this.screen !== 'PLAYING') return;
    if (!this.isWeaponSlotUnlocked(index)) return;
    if (this.activeWeaponIndex === index) return;

    this.activeWeaponIndex = index;
    this.isReloading = false;
    this.reloadTimer = 0;

    this.syncActiveWeaponVisuals();
    soundEngine.playReloadStart();
    this.emitHud();
  }

  private cycleWeapon(dir: 1 | -1): void {
    if (this.screen !== 'PLAYING') return;
    const available: WeaponSlotIndex[] = ([0, 1, 2, 3] as WeaponSlotIndex[]).filter((slot) =>
      this.isWeaponSlotUnlocked(slot)
    );
    if (available.length <= 1) return;
    const pos = Math.max(0, available.indexOf(this.activeWeaponIndex));
    const nextPos = (pos + dir + available.length) % available.length;
    this.switchWeapon(available[nextPos]);
  }

  private setupWaveQueue(
    walkers: number,
    runners: number,
    brutes: number,
    hasBoss: boolean
  ): void {
    const queue: ZombieKind[] = [];
    for (let i = 0; i < walkers; i++) queue.push('walker');
    for (let i = 0; i < runners; i++) queue.push('runner');
    for (let i = 0; i < brutes; i++) queue.push('brute');
    for (let i = queue.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [queue[i], queue[j]] = [queue[j], queue[i]];
    }
    if (hasBoss) {
      const insertIdx = Math.min(6, queue.length);
      queue.splice(insertIdx, 0, 'apex_boss');
    }
    this.spawnQueue = queue;
    this.spawnTimer = 0.45;
    this.bruteAlertedThisWave = false;
  }

  private resetWaveTelemetry(): void {
    this.waveShotsFired = 0;
    this.waveShotsHit = 0;
    this.waveDamageTaken = 0;
    this.waveDistanceMoved = 0;
    this.waveElapsed = 0;
    this.waveCampingTime = 0;
    this.campAnchorX = this.player.x;
    this.campAnchorY = this.player.y;
    this.campCheckTimer = 0;
    this.weaponUsageCount = [0, 0, 0, 0];
  }

  // Input handlers
  private onResizeBound = () => this.handleResize();
  private onKeyDownBound = (e: KeyboardEvent) => this.handleKeyDown(e);
  private onKeyUpBound = (e: KeyboardEvent) => this.handleKeyUp(e);
  private onMouseMoveBound = (e: MouseEvent) => this.handleMouseMove(e);
  private onMouseDownBound = (e: MouseEvent) => this.handleMouseDown(e);
  private onMouseUpBound = (e: MouseEvent) => this.handleMouseUp(e);
  private onWheelBound = (e: WheelEvent) => this.handleWheel(e);
  private onPointerLockChangeBound = () => this.handlePointerLockChange();
  private onContextLostBound = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
  };
  private onContextRestoredBound = () => {
    this.contextLost = false;
  };
  private onBlurBound = () => {
    this.keys.clear();
    this.mouseDown = false;
  };

  private bindInputs(): void {
    const dom = this.renderer.domElement;
    window.addEventListener('resize', this.onResizeBound);
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('mousemove', this.onMouseMoveBound);
    dom.addEventListener('mousedown', this.onMouseDownBound);
    window.addEventListener('mouseup', this.onMouseUpBound);
    dom.addEventListener('wheel', this.onWheelBound, { passive: true });
    document.addEventListener('pointerlockchange', this.onPointerLockChangeBound);
    dom.addEventListener('webglcontextlost', this.onContextLostBound);
    dom.addEventListener('webglcontextrestored', this.onContextRestoredBound);
    window.addEventListener('blur', this.onBlurBound);
  }

  private unbindInputs(): void {
    const dom = this.renderer.domElement;
    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('mousemove', this.onMouseMoveBound);
    dom.removeEventListener('mousedown', this.onMouseDownBound);
    window.removeEventListener('mouseup', this.onMouseUpBound);
    dom.removeEventListener('wheel', this.onWheelBound);
    document.removeEventListener('pointerlockchange', this.onPointerLockChangeBound);
    dom.removeEventListener('webglcontextlost', this.onContextLostBound);
    dom.removeEventListener('webglcontextrestored', this.onContextRestoredBound);
    window.removeEventListener('blur', this.onBlurBound);
  }

  private handleWheel(e: WheelEvent): void {
    if (this.screen !== 'PLAYING') return;
    if (Math.abs(e.deltaY) < 4) return;
    this.cycleWeapon(e.deltaY > 0 ? 1 : -1);
  }

  private handlePointerLockChange(): void {
    const locked = document.pointerLockElement === this.renderer.domElement;
    this.pointerLocked = locked;

    if (!locked) {
      this.mouseDown = false;
      if (this.intentionalUnlock) {
        this.intentionalUnlock = false;
      } else if (this.viewMode === 'fps' && this.screen === 'PLAYING') {
        this.togglePause();
        return;
      }
    }
    this.emitHud();
  }

  private handleResize(): void {
    const w = Math.max(1, this.mountEl.clientWidth || window.innerWidth);
    const h = Math.max(1, this.mountEl.clientHeight || window.innerHeight);
    const aspect = w / h;

    this.topDownCamera.aspect = aspect;
    this.topDownCamera.updateProjectionMatrix();
    this.fpsCamera.aspect = aspect;
    this.fpsCamera.updateProjectionMatrix();

    if (this.isSoftwareGl) {
      this.renderer.setSize(w, h);
    } else {
      const dprCap = this.graphicsQuality === 'high' ? 2 : this.graphicsQuality === 'medium' ? 1.5 : 1;
      const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
      this.renderer.setPixelRatio(dpr);
      this.renderer.setSize(w, h);
      if (this.composer) {
        this.composer.setPixelRatio(dpr);
        this.composer.setSize(w, h);
      }
      if (this.bloomPass) {
        this.bloomPass.setSize(w, h);
      }
    }
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
      return;
    }

    const code = e.code;
    if (code === 'KeyP' || code === 'Escape' || code === 'KeyO') {
      if (this.screen === 'PLAYING' || this.screen === 'PAUSED') {
        e.preventDefault();
        this.togglePause();
        return;
      }
    }

    if (code === 'KeyV') {
      if (this.screen === 'PLAYING' || this.screen === 'PAUSED') {
        e.preventDefault();
        this.toggleViewMode();
        return;
      }
    }

    if (this.screen !== 'PLAYING') return;

    if (code === 'KeyT' || code === 'KeyM') {
      e.preventDefault();
      this.callbacks.onToggleTtsHotkey?.();
      return;
    }

    if (code === 'KeyN') {
      e.preventDefault();
      this.callbacks.onToggleMuteHotkey?.();
      return;
    }

    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      e.preventDefault();
    }

    this.keys.add(code);

    if (code === 'KeyR') {
      this.startReload();
    } else if (code === 'KeyF') {
      this.throwFlare();
    } else if (code === 'Space') {
      this.triggerDash();
    } else if (code === 'Digit1') {
      this.switchWeapon(0);
    } else if (code === 'Digit2') {
      this.switchWeapon(1);
    } else if (code === 'Digit3') {
      this.switchWeapon(2);
    } else if (code === 'Digit4') {
      this.switchWeapon(3);
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private handleMouseMove(e: MouseEvent): void {
    if (this.viewMode === 'fps' && this.screen === 'PLAYING') {
      if (this.pointerLocked) {
        const dx = e.movementX * 0.0024 * this.sensitivity;
        const dy = e.movementY * 0.002 * this.sensitivity;
        this.player.angle += dx;
        this.player.pitch = Math.max(-0.55, Math.min(0.55, this.player.pitch - dy));
        this.weaponSwayX = Math.max(-0.04, Math.min(0.04, this.weaponSwayX - dx * 0.45));
        this.weaponSwayY = Math.max(-0.03, Math.min(0.03, this.weaponSwayY + dy * 0.45));
      }
      return;
    }
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.mouseClientX = e.clientX - rect.left;
    this.mouseClientY = e.clientY - rect.top;
  }

  private handleMouseDown(e: MouseEvent): void {
    if (e.button !== 0) return;
    soundEngine.init();
    if (this.screen === 'PLAYING') {
      if (this.viewMode === 'fps' && !this.pointerLocked) {
        this.requestPointerLock();
        return;
      }
      this.mouseDown = true;
    }
  }

  private handleMouseUp(e: MouseEvent): void {
    if (e.button === 0) {
      this.mouseDown = false;
    }
  }

  private startReload(): void {
    if (this.isReloading) return;
    const weapon = this.weapons[this.activeWeaponIndex];
    if (!weapon) return;
    const currentAmmo = this.ammoInMag[this.activeWeaponIndex];
    if (currentAmmo >= weapon.magSize) return;
    const reserve = this.reserveAmmo[this.activeWeaponIndex];
    if (!weapon.isStarter && reserve <= 0) return;

    this.isReloading = true;
    this.reloadTimer = weapon.reloadTimeMs / 1000;
    soundEngine.playReloadStart();
    this.emitHud();
  }

  private finishReload(): void {
    const weapon = this.weapons[this.activeWeaponIndex];
    if (!weapon) {
      this.isReloading = false;
      return;
    }
    const current = this.ammoInMag[this.activeWeaponIndex];
    const needed = weapon.magSize - current;
    if (weapon.isStarter) {
      this.ammoInMag[this.activeWeaponIndex] = weapon.magSize;
    } else {
      const reserve = this.reserveAmmo[this.activeWeaponIndex];
      const taken = Math.min(needed, reserve);
      this.ammoInMag[this.activeWeaponIndex] += taken;
      this.reserveAmmo[this.activeWeaponIndex] -= taken;
    }
    this.isReloading = false;
    this.reloadTimer = 0;
    soundEngine.playReloadComplete();
    this.emitHud();
  }

  private getMoveAxes(): { dx: number; dy: number } {
    if (this.viewMode === 'fps') {
      let fwd = 0;
      let strafe = 0;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) fwd += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) fwd -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) strafe += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) strafe -= 1;

      if (fwd === 0 && strafe === 0) return { dx: 0, dy: 0 };
      const cos = Math.cos(this.player.angle);
      const sin = Math.sin(this.player.angle);
      const rawDx = cos * fwd - sin * strafe;
      const rawDy = sin * fwd + cos * strafe;
      const len = Math.hypot(rawDx, rawDy) || 1;
      return { dx: rawDx / len, dy: rawDy / len };
    }

    let mx = 0;
    let my = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) my -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) my += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;
    if (mx === 0 && my === 0) return { dx: 0, dy: 0 };
    const len = Math.hypot(mx, my);
    return { dx: mx / len, dy: my / len };
  }

  private triggerDash(): void {
    if (this.player.dashCooldown > 0 || this.player.dashTimer > 0) return;

    let { dx, dy } = this.getMoveAxes();
    if (dx === 0 && dy === 0) {
      dx = Math.cos(this.player.angle);
      dy = Math.sin(this.player.angle);
    }

    this.player.dashDx = dx;
    this.player.dashDy = dy;
    this.player.dashTimer = 0.17;
    this.player.invulnTimer = 0.28;
    this.player.dashCooldown = this.player.dashCooldownTotal;
    soundEngine.playDash();
    this.emitHud();
  }

  private throwFlare(): void {
    if (this.player.flares <= 0) return;
    this.player.flares -= 1;

    let dx = Math.cos(this.player.angle);
    let dy = Math.sin(this.player.angle);
    let targetDist = 225;

    if (this.viewMode === 'topdown') {
      const mdx = this.mouseWorldX - this.player.x;
      const mdy = this.mouseWorldY - this.player.y;
      const mDist = Math.hypot(mdx, mdy) || 1;
      dx = mdx / mDist;
      dy = mdy / mDist;
      targetDist = Math.min(280, Math.max(80, mDist));
    }

    const speed = targetDist * 2.4;
    const fx = this.player.x + Math.cos(this.player.angle) * 18;
    const fy = this.player.y + Math.sin(this.player.angle) * 18;

    const group = createFlareGroup();
    group.position.set(toWorldX(fx), 0, toWorldZ(fy));
    this.scene.add(group);

    this.flares.push({
      x: fx,
      y: fy,
      vx: dx * speed,
      vy: dy * speed,
      life: 10.0,
      maxLife: 10.0,
      burnAcc: 0,
      group,
    });

    soundEngine.playFlareThrow();
    this.emitHud();
  }

  private update(dt: number): void {
    this.globalTime += dt;

    this.updateRain(dt);
    this.updateAtmosphereColors(dt);

    // Update map animated light hooks (lamps, police lightbars, ambulance flashers)
    if (this.currentMap) {
      const dimFactor =
        this.screen === 'PLAYING' && this.hazard === 'blackout_flicker' ? this.flickerDim : 1.0;
      for (const hook of this.currentMap.lightHooks) {
        hook.update(this.globalTime, dimFactor);
      }
    }

    if (this.screen === 'DASHBOARD') {
      this.dashboardOrbitAngle += dt * 0.14;
      const rX = 28;
      const rZ = 21;
      this.topDownCamera.position.set(
        Math.cos(this.dashboardOrbitAngle) * rX,
        17.5,
        Math.sin(this.dashboardOrbitAngle) * rZ
      );
      this.topDownCamera.lookAt(0, 1.4, 0);
      this.flashlight.intensity = 0;
      this.playerHaloLight.intensity = 0;
      this.muzzlePointLight.intensity = 0;
      return;
    }

    if (this.screen !== 'PLAYING') {
      this.updateDeadCorpses(dt);
      this.updateParticles3D(dt);
      this.updateCameras(dt, true);
      this.updateFlashlight();
      return;
    }

    this.waveElapsed += dt;

    if (this.viewMode === 'topdown') {
      const rect = this.renderer.domElement.getBoundingClientRect();
      const w = Math.max(1, rect.width);
      const h = Math.max(1, rect.height);
      _ndc.set((this.mouseClientX / w) * 2 - 1, -(this.mouseClientY / h) * 2 + 1);
      this.raycaster.setFromCamera(_ndc, this.topDownCamera);
      if (this.raycaster.ray.intersectPlane(_aimPlane, _v3A)) {
        this.mouseWorldX = Math.max(0, Math.min(WORLD_W, toSimX(_v3A.x)));
        this.mouseWorldY = Math.max(0, Math.min(WORLD_H, toSimY(_v3A.z)));
        this.player.angle = Math.atan2(
          this.mouseWorldY - this.player.y,
          this.mouseWorldX - this.player.x
        );
      }
      this.topDownReticle.position.set(toWorldX(this.mouseWorldX), 0.08, toWorldZ(this.mouseWorldY));
      this.topDownReticle.visible = true;
    } else {
      this.topDownReticle.visible = false;
    }

    // Hazard flicker
    if (this.hazard === 'blackout_flicker') {
      this.flickerTimer -= dt;
      if (this.flickerTimer <= 0) {
        if (this.flickerDim < 1) {
          this.flickerDim = 1;
          this.flickerTimer = 2.6 + Math.random() * 3.4;
        } else {
          this.flickerDim = 0.16 + Math.random() * 0.2;
          this.flickerTimer = 0.12 + Math.random() * 0.22;
        }
      }
    } else {
      this.flickerDim = 1;
    }

    if (this.player.dashCooldown > 0) this.player.dashCooldown = Math.max(0, this.player.dashCooldown - dt);
    if (this.player.invulnTimer > 0) this.player.invulnTimer = Math.max(0, this.player.invulnTimer - dt);
    if (this.fireCooldown > 0) this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (this.muzzleFlashTimer > 0) this.muzzleFlashTimer = Math.max(0, this.muzzleFlashTimer - dt);
    if (this.emptyClickCooldown > 0) this.emptyClickCooldown = Math.max(0, this.emptyClickCooldown - dt);
    if (this.recoilKick > 0) this.recoilKick = Math.max(0, this.recoilKick - dt * 6.5);
    if (this.hitmarkerTimer > 0) this.hitmarkerTimer = Math.max(0, this.hitmarkerTimer - dt);
    if (this.damagePulse > 0) this.damagePulse = Math.max(0, this.damagePulse - dt * 2.2);
    if (this.pickupNoticeTimer > 0) {
      this.pickupNoticeTimer -= dt;
      if (this.pickupNoticeTimer <= 0) {
        this.pickupNotice = null;
      }
    }

    this.weaponSwayX *= Math.pow(0.0008, dt);
    this.weaponSwayY *= Math.pow(0.0008, dt);

    if (this.streakTimer > 0) {
      this.streakTimer -= dt;
      if (this.streakTimer <= 0) this.killStreak = 0;
    }

    if (this.isReloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.finishReload();
      }
    }

    // Player movement with active weapon weight multiplier
    const prevX = this.player.x;
    const prevY = this.player.y;
    const activeWep = this.weapons[this.activeWeaponIndex] || CORE_WEAPONS[0];
    const moveMult = activeWep.moveSpeedMultiplier ?? 1.0;

    if (this.player.dashTimer > 0) {
      this.player.dashTimer -= dt;
      const dashSpeed = 760;
      this.player.x += this.player.dashDx * dashSpeed * dt;
      this.player.y += this.player.dashDy * dashSpeed * dt;
      if (Math.random() < 0.7) {
        this.spawnParticle3D(
          toWorldX(this.player.x),
          0.9,
          toWorldZ(this.player.y),
          (Math.random() - 0.5) * 1.5,
          1.2,
          (Math.random() - 0.5) * 1.5,
          0xfb923c,
          0.22,
          0.09,
          0
        );
      }
    } else {
      const { dx, dy } = this.getMoveAxes();
      if (dx !== 0 || dy !== 0) {
        this.player.x += dx * this.player.speed * moveMult * dt;
        this.player.y += dy * this.player.speed * moveMult * dt;
      }
    }

    this.resolveEntityCollisions(this.player, PLAYER_RADIUS);
    const stepDist = Math.hypot(this.player.x - prevX, this.player.y - prevY);
    this.waveDistanceMoved += stepDist;

    const moving = stepDist > 0.35;
    if (moving) {
      this.walkBobTime += dt * 10.5;
      this.walkBobAmount = Math.min(1, this.walkBobAmount + dt * 8);
    } else {
      this.walkBobAmount = Math.max(0, this.walkBobAmount - dt * 8);
    }

    // Camping telemetry sampling
    this.campCheckTimer += dt;
    if (this.campCheckTimer >= 0.5) {
      const distFromAnchor = Math.hypot(
        this.player.x - this.campAnchorX,
        this.player.y - this.campAnchorY
      );
      if (distFromAnchor < 140) {
        this.waveCampingTime += this.campCheckTimer;
      } else {
        this.campAnchorX = this.player.x;
        this.campAnchorY = this.player.y;
      }
      this.campCheckTimer = 0;
    }

    if (this.mouseDown) {
      this.tryFire();
    }

    this.updateSpawning(dt);
    this.updateBullets(dt);
    this.updateFlares(dt);
    this.updateZombies(dt);
    this.updateDeadCorpses(dt);
    this.updateDrops(dt);
    this.updateShells(dt);
    this.updateParticles3D(dt);
    this.updateArcs(dt);

    if (this.shakeTrauma > 0) {
      this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.8);
      const mag = this.shakeTrauma * this.shakeTrauma * 0.42;
      this.shakeX = (Math.random() - 0.5) * 2 * mag;
      this.shakeZ = (Math.random() - 0.5) * 2 * mag;
    } else {
      this.shakeX = 0;
      this.shakeZ = 0;
    }

    this.syncPlayerRig(dt);
    this.updateCameras(dt, false);
    this.updateFlashlight();
    this.updateFpsWeaponRig();

    // Level completion check
    if (this.spawnQueue.length === 0 && this.zombies.length === 0 && this.player.hp > 0) {
      this.completeLevel();
      return;
    }

    this.hudSyncAcc += dt;
    if (this.hudSyncAcc >= 0.065) {
      this.hudSyncAcc = 0;
      this.emitHud();
    }
  }

  private updateAtmosphereColors(dt: number): void {
    const mapDef = MAP_DEFINITIONS[this.mapId];
    const diff = DIFFICULTIES[this.difficulty];
    const onDash = this.screen === 'DASHBOARD';
    const isTopDownActive = !onDash && this.viewMode === 'topdown';
    const isBloodMoon = !onDash && this.hazard === 'blood_moon';
    const isFog = !onDash && this.hazard === 'heavy_fog';

    const targetBg = isBloodMoon ? 0x1a0607 : mapDef.bgHex;
    const baseDensity = isFog ? 0.072 : isBloodMoon ? 0.048 : mapDef.fogDensity;
    const rawDensity = onDash ? mapDef.fogDensity * 0.72 : baseDensity * diff.fogDensityMult;
    const targetDensity = isTopDownActive ? rawDensity * 0.3 : rawDensity;
    this.fog.density += (targetDensity - this.fog.density) * Math.min(1, dt * 3);

    _colScratch.setHex(targetBg);
    (this.scene.background as THREE.Color).lerp(_colScratch, Math.min(1, dt * 3));
    this.fog.color.copy(this.scene.background as THREE.Color);

    this.bloodMoonOrb.visible = isBloodMoon;

    if (onDash) {
      this.moonLight.color.setHex(mapDef.moonHex);
      this.moonLight.intensity = mapDef.moonIntensity * 1.25;
      this.hemiLight.color.setHex(mapDef.hemiSkyHex);
      this.hemiLight.groundColor.setHex(mapDef.hemiGroundHex);
      this.hemiLight.intensity = mapDef.hemiIntensity * 1.35;
      this.topDownFillLight.color.setHex(0x9ab8e4);
      this.topDownFillLight.intensity = 0.45;
      this.scene.environmentIntensity = 0.55;
    } else if (isTopDownActive) {
      this.moonLight.color.setHex(isBloodMoon ? 0xdc3842 : 0x8eb2e6);
      this.moonLight.intensity = 0.55;
      this.hemiLight.color.setHex(isBloodMoon ? 0x9b3a40 : 0x6b88b4);
      this.hemiLight.groundColor.setHex(isBloodMoon ? 0x3a1812 : 0x3b2616);
      this.hemiLight.intensity = isFog ? 1.05 : 1.2;
      this.topDownFillLight.color.setHex(isBloodMoon ? 0xd46a5a : 0xaec8ec);
      this.topDownFillLight.intensity = isFog ? 0.72 : 0.85;
      this.scene.environmentIntensity = 0.72;
    } else {
      this.moonLight.color.setHex(isBloodMoon ? 0x9e1b22 : mapDef.moonHex);
      this.moonLight.intensity = mapDef.moonIntensity;
      this.hemiLight.color.setHex(isBloodMoon ? 0x6b2228 : mapDef.hemiSkyHex);
      this.hemiLight.groundColor.setHex(mapDef.hemiGroundHex);
      this.hemiLight.intensity = mapDef.hemiIntensity;
      this.topDownFillLight.intensity = 0;
      this.scene.environmentIntensity = 0.42;
    }

    if (this.vignettePass) {
      this.vignettePass.uniforms.uDamagePulse.value = onDash ? 0 : this.damagePulse;
    }
  }

  private updateRain(dt: number): void {
    const px = this.screen === 'DASHBOARD' ? 0 : toWorldX(this.player.x);
    const pz = this.screen === 'DASHBOARD' ? 0 : toWorldZ(this.player.y);
    const activeCount = this.isSoftwareGl
      ? 260
      : this.graphicsQuality === 'high'
        ? 1500
        : this.graphicsQuality === 'medium'
          ? 900
          : 350;

    const arr = this.rainPosAttr.array as Float32Array;
    const fallSpeed = 24;
    const windX = -1.6;
    const windZ = -0.8;

    for (let i = 0; i < activeCount; i++) {
      let rx = this.rainSeeds[i * 3] + windX * dt;
      let ry = this.rainSeeds[i * 3 + 1] - fallSpeed * dt;
      let rz = this.rainSeeds[i * 3 + 2] + windZ * dt;

      if (ry < 0) {
        if (Math.random() < 0.035) {
          this.spawnSplash(px + rx, pz + rz);
        }
        ry = 15 + Math.random() * 2;
        rx = (Math.random() - 0.5) * 48;
        rz = (Math.random() - 0.5) * 48;
      }
      this.rainSeeds[i * 3] = rx;
      this.rainSeeds[i * 3 + 1] = ry;
      this.rainSeeds[i * 3 + 2] = rz;

      const wx = px + rx;
      const wz = pz + rz;
      const idx = i * 6;
      arr[idx] = wx;
      arr[idx + 1] = ry;
      arr[idx + 2] = wz;
      arr[idx + 3] = wx - 0.06;
      arr[idx + 4] = ry - 0.52;
      arr[idx + 5] = wz - 0.04;
    }
    this.rainPosAttr.needsUpdate = true;

    for (const sp of this.splashes) {
      if (!sp.active) continue;
      sp.age += dt;
      if (sp.age >= sp.maxAge) {
        sp.active = false;
        sp.mesh.visible = false;
        continue;
      }
      const t = sp.age / sp.maxAge;
      const s = 1 + t * 2.4;
      sp.mesh.scale.set(s, 1, s);
      sp.mat.opacity = (1 - t) * 0.35;
    }
  }

  private spawnSplash(wx: number, wz: number): void {
    const sp = this.splashes[this.splashCursor];
    this.splashCursor = (this.splashCursor + 1) % this.splashes.length;
    sp.active = true;
    sp.age = 0;
    sp.mesh.position.set(wx, 0.025, wz);
    sp.mesh.scale.set(1, 1, 1);
    sp.mat.opacity = 0.35;
    sp.mesh.visible = true;
  }

  private computeAimLaserMeters(): number {
    const dx = Math.cos(this.player.angle);
    const dy = Math.sin(this.player.angle);
    const ox = this.player.x + dx * 19.2;
    const oy = this.player.y + dy * 19.2;
    let maxDist = 230;

    if (Math.abs(dx) > 1e-5) {
      const tx1 = (8 - ox) / dx;
      const tx2 = (WORLD_W - 8 - ox) / dx;
      if (tx1 > 0 && tx1 < maxDist) maxDist = tx1;
      if (tx2 > 0 && tx2 < maxDist) maxDist = tx2;
    }
    if (Math.abs(dy) > 1e-5) {
      const ty1 = (8 - oy) / dy;
      const ty2 = (WORLD_H - 8 - oy) / dy;
      if (ty1 > 0 && ty1 < maxDist) maxDist = ty1;
      if (ty2 > 0 && ty2 < maxDist) maxDist = ty2;
    }

    for (let i = 0; i < this.obstacles.length; i++) {
      const obs = this.obstacles[i];
      let tmin = 0;
      let tmax = maxDist;

      if (Math.abs(dx) < 1e-6) {
        if (ox < obs.x || ox > obs.x + obs.w) continue;
      } else {
        const invX = 1 / dx;
        let t1 = (obs.x - ox) * invX;
        let t2 = (obs.x + obs.w - ox) * invX;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
        }
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) continue;
      }

      if (Math.abs(dy) < 1e-6) {
        if (oy < obs.y || oy > obs.y + obs.h) continue;
      } else {
        const invY = 1 / dy;
        let t1 = (obs.y - oy) * invY;
        let t2 = (obs.y + obs.h - oy) * invY;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
        }
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) continue;
      }

      if (tmin > 0 && tmin < maxDist) {
        maxDist = tmin;
      }
    }

    return Math.max(0.35, maxDist * WORLD_SCALE);
  }

  private syncPlayerRig(_dt: number): void {
    const wx = toWorldX(this.player.x);
    const wz = toWorldZ(this.player.y);
    this.playerRig.root.position.set(wx, 0, wz);
    this.playerRig.root.rotation.y = Math.PI * 0.5 - this.player.angle;

    const swing = Math.sin(this.walkBobTime) * 0.55 * this.walkBobAmount;
    this.playerRig.leftLeg.rotation.x = swing;
    this.playerRig.rightLeg.rotation.x = -swing;

    const showLaser = this.viewMode === 'topdown' && this.screen === 'PLAYING';
    this.playerRig.aimLaser.visible = showLaser;
    if (showLaser) {
      const lenMeters = this.computeAimLaserMeters();
      this.playerRig.aimLaserBeam.scale.z = lenMeters;
      this.playerRig.aimLaserDot.position.z = lenMeters;
    }

    if (this.isReloading) {
      this.playerRig.reloadRing.visible = true;
      this.playerRig.reloadRing.rotation.z = this.globalTime * 4;
    } else {
      this.playerRig.reloadRing.visible = false;
    }
  }

  private updateCameras(dt: number, centerOnly: boolean): void {
    const px = toWorldX(this.player.x);
    const pz = toWorldZ(this.player.y);

    if (this.viewMode === 'fps') {
      const targetFov =
        this.player.dashTimer > 0 ? Math.min(108, this.fpsFov + 6) : this.fpsFov;
      if (Math.abs(this.fpsCamera.fov - targetFov) > 0.05) {
        this.fpsCamera.fov += (targetFov - this.fpsCamera.fov) * Math.min(1, dt * 14);
        this.fpsCamera.updateProjectionMatrix();
      }

      const bobY = Math.sin(this.walkBobTime * 2) * 0.048 * this.walkBobAmount;
      const bobX = Math.cos(this.walkBobTime) * 0.025 * this.walkBobAmount;
      const rightX = -Math.sin(this.player.angle);
      const rightZ = Math.cos(this.player.angle);

      this.fpsCamera.position.set(
        px + rightX * bobX + this.shakeX * 0.28,
        1.65 + bobY,
        pz + rightZ * bobX + this.shakeZ * 0.28
      );

      const cosP = Math.cos(this.player.pitch);
      const lookX = Math.cos(this.player.angle) * cosP;
      const lookY = Math.sin(this.player.pitch);
      const lookZ = Math.sin(this.player.angle) * cosP;

      this.fpsCamera.lookAt(
        this.fpsCamera.position.x + lookX * 10,
        this.fpsCamera.position.y + lookY * 10,
        this.fpsCamera.position.z + lookZ * 10
      );
    } else {
      const lookOffset = centerOnly ? 0 : 2.6;
      const targetX = px + Math.cos(this.player.angle) * lookOffset;
      const targetZ = pz + Math.sin(this.player.angle) * lookOffset;
      const lerp = 1 - Math.pow(0.0005, dt);
      this.camWorldX += (targetX - this.camWorldX) * lerp;
      this.camWorldZ += (targetZ - this.camWorldZ) * lerp;

      this.topDownCamera.position.set(
        this.camWorldX + this.shakeX,
        33.5,
        this.camWorldZ + 9.5 + this.shakeZ
      );
      this.topDownCamera.lookAt(this.camWorldX + this.shakeX, 0.4, this.camWorldZ + this.shakeZ);
    }
  }

  private updateFlashlight(): void {
    const px = toWorldX(this.player.x);
    const pz = toWorldZ(this.player.y);
    const isFps = this.viewMode === 'fps';
    const isFog = this.hazard === 'heavy_fog';
    const diff = DIFFICULTIES[this.difficulty];

    const dirX = Math.cos(this.player.angle);
    const dirZ = Math.sin(this.player.angle);

    if (isFps) {
      const cosP = Math.cos(this.player.pitch);
      const fx = px + dirX * 0.35;
      const fy = 1.48;
      const fz = pz + dirZ * 0.35;
      this.flashlight.position.set(fx, fy, fz);
      this.flashlightTarget.position.set(
        fx + dirX * cosP * 18,
        fy + Math.sin(this.player.pitch) * 18,
        fz + dirZ * cosP * 18
      );
      this.beamCone.position.set(fx, fy - 0.08, fz);
      this.beamCone.lookAt(this.flashlightTarget.position);
      this.beamCone.scale.set(1, 1, 1);
      this.beamConeMat.opacity = 0.022 * this.flickerDim;

      this.flashlight.angle = Math.PI * 0.22;
      this.flashlight.penumbra = 0.55;
      this.flashlight.distance = (isFog ? 26 : 46) * diff.flashlightRangeMult;
      this.flashlight.intensity = (isFog ? 90 : 122) * this.flickerDim;
      this.flashlight.shadow.camera.far = 44;
      this.playerHaloLight.intensity = 0;
    } else {
      const fx = px + dirX * 0.55;
      const fy = 1.32;
      const fz = pz + dirZ * 0.55;
      this.flashlight.position.set(fx, fy, fz);
      this.flashlightTarget.position.set(fx + dirX * 18, 0.15, fz + dirZ * 18);
      this.beamCone.position.set(fx, fy, fz);
      this.beamCone.lookAt(this.flashlightTarget.position);
      this.beamCone.scale.set(1.38, 1.38, 1.12);
      this.beamConeMat.opacity = 0.068 * this.flickerDim;

      this.flashlight.angle = Math.PI * 0.22 * 1.4;
      this.flashlight.penumbra = 0.62;
      this.flashlight.distance = (isFog ? 34 : 58) * diff.flashlightRangeMult;
      this.flashlight.intensity = (isFog ? 150 : 210) * this.flickerDim;
      this.flashlight.shadow.camera.far = 58;

      this.playerHaloLight.position.set(px, 5.5, pz);
      this.playerHaloLight.intensity =
        this.screen === 'PLAYING' ? (isFog ? 18 : 24) : this.screen === 'DASHBOARD' ? 0 : 14;
    }

    if (this.muzzleFlashTimer > 0) {
      this.muzzlePointLight.position.set(px + dirX * 1.1, 1.35, pz + dirZ * 1.1);
      this.muzzlePointLight.intensity = isFps ? 6 : 16;
    } else {
      this.muzzlePointLight.intensity = 0;
    }
  }

  private updateFpsWeaponRig(): void {
    const wep = this.weapons[this.activeWeaponIndex] || CORE_WEAPONS[0];
    const reloadPct = this.isReloading
      ? Math.min(1, Math.max(0, 1 - this.reloadTimer / (wep.reloadTimeMs / 1000)))
      : 0;

    const bobX = Math.cos(this.walkBobTime) * 0.014 * this.walkBobAmount;
    const bobY = Math.abs(Math.sin(this.walkBobTime)) * 0.016 * this.walkBobAmount;
    const reloadDip = this.isReloading ? Math.sin(reloadPct * Math.PI) * 0.14 : 0;

    this.fpsWeaponRig.gunGroup.position.set(
      0.24 + bobX + this.weaponSwayX,
      -0.22 - bobY + this.weaponSwayY - reloadDip - this.recoilKick * 0.018,
      -0.46 + this.recoilKick * 0.075
    );
    this.fpsWeaponRig.gunGroup.rotation.set(
      this.recoilKick * 0.14 - (this.isReloading ? Math.sin(reloadPct * Math.PI) * 0.35 : 0),
      -this.weaponSwayX * 0.6,
      this.weaponSwayX * 0.8
    );

    if (this.isReloading) {
      const magDrop = Math.sin(reloadPct * Math.PI) * 0.24;
      this.fpsWeaponRig.magazineGroup.position.y = -0.08 - magDrop;
      this.fpsWeaponRig.magazineGroup.rotation.x = reloadPct * 0.45;
    } else {
      this.fpsWeaponRig.magazineGroup.position.y = -0.08;
      this.fpsWeaponRig.magazineGroup.rotation.x = 0;
    }

    if (this.muzzleFlashTimer > 0) {
      this.fpsWeaponRig.muzzleFlashGroup.visible = true;
      this.fpsWeaponRig.muzzleFlashGroup.rotation.z = Math.random() * Math.PI;
      const s = 0.8 + Math.random() * 0.5;
      this.fpsWeaponRig.muzzleFlashGroup.scale.set(s, s, s);
      this.fpsWeaponRig.muzzleLight.intensity = 10;
    } else {
      this.fpsWeaponRig.muzzleFlashGroup.visible = false;
      this.fpsWeaponRig.muzzleLight.intensity = 0;
    }

    if (wep.specialEffect !== 'none') {
      this.fpsWeaponRig.coilMat.emissiveIntensity = 1.8 + Math.sin(this.globalTime * 8) * 0.35;
    }
  }

  private tryFire(): void {
    if (this.isReloading || this.fireCooldown > 0) return;
    const weapon = this.weapons[this.activeWeaponIndex];
    if (!weapon) return;

    const currentMag = this.ammoInMag[this.activeWeaponIndex];
    const reserve = this.reserveAmmo[this.activeWeaponIndex];
    if (currentMag <= 0) {
      if (this.emptyClickCooldown <= 0) {
        soundEngine.playEmptyClick();
        this.emptyClickCooldown = 0.25;
      }
      if (weapon.isStarter || reserve > 0) {
        this.startReload();
      }
      return;
    }

    this.ammoInMag[this.activeWeaponIndex] -= 1;
    this.fireCooldown = weapon.fireRateMs / 1000;
    this.muzzleFlashTimer = 0.065;
    this.recoilKick = Math.min(1, this.recoilKick + (weapon.modelKind === 'shotgun' ? 0.9 : 0.62));
    this.weaponUsageCount[this.activeWeaponIndex] += 1;

    const barrelLen = 22;
    const spawnX = this.player.x + Math.cos(this.player.angle) * barrelLen;
    const spawnY = this.player.y + Math.sin(this.player.angle) * barrelLen;
    const spreadRad = (weapon.spreadDegrees * Math.PI) / 180;
    const bulletSpeed =
      weapon.modelKind === 'rifle' || weapon.specialEffect === 'piercing' ? 1160 : 940;
    const pierce = weapon.pierceCount ?? (weapon.specialEffect === 'piercing' ? 2 : 1);

    for (let i = 0; i < weapon.projectilesPerShot; i++) {
      const offset = (Math.random() - 0.5) * spreadRad;
      const angle = this.player.angle + offset;
      const vx = Math.cos(angle) * bulletSpeed;
      const vy = Math.sin(angle) * bulletSpeed;

      const mat = new THREE.MeshBasicMaterial({ color: weapon.projectileColor });
      const mesh = new THREE.Mesh(this.sharedBulletGeo, mat);
      const bx = toWorldX(spawnX);
      const bz = toWorldZ(spawnY);
      mesh.position.set(bx, 1.24, bz);
      mesh.rotation.y = Math.PI * 0.5 - angle;
      this.scene.add(mesh);

      this.bullets.push({
        x: spawnX,
        y: spawnY,
        prevX: spawnX,
        prevY: spawnY,
        vx,
        vy,
        damage: weapon.damage,
        color: weapon.projectileColor,
        effect: weapon.specialEffect,
        pierceLeft: pierce,
        hitIds: new Set<number>(),
        life: 1.4,
        mesh,
      });

      this.waveShotsFired += 1;
      this.totalShotsFired += 1;
    }

    this.spawnShellCasing();
    this.addShake(weapon.modelKind === 'shotgun' ? 0.28 : 0.16, this.player.angle + Math.PI);
    soundEngine.playCoreShot(
      weapon.modelKind || 'pistol',
      weapon.damage,
      weapon.specialEffect,
      weapon.projectilesPerShot
    );

    if (
      this.ammoInMag[this.activeWeaponIndex] === 0 &&
      (weapon.isStarter || this.reserveAmmo[this.activeWeaponIndex] > 0)
    ) {
      this.startReload();
    }
    this.emitHud();
  }

  private spawnShellCasing(): void {
    const ejectAngle = this.player.angle + Math.PI * 0.5 + (Math.random() - 0.5) * 0.35;
    const mesh = new THREE.Mesh(this.sharedShellGeo, this.sharedShellMat);
    mesh.position.set(
      toWorldX(this.player.x) + Math.cos(this.player.angle) * 0.4,
      1.32,
      toWorldZ(this.player.y) + Math.sin(this.player.angle) * 0.4
    );
    mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
    this.scene.add(mesh);

    const speed = 2.4 + Math.random() * 1.4;
    this.shells.push({
      mesh,
      vx: Math.cos(ejectAngle) * speed,
      vy: 2.2 + Math.random() * 1.2,
      vz: Math.sin(ejectAngle) * speed,
      rx: (Math.random() - 0.5) * 18,
      rz: (Math.random() - 0.5) * 18,
      settled: false,
    });

    while (this.shells.length > MAX_SHELLS) {
      const oldest = this.shells.shift();
      if (oldest) this.scene.remove(oldest.mesh);
    }
  }

  private updateShells(dt: number): void {
    for (const s of this.shells) {
      if (s.settled) continue;
      s.vy -= 14 * dt;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y += s.vy * dt;
      s.mesh.position.z += s.vz * dt;
      s.mesh.rotation.x += s.rx * dt;
      s.mesh.rotation.z += s.rz * dt;

      if (s.mesh.position.y <= 0.025) {
        s.mesh.position.y = 0.025;
        if (Math.abs(s.vy) < 0.8) {
          s.settled = true;
          s.mesh.rotation.x = Math.PI * 0.5;
        } else {
          s.vy = -s.vy * 0.42;
          s.vx *= 0.6;
          s.vz *= 0.6;
        }
      }
    }
  }

  private updateSpawning(dt: number): void {
    if (this.spawnQueue.length === 0) return;
    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return;

    const kind = this.spawnQueue.shift()!;
    this.spawnZombie(kind);
    const baseDelay = Math.max(0.32, 1.05 - this.levelNumber * 0.07);
    this.spawnTimer = baseDelay * (0.7 + Math.random() * 0.6);
  }

  private spawnZombie(kind: ZombieKind, forcedPos?: { x: number; y: number }): void {
    let sx = 40;
    let sy = 40;
    if (forcedPos) {
      sx = forcedPos.x;
      sy = forcedPos.y;
    } else {
      for (let attempt = 0; attempt < 8; attempt++) {
        const edge = Math.floor(Math.random() * 4);
        if (edge === 0) {
          sx = 40 + Math.random() * (WORLD_W - 80);
          sy = 26;
        } else if (edge === 1) {
          sx = WORLD_W - 26;
          sy = 40 + Math.random() * (WORLD_H - 80);
        } else if (edge === 2) {
          sx = 40 + Math.random() * (WORLD_W - 80);
          sy = WORLD_H - 26;
        } else {
          sx = 26;
          sy = 40 + Math.random() * (WORLD_H - 80);
        }
        if (Math.hypot(sx - this.player.x, sy - this.player.y) > 360) break;
      }
    }

    const diff = DIFFICULTIES[this.difficulty];
    const levelHpScale = 1 + (this.levelNumber - 1) * 0.12;
    let radius = 15;
    let hp = 56 * levelHpScale * diff.enemyHpMult;
    let speed = 104 * this.speedMultiplier * diff.enemySpeedMult;
    let damage = Math.round(12 * diff.enemyDamageMult);

    if (kind === 'runner') {
      radius = 12;
      hp = 32 * levelHpScale * diff.enemyHpMult;
      speed = 178 * this.speedMultiplier * diff.enemySpeedMult;
      damage = Math.round(9 * diff.enemyDamageMult);
    } else if (kind === 'brute') {
      radius = 25;
      hp = 230 * levelHpScale * diff.enemyHpMult;
      speed = 74 * this.speedMultiplier * diff.enemySpeedMult;
      damage = Math.round(24 * diff.enemyDamageMult);
      soundEngine.playBruteSpawn();
      if (!this.bruteAlertedThisWave) {
        this.bruteAlertedThisWave = true;
        this.callbacks.onRadioEvent({
          event: 'brute_spawn',
          wave: this.levelNumber,
          healthPercent: (this.player.hp / this.player.maxHp) * 100,
        });
      }
    } else if (kind === 'apex_boss') {
      radius = 34;
      hp = 1850 * diff.enemyHpMult;
      speed = 82 * this.speedMultiplier * diff.enemySpeedMult;
      damage = Math.round(34 * diff.enemyDamageMult);
      soundEngine.playBruteSpawn();
      this.callbacks.onRadioEvent({
        event: 'brute_spawn',
        wave: this.levelNumber,
        healthPercent: (this.player.hp / this.player.maxHp) * 100,
      });
    }

    const rig = createZombieGroup(kind);
    const angle = Math.atan2(this.player.y - sy, this.player.x - sx);
    rig.root.position.set(toWorldX(sx), 0, toWorldZ(sy));
    rig.root.rotation.y = Math.PI * 0.5 - angle;
    this.scene.add(rig.root);

    this.zombies.push({
      id: this.nextId++,
      kind,
      x: sx,
      y: sy,
      vx: 0,
      vy: 0,
      knockVx: 0,
      knockVy: 0,
      radius,
      hp,
      maxHp: hp,
      speed,
      damage,
      angle,
      hitFlash: 0,
      burnTimer: 0,
      burnTickAcc: 0,
      chillTimer: 0,
      lungePhase: Math.random() * Math.PI * 2,
      attackCooldown: 0,
      slamCooldown: kind === 'apex_boss' ? 4.5 : 0,
      slamWindup: 0,
      summoned70: false,
      summoned35: false,
      rig,
    });
  }

  private updateBullets(dt: number): void {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.prevX = b.x;
      b.prevY = b.y;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;

      if (b.life <= 0 || b.x < 0 || b.x > WORLD_W || b.y < 0 || b.y > WORLD_H) {
        this.removeBulletAt(i);
        continue;
      }

      b.mesh.position.set(toWorldX(b.x), 1.24, toWorldZ(b.y));

      let hitWall = false;
      for (const obs of this.obstacles) {
        if (b.x >= obs.x && b.x <= obs.x + obs.w && b.y >= obs.y && b.y <= obs.y + obs.h) {
          hitWall = true;
          break;
        }
      }
      if (hitWall) {
        this.spawnBurst3D(toWorldX(b.x), 1.15, toWorldZ(b.y), 0xfdba74, 7, 6.5);
        this.removeBulletAt(i);
        continue;
      }

      let removed = false;
      for (let zIdx = this.zombies.length - 1; zIdx >= 0; zIdx--) {
        const z = this.zombies[zIdx];
        if (b.hitIds.has(z.id)) continue;

        const midX = (b.prevX + b.x) * 0.5;
        const midY = (b.prevY + b.y) * 0.5;
        const hitDist = z.radius + 5;
        const d1 = Math.hypot(b.x - z.x, b.y - z.y);
        const d2 = Math.hypot(midX - z.x, midY - z.y);

        if (d1 <= hitDist || d2 <= hitDist) {
          b.hitIds.add(z.id);
          this.waveShotsHit += 1;
          this.totalShotsHit += 1;

          const dirAngle = Math.atan2(b.vy, b.vx);
          this.damageZombie(z, b.damage, dirAngle, b.effect, false);

          if (b.effect === 'chain_lightning') {
            this.triggerChainLightning(z, Math.round(b.damage * 0.55));
          } else if (b.effect === 'incendiary') {
            z.burnTimer = 3.0;
          } else if (b.effect === 'cryo_slow') {
            z.chillTimer = 3.2;
          }

          b.pierceLeft -= 1;
          if (b.pierceLeft <= 0) {
            this.removeBulletAt(i);
            removed = true;
            break;
          }
        }
      }
      if (removed) continue;
    }
  }

  private removeBulletAt(index: number): void {
    const b = this.bullets[index];
    this.scene.remove(b.mesh);
    (b.mesh.material as THREE.Material).dispose();
    this.bullets.splice(index, 1);
  }

  private triggerChainLightning(source: Zombie, arcDamage: number): void {
    const candidates = this.zombies
      .filter((other) => other.id !== source.id && other.hp > 0)
      .map((other) => ({
        zombie: other,
        dist: Math.hypot(other.x - source.x, other.y - source.y),
      }))
      .filter((c) => c.dist <= 175)
      .sort((a, b) => a.dist - b.dist)
      .slice(0, 2);

    for (const c of candidates) {
      const target = c.zombie;
      const pts: THREE.Vector3[] = [new THREE.Vector3(toWorldX(source.x), 1.15, toWorldZ(source.y))];
      const segments = 5;
      for (let s = 1; s < segments; s++) {
        const t = s / segments;
        const bx = source.x + (target.x - source.x) * t + (Math.random() - 0.5) * 28;
        const by = source.y + (target.y - source.y) * t + (Math.random() - 0.5) * 28;
        pts.push(new THREE.Vector3(toWorldX(bx), 1.0 + Math.random() * 0.5, toWorldZ(by)));
      }
      pts.push(new THREE.Vector3(toWorldX(target.x), 1.15, toWorldZ(target.y)));

      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 1,
      });
      const line = new THREE.Line(geo, mat);
      this.scene.add(line);
      this.arcs.push({ line, life: 0.16, maxLife: 0.16 });

      this.damageZombie(
        target,
        arcDamage,
        Math.atan2(target.y - source.y, target.x - source.x),
        'none',
        true
      );
      this.spawnBurst3D(toWorldX(target.x), 1.2, toWorldZ(target.y), 0x22d3ee, 6, 5.5);
    }
  }

  private damageZombie(
    z: Zombie,
    amount: number,
    impactAngle: number,
    effect: WeaponSpec['specialEffect'],
    isArcOrDot: boolean
  ): void {
    const isCrit = !isArcOrDot && Math.random() < 0.14;
    const finalDmg = isCrit ? Math.round(amount * 1.45) : amount;
    z.hp -= finalDmg;
    z.hitFlash = 0.085;

    const isHeavy = z.kind === 'brute' || z.kind === 'apex_boss';
    const kbForce =
      effect === 'knockback'
        ? z.kind === 'apex_boss'
          ? 70
          : isHeavy
            ? 145
            : 340
        : isHeavy
          ? 24
          : 90;
    z.knockVx += Math.cos(impactAngle) * kbForce;
    z.knockVy += Math.sin(impactAngle) * kbForce;

    if (!isArcOrDot) {
      this.hitmarkerTimer = 0.14;
      this.spawnBurst3D(toWorldX(z.x), 1.15, toWorldZ(z.y), 0xef4444, 8, 6.2);
    }

    // Boss phase escort summons at 70% and 35% HP
    if (z.kind === 'apex_boss' && z.hp > 0) {
      const hpRatio = z.hp / z.maxHp;
      if (!z.summoned70 && hpRatio <= 0.7) {
        z.summoned70 = true;
        this.summonBossEscorts(z, 3);
      } else if (!z.summoned35 && hpRatio <= 0.35) {
        z.summoned35 = true;
        this.summonBossEscorts(z, 4);
      }
    }

    if (z.hp <= 0) {
      this.killZombie(z);
    } else if (!isArcOrDot) {
      soundEngine.playZombieHit(false);
    }
  }

  private summonBossEscorts(boss: Zombie, count: number): void {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const sx = Math.min(WORLD_W - 40, Math.max(40, boss.x + Math.cos(a) * 110));
      const sy = Math.min(WORLD_H - 40, Math.max(40, boss.y + Math.sin(a) * 110));
      this.spawnZombie('runner', { x: sx, y: sy });
      this.killTarget += 1;
    }
    this.spawnBurst3D(toWorldX(boss.x), 1.5, toWorldZ(boss.y), 0xef4444, 16, 7.5);
  }

  private killZombie(z: Zombie): void {
    const idx = this.zombies.indexOf(z);
    if (idx !== -1) this.zombies.splice(idx, 1);

    soundEngine.playZombieHit(true);
    this.spawnBurst3D(
      toWorldX(z.x),
      1.1,
      toWorldZ(z.y),
      0xdc2626,
      z.kind === 'apex_boss' ? 30 : z.kind === 'brute' ? 20 : 12,
      8.0
    );

    const pool = new THREE.Mesh(this.sharedBloodGeo, this.sharedBloodMat);
    const scale = z.kind === 'apex_boss' ? 2.4 : z.kind === 'brute' ? 1.75 : 1.05;
    pool.scale.set(scale, 1, scale * (0.85 + Math.random() * 0.3));
    pool.position.set(toWorldX(z.x), 0.016, toWorldZ(z.y));
    pool.rotation.y = Math.random() * Math.PI * 2;
    this.scene.add(pool);
    this.bloodDecals.push(pool);
    while (this.bloodDecals.length > MAX_BLOOD_DECALS) {
      const old = this.bloodDecals.shift();
      if (old) this.scene.remove(old);
    }

    z.rig.hpBarGroup.visible = false;
    if (z.rig.slamRingMesh) z.rig.slamRingMesh.visible = false;
    z.rig.eyeMat.color.setHex(0x1f1714);
    for (const mat of z.rig.bodyMats) {
      mat.emissive.setHex(0x000000);
      mat.emissiveIntensity = 0;
    }
    this.deadCorpses.push({
      rig: z.rig,
      age: 0,
      maxAge: 4.0,
      fallDir: Math.random() < 0.5 ? -1 : 1,
      sideTilt: (Math.random() - 0.5) * 0.45,
    });

    this.totalKills += 1;
    this.killsThisLevel += 1;
    this.killStreak += 1;
    this.streakTimer = 3.5;

    const diff = DIFFICULTIES[this.difficulty];
    const basePts =
      z.kind === 'apex_boss' ? 1200 : z.kind === 'brute' ? 250 : z.kind === 'runner' ? 95 : 60;
    this.score += Math.round(basePts * diff.scoreMult);

    const baseCoins =
      z.kind === 'apex_boss' ? 300 : z.kind === 'brute' ? 40 : z.kind === 'runner' ? 15 : 10;
    const bountyCoins = Math.round(baseCoins * diff.scoreMult);
    this.career.coins += bountyCoins;
    this.levelKillCoins += bountyCoins;

    this.career.totalKills += 1;
    if (this.score > this.career.highScore) {
      this.career.highScore = this.score;
    }

    if (
      this.killStreak >= 10 &&
      this.killStreak % 10 === 0 &&
      this.killStreak !== this.streakRadioSentAt
    ) {
      this.streakRadioSentAt = this.killStreak;
      this.callbacks.onRadioEvent({
        event: 'kill_streak',
        wave: this.levelNumber,
        healthPercent: (this.player.hp / this.player.maxHp) * 100,
        killStreak: this.killStreak,
      });
    }

    if (z.kind === 'apex_boss') {
      const bossStash = Math.round(300 * diff.scoreMult);
      this.spawnDrop('coin', z.x - 18, z.y - 12, bossStash);
      if (Math.random() < Math.min(0.95, 0.75 * diff.dropRateMult)) {
        this.spawnDrop(Math.random() < 0.5 ? 'medkit' : 'ammo', z.x + 18, z.y + 8);
      }
    } else if (z.kind === 'brute') {
      const bruteStash = Math.round(75 * diff.scoreMult);
      this.spawnDrop('coin', z.x - 18, z.y - 12, bruteStash);
      if (Math.random() < Math.min(0.95, 0.65 * diff.dropRateMult)) {
        this.spawnDrop(Math.random() < 0.5 ? 'medkit' : 'ammo', z.x + 18, z.y + 8);
      }
    } else {
      const rate = diff.dropRateMult;
      const roll = Math.random();
      const coinDropVal = Math.round((15 + Math.floor(Math.random() * 11)) * diff.scoreMult);
      if (roll < 0.2 * rate) {
        this.spawnDrop('coin', z.x, z.y, coinDropVal);
      } else {
        if (roll < 0.34 * rate) {
          this.spawnDrop('ammo', z.x, z.y);
        } else if (roll < 0.41 * rate) {
          this.spawnDrop('medkit', z.x, z.y);
        } else if (roll < 0.46 * rate) {
          this.spawnDrop('flare', z.x, z.y);
        }
        if (Math.random() < 0.25 * rate) {
          this.spawnDrop('coin', z.x + 14, z.y - 10, coinDropVal);
        }
      }
    }
  }

  private updateDeadCorpses(dt: number): void {
    for (let i = this.deadCorpses.length - 1; i >= 0; i--) {
      const c = this.deadCorpses[i];
      c.age += dt;
      const fallT = Math.min(1, c.age / 0.38);
      const ease = 1 - Math.pow(1 - fallT, 3);
      c.rig.root.rotation.x = ease * (Math.PI * 0.48) * c.fallDir;
      c.rig.root.rotation.z = ease * c.sideTilt;
      c.rig.root.position.y = ease * 0.18;
      c.rig.leftArmPivot.rotation.x = -ease * 1.1;
      c.rig.rightArmPivot.rotation.x = -ease * 0.85;

      if (c.age > c.maxAge - 0.8) {
        const sink = (c.age - (c.maxAge - 0.8)) / 0.8;
        c.rig.root.position.y = 0.18 - sink * 0.65;
      }

      if (c.age >= c.maxAge) {
        this.scene.remove(c.rig.root);
        this.deadCorpses.splice(i, 1);
      }
    }
  }

  private showPickupNotice(msg: string): void {
    this.pickupNotice = msg;
    this.pickupNoticeTimer = 1.9;
  }

  private spawnDrop(kind: DropKind, x: number, y: number, coinValue?: number): void {
    const clampedX = Math.min(WORLD_W - 32, Math.max(32, x));
    const clampedY = Math.min(WORLD_H - 32, Math.max(32, y));
    const resolvedCoinVal = kind === 'coin' ? coinValue ?? 15 : undefined;

    const group = createDropGroup(kind, (resolvedCoinVal ?? 0) >= 75);
    this.applyDropViewBrightness(group);
    group.position.set(toWorldX(clampedX), 0, toWorldZ(clampedY));
    this.scene.add(group);

    this.drops.push({
      id: this.nextId++,
      kind,
      x: clampedX,
      y: clampedY,
      coinValue: resolvedCoinVal,
      bobPhase: Math.random() * Math.PI * 2,
      life: 28,
      group,
    });
  }

  private applyDropViewBrightness(group: THREE.Group): void {
    const isTopDown = this.viewMode === 'topdown';
    const boosted = group.userData.boostedMats as
      | Array<{ mat: THREE.MeshStandardMaterial; baseEmissive: number }>
      | undefined;
    if (boosted) {
      const mult = isTopDown ? 1.85 : 1.0;
      for (let i = 0; i < boosted.length; i++) {
        boosted[i].mat.emissiveIntensity = boosted[i].baseEmissive * mult;
      }
    }
    const beaconMat = group.userData.beaconMat as THREE.MeshBasicMaterial | undefined;
    if (beaconMat) {
      beaconMat.opacity = isTopDown ? 0.85 : 0.55;
    }
  }

  private updateFlares(dt: number): void {
    for (let i = this.flares.length - 1; i >= 0; i--) {
      const f = this.flares[i];
      f.life -= dt;
      if (f.life <= 0) {
        this.scene.remove(f.group);
        this.flares.splice(i, 1);
        continue;
      }

      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.vx *= Math.pow(0.03, dt);
      f.vy *= Math.pow(0.03, dt);
      this.resolveEntityCollisions(f, 7);

      f.group.position.set(toWorldX(f.x), 0, toWorldZ(f.y));

      if (Math.random() < 0.5) {
        this.spawnParticle3D(
          toWorldX(f.x) + (Math.random() - 0.5) * 0.25,
          0.18,
          toWorldZ(f.y) + (Math.random() - 0.5) * 0.25,
          (Math.random() - 0.5) * 1.4,
          1.8 + Math.random() * 1.8,
          (Math.random() - 0.5) * 1.4,
          Math.random() < 0.65 ? 0xef4444 : 0xfb923c,
          0.55,
          0.07,
          -1.5
        );
      }

      f.burnAcc += dt;
      if (f.burnAcc >= 0.45) {
        f.burnAcc = 0;
        for (let zIdx = this.zombies.length - 1; zIdx >= 0; zIdx--) {
          const z = this.zombies[zIdx];
          if (Math.hypot(z.x - f.x, z.y - f.y) <= 220) {
            this.damageZombie(z, 4, 0, 'none', true);
          }
        }
      }
    }

    for (let i = 0; i < MAX_FLARE_LIGHTS; i++) {
      const fl = this.flareLights[i];
      if (i < this.flares.length) {
        const f = this.flares[i];
        const flicker = 24 + Math.sin(this.globalTime * 28 + i * 2) * 5;
        fl.position.set(toWorldX(f.x), 0.55, toWorldZ(f.y));
        fl.intensity = flicker * Math.min(1, f.life * 0.8);
      } else {
        fl.intensity = 0;
      }
    }
  }

  private updateZombies(dt: number): void {
    const activeCam = this.getActiveCamera();
    const diff = DIFFICULTIES[this.difficulty];

    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const z = this.zombies[i];
      if (z.hitFlash > 0) z.hitFlash = Math.max(0, z.hitFlash - dt);
      if (z.attackCooldown > 0) z.attackCooldown = Math.max(0, z.attackCooldown - dt);

      if (z.burnTimer > 0) {
        z.burnTimer -= dt;
        z.burnTickAcc += dt;
        if (Math.random() < 0.35) {
          this.spawnParticle3D(
            toWorldX(z.x) + (Math.random() - 0.5) * 0.5,
            1.1,
            toWorldZ(z.y) + (Math.random() - 0.5) * 0.5,
            (Math.random() - 0.5) * 1.2,
            2.2,
            (Math.random() - 0.5) * 1.2,
            0xfb923c,
            0.38,
            0.08,
            -1
          );
        }
        if (z.burnTickAcc >= 0.4) {
          z.burnTickAcc = 0;
          this.damageZombie(z, 6, 0, 'none', true);
          if (z.hp <= 0) continue;
        }
      }

      if (z.chillTimer > 0) {
        z.chillTimer = Math.max(0, z.chillTimer - dt);
      }

      let inFlare = false;
      for (const f of this.flares) {
        if (Math.hypot(z.x - f.x, z.y - f.y) <= 220) {
          inFlare = true;
          break;
        }
      }

      const dx = this.player.x - z.x;
      const dy = this.player.y - z.y;
      const distToPlayer = Math.hypot(dx, dy);
      const baseAngle = Math.atan2(dy, dx);

      // Apex Alpha Brute shockwave slam attack
      let bossSpeedFactor = 1.0;
      if (z.kind === 'apex_boss' && z.rig.slamRingMesh && z.rig.slamRingMat) {
        if (z.slamWindup > 0) {
          z.slamWindup -= dt;
          bossSpeedFactor = 0.2;
          const progress = Math.min(1, Math.max(0, 1 - z.slamWindup / 1.1));
          const ringRadiusMeters = 1.2 + progress * (195 * WORLD_SCALE - 1.2);
          z.rig.slamRingMesh.visible = true;
          z.rig.slamRingMesh.scale.set(ringRadiusMeters, 1, ringRadiusMeters);
          z.rig.slamRingMat.opacity = 0.35 + Math.sin(progress * Math.PI) * 0.5;

          if (z.slamWindup <= 0) {
            z.rig.slamRingMesh.visible = false;
            z.slamCooldown = 5.6;
            soundEngine.playBossSlam();
            this.addShake(0.9, baseAngle);
            this.spawnBurst3D(toWorldX(z.x), 0.35, toWorldZ(z.y), 0xef4444, 24, 10);
            if (distToPlayer <= 195 && this.player.invulnTimer <= 0) {
              this.damagePlayer(Math.round(28 * diff.enemyDamageMult), baseAngle);
              this.player.x += Math.cos(baseAngle) * 48;
              this.player.y += Math.sin(baseAngle) * 48;
              this.resolveEntityCollisions(this.player, PLAYER_RADIUS);
            }
          }
        } else {
          z.rig.slamRingMesh.visible = false;
          z.slamCooldown = Math.max(0, z.slamCooldown - dt);
          if (z.slamCooldown <= 0 && distToPlayer <= 235) {
            z.slamWindup = 1.1;
          }
        }
      }

      z.lungePhase += dt * (z.kind === 'runner' ? 8 : 4.2);
      const weave = z.kind === 'runner' ? Math.sin(z.lungePhase) * 0.48 : 0;
      const moveAngle = baseAngle + weave;
      z.angle = baseAngle;

      const chillMult = z.chillTimer > 0 ? 0.45 : 1.0;
      const flareMult = inFlare ? 0.72 : 1.0;
      const lungeBoost =
        1 + Math.max(0, Math.sin(z.lungePhase)) * (z.kind === 'runner' ? 0.25 : 0.14);
      const curSpeed = z.speed * chillMult * flareMult * lungeBoost * bossSpeedFactor;

      let sepX = 0;
      let sepY = 0;
      for (let j = 0; j < this.zombies.length; j++) {
        if (i === j) continue;
        const o = this.zombies[j];
        const sdx = z.x - o.x;
        const sdy = z.y - o.y;
        const minD = z.radius + o.radius + 3;
        const sd = Math.hypot(sdx, sdy);
        if (sd > 0 && sd < minD) {
          const push = ((minD - sd) / minD) * 110;
          sepX += (sdx / sd) * push;
          sepY += (sdy / sd) * push;
        }
      }

      z.x += (Math.cos(moveAngle) * curSpeed + sepX + z.knockVx) * dt;
      z.y += (Math.sin(moveAngle) * curSpeed + sepY + z.knockVy) * dt;

      z.knockVx *= Math.pow(0.002, dt);
      z.knockVy *= Math.pow(0.002, dt);

      this.resolveEntityCollisions(z, z.radius);

      const rig = z.rig;
      rig.root.position.set(toWorldX(z.x), 0, toWorldZ(z.y));
      rig.root.rotation.y = Math.PI * 0.5 - z.angle;

      const stride = Math.sin(z.lungePhase) * 0.55;
      rig.leftLegPivot.rotation.x = stride;
      rig.rightLegPivot.rotation.x = -stride;
      if (z.slamWindup > 0) {
        rig.leftArmPivot.rotation.x = -1.75;
        rig.rightArmPivot.rotation.x = -1.75;
      } else {
        rig.leftArmPivot.rotation.x = -0.25 + Math.sin(z.lungePhase + 0.5) * 0.22;
        rig.rightArmPivot.rotation.x = -0.25 - Math.sin(z.lungePhase + 0.5) * 0.22;
      }
      rig.torsoPivot.rotation.z = Math.sin(z.lungePhase) * 0.08;
      rig.headGroup.rotation.z = -Math.sin(z.lungePhase * 0.5) * 0.14;

      for (let m = 0; m < rig.bodyMats.length; m++) {
        const mat = rig.bodyMats[m];
        if (z.hitFlash > 0) {
          mat.emissive.setHex(0xffffff);
          mat.emissiveIntensity = 1.4;
        } else if (z.slamWindup > 0) {
          mat.emissive.setHex(0xef4444);
          mat.emissiveIntensity = 0.75;
        } else if (z.chillTimer > 0) {
          mat.emissive.setHex(0x0284c7);
          mat.emissiveIntensity = 0.45;
        } else if (z.burnTimer > 0) {
          mat.emissive.setHex(0xea580c);
          mat.emissiveIntensity = 0.55;
        } else if (this.viewMode === 'topdown') {
          mat.emissive.copy(mat.color);
          mat.emissiveIntensity = 0.22;
        } else {
          mat.emissive.setHex(0x000000);
          mat.emissiveIntensity = 0;
        }
      }

      if (z.hp < z.maxHp && z.kind !== 'apex_boss') {
        rig.hpBarGroup.visible = true;
        rig.hpBarGroup.quaternion.copy(activeCam.quaternion);
        const pct = Math.max(0.01, z.hp / z.maxHp);
        rig.hpFillMesh.scale.x = pct;
        rig.hpFillMesh.position.x = -(1 - pct) * 0.53 * (z.kind === 'brute' ? 1.38 : 1);
      } else {
        rig.hpBarGroup.visible = false;
      }

      if (distToPlayer < PLAYER_RADIUS + z.radius + 2 && z.attackCooldown <= 0) {
        z.attackCooldown = 0.75;
        if (this.player.invulnTimer <= 0) {
          this.damagePlayer(z.damage, Math.atan2(this.player.y - z.y, this.player.x - z.x));
        }
      }
    }
  }

  private damagePlayer(amount: number, hitAngle: number): void {
    this.player.hp = Math.max(0, this.player.hp - amount);
    this.player.invulnTimer = 0.42;
    this.waveDamageTaken += amount;
    this.damagePulse = 1.0;
    this.addShake(0.65, hitAngle);
    this.spawnBurst3D(toWorldX(this.player.x), 1.2, toWorldZ(this.player.y), 0xef4444, 12, 6.5);
    soundEngine.playPlayerDamage();

    if (this.player.hp > 0 && this.player.hp < 30 && !this.lowHpRadioSent) {
      this.lowHpRadioSent = true;
      this.callbacks.onRadioEvent({
        event: 'low_hp',
        wave: this.levelNumber,
        healthPercent: (this.player.hp / this.player.maxHp) * 100,
      });
    }

    if (this.player.hp <= 0) {
      this.saveCareer();
      this.callbacks.onCareerSync?.(this.getCareerSnapshot());
      this.screen = 'GAME_OVER';
      this.mouseDown = false;
      this.keys.clear();
      this.exitPointerLockSafely();
      this.syncCameraViewVisibility();
    }
    this.emitHud();
  }

  private updateDrops(dt: number): void {
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.bobPhase += dt * 4;
      d.life -= dt;
      if (d.life <= 0) {
        this.scene.remove(d.group);
        this.drops.splice(i, 1);
        continue;
      }

      d.group.rotation.y += dt * 1.4;
      d.group.position.y = Math.sin(d.bobPhase) * 0.08;
      this.applyDropViewBrightness(d.group);

      const dist = Math.hypot(this.player.x - d.x, this.player.y - d.y);
      if (dist <= PLAYER_RADIUS + 20) {
        if (d.kind === 'coin') {
          const val = d.coinValue ?? 15;
          this.career.coins += val;
          this.levelKillCoins += val;
          this.saveCareer();
          this.showPickupNotice(val >= 75 ? `+${val} CR STASH` : `+${val} CR`);
          soundEngine.playCoinPickup();
        } else if (d.kind === 'ammo') {
          let totalGained = 0;
          const activeSlot = this.activeWeaponIndex;
          if (activeSlot > 0 && this.weapons[activeSlot] && this.isWeaponSlotUnlocked(activeSlot)) {
            const prev = this.reserveAmmo[activeSlot];
            this.reserveAmmo[activeSlot] = Math.min(
              MAX_RESERVE_AMMO[activeSlot],
              prev + AMMO_DROP_AMOUNTS[activeSlot]
            );
            totalGained += this.reserveAmmo[activeSlot] - prev;
          }
          for (const slot of [1, 2, 3] as WeaponSlotIndex[]) {
            if (!this.weapons[slot] || slot === activeSlot || !this.isWeaponSlotUnlocked(slot)) {
              continue;
            }
            const prev = this.reserveAmmo[slot];
            const bonus = Math.ceil(AMMO_DROP_AMOUNTS[slot] * 0.45);
            this.reserveAmmo[slot] = Math.min(MAX_RESERVE_AMMO[slot], prev + bonus);
            totalGained += this.reserveAmmo[slot] - prev;
          }
          this.showPickupNotice(totalGained > 0 ? `+${totalGained} AMMO` : 'AMMO FULL');
          soundEngine.playPickup('ammo');
        } else if (d.kind === 'medkit') {
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + 25);
          if (this.player.hp >= 40) this.lowHpRadioSent = false;
          this.showPickupNotice('+25 HP');
          soundEngine.playPickup('medkit');
        } else if (d.kind === 'flare') {
          this.player.flares = Math.min(6, this.player.flares + 1);
          this.showPickupNotice('+1 FLARE');
          soundEngine.playPickup('flare');
        } else {
          soundEngine.playPickup(d.kind);
        }

        this.spawnBurst3D(
          toWorldX(d.x),
          0.5,
          toWorldZ(d.y),
          d.kind === 'coin'
            ? 0xfbbf24
            : d.kind === 'medkit'
              ? 0x10b981
              : 0xfdba74,
          8,
          4.5
        );
        this.scene.remove(d.group);
        this.drops.splice(i, 1);
        this.emitHud();
      }
    }
  }

  private spawnParticle3D(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    hexColor: number,
    life: number,
    size: number,
    gravity: number
  ): void {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) {
        p.active = true;
        p.x = x;
        p.y = y;
        p.z = z;
        p.vx = vx;
        p.vy = vy;
        p.vz = vz;
        p.life = life;
        p.maxLife = life;
        p.size = size;
        p.gravity = gravity;
        p.color.setHex(hexColor);
        return;
      }
    }
  }

  private spawnBurst3D(
    x: number,
    y: number,
    z: number,
    hexColor: number,
    count: number,
    speed: number
  ): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = speed * (0.35 + Math.random() * 0.75);
      this.spawnParticle3D(
        x,
        y,
        z,
        Math.cos(a) * spd,
        1.2 + Math.random() * 3.5,
        Math.sin(a) * spd,
        hexColor,
        0.24 + Math.random() * 0.25,
        0.065 + Math.random() * 0.055,
        12
      );
    }
  }

  private updateParticles3D(dt: number): void {
    let anyChanged = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyChanged = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _m4.makeScale(0, 0, 0);
        this.particleInstanced.setMatrixAt(i, _m4);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.03) {
        p.y = 0.03;
        p.vy = -p.vy * 0.35;
        p.vx *= 0.65;
        p.vz *= 0.65;
      }

      const s = p.size * Math.max(0.1, p.life / p.maxLife);
      _v3B.set(p.x, p.y, p.z);
      _q.setFromAxisAngle(_upAxis, 0);
      _scaleV.set(s, s, s);
      _m4.compose(_v3B, _q, _scaleV);
      this.particleInstanced.setMatrixAt(i, _m4);
      this.particleInstanced.setColorAt(i, p.color);
    }

    if (anyChanged) {
      this.particleInstanced.instanceMatrix.needsUpdate = true;
      if (this.particleInstanced.instanceColor) {
        this.particleInstanced.instanceColor.needsUpdate = true;
      }
    }
  }

  private updateArcs(dt: number): void {
    for (let i = this.arcs.length - 1; i >= 0; i--) {
      const a = this.arcs[i];
      a.life -= dt;
      if (a.life <= 0) {
        this.scene.remove(a.line);
        a.line.geometry.dispose();
        (a.line.material as THREE.Material).dispose();
        this.arcs.splice(i, 1);
      } else {
        (a.line.material as THREE.LineBasicMaterial).opacity = a.life / a.maxLife;
      }
    }
  }

  private completeLevel(): void {
    const accuracyPercent =
      this.waveShotsFired > 0
        ? Math.round((this.waveShotsHit / this.waveShotsFired) * 100)
        : 0;
    const runAccuracy =
      this.totalShotsFired > 0
        ? Math.round((this.totalShotsHit / this.totalShotsFired) * 100)
        : 0;
    const campingRatio =
      this.waveElapsed > 0
        ? Number((this.waveCampingTime / this.waveElapsed).toFixed(2))
        : 0;

    let favIdx: WeaponSlotIndex = 0;
    let bestUsage = -1;
    for (let i = 0; i < 4; i++) {
      if (this.weapons[i] && this.weaponUsageCount[i] > bestUsage) {
        bestUsage = this.weaponUsageCount[i];
        favIdx = i as WeaponSlotIndex;
      }
    }
    const favoriteWeapon = (this.weapons[favIdx] || CORE_WEAPONS[0]).name;

    const telemetry: WaveTelemetry = {
      waveCompleted: this.levelNumber,
      accuracyPercent,
      damageTaken: Math.round(this.waveDamageTaken),
      distanceMoved: Math.round(this.waveDistanceMoved),
      campingRatio,
      favoriteWeapon,
      healthRemaining: Math.round(this.player.hp),
    };

    // Update & persist career progress + level clear coin reward
    const levelBonus = this.levelNumber * 75;
    this.career.coins += levelBonus;
    this.lastLevelCoinsBonus = levelBonus;
    this.career.clearedLevels[this.levelNumber] = pickHigherDifficulty(
      this.career.clearedLevels[this.levelNumber],
      this.difficulty
    );
    this.career.highestUnlockedLevel = Math.min(
      10,
      Math.max(this.career.highestUnlockedLevel, this.levelNumber + 1)
    );
    this.career.bestAccuracy = Math.max(this.career.bestAccuracy, runAccuracy);
    this.career.highScore = Math.max(this.career.highScore, this.score);
    this.saveCareer();
    this.callbacks.onCareerSync?.(this.getCareerSnapshot());

    this.lastWaveTelemetry = telemetry;
    this.mouseDown = false;
    this.keys.clear();
    this.exitPointerLockSafely();

    if (this.levelNumber >= 10) {
      this.screen = 'CAMPAIGN_VICTORY';
      this.syncCameraViewVisibility();
      this.emitHud();
    } else {
      this.screen = 'LEVEL_CLEAR';
      this.syncCameraViewVisibility();
      this.emitHud();
      this.callbacks.onWaveCleared(telemetry, this.levelNumber + 1);
    }
  }

  private resolveEntityCollisions(entity: { x: number; y: number }, radius: number): void {
    for (let pass = 0; pass < 2; pass++) {
      entity.x = Math.min(WORLD_W - radius - 8, Math.max(radius + 8, entity.x));
      entity.y = Math.min(WORLD_H - radius - 8, Math.max(radius + 8, entity.y));

      for (const obs of this.obstacles) {
        const closestX = Math.max(obs.x, Math.min(entity.x, obs.x + obs.w));
        const closestY = Math.max(obs.y, Math.min(entity.y, obs.y + obs.h));
        const dx = entity.x - closestX;
        const dy = entity.y - closestY;
        const distSq = dx * dx + dy * dy;

        if (distSq === 0) {
          const leftPen = entity.x - obs.x;
          const rightPen = obs.x + obs.w - entity.x;
          const topPen = entity.y - obs.y;
          const bottomPen = obs.y + obs.h - entity.y;
          const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
          if (minPen === leftPen) entity.x = obs.x - radius;
          else if (minPen === rightPen) entity.x = obs.x + obs.w + radius;
          else if (minPen === topPen) entity.y = obs.y - radius;
          else entity.y = obs.y + obs.h + radius;
        } else if (distSq < radius * radius) {
          const dist = Math.sqrt(distSq);
          const overlap = radius - dist;
          entity.x += (dx / dist) * overlap;
          entity.y += (dy / dist) * overlap;
        }
      }
    }
  }

  private addShake(trauma: number, angle: number): void {
    this.shakeTrauma = Math.min(1, this.shakeTrauma + trauma);
    this.shakeX += Math.cos(angle) * trauma * 0.28;
    this.shakeZ += Math.sin(angle) * trauma * 0.28;
  }

  private render(): void {
    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.getActiveCamera());
    }
  }

  private getBossHudState(): BossHudState | null {
    const boss = this.zombies.find((z) => z.kind === 'apex_boss' && z.hp > 0);
    if (!boss) return null;
    return {
      active: true,
      name: 'APEX ALPHA BRUTE',
      hp: Math.max(0, Math.ceil(boss.hp)),
      maxHp: Math.ceil(boss.maxHp),
    };
  }

  private emitHud(): void {
    const activeWep = this.weapons[this.activeWeaponIndex] || CORE_WEAPONS[0];
    const totalReload = activeWep.reloadTimeMs / 1000;
    const reloadProgress = this.isReloading
      ? Math.min(1, Math.max(0, 1 - this.reloadTimer / totalReload))
      : 0;

    this.callbacks.onHudUpdate({
      screen: this.screen,
      viewMode: this.viewMode,
      graphicsQuality: this.graphicsQuality,
      mapId: this.mapId,
      difficulty: this.difficulty,
      levelNumber: this.levelNumber,
      levelCodename: this.levelCodename,
      levelBriefing: this.levelBriefing,
      killTarget: this.killTarget,
      killsThisLevel: this.killsThisLevel,
      levelKillCoins: this.levelKillCoins,
      lastLevelCoinsBonus: this.lastLevelCoinsBonus,
      boss: this.getBossHudState(),
      pointerLocked: this.pointerLocked,
      sensitivity: this.sensitivity,
      fpsFov: this.fpsFov,
      brightness: this.brightness,
      hitmarkerActive: this.hitmarkerTimer > 0,
      crosshairSpread: Number((activeWep.spreadDegrees + this.recoilKick * 12).toFixed(1)),
      hp: Math.ceil(this.player.hp),
      maxHp: this.player.maxHp,
      wave: this.levelNumber,
      waveTitle: this.levelCodename,
      hazard: this.hazard,
      enemiesRemaining: this.spawnQueue.length + this.zombies.length,
      score: this.score,
      coins: this.career.coins,
      totalKills: this.totalKills,
      shotsFired: this.totalShotsFired,
      shotsHit: this.totalShotsHit,
      flares: this.player.flares,
      dashCooldownRemaining: Number(this.player.dashCooldown.toFixed(1)),
      dashCooldownTotal: this.player.dashCooldownTotal,
      activeWeaponIndex: this.activeWeaponIndex,
      weapons: [
        this.weapons[0],
        this.weapons[1],
        this.weapons[2],
        this.weapons[3],
      ],
      unlockedWeapons: [
        true,
        this.isWeaponSlotUnlocked(1),
        this.isWeaponSlotUnlocked(2),
        this.isWeaponSlotUnlocked(3),
      ],
      ammoInMag: [...this.ammoInMag] as [number, number, number, number],
      reserveAmmo: [...this.reserveAmmo] as [number, number, number, number],
      maxReserveAmmo: [...MAX_RESERVE_AMMO] as [number, number, number, number],
      isReloading: this.isReloading,
      reloadProgress,
      pickupNotice: this.pickupNotice,
      killStreak: this.killStreak,
      highScore: this.career.highScore,
      career: this.getCareerSnapshot(),
      directorPlan: this.directorPlan,
      directorLoading: this.directorLoading,
      lastWaveTelemetry: this.lastWaveTelemetry,
    });
  }
}
