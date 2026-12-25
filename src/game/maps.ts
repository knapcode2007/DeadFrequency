import * as THREE from 'three';
import { MapId } from '../types';
import { PbrTextureBundle, PbrTextureSet } from '../utils/textures';
import {
  AnimatedLightHook,
  ARENA_D,
  ARENA_W,
  createObstacleGroup,
  ObstacleDef,
  StreetLampDef,
  toWorldX,
  toWorldZ,
} from './models';

export interface MapDefinition {
  id: MapId;
  name: string;
  tagline: string;
  description: string;
  bgHex: number;
  fogDensity: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  moonHex: number;
  moonIntensity: number;
  lampColorHex: number;
  obstacles: ObstacleDef[];
  streetLamps: StreetLampDef[];
  playerSpawn: { x: number; y: number };
}

export const MAP_DEFINITIONS: Record<MapId, MapDefinition> = {
  downtown: {
    id: 'downtown',
    name: 'Blackout Downtown',
    tagline: 'Wet Asphalt Intersection',
    description:
      'Rain-slicked city avenue with abandoned cruisers, concrete Jersey barriers, and medium sightlines.',
    bgHex: 0x07080c,
    fogDensity: 0.04,
    hemiSkyHex: 0x3b5378,
    hemiGroundHex: 0x0d0b0a,
    hemiIntensity: 0.36,
    moonHex: 0x5d7ca8,
    moonIntensity: 0.3,
    lampColorHex: 0xfb923c,
    playerSpawn: { x: 800, y: 500 },
    obstacles: [
      { x: 250, y: 215, w: 144, h: 68, kind: 'police_car' },
      { x: 1185, y: 225, w: 144, h: 68, kind: 'police_car' },
      { x: 710, y: 175, w: 180, h: 36, kind: 'barricade' },
      { x: 455, y: 465, w: 72, h: 72, kind: 'pillar' },
      { x: 1072, y: 465, w: 72, h: 72, kind: 'pillar' },
      { x: 710, y: 785, w: 180, h: 36, kind: 'barricade' },
      { x: 245, y: 715, w: 155, h: 68, kind: 'van' },
      { x: 1180, y: 710, w: 144, h: 68, kind: 'police_car' },
    ],
    streetLamps: [
      { x: 410, y: 315, phase: 0.2 },
      { x: 800, y: 500, phase: 2.4 },
      { x: 1190, y: 680, phase: 4.1 },
    ],
  },
  depot: {
    id: 'depot',
    name: 'Quarantine Depot',
    tagline: 'Industrial Freight Yard',
    description:
      'Yellow-striped concrete slab packed with 6 rusted shipping containers, crates, and tight flanking lanes.',
    bgHex: 0x0a0806,
    fogDensity: 0.044,
    hemiSkyHex: 0x4b4238,
    hemiGroundHex: 0x100c08,
    hemiIntensity: 0.34,
    moonHex: 0x877258,
    moonIntensity: 0.25,
    lampColorHex: 0xf59e0b,
    playerSpawn: { x: 800, y: 500 },
    obstacles: [
      { x: 240, y: 200, w: 230, h: 86, kind: 'container', tint: 0x8f3a2e },
      { x: 1130, y: 200, w: 230, h: 86, kind: 'container', tint: 0x3b4d3f },
      { x: 590, y: 290, w: 86, h: 210, kind: 'container', tint: 0x354656 },
      { x: 924, y: 500, w: 86, h: 210, kind: 'container', tint: 0x8f3a2e },
      { x: 240, y: 714, w: 230, h: 86, kind: 'container', tint: 0x354656 },
      { x: 1130, y: 714, w: 230, h: 86, kind: 'container', tint: 0x5c4b37 },
      { x: 400, y: 475, w: 72, h: 72, kind: 'crate' },
      { x: 1135, y: 475, w: 72, h: 72, kind: 'crate' },
    ],
    streetLamps: [
      { x: 495, y: 245, phase: 0.7 },
      { x: 800, y: 500, phase: 1.9 },
      { x: 1105, y: 755, phase: 3.4 },
    ],
  },
  courtyard: {
    id: 'courtyard',
    name: 'St. Jude Courtyard',
    tagline: 'Stone Plaza & Fountain',
    description:
      'Weathered stone plaza anchored by a dry fountain for kiting, stone colonnades, and dense emerald fog.',
    bgHex: 0x060b0a,
    fogDensity: 0.05,
    hemiSkyHex: 0x2f4f48,
    hemiGroundHex: 0x0a0e0c,
    hemiIntensity: 0.35,
    moonHex: 0x4b756b,
    moonIntensity: 0.28,
    lampColorHex: 0xfdba74,
    playerSpawn: { x: 800, y: 690 },
    obstacles: [
      { x: 725, y: 425, w: 150, h: 150, kind: 'fountain' },
      { x: 410, y: 260, w: 74, h: 74, kind: 'stone_pillar' },
      { x: 1116, y: 260, w: 74, h: 74, kind: 'stone_pillar' },
      { x: 410, y: 666, w: 74, h: 74, kind: 'stone_pillar' },
      { x: 1116, y: 666, w: 74, h: 74, kind: 'stone_pillar' },
      { x: 210, y: 465, w: 165, h: 74, kind: 'ambulance' },
      { x: 710, y: 155, w: 180, h: 36, kind: 'barricade' },
      { x: 1210, y: 465, w: 76, h: 76, kind: 'crate' },
    ],
    streetLamps: [
      { x: 520, y: 360, phase: 0.4 },
      { x: 1080, y: 360, phase: 2.1 },
      { x: 800, y: 785, phase: 4.5 },
    ],
  },
};

export interface BuiltMapHandle {
  mapId: MapId;
  group: THREE.Group;
  lightHooks: AnimatedLightHook[];
  dispose: () => void;
}

export function buildMapScene(mapId: MapId, textures: PbrTextureBundle): BuiltMapHandle {
  const def = MAP_DEFINITIONS[mapId];
  const group = new THREE.Group();
  const lightHooks: AnimatedLightHook[] = [];

  // 1. Ground surface tailored to map
  const floorTexSet: PbrTextureSet =
    mapId === 'depot'
      ? textures.depotFloor
      : mapId === 'courtyard'
        ? textures.stoneTile
        : textures.asphalt;

  const groundGeo = new THREE.PlaneGeometry(ARENA_W, ARENA_D, 1, 1);
  groundGeo.rotateX(-Math.PI * 0.5);
  const groundMat = new THREE.MeshStandardMaterial({
    map: floorTexSet.map,
    normalMap: floorTexSet.normalMap,
    roughnessMap: floorTexSet.roughnessMap,
    roughness: mapId === 'depot' ? 0.86 : 0.9,
    metalness: 0.08,
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.receiveShadow = true;
  group.add(ground);

  // Outer pavement apron extending beyond perimeter
  const apronMat = new THREE.MeshStandardMaterial({
    color: mapId === 'courtyard' ? 0x090e0c : 0x0b0908,
    roughness: 0.95,
    metalness: 0.02,
  });
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(ARENA_W + 76, ARENA_D + 76), apronMat);
  apron.rotation.x = -Math.PI * 0.5;
  apron.position.y = -0.02;
  group.add(apron);

  // 2. Perimeter containment walls tailored per map
  const wallTex =
    mapId === 'downtown'
      ? textures.brickFacade
      : mapId === 'courtyard'
        ? textures.stoneTile
        : textures.concrete;
  const wallMat = new THREE.MeshStandardMaterial({
    map: wallTex.map,
    normalMap: wallTex.normalMap,
    roughnessMap: wallTex.roughnessMap,
    color: mapId === 'courtyard' ? 0x7c857d : 0xffffff,
    roughness: 0.92,
    metalness: 0.06,
  });
  const wallH = mapId === 'downtown' ? 4.2 : 3.2;
  const wallT = 0.85;
  const wallSpecs: Array<[number, number, number, number]> = [
    [0, -ARENA_D * 0.5 - wallT * 0.5, ARENA_W + wallT * 2, wallT],
    [0, ARENA_D * 0.5 + wallT * 0.5, ARENA_W + wallT * 2, wallT],
    [-ARENA_W * 0.5 - wallT * 0.5, 0, wallT, ARENA_D],
    [ARENA_W * 0.5 + wallT * 0.5, 0, wallT, ARENA_D],
  ];
  for (const [wx, wz, ww, wd] of wallSpecs) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(ww, wallH, wd), wallMat);
    wall.position.set(wx, wallH * 0.5, wz);
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);
  }

  // Downtown surrounding building silhouettes outside the walls
  if (mapId === 'downtown') {
    const bldgMat = new THREE.MeshStandardMaterial({
      map: textures.brickFacade.map,
      color: 0x3b3532,
      roughness: 0.92,
      metalness: 0.05,
    });
    const winMat = new THREE.MeshBasicMaterial({ color: 0x3d2e1e });
    const skylineSpecs: Array<[number, number, number, number, number]> = [
      [-ARENA_W * 0.5 - 9, -15, 14, 15, 14],
      [-ARENA_W * 0.5 - 9, 12, 14, 19, 16],
      [ARENA_W * 0.5 + 9, -10, 14, 17, 15],
      [ARENA_W * 0.5 + 9, 14, 14, 13, 14],
      [-18, -ARENA_D * 0.5 - 9, 18, 16, 12],
      [16, -ARENA_D * 0.5 - 9, 20, 18, 12],
    ];
    for (const [bx, bz, bw, bh, bd] of skylineSpecs) {
      const bldg = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), bldgMat);
      bldg.position.set(bx, bh * 0.5, bz);
      group.add(bldg);

      const litWin = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.8), winMat);
      litWin.position.set(bx, bh * 0.42, bz + (bz < 0 ? bd * 0.5 + 0.05 : -bd * 0.5 - 0.05));
      if (bz > 0) litWin.rotation.y = Math.PI;
      group.add(litWin);
    }
  }

  // 3. Tactical cover obstacles
  for (const obs of def.obstacles) {
    const { group: obsGroup, lightHooks: obsHooks } = createObstacleGroup(obs, textures);
    group.add(obsGroup);
    lightHooks.push(...obsHooks);
  }

  // 4. Streetlamps / Sodium floodlights
  const poleMat = new THREE.MeshStandardMaterial({
    map: textures.gunmetal.map,
    roughness: 0.55,
    metalness: 0.78,
  });

  for (const lamp of def.streetLamps) {
    const lx = toWorldX(lamp.x);
    const lz = toWorldZ(lamp.y);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 5.2, 10), poleMat);
    pole.position.set(lx, 2.6, lz);
    pole.castShadow = true;
    group.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 0.1), poleMat);
    arm.position.set(lx + 0.45, 5.15, lz);
    group.add(arm);

    const bulbMat = new THREE.MeshBasicMaterial({ color: def.lampColorHex });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), bulbMat);
    bulb.position.set(lx + 0.92, 5.05, lz);
    group.add(bulb);

    const light = new THREE.PointLight(def.lampColorHex, 4.6, 17, 1.8);
    light.position.set(lx + 0.92, 4.9, lz);
    group.add(light);

    const phase = lamp.phase;
    const baseHex = def.lampColorHex;
    lightHooks.push({
      update: (time: number, dimFactor: number) => {
        const wave =
          Math.sin(time * 7.2 + phase) * 0.18 + Math.sin(time * 23.0 + phase * 2) * 0.08;
        const glitch = Math.sin(time * 3.1 + phase) > 0.94 ? 0.2 : 1.0;
        light.intensity = Math.max(0.2, (4.4 + wave) * glitch * dimFactor);
        bulbMat.color.setHex(light.intensity > 1.8 ? baseHex : 0x5c3416);
      },
    });
  }

  // Clean recursive geometry + material disposal when switching maps or quitting
  const dispose = () => {
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry && !disposedGeos.has(mesh.geometry)) {
        disposedGeos.add(mesh.geometry);
        mesh.geometry.dispose();
      }
      if (mesh.material) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if (!disposedMats.has(m)) {
            disposedMats.add(m);
            m.dispose();
          }
        }
      }
    });
  };

  return { mapId, group, lightHooks, dispose };
}
