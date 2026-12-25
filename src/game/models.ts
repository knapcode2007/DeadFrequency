import * as THREE from 'three';
import { DropKind, WeaponModelKind, WeaponSpecialEffect, ZombieKind } from '../types';
import { PbrTextureBundle } from '../utils/textures';

export const WORLD_W = 1600;
export const WORLD_H = 1000;
export const WORLD_SCALE = 0.05; // 1600x1000 px -> 80m x 50m tactical arena
export const ARENA_W = WORLD_W * WORLD_SCALE;
export const ARENA_D = WORLD_H * WORLD_SCALE;

export function toWorldX(simX: number): number {
  return (simX - WORLD_W * 0.5) * WORLD_SCALE;
}

export function toWorldZ(simY: number): number {
  return (simY - WORLD_H * 0.5) * WORLD_SCALE;
}

export function toSimX(wx: number): number {
  return wx / WORLD_SCALE + WORLD_W * 0.5;
}

export function toSimY(wz: number): number {
  return wz / WORLD_SCALE + WORLD_H * 0.5;
}

export type ObstacleKind =
  | 'car'
  | 'van'
  | 'police_car'
  | 'ambulance'
  | 'barricade'
  | 'pillar'
  | 'container'
  | 'crate'
  | 'fountain'
  | 'stone_pillar';

export interface ObstacleDef {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: ObstacleKind;
  tint?: number;
}

export interface StreetLampDef {
  x: number;
  y: number;
  phase: number;
  color?: number;
}

export interface AnimatedLightHook {
  update: (time: number, dimFactor: number) => void;
}

function enableShadows(obj: THREE.Object3D, cast = true, receive = true): void {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
}

export function createObstacleGroup(
  obs: ObstacleDef,
  textures: PbrTextureBundle
): { group: THREE.Group; lightHooks: AnimatedLightHook[] } {
  const group = new THREE.Group();
  const lightHooks: AnimatedLightHook[] = [];
  const w = obs.w * WORLD_SCALE;
  const d = obs.h * WORLD_SCALE;
  const cx = toWorldX(obs.x + obs.w * 0.5);
  const cz = toWorldZ(obs.y + obs.h * 0.5);
  group.position.set(cx, 0, cz);

  if (obs.kind === 'barricade') {
    const h = 1.18;
    const baseHalf = d * 0.5;
    const topHalf = d * 0.22;
    const shape = new THREE.Shape();
    shape.moveTo(-baseHalf, 0);
    shape.lineTo(baseHalf, 0);
    shape.lineTo(baseHalf * 0.85, 0.22);
    shape.lineTo(topHalf, h);
    shape.lineTo(-topHalf, h);
    shape.lineTo(-baseHalf * 0.85, 0.22);
    shape.closePath();

    const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: w,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 2,
    });
    extrudeGeo.translate(0, 0, -w * 0.5);
    extrudeGeo.rotateY(Math.PI * 0.5);

    const mat = new THREE.MeshStandardMaterial({
      map: textures.barrier.map,
      normalMap: textures.barrier.normalMap,
      roughnessMap: textures.barrier.roughnessMap,
      roughness: 0.88,
      metalness: 0.06,
    });
    group.add(new THREE.Mesh(extrudeGeo, mat));

    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.92, 0.06, topHalf * 1.4),
      new THREE.MeshStandardMaterial({
        color: 0xd97706,
        roughness: 0.4,
        metalness: 0.2,
        emissive: 0x451a03,
        emissiveIntensity: 0.35,
      })
    );
    cap.position.y = h + 0.02;
    group.add(cap);
  } else if (obs.kind === 'pillar' || obs.kind === 'stone_pillar') {
    const isStone = obs.kind === 'stone_pillar';
    const h = isStone ? 4.8 : 4.4;
    const texSet = isStone ? textures.stoneTile : textures.concrete;
    const concMat = new THREE.MeshStandardMaterial({
      map: texSet.map,
      normalMap: texSet.normalMap,
      roughnessMap: texSet.roughnessMap,
      color: isStone ? 0x9aa39a : 0xffffff,
      roughness: 0.92,
      metalness: 0.05,
    });

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w, 0.46, d), concMat);
    plinth.position.y = 0.23;
    group.add(plinth);

    const shaft = new THREE.Mesh(
      isStone
        ? new THREE.CylinderGeometry(w * 0.42, w * 0.46, h - 0.72, 12)
        : new THREE.BoxGeometry(w * 0.84, h - 0.65, d * 0.84),
      concMat
    );
    shaft.position.y = 0.44 + (h - 0.68) * 0.5;
    group.add(shaft);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, 0.28, d * 0.96), concMat);
    cap.position.y = h - 0.12;
    group.add(cap);

    if (!isStone) {
      const bandMat = new THREE.MeshStandardMaterial({
        map: textures.rustMetal.map,
        normalMap: textures.rustMetal.normalMap,
        roughnessMap: textures.rustMetal.roughnessMap,
        roughness: 0.72,
        metalness: 0.68,
      });
      const band = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, 0.14, d * 0.88), bandMat);
      band.position.y = 1.65;
      group.add(band);
    }
  } else if (obs.kind === 'container') {
    const h = 2.65;
    const containerMat = new THREE.MeshStandardMaterial({
      map: textures.rustMetal.map,
      normalMap: textures.rustMetal.normalMap,
      roughnessMap: textures.rustMetal.roughnessMap,
      color: obs.tint ?? 0x8f3a2e,
      roughness: 0.76,
      metalness: 0.62,
    });
    const frameMat = new THREE.MeshStandardMaterial({
      map: textures.gunmetal.map,
      color: 0x26211e,
      roughness: 0.52,
      metalness: 0.78,
    });

    const body = new THREE.Mesh(new THREE.BoxGeometry(w * 0.98, h - 0.16, d * 0.96), containerMat);
    body.position.y = h * 0.5;
    group.add(body);

    // Top/bottom steel corner rails
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, d), frameMat);
    topRail.position.y = h - 0.07;
    const botRail = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, d), frameMat);
    botRail.position.y = 0.07;
    group.add(topRail, botRail);

    // Corrugated vertical ribs along long side
    const longX = w >= d;
    const span = longX ? w : d;
    const ribCount = Math.max(4, Math.floor(span / 0.85));
    for (let i = 0; i < ribCount; i++) {
      const t = ((i + 0.5) / ribCount - 0.5) * (span * 0.86);
      const rib = new THREE.Mesh(
        longX
          ? new THREE.BoxGeometry(0.14, h - 0.28, d * 0.99)
          : new THREE.BoxGeometry(w * 0.99, h - 0.28, 0.14),
        containerMat
      );
      rib.position.set(longX ? t : 0, h * 0.5, longX ? 0 : t);
      group.add(rib);
    }
  } else if (obs.kind === 'crate') {
    const crateMat = new THREE.MeshStandardMaterial({
      map: textures.woodCrate.map,
      normalMap: textures.woodCrate.normalMap,
      roughnessMap: textures.woodCrate.roughnessMap,
      roughness: 0.88,
      metalness: 0.05,
    });
    const strapMat = new THREE.MeshStandardMaterial({
      color: 0x2a2521,
      roughness: 0.5,
      metalness: 0.7,
    });

    const base = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, 1.35, d * 0.96), crateMat);
    base.position.y = 0.675;
    group.add(base);

    const strap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.98, 0.08, d * 0.98), strapMat);
    strap.position.y = 1.2;
    group.add(strap);

    const topCrate = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, 0.78, d * 0.62), crateMat);
    topCrate.position.set(w * 0.08, 1.35 + 0.39, -d * 0.06);
    topCrate.rotation.y = 0.18;
    group.add(topCrate);
  } else if (obs.kind === 'fountain') {
    const stoneMat = new THREE.MeshStandardMaterial({
      map: textures.stoneTile.map,
      normalMap: textures.stoneTile.normalMap,
      roughnessMap: textures.stoneTile.roughnessMap,
      color: 0x9aa39a,
      roughness: 0.9,
      metalness: 0.06,
    });
    const darkStoneMat = new THREE.MeshStandardMaterial({
      color: 0x202622,
      roughness: 0.45,
      metalness: 0.1,
    });

    const radius = Math.min(w, d) * 0.5;
    const outerRim = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.06, 0.68, 8), stoneMat);
    outerRim.position.y = 0.34;
    group.add(outerRim);

    const basinFloor = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.86, radius * 0.86, 0.56, 8),
      darkStoneMat
    );
    basinFloor.position.y = 0.36;
    group.add(basinFloor);

    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.28, radius * 0.38, 1.55, 8), stoneMat);
    pedestal.position.y = 0.85;
    group.add(pedestal);

    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.48, radius * 0.18, 0.42, 8), stoneMat);
    bowl.position.y = 1.65;
    group.add(bowl);

    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 0.85, 8), stoneMat);
    spire.position.y = 2.15;
    group.add(spire);
  } else {
    // Abandoned Car, Van, Police Car, or Ambulance
    const isVan = obs.kind === 'van' || obs.kind === 'ambulance';
    const isPolice = obs.kind === 'police_car';
    const isAmbulance = obs.kind === 'ambulance';

    const bodyColor = isPolice
      ? 0x22262e
      : isAmbulance
        ? 0xbcb5aa
        : isVan
          ? 0x8f8a83
          : obs.tint ?? 0xa37e6d;

    const bodyMat = new THREE.MeshStandardMaterial({
      map: textures.rustMetal.map,
      normalMap: textures.rustMetal.normalMap,
      roughnessMap: textures.rustMetal.roughnessMap,
      color: bodyColor,
      roughness: 0.72,
      metalness: 0.56,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      map: textures.gunmetal.map,
      roughness: 0.55,
      metalness: 0.75,
      color: 0x24201d,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x0b1014,
      roughness: 0.12,
      metalness: 0.4,
    });
    const tireMat = new THREE.MeshStandardMaterial({
      color: 0x151414,
      roughness: 0.92,
      metalness: 0.05,
    });

    const chassisH = isVan ? 0.95 : 0.72;
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, chassisH, d * 0.92), bodyMat);
    chassis.position.y = 0.28 + chassisH * 0.5;
    group.add(chassis);

    if (isVan) {
      const cargo = new THREE.Mesh(new THREE.BoxGeometry(w * 0.68, 1.05, d * 0.88), bodyMat);
      cargo.position.set(-w * 0.12, 0.28 + chassisH + 0.5, 0);
      group.add(cargo);

      const cab = new THREE.Mesh(new THREE.BoxGeometry(w * 0.25, 0.75, d * 0.84), bodyMat);
      cab.position.set(w * 0.29, 0.28 + chassisH + 0.36, 0);
      group.add(cab);

      const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.58, d * 0.76), glassMat);
      windshield.position.set(w * 0.41, 0.28 + chassisH + 0.38, 0);
      windshield.rotation.z = -0.18;
      group.add(windshield);

      if (isAmbulance) {
        const stripeMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.65 });
        const sideStripe = new THREE.Mesh(new THREE.BoxGeometry(w * 0.69, 0.2, d * 0.89), stripeMat);
        sideStripe.position.set(-w * 0.12, 1.35, 0);
        group.add(sideStripe);
      }
    } else {
      const cabinColorMat = isPolice
        ? new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.68, metalness: 0.35 })
        : bodyMat;
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(w * 0.48, 0.62, d * 0.82), cabinColorMat);
      cabin.position.set(-w * 0.04, 0.28 + chassisH + 0.29, 0);
      group.add(cabin);

      const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.5, d * 0.74), glassMat);
      frontGlass.position.set(w * 0.21, 0.28 + chassisH + 0.28, 0);
      frontGlass.rotation.z = -0.45;
      group.add(frontGlass);

      const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.48, d * 0.74), glassMat);
      rearGlass.position.set(-w * 0.29, 0.28 + chassisH + 0.28, 0);
      rearGlass.rotation.z = 0.42;
      group.add(rearGlass);
    }

    // Dimly pulsing emergency lightbar for Police Cars & Ambulance
    if (isPolice || isAmbulance) {
      const barY = isAmbulance ? 2.34 : 1.68;
      const barX = isAmbulance ? 0.5 : -0.15;
      const redMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
      const blueMat = new THREE.MeshBasicMaterial({ color: isAmbulance ? 0xf59e0b : 0x3b82f6 });

      const redPod = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, d * 0.32), redMat);
      redPod.position.set(barX, barY, -d * 0.18);
      const bluePod = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, d * 0.32), blueMat);
      bluePod.position.set(barX, barY, d * 0.18);
      group.add(redPod, bluePod);

      const emergencyLight = new THREE.PointLight(0xef4444, 1.4, 9, 2);
      emergencyLight.position.set(barX, barY + 0.35, 0);
      group.add(emergencyLight);

      const phaseOffset = obs.x * 0.01 + obs.y * 0.01;
      lightHooks.push({
        update: (time: number, dimFactor: number) => {
          const pulse = Math.sin(time * 5.2 + phaseOffset);
          const redActive = pulse > 0.1;
          const blueActive = pulse < -0.1;
          redMat.color.setHex(redActive ? 0xef4444 : 0x2b0a0a);
          blueMat.color.setHex(blueActive ? (isAmbulance ? 0xf59e0b : 0x3b82f6) : 0x0b1324);
          emergencyLight.color.setHex(redActive ? 0xef4444 : isAmbulance ? 0xf59e0b : 0x3b82f6);
          emergencyLight.intensity = (redActive || blueActive ? 1.8 : 0.15) * dimFactor;
        },
      });
    }

    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, d * 0.94), trimMat);
    frontBumper.position.set(w * 0.49, 0.36, 0);
    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, d * 0.94), trimMat);
    rearBumper.position.set(-w * 0.49, 0.36, 0);
    group.add(frontBumper, rearBumper);

    const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.24, 14);
    wheelGeo.rotateX(Math.PI * 0.5);
    const wheelPositions: Array<[number, number]> = [
      [-w * 0.32, -d * 0.45],
      [-w * 0.32, d * 0.45],
      [w * 0.32, -d * 0.45],
      [w * 0.32, d * 0.45],
    ];
    for (const [wx, wz] of wheelPositions) {
      const wheel = new THREE.Mesh(wheelGeo, tireMat);
      wheel.position.set(wx, 0.36, wz);
      group.add(wheel);
    }
  }

  enableShadows(group, true, true);
  return { group, lightHooks };
}

export interface PlayerMeshRig {
  root: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  muzzleAnchor: THREE.Object3D;
  weaponBarrelMat: THREE.MeshStandardMaterial;
  reloadRing: THREE.Mesh;
  aimLaser: THREE.Group;
  aimLaserBeam: THREE.Mesh;
  aimLaserDot: THREE.Mesh;
}

export function createPlayerGroup(textures: PbrTextureBundle): PlayerMeshRig {
  const root = new THREE.Group();

  const jacketMat = new THREE.MeshStandardMaterial({
    color: 0x4b3b30,
    roughness: 0.78,
    metalness: 0.12,
  });
  const vestMat = new THREE.MeshStandardMaterial({
    color: 0x2a231e,
    roughness: 0.66,
    metalness: 0.25,
  });
  const shoulderHighlightMat = new THREE.MeshStandardMaterial({
    color: 0x6b5342,
    emissive: 0x3b2414,
    emissiveIntensity: 0.35,
    roughness: 0.55,
    metalness: 0.25,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xc29378,
    roughness: 0.64,
    metalness: 0.05,
  });
  const gunMat = new THREE.MeshStandardMaterial({
    map: textures.gunmetal.map,
    normalMap: textures.gunmetal.normalMap,
    roughnessMap: textures.gunmetal.roughnessMap,
    roughness: 0.34,
    metalness: 0.84,
  });
  const weaponBarrelMat = new THREE.MeshStandardMaterial({
    color: 0xfdba74,
    emissive: 0xfb923c,
    emissiveIntensity: 0.85,
    roughness: 0.3,
    metalness: 0.7,
  });

  const legGeo = new THREE.BoxGeometry(0.24, 0.75, 0.26);
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.16, 0.75, 0);
  const leftLegMesh = new THREE.Mesh(legGeo, vestMat);
  leftLegMesh.position.y = -0.375;
  leftLeg.add(leftLegMesh);
  root.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.16, 0.75, 0);
  const rightLegMesh = new THREE.Mesh(legGeo, vestMat);
  rightLegMesh.position.y = -0.375;
  rightLeg.add(rightLegMesh);
  root.add(rightLeg);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.68, 0.34), jacketMat);
  torso.position.y = 1.09;
  root.add(torso);

  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.5, 0.38), vestMat);
  vest.position.y = 1.12;
  root.add(vest);

  // Top-facing shoulder pads + tactical shoulder beacon for crisp overhead silhouette
  const padGeo = new THREE.BoxGeometry(0.22, 0.1, 0.32);
  const leftPad = new THREE.Mesh(padGeo, shoulderHighlightMat);
  leftPad.position.set(-0.24, 1.41, 0);
  const rightPad = new THREE.Mesh(padGeo, shoulderHighlightMat);
  rightPad.position.set(0.24, 1.41, 0);
  const shoulderLamp = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 0.12, 10),
    new THREE.MeshBasicMaterial({ color: 0xfdba74 })
  );
  shoulderLamp.rotation.x = Math.PI * 0.5;
  shoulderLamp.position.set(0.26, 1.47, 0.14);
  root.add(leftPad, rightPad, shoulderLamp);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 12), skinMat);
  head.position.y = 1.62;
  root.add(head);

  const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.25, 0.14, 12), shoulderHighlightMat);
  hood.position.set(0, 1.48, -0.02);
  root.add(hood);

  const armGeo = new THREE.BoxGeometry(0.16, 0.16, 0.56);
  const leftArm = new THREE.Mesh(armGeo, jacketMat);
  leftArm.position.set(-0.34, 1.24, 0.25);
  leftArm.rotation.y = 0.28;
  root.add(leftArm);

  const rightArm = new THREE.Mesh(armGeo, jacketMat);
  rightArm.position.set(0.32, 1.22, 0.26);
  rightArm.rotation.y = -0.18;
  root.add(rightArm);

  const gunBody = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, 0.68), gunMat);
  gunBody.position.set(0.16, 1.22, 0.58);
  root.add(gunBody);

  const gunCoil = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.06, 0.32), weaponBarrelMat);
  gunCoil.position.set(0.16, 1.26, 0.68);
  root.add(gunCoil);

  const muzzleAnchor = new THREE.Object3D();
  muzzleAnchor.position.set(0.16, 1.24, 0.96);
  root.add(muzzleAnchor);

  // Top-Down tactical laser sight line extending along aim vector from muzzle
  const aimLaser = new THREE.Group();
  aimLaser.position.set(0.16, 1.24, 0.96);
  const laserGeo = new THREE.CylinderGeometry(0.018, 0.018, 1, 6);
  laserGeo.rotateX(Math.PI * 0.5);
  laserGeo.translate(0, 0, 0.5);
  const laserMat = new THREE.MeshBasicMaterial({
    color: 0xfb923c,
    transparent: true,
    opacity: 0.58,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const aimLaserBeam = new THREE.Mesh(laserGeo, laserMat);
  const aimLaserDot = new THREE.Mesh(
    new THREE.SphereGeometry(0.075, 8, 8),
    new THREE.MeshBasicMaterial({
      color: 0xfdba74,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  aimLaser.add(aimLaserBeam, aimLaserDot);
  root.add(aimLaser);

  const ringGeo = new THREE.RingGeometry(0.95, 1.12, 32);
  ringGeo.rotateX(-Math.PI * 0.5);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xfb923c,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
  });
  const reloadRing = new THREE.Mesh(ringGeo, ringMat);
  reloadRing.position.y = 0.04;
  reloadRing.visible = false;
  root.add(reloadRing);

  enableShadows(root, true, true);
  reloadRing.castShadow = false;
  shoulderLamp.castShadow = false;
  aimLaserBeam.castShadow = false;
  aimLaserDot.castShadow = false;

  return {
    root,
    leftLeg,
    rightLeg,
    muzzleAnchor,
    weaponBarrelMat,
    reloadRing,
    aimLaser,
    aimLaserBeam,
    aimLaserDot,
  };
}

export interface ZombieRig {
  root: THREE.Group;
  kind: ZombieKind;
  torsoPivot: THREE.Group;
  headGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  bodyMats: THREE.MeshStandardMaterial[];
  eyeMat: THREE.MeshBasicMaterial;
  hpBarGroup: THREE.Group;
  hpFillMesh: THREE.Mesh;
  slamRingMesh?: THREE.Mesh;
  slamRingMat?: THREE.MeshBasicMaterial;
}

export function createZombieGroup(kind: ZombieKind): ZombieRig {
  const root = new THREE.Group();
  const isBoss = kind === 'apex_boss';
  const scale = isBoss ? 1.85 : kind === 'brute' ? 1.38 : kind === 'runner' ? 0.9 : 1.0;

  const skinColor = isBoss
    ? 0x452b30
    : kind === 'brute'
      ? 0x4d6b53
      : kind === 'runner'
        ? 0x8d5750
        : 0x768274;
  const clothColor = isBoss
    ? 0x2a1417
    : kind === 'brute'
      ? 0x254f3f
      : kind === 'runner'
        ? 0x782323
        : 0x46413c;
  const eyeColor = isBoss
    ? 0xff2e2e
    : kind === 'brute'
      ? 0x34d399
      : kind === 'runner'
        ? 0xfdba74
        : 0xef4444;

  const skinMat = new THREE.MeshStandardMaterial({
    color: skinColor,
    roughness: 0.54,
    metalness: 0.08,
  });
  const clothMat = new THREE.MeshStandardMaterial({
    color: clothColor,
    roughness: 0.84,
    metalness: 0.06,
  });
  const armorMat = new THREE.MeshStandardMaterial({
    color: isBoss ? 0x3b2d2b : 0x3b4d44,
    roughness: 0.4,
    metalness: 0.78,
  });
  const eyeMat = new THREE.MeshBasicMaterial({ color: eyeColor });

  const bodyMats: THREE.MeshStandardMaterial[] = [skinMat, clothMat];
  if (kind === 'brute' || isBoss) {
    bodyMats.push(armorMat);
  }

  const torsoPivot = new THREE.Group();
  torsoPivot.position.y = 0.82 * scale;
  root.add(torsoPivot);

  const legGeo = new THREE.BoxGeometry(0.2 * scale, 0.78 * scale, 0.22 * scale);
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.15 * scale, 0.78 * scale, 0);
  const leftLegMesh = new THREE.Mesh(legGeo, clothMat);
  leftLegMesh.position.y = -0.39 * scale;
  leftLegPivot.add(leftLegMesh);
  root.add(leftLegPivot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.15 * scale, 0.78 * scale, 0);
  const rightLegMesh = new THREE.Mesh(legGeo, clothMat);
  rightLegMesh.position.y = -0.39 * scale;
  rightLegPivot.add(rightLegMesh);
  root.add(rightLegPivot);

  const torsoW = (isBoss ? 0.78 : kind === 'brute' ? 0.68 : 0.48) * scale;
  const torsoH = 0.66 * scale;
  const torsoD = (isBoss ? 0.48 : kind === 'brute' ? 0.4 : 0.28) * scale;
  const torsoMesh = new THREE.Mesh(new THREE.BoxGeometry(torsoW, torsoH, torsoD), clothMat);
  torsoMesh.position.y = torsoH * 0.5;
  torsoPivot.add(torsoMesh);

  if (kind === 'brute' || isBoss) {
    const chestPlate = new THREE.Mesh(
      new THREE.BoxGeometry(torsoW * 1.08, torsoH * 0.64, torsoD * 1.1),
      armorMat
    );
    chestPlate.position.y = torsoH * 0.62;
    torsoPivot.add(chestPlate);

    const pauldronGeo = new THREE.BoxGeometry(0.28 * scale, 0.24 * scale, 0.36 * scale);
    const lPauldron = new THREE.Mesh(pauldronGeo, armorMat);
    lPauldron.position.set(-torsoW * 0.64, torsoH * 0.9, 0);
    lPauldron.rotation.z = 0.25;
    torsoPivot.add(lPauldron);

    const rPauldron = new THREE.Mesh(pauldronGeo, armorMat);
    rPauldron.position.set(torsoW * 0.64, torsoH * 0.9, 0);
    rPauldron.rotation.z = -0.25;
    torsoPivot.add(rPauldron);

    if (isBoss) {
      // Glowing crimson chest reactor core & spiked shoulder horns
      const coreMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.16 * scale, 0), coreMat);
      core.position.set(0, torsoH * 0.62, torsoD * 0.58);
      torsoPivot.add(core);

      const spikeGeo = new THREE.ConeGeometry(0.06 * scale, 0.32 * scale, 6);
      const lSpike = new THREE.Mesh(spikeGeo, armorMat);
      lSpike.position.set(-torsoW * 0.72, torsoH * 1.1, 0);
      lSpike.rotation.z = 0.35;
      const rSpike = new THREE.Mesh(spikeGeo, armorMat);
      rSpike.position.set(torsoW * 0.72, torsoH * 1.1, 0);
      rSpike.rotation.z = -0.35;
      torsoPivot.add(lSpike, rSpike);
    }
  }

  const headGroup = new THREE.Group();
  headGroup.position.set(0, torsoH + 0.19 * scale, kind === 'runner' ? 0.1 * scale : 0.02 * scale);
  torsoPivot.add(headGroup);

  const headMesh = new THREE.Mesh(new THREE.BoxGeometry(0.32 * scale, 0.34 * scale, 0.32 * scale), skinMat);
  headGroup.add(headMesh);

  if (isBoss) {
    const helm = new THREE.Mesh(new THREE.BoxGeometry(0.36 * scale, 0.18 * scale, 0.36 * scale), armorMat);
    helm.position.y = 0.1 * scale;
    headGroup.add(helm);
  }

  const eyeGeo = new THREE.SphereGeometry(0.048 * scale, 8, 8);
  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(-0.078 * scale, 0.065 * scale, 0.165 * scale);
  headGroup.add(leftEye);

  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  rightEye.position.set(0.078 * scale, 0.065 * scale, 0.165 * scale);
  headGroup.add(rightEye);

  // Subtle top-visible accent ridge for Brute / Boss overhead distinction
  if (kind === 'brute' || isBoss) {
    const crownBeacon = new THREE.Mesh(
      new THREE.BoxGeometry(0.14 * scale, 0.05 * scale, 0.16 * scale),
      eyeMat
    );
    crownBeacon.position.set(0, 0.19 * scale, 0.02 * scale);
    headGroup.add(crownBeacon);
  }

  const armW = (isBoss ? 0.24 : kind === 'brute' ? 0.2 : 0.14) * scale;
  const upperGeo = new THREE.BoxGeometry(armW, armW, 0.36 * scale);
  const foreGeo = new THREE.BoxGeometry(armW * 0.9, armW * 0.9, 0.36 * scale);

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-torsoW * 0.62, torsoH * 0.84, 0);
  const lUpper = new THREE.Mesh(upperGeo, clothMat);
  lUpper.position.z = 0.18 * scale;
  const lFore = new THREE.Mesh(foreGeo, isBoss ? armorMat : skinMat);
  lFore.position.z = 0.48 * scale;
  leftArmPivot.add(lUpper, lFore);
  torsoPivot.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(torsoW * 0.62, torsoH * 0.84, 0);
  const rUpper = new THREE.Mesh(upperGeo, clothMat);
  rUpper.position.z = 0.18 * scale;
  const rFore = new THREE.Mesh(foreGeo, isBoss ? armorMat : skinMat);
  rFore.position.z = 0.48 * scale;
  rightArmPivot.add(rUpper, rFore);
  torsoPivot.add(rightArmPivot);

  if (kind === 'runner') torsoPivot.rotation.x = 0.32;
  else if (kind === 'walker') torsoPivot.rotation.x = 0.1;

  const hpBarGroup = new THREE.Group();
  hpBarGroup.position.y = (isBoss ? 2.85 : kind === 'brute' ? 2.65 : 2.05) * scale;
  hpBarGroup.visible = false;
  const bgMat = new THREE.MeshBasicMaterial({ color: 0x17110d, transparent: true, opacity: 0.85, depthTest: false });
  const bgMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.1 * scale, 0.11), bgMat);
  const fillMat = new THREE.MeshBasicMaterial({
    color: isBoss ? 0xef4444 : kind === 'brute' ? 0x10b981 : 0xef4444,
    depthTest: false,
  });
  const hpFillMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.06 * scale, 0.075), fillMat);
  hpFillMesh.position.z = 0.005;
  hpBarGroup.add(bgMesh, hpFillMesh);
  root.add(hpBarGroup);

  let slamRingMesh: THREE.Mesh | undefined;
  let slamRingMat: THREE.MeshBasicMaterial | undefined;
  if (isBoss) {
    const ringGeo = new THREE.RingGeometry(0.85, 1.0, 48);
    ringGeo.rotateX(-Math.PI * 0.5);
    slamRingMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    slamRingMesh = new THREE.Mesh(ringGeo, slamRingMat);
    slamRingMesh.position.y = 0.05;
    slamRingMesh.visible = false;
    root.add(slamRingMesh);
  }

  enableShadows(root, true, true);
  leftEye.castShadow = false;
  rightEye.castShadow = false;
  hpBarGroup.traverse((c) => {
    c.castShadow = false;
    c.receiveShadow = false;
  });
  if (slamRingMesh) slamRingMesh.castShadow = false;

  return {
    root,
    kind,
    torsoPivot,
    headGroup,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    bodyMats,
    eyeMat,
    hpBarGroup,
    hpFillMesh,
    slamRingMesh,
    slamRingMat,
  };
}

export interface FpsWeaponRig {
  root: THREE.Group;
  gunGroup: THREE.Group;
  magazineGroup: THREE.Group;
  coilMat: THREE.MeshStandardMaterial;
  muzzleFlashGroup: THREE.Group;
  muzzleLight: THREE.PointLight;
  setActiveWeapon: (modelKind: WeaponModelKind, colorHex: string, effect: WeaponSpecialEffect) => void;
}

export function createFpsWeaponRig(textures: PbrTextureBundle): FpsWeaponRig {
  const root = new THREE.Group();
  const gunGroup = new THREE.Group();
  gunGroup.position.set(0.24, -0.22, -0.46);
  root.add(gunGroup);

  const gunmetalMat = new THREE.MeshStandardMaterial({
    map: textures.gunmetal.map,
    normalMap: textures.gunmetal.normalMap,
    roughnessMap: textures.gunmetal.roughnessMap,
    roughness: 0.34,
    metalness: 0.86,
  });
  const darkSteelMat = new THREE.MeshStandardMaterial({
    map: textures.gunmetal.map,
    color: 0x26292e,
    roughness: 0.44,
    metalness: 0.78,
  });
  const polymerMat = new THREE.MeshStandardMaterial({
    color: 0x1b1817,
    roughness: 0.78,
    metalness: 0.14,
  });
  const woodStockMat = new THREE.MeshStandardMaterial({
    map: textures.woodCrate.map,
    color: 0x4f3422,
    roughness: 0.72,
    metalness: 0.06,
  });
  const coilMat = new THREE.MeshStandardMaterial({
    color: 0xfdba74,
    emissive: 0xfb923c,
    emissiveIntensity: 1.4,
    roughness: 0.25,
    metalness: 0.6,
  });
  const tritiumMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0x0f2933,
    roughness: 0.08,
    metalness: 0.9,
  });

  // 1. M9 Tactical Pistol silhouette
  const pistolGroup = new THREE.Group();
  const pSlide = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.064, 0.3), gunmetalMat);
  pSlide.position.set(0, 0.035, -0.02);
  const pFrame = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.036, 0.24), polymerMat);
  pFrame.position.set(0, -0.008, 0.0);
  const pBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.08, 10), darkSteelMat);
  pBarrel.rotation.x = Math.PI * 0.5;
  pBarrel.position.set(0, 0.036, -0.19);
  const pGrip = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.15, 0.064), polymerMat);
  pGrip.position.set(0, -0.095, 0.075);
  pGrip.rotation.x = 0.26;
  const pTorch = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.09, 8), darkSteelMat);
  pTorch.rotation.x = Math.PI * 0.5;
  pTorch.position.set(0, -0.028, -0.09);
  const pSight = new THREE.Mesh(new THREE.SphereGeometry(0.004, 6, 6), tritiumMat);
  pSight.position.set(0, 0.072, -0.15);
  pistolGroup.add(pSlide, pFrame, pBarrel, pGrip, pTorch, pSight);

  // 2. M870 Breach Shotgun silhouette (twin tube, ribbed pump forend, shell saddle)
  const shotgunGroup = new THREE.Group();
  const sRec = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.1, 0.34), darkSteelMat);
  sRec.position.set(0, 0.0, 0.02);
  const sBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.54, 12), gunmetalMat);
  sBarrel.rotation.x = Math.PI * 0.5;
  sBarrel.position.set(0, 0.034, -0.4);
  const sMagTube = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.48, 10), darkSteelMat);
  sMagTube.rotation.x = Math.PI * 0.5;
  sMagTube.position.set(0, -0.012, -0.37);
  const sPump = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.22, 10), woodStockMat);
  sPump.rotation.x = Math.PI * 0.5;
  sPump.position.set(0, -0.014, -0.32);
  const sStock = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.11, 0.24), woodStockMat);
  sStock.position.set(0, -0.04, 0.28);
  sStock.rotation.x = 0.18;
  const shellMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 });
  for (let i = 0; i < 4; i++) {
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.048, 8), shellMat);
    shell.position.set(-0.048, 0.01, -0.04 + i * 0.032);
    shotgunGroup.add(shell);
  }
  shotgunGroup.add(sRec, sBarrel, sMagTube, sPump, sStock);

  // 3. Vector-9 SMG silhouette (boxy upper, vertical foregrip, suppressor shroud)
  const smgGroup = new THREE.Group();
  const vUpper = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.095, 0.36), polymerMat);
  vUpper.position.set(0, 0.02, -0.04);
  const vRail = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.02, 0.32), darkSteelMat);
  vRail.position.set(0, 0.074, -0.04);
  const vSuppressor = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.22, 12), gunmetalMat);
  vSuppressor.rotation.x = Math.PI * 0.5;
  vSuppressor.position.set(0, 0.018, -0.31);
  const vForegrip = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.12, 0.042), polymerMat);
  vForegrip.position.set(0, -0.08, -0.17);
  const vGrip = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.14, 0.064), polymerMat);
  vGrip.position.set(0, -0.09, 0.11);
  vGrip.rotation.x = 0.2;
  const vAccent = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 0.14), coilMat);
  vAccent.position.set(0, 0.026, -0.12);
  smgGroup.add(vUpper, vRail, vSuppressor, vForegrip, vGrip, vAccent);

  // 4. MK-14 Marksman Rifle silhouette (long fluted barrel, magnified optic scope, heavy receiver)
  const rifleGroup = new THREE.Group();
  const rBody = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.1, 0.48), polymerMat);
  rBody.position.set(0, -0.01, -0.04);
  const rBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.46, 12), gunmetalMat);
  rBarrel.rotation.x = Math.PI * 0.5;
  rBarrel.position.set(0, 0.025, -0.49);
  const rBrake = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.036, 0.07), darkSteelMat);
  rBrake.position.set(0, 0.025, -0.74);
  const rScope = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.28, 12), darkSteelMat);
  rScope.rotation.x = Math.PI * 0.5;
  rScope.position.set(0, 0.092, -0.04);
  const rLens = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.01, 12), lensMat);
  rLens.rotation.x = Math.PI * 0.5;
  rLens.position.set(0, 0.092, 0.1);
  const rGrip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.15, 0.068), polymerMat);
  rGrip.position.set(0, -0.1, 0.14);
  rGrip.rotation.x = 0.22;
  rifleGroup.add(rBody, rBarrel, rBrake, rScope, rLens, rGrip);

  gunGroup.add(pistolGroup, shotgunGroup, smgGroup, rifleGroup);

  // Removable Magazine Group (shared reload drop animation)
  const magazineGroup = new THREE.Group();
  magazineGroup.position.set(0, -0.08, -0.04);
  const magMesh = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.17, 0.062), gunmetalMat);
  magMesh.position.y = -0.06;
  magMesh.rotation.x = -0.1;
  magazineGroup.add(magMesh);
  gunGroup.add(magazineGroup);

  // Muzzle flash sprite + dynamic light
  const muzzleFlashGroup = new THREE.Group();
  muzzleFlashGroup.position.set(0, 0.025, -0.52);
  muzzleFlashGroup.visible = false;

  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xfdba74,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const flashPlaneA = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.24), flashMat);
  const flashPlaneB = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.24), flashMat);
  flashPlaneB.rotation.z = Math.PI * 0.25;
  const flashCore = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), flashMat);
  muzzleFlashGroup.add(flashPlaneA, flashPlaneB, flashCore);
  gunGroup.add(muzzleFlashGroup);

  const muzzleLight = new THREE.PointLight(0xfb923c, 0, 8, 2);
  muzzleLight.position.set(0, 0.05, -0.55);
  gunGroup.add(muzzleLight);

  const modelGroups: Record<WeaponModelKind, THREE.Group> = {
    pistol: pistolGroup,
    shotgun: shotgunGroup,
    smg: smgGroup,
    rifle: rifleGroup,
  };

  const muzzleZ: Record<WeaponModelKind, number> = {
    pistol: -0.27,
    shotgun: -0.71,
    smg: -0.45,
    rifle: -0.8,
  };

  const setActiveWeapon = (
    modelKind: WeaponModelKind,
    colorHex: string,
    effect: WeaponSpecialEffect
  ) => {
    for (const [k, grp] of Object.entries(modelGroups)) {
      grp.visible = k === modelKind;
    }

    const mz = muzzleZ[modelKind] ?? -0.52;
    muzzleFlashGroup.position.set(0, 0.028, mz);
    muzzleLight.position.set(0, 0.05, mz - 0.04);

    magazineGroup.visible = modelKind !== 'shotgun';
    magazineGroup.position.set(0, -0.08, modelKind === 'pistol' ? 0.06 : -0.04);

    const col = new THREE.Color(colorHex || '#FDBA74');
    coilMat.color.copy(col);
    coilMat.emissive.copy(col);
    coilMat.emissiveIntensity = effect === 'none' ? 1.1 : 2.1;
  };

  setActiveWeapon('pistol', '#FDBA74', 'none');

  return {
    root,
    gunGroup,
    magazineGroup,
    coilMat,
    muzzleFlashGroup,
    muzzleLight,
    setActiveWeapon,
  };
}

export function createDropGroup(kind: DropKind, isCoinStash = false): THREE.Group {
  const group = new THREE.Group();
  const boostedMats: Array<{ mat: THREE.MeshStandardMaterial; baseEmissive: number }> = [];
  let beaconMat: THREE.MeshBasicMaterial | null = null;

  if (kind === 'ammo') {
    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(0.54, 0.36, 0.42),
      new THREE.MeshStandardMaterial({
        color: 0x4b3a2c,
        emissive: 0x7c2d12,
        emissiveIntensity: 0.28,
        roughness: 0.65,
        metalness: 0.38,
      })
    );
    boostedMats.push({ mat: crate.material, baseEmissive: 0.28 });
    crate.position.y = 0.2;
    const bandMat = new THREE.MeshStandardMaterial({
      color: 0xfdba74,
      emissive: 0xfb923c,
      emissiveIntensity: 1.05,
      roughness: 0.28,
      metalness: 0.72,
    });
    boostedMats.push({ mat: bandMat, baseEmissive: 1.05 });
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.11, 0.16), bandMat);
    band.position.y = 0.34;
    group.add(crate, band);
  } else if (kind === 'medkit') {
    const boxMat = new THREE.MeshStandardMaterial({
      color: 0xf2ebe4,
      emissive: 0x3f3730,
      emissiveIntensity: 0.22,
      roughness: 0.42,
      metalness: 0.1,
    });
    boostedMats.push({ mat: boxMat, baseEmissive: 0.22 });
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.26, 0.44), boxMat);
    box.position.y = 0.16;
    const crossMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 1.05,
      roughness: 0.32,
    });
    boostedMats.push({ mat: crossMat, baseEmissive: 1.05 });
    const crossA = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.05, 0.3), crossMat);
    crossA.position.y = 0.3;
    const crossB = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 0.11), crossMat);
    crossB.position.y = 0.3;
    group.add(box, crossA, crossB);
  } else if (kind === 'flare') {
    const stick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.56, 10),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5, metalness: 0.2 })
    );
    stick.rotation.z = Math.PI * 0.5;
    stick.position.y = 0.14;
    const tipMat = new THREE.MeshStandardMaterial({
      color: 0xfdba74,
      emissive: 0xef4444,
      emissiveIntensity: 1.5,
    });
    boostedMats.push({ mat: tipMat, baseEmissive: 1.5 });
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.14, 10), tipMat);
    tip.rotation.z = Math.PI * 0.5;
    tip.position.set(0.24, 0.14, 0);
    group.add(stick, tip);
  } else {
    const baseCoinEmissive = isCoinStash ? 1.65 : 1.35;
    const coinMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: baseCoinEmissive,
      roughness: 0.2,
      metalness: 0.94,
    });
    boostedMats.push({ mat: coinMat, baseEmissive: baseCoinEmissive });
    if (isCoinStash) {
      const offsets: Array<[number, number, number]> = [
        [0, 0.36, 0],
        [-0.14, 0.44, 0.08],
        [0.14, 0.42, -0.08],
      ];
      for (const [ox, oy, oz] of offsets) {
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.08, 18), coinMat);
        disc.rotation.x = Math.PI * 0.42;
        disc.position.set(ox, oy, oz);
        group.add(disc);
      }
    } else {
      const coinMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.07, 18), coinMat);
      coinMesh.rotation.x = Math.PI * 0.5;
      coinMesh.position.y = 0.42;
      group.add(coinMesh);
    }
  }

  const beaconColor =
    kind === 'medkit'
      ? 0x10b981
      : kind === 'flare'
        ? 0xef4444
        : kind === 'coin'
          ? 0xfbbf24
          : 0xfdba74;
  const ringGeo = new THREE.RingGeometry(0.45, 0.58, 20);
  ringGeo.rotateX(-Math.PI * 0.5);
  beaconMat = new THREE.MeshBasicMaterial({
    color: beaconColor,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
  });
  const ring = new THREE.Mesh(ringGeo, beaconMat);
  ring.position.y = 0.03;
  group.add(ring);

  group.userData.boostedMats = boostedMats;
  group.userData.beaconMat = beaconMat;

  enableShadows(group, true, false);
  ring.castShadow = false;
  return group;
}

export function createFlareGroup(): THREE.Group {
  const group = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 0.42, 10),
    new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.6 })
  );
  body.rotation.z = Math.PI * 0.5;
  body.position.y = 0.07;

  const ember = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xffb4a2 })
  );
  ember.position.set(0.22, 0.09, 0);

  const ringGeo = new THREE.RingGeometry(10.8, 11.0, 48);
  ringGeo.rotateX(-Math.PI * 0.5);
  const burnRing = new THREE.Mesh(
    ringGeo,
    new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
    })
  );
  burnRing.position.y = 0.02;

  group.add(body, ember, burnRing);
  return group;
}
