import * as THREE from 'three';

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export interface PbrTextureBundle {
  asphalt: PbrTextureSet;
  concrete: PbrTextureSet;
  barrier: PbrTextureSet;
  rustMetal: PbrTextureSet;
  gunmetal: PbrTextureSet;
  depotFloor: PbrTextureSet;
  stoneTile: PbrTextureSet;
  brickFacade: PbrTextureSet;
  woodCrate: PbrTextureSet;
  dispose: () => void;
}

function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Failed to create offscreen canvas context for PBR textures.');
  return [canvas, ctx];
}

function buildNormalFromHeight(
  heightField: Float32Array,
  size: number,
  strength: number
): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(size);
  const img = ctx.createImageData(size, size);
  const data = img.data;

  for (let y = 0; y < size; y++) {
    const ym1 = (y - 1 + size) % size;
    const yp1 = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm1 = (x - 1 + size) % size;
      const xp1 = (x + 1) % size;

      const tl = heightField[ym1 * size + xm1];
      const t = heightField[ym1 * size + x];
      const tr = heightField[ym1 * size + xp1];
      const l = heightField[y * size + xm1];
      const r = heightField[y * size + xp1];
      const bl = heightField[yp1 * size + xm1];
      const b = heightField[yp1 * size + x];
      const br = heightField[yp1 * size + xp1];

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const idx = (y * size + x) * 4;
      data[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

function wrapTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  anisotropy: number,
  isColor: boolean
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

function createAsphaltTextures(anisotropy: number): PbrTextureSet {
  const size = 512;
  const rng = createRng(4109);
  const [albedoCanvas, aCtx] = makeCanvas(size);
  const [roughCanvas, rCtx] = makeCanvas(size);
  const height = new Float32Array(size * size);

  // Base dark wet asphalt
  aCtx.fillStyle = '#191716';
  aCtx.fillRect(0, 0, size, size);

  // Aggregate mineral speckles & subtle height noise
  const aImg = aCtx.getImageData(0, 0, size, size);
  const rImg = rCtx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const n = rng();
    const grain = (n - 0.5) * 22;
    const base = 24 + grain;
    const idx = i * 4;
    aImg.data[idx] = Math.max(8, Math.min(48, base + 2));
    aImg.data[idx + 1] = Math.max(8, Math.min(46, base));
    aImg.data[idx + 2] = Math.max(8, Math.min(44, base - 2));
    aImg.data[idx + 3] = 255;

    // Damp asphalt baseline roughness ~0.78-0.92
    const rough = Math.round(195 + n * 42);
    rImg.data[idx] = rough;
    rImg.data[idx + 1] = rough;
    rImg.data[idx + 2] = rough;
    rImg.data[idx + 3] = 255;

    height[i] = n * 0.45;
  }
  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  // Faded weathered street markings (worn dashed amber-cream road lines)
  aCtx.save();
  aCtx.fillStyle = 'rgba(175, 132, 74, 0.24)';
  aCtx.fillRect(size * 0.485, 22, size * 0.03, size * 0.36);
  aCtx.fillRect(size * 0.485, size * 0.58, size * 0.03, size * 0.34);
  aCtx.restore();

  // Cracks etched into both color & height map
  aCtx.strokeStyle = 'rgba(7, 6, 5, 0.82)';
  aCtx.lineWidth = 1.6;
  for (let c = 0; c < 11; c++) {
    let cx = rng() * size;
    let cy = rng() * size;
    let dir = rng() * Math.PI * 2;
    aCtx.beginPath();
    aCtx.moveTo(cx, cy);
    for (let s = 0; s < 14; s++) {
      dir += (rng() - 0.5) * 0.9;
      cx += Math.cos(dir) * (8 + rng() * 12);
      cy += Math.sin(dir) * (8 + rng() * 12);
      aCtx.lineTo(cx, cy);
      const ix = ((Math.floor(cx) % size) + size) % size;
      const iy = ((Math.floor(cy) % size) + size) % size;
      height[iy * size + ix] = -0.7;
    }
    aCtx.stroke();
  }

  // Glossy rain puddles (low roughness -> specular reflections of flashlight & flares!)
  const rPuddleImg = rCtx.getImageData(0, 0, size, size);
  const aPuddleImg = aCtx.getImageData(0, 0, size, size);
  const puddles = [
    { x: 130, y: 145, rx: 72, ry: 48 },
    { x: 380, y: 185, rx: 58, ry: 68 },
    { x: 255, y: 390, rx: 92, ry: 54 },
    { x: 90, y: 395, rx: 46, ry: 40 },
    { x: 430, y: 410, rx: 52, ry: 44 },
  ];

  for (const p of puddles) {
    for (let y = Math.max(0, Math.floor(p.y - p.ry * 1.4)); y < Math.min(size, Math.ceil(p.y + p.ry * 1.4)); y++) {
      for (let x = Math.max(0, Math.floor(p.x - p.rx * 1.4)); x < Math.min(size, Math.ceil(p.x + p.rx * 1.4)); x++) {
        const nx = (x - p.x) / p.rx;
        const ny = (y - p.y) / p.ry;
        const wobble = Math.sin(x * 0.06) * 0.12 + Math.cos(y * 0.07) * 0.12;
        const dist = Math.hypot(nx, ny) + wobble;
        if (dist < 1.0) {
          const blend = Math.min(1, (1.0 - dist) * 2.4);
          const idx = (y * size + x) * 4;
          // Mirror-gloss puddle roughness (~16-32 out of 255 = 0.06-0.12)
          const targetRough = 18;
          rPuddleImg.data[idx] = Math.round(rPuddleImg.data[idx] * (1 - blend) + targetRough * blend);
          rPuddleImg.data[idx + 1] = rPuddleImg.data[idx];
          rPuddleImg.data[idx + 2] = rPuddleImg.data[idx];

          // Slightly darker wet puddle tint
          aPuddleImg.data[idx] = Math.round(aPuddleImg.data[idx] * (1 - blend * 0.35));
          aPuddleImg.data[idx + 1] = Math.round(aPuddleImg.data[idx + 1] * (1 - blend * 0.32));
          aPuddleImg.data[idx + 2] = Math.round(aPuddleImg.data[idx + 2] * (1 - blend * 0.25));

          // Flatten puddle surface height so water reflects cleanly
          height[y * size + x] = height[y * size + x] * (1 - blend) + 0.15 * blend;
        }
      }
    }
  }
  rCtx.putImageData(rPuddleImg, 0, 0);
  aCtx.putImageData(aPuddleImg, 0, 0);

  const normalCanvas = buildNormalFromHeight(height, size, 1.8);

  return {
    map: wrapTexture(albedoCanvas, 10, 6, anisotropy, true),
    normalMap: wrapTexture(normalCanvas, 10, 6, anisotropy, false),
    roughnessMap: wrapTexture(roughCanvas, 10, 6, anisotropy, false),
  };
}

function createConcreteTextures(anisotropy: number, isBarrier: boolean): PbrTextureSet {
  const size = 512;
  const rng = createRng(isBarrier ? 8821 : 7713);
  const [albedoCanvas, aCtx] = makeCanvas(size);
  const [roughCanvas, rCtx] = makeCanvas(size);
  const height = new Float32Array(size * size);

  const aImg = aCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const grimeFactor = Math.max(0, (y / size - 0.55) / 0.45);
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const n = rng();
      const pit = n < 0.04 ? -0.45 : (n - 0.5) * 0.35;
      const streak = Math.sin(x * 0.09) * 0.12 + Math.cos(x * 0.23) * 0.08;
      const grime = grimeFactor * (0.45 + streak);

      let r = 88 + (n - 0.5) * 26 - grime * 42;
      let g = 82 + (n - 0.5) * 24 - grime * 40;
      let b = 75 + (n - 0.5) * 22 - grime * 38;

      if (pit < -0.2) {
        r -= 20;
        g -= 18;
        b -= 16;
      }

      const idx = i * 4;
      aImg.data[idx] = Math.max(20, Math.min(145, r));
      aImg.data[idx + 1] = Math.max(18, Math.min(140, g));
      aImg.data[idx + 2] = Math.max(16, Math.min(135, b));
      aImg.data[idx + 3] = 255;

      const rough = Math.round(185 + n * 55);
      rImg.data[idx] = rough;
      rImg.data[idx + 1] = rough;
      rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;

      height[i] = 0.5 + pit;
    }
  }
  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  // Form-work seam lines
  aCtx.fillStyle = 'rgba(20, 16, 14, 0.35)';
  aCtx.fillRect(0, size * 0.5, size, 3);
  aCtx.fillRect(size * 0.5, 0, 3, size);

  if (isBarrier) {
    // Weathered amber/charcoal hazard stripe band along upper edge
    aCtx.save();
    aCtx.beginPath();
    aCtx.rect(0, 22, size, 58);
    aCtx.clip();
    aCtx.fillStyle = 'rgba(24, 18, 14, 0.85)';
    aCtx.fillRect(0, 22, size, 58);
    aCtx.fillStyle = 'rgba(217, 119, 6, 0.78)';
    for (let sx = -size; sx < size * 2; sx += 64) {
      aCtx.beginPath();
      aCtx.moveTo(sx, 80);
      aCtx.lineTo(sx + 32, 80);
      aCtx.lineTo(sx + 68, 22);
      aCtx.lineTo(sx + 36, 22);
      aCtx.closePath();
      aCtx.fill();
    }
    aCtx.restore();
  }

  const normalCanvas = buildNormalFromHeight(height, size, 2.2);

  return {
    map: wrapTexture(albedoCanvas, 2, 1, anisotropy, true),
    normalMap: wrapTexture(normalCanvas, 2, 1, anisotropy, false),
    roughnessMap: wrapTexture(roughCanvas, 2, 1, anisotropy, false),
  };
}

function createRustMetalTextures(anisotropy: number): PbrTextureSet {
  const size = 512;
  const rng = createRng(9327);
  const [albedoCanvas, aCtx] = makeCanvas(size);
  const [roughCanvas, rCtx] = makeCanvas(size);
  const height = new Float32Array(size * size);

  const aImg = aCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const n = rng();
      const rib = Math.sin((x / size) * Math.PI * 16) * 0.5 + 0.5;
      const rustPatch =
        Math.sin(x * 0.025 + y * 0.015) * 0.5 +
        Math.cos(y * 0.035 - x * 0.018) * 0.5 +
        (n - 0.5) * 0.45;
      const isRust = rustPatch > 0.16;

      let r: number;
      let g: number;
      let b: number;
      let rough: number;

      if (isRust) {
        // Matte oxidized rust
        r = 96 + n * 28;
        g = 46 + n * 16;
        b = 26 + n * 10;
        rough = Math.round(215 + n * 35);
      } else {
        // Painted/scratched dark steel
        const base = 52 + rib * 24 + (n - 0.5) * 14;
        r = base;
        g = base - 2;
        b = base - 4;
        rough = Math.round(105 + n * 48);
      }

      const idx = i * 4;
      aImg.data[idx] = Math.max(15, Math.min(180, r));
      aImg.data[idx + 1] = Math.max(12, Math.min(150, g));
      aImg.data[idx + 2] = Math.max(10, Math.min(140, b));
      aImg.data[idx + 3] = 255;

      rImg.data[idx] = rough;
      rImg.data[idx + 1] = rough;
      rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;

      height[i] = rib * 0.55 + (isRust ? (n - 0.5) * 0.3 : 0);
    }
  }
  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  // Bright metallic edge scratches
  aCtx.strokeStyle = 'rgba(155, 160, 168, 0.35)';
  aCtx.lineWidth = 1.2;
  for (let s = 0; s < 22; s++) {
    const sx = rng() * size;
    const sy = rng() * size;
    aCtx.beginPath();
    aCtx.moveTo(sx, sy);
    aCtx.lineTo(sx + (rng() - 0.5) * 45, sy + (rng() - 0.5) * 16);
    aCtx.stroke();
  }

  const normalCanvas = buildNormalFromHeight(height, size, 2.4);

  return {
    map: wrapTexture(albedoCanvas, 2, 2, anisotropy, true),
    normalMap: wrapTexture(normalCanvas, 2, 2, anisotropy, false),
    roughnessMap: wrapTexture(roughCanvas, 2, 2, anisotropy, false),
  };
}

function createGunmetalTextures(anisotropy: number): PbrTextureSet {
  const size = 256;
  const rng = createRng(5501);
  const [albedoCanvas, aCtx] = makeCanvas(size);
  const [roughCanvas, rCtx] = makeCanvas(size);
  const height = new Float32Array(size * size);

  const aImg = aCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const brush = (rng() - 0.5) * 14;
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const micro = (rng() - 0.5) * 8;
      const val = Math.max(24, Math.min(82, 46 + brush + micro));
      const idx = i * 4;
      aImg.data[idx] = val;
      aImg.data[idx + 1] = val + 2;
      aImg.data[idx + 2] = val + 5;
      aImg.data[idx + 3] = 255;

      const rough = Math.round(78 + rng() * 44);
      rImg.data[idx] = rough;
      rImg.data[idx + 1] = rough;
      rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;

      height[i] = 0.5 + (brush + micro) * 0.012;
    }
  }
  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  // Fine wear scratches along receiver edges
  aCtx.strokeStyle = 'rgba(185, 192, 200, 0.28)';
  aCtx.lineWidth = 1;
  for (let s = 0; s < 16; s++) {
    const sx = rng() * size;
    const sy = rng() * size;
    aCtx.beginPath();
    aCtx.moveTo(sx, sy);
    aCtx.lineTo(sx + 18 + rng() * 32, sy + (rng() - 0.5) * 6);
    aCtx.stroke();
  }

  const normalCanvas = buildNormalFromHeight(height, size, 1.5);

  return {
    map: wrapTexture(albedoCanvas, 1, 1, anisotropy, true),
    normalMap: wrapTexture(normalCanvas, 1, 1, anisotropy, false),
    roughnessMap: wrapTexture(roughCanvas, 1, 1, anisotropy, false),
  };
}

function createDepotFloorTextures(anisotropy: number): PbrTextureSet {
  const size = 512;
  const rng = createRng(6211);
  const [albedoCanvas, aCtx] = makeCanvas(size);
  const [roughCanvas, rCtx] = makeCanvas(size);
  const height = new Float32Array(size * size);

  const aImg = aCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const n = rng();
    const val = 46 + (n - 0.5) * 20;
    const idx = i * 4;
    aImg.data[idx] = val;
    aImg.data[idx + 1] = val - 2;
    aImg.data[idx + 2] = val - 5;
    aImg.data[idx + 3] = 255;

    const rough = Math.round(165 + n * 55);
    rImg.data[idx] = rough;
    rImg.data[idx + 1] = rough;
    rImg.data[idx + 2] = rough;
    rImg.data[idx + 3] = 255;
    height[i] = n * 0.4;
  }
  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  // Slab expansion seams
  aCtx.strokeStyle = 'rgba(14, 12, 10, 0.7)';
  aCtx.lineWidth = 3;
  aCtx.strokeRect(1.5, 1.5, size - 3, size - 3);
  aCtx.beginPath();
  aCtx.moveTo(size * 0.5, 0);
  aCtx.lineTo(size * 0.5, size);
  aCtx.moveTo(0, size * 0.5);
  aCtx.lineTo(size, size * 0.5);
  aCtx.stroke();

  // Painted yellow industrial hazard lane stripes
  aCtx.fillStyle = 'rgba(202, 138, 4, 0.34)';
  aCtx.fillRect(0, 14, size, 12);
  aCtx.fillRect(0, size - 26, size, 12);

  // Subtle oil spill puddles (low roughness)
  rCtx.fillStyle = 'rgb(28, 28, 28)';
  rCtx.beginPath();
  rCtx.ellipse(160, 210, 56, 38, 0.3, 0, Math.PI * 2);
  rCtx.ellipse(380, 340, 44, 58, -0.4, 0, Math.PI * 2);
  rCtx.fill();

  aCtx.fillStyle = 'rgba(12, 11, 12, 0.35)';
  aCtx.beginPath();
  aCtx.ellipse(160, 210, 56, 38, 0.3, 0, Math.PI * 2);
  aCtx.ellipse(380, 340, 44, 58, -0.4, 0, Math.PI * 2);
  aCtx.fill();

  const normalCanvas = buildNormalFromHeight(height, size, 1.6);
  return {
    map: wrapTexture(albedoCanvas, 10, 6, anisotropy, true),
    normalMap: wrapTexture(normalCanvas, 10, 6, anisotropy, false),
    roughnessMap: wrapTexture(roughCanvas, 10, 6, anisotropy, false),
  };
}

function createStoneTileTextures(anisotropy: number): PbrTextureSet {
  const size = 512;
  const rng = createRng(3347);
  const [albedoCanvas, aCtx] = makeCanvas(size);
  const [roughCanvas, rCtx] = makeCanvas(size);
  const height = new Float32Array(size * size);

  const tiles = 8;
  const tileSize = size / tiles;

  aCtx.fillStyle = '#181b18';
  aCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = 'rgb(210, 210, 210)';
  rCtx.fillRect(0, 0, size, size);

  for (let ty = 0; ty < tiles; ty++) {
    for (let tx = 0; tx < tiles; tx++) {
      const shade = 44 + Math.floor(rng() * 24);
      const moss = rng() < 0.28 ? 8 : 0;
      aCtx.fillStyle = `rgb(${shade - 2}, ${shade + moss}, ${shade - 4})`;
      const x0 = tx * tileSize + 3;
      const y0 = ty * tileSize + 3;
      aCtx.fillRect(x0, y0, tileSize - 6, tileSize - 6);

      const rVal = Math.round(115 + rng() * 85);
      rCtx.fillStyle = `rgb(${rVal}, ${rVal}, ${rVal})`;
      rCtx.fillRect(x0, y0, tileSize - 6, tileSize - 6);
    }
  }

  const aImg = aCtx.getImageData(0, 0, size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const gx = x % tileSize;
      const gy = y % tileSize;
      const isGrout = gx < 3 || gx > tileSize - 3 || gy < 3 || gy > tileSize - 3;
      const n = rng();
      const idx = (y * size + x) * 4;
      aImg.data[idx] = Math.max(8, aImg.data[idx] + (n - 0.5) * 14);
      aImg.data[idx + 1] = Math.max(8, aImg.data[idx + 1] + (n - 0.5) * 14);
      aImg.data[idx + 2] = Math.max(8, aImg.data[idx + 2] + (n - 0.5) * 14);
      height[y * size + x] = isGrout ? -0.6 : 0.4 + n * 0.25;
    }
  }
  aCtx.putImageData(aImg, 0, 0);

  const normalCanvas = buildNormalFromHeight(height, size, 2.0);
  return {
    map: wrapTexture(albedoCanvas, 10, 6, anisotropy, true),
    normalMap: wrapTexture(normalCanvas, 10, 6, anisotropy, false),
    roughnessMap: wrapTexture(roughCanvas, 10, 6, anisotropy, false),
  };
}

function createBrickFacadeTextures(anisotropy: number): PbrTextureSet {
  const size = 512;
  const rng = createRng(1973);
  const [albedoCanvas, aCtx] = makeCanvas(size);
  const [roughCanvas, rCtx] = makeCanvas(size);
  const height = new Float32Array(size * size);

  aCtx.fillStyle = '#1b1715';
  aCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = 'rgb(225, 225, 225)';
  rCtx.fillRect(0, 0, size, size);

  const rows = 16;
  const cols = 8;
  const bh = size / rows;
  const bw = size / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (bw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const bx = c * bw + offset;
      const by = r * bh;
      const tint = Math.floor(rng() * 24);
      aCtx.fillStyle = `rgb(${64 + tint}, ${38 + Math.floor(tint * 0.6)}, ${32 + Math.floor(tint * 0.5)})`;
      aCtx.fillRect(bx + 2, by + 2, bw - 4, bh - 4);
      const rv = Math.round(180 + rng() * 55);
      rCtx.fillStyle = `rgb(${rv}, ${rv}, ${rv})`;
      rCtx.fillRect(bx + 2, by + 2, bw - 4, bh - 4);
    }
  }

  for (let y = 0; y < size; y++) {
    const row = Math.floor(y / bh);
    const gy = y % bh;
    const offset = (row % 2) * (bw * 0.5);
    for (let x = 0; x < size; x++) {
      const gx = (x + offset) % bw;
      const mortar = gy < 2 || gy > bh - 2 || gx < 2 || gx > bw - 2;
      height[y * size + x] = mortar ? -0.55 : 0.4 + rng() * 0.25;
    }
  }

  const normalCanvas = buildNormalFromHeight(height, size, 2.2);
  return {
    map: wrapTexture(albedoCanvas, 4, 2, anisotropy, true),
    normalMap: wrapTexture(normalCanvas, 4, 2, anisotropy, false),
    roughnessMap: wrapTexture(roughCanvas, 4, 2, anisotropy, false),
  };
}

function createWoodCrateTextures(anisotropy: number): PbrTextureSet {
  const size = 256;
  const rng = createRng(7419);
  const [albedoCanvas, aCtx] = makeCanvas(size);
  const [roughCanvas, rCtx] = makeCanvas(size);
  const height = new Float32Array(size * size);

  aCtx.fillStyle = '#5a432b';
  aCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = 'rgb(205, 205, 205)';
  rCtx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    const plank = Math.floor(y / 42);
    const grain = Math.sin(y * 0.45 + plank) * 8;
    for (let x = 0; x < size; x++) {
      const n = (rng() - 0.5) * 14 + grain;
      const seam = y % 42 < 2;
      aCtx.fillStyle = seam
        ? '#291d12'
        : `rgb(${Math.round(88 + n)}, ${Math.round(64 + n * 0.8)}, ${Math.round(40 + n * 0.5)})`;
      if (x % 8 === 0) aCtx.fillRect(x, y, 8, 1);
      height[y * size + x] = seam ? -0.6 : 0.4 + n * 0.015;
    }
  }

  // Crate diagonal frame border
  aCtx.strokeStyle = '#3b2b1a';
  aCtx.lineWidth = 14;
  aCtx.strokeRect(7, 7, size - 14, size - 14);
  aCtx.beginPath();
  aCtx.moveTo(10, 10);
  aCtx.lineTo(size - 10, size - 10);
  aCtx.stroke();

  const normalCanvas = buildNormalFromHeight(height, size, 1.8);
  return {
    map: wrapTexture(albedoCanvas, 1, 1, anisotropy, true),
    normalMap: wrapTexture(normalCanvas, 1, 1, anisotropy, false),
    roughnessMap: wrapTexture(roughCanvas, 1, 1, anisotropy, false),
  };
}

export function createPbrTextureBundle(maxAnisotropy = 4): PbrTextureBundle {
  const anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  const asphalt = createAsphaltTextures(anisotropy);
  const concrete = createConcreteTextures(anisotropy, false);
  const barrier = createConcreteTextures(anisotropy, true);
  const rustMetal = createRustMetalTextures(anisotropy);
  const gunmetal = createGunmetalTextures(anisotropy);
  const depotFloor = createDepotFloorTextures(anisotropy);
  const stoneTile = createStoneTileTextures(anisotropy);
  const brickFacade = createBrickFacadeTextures(anisotropy);
  const woodCrate = createWoodCrateTextures(anisotropy);

  const allSets = [
    asphalt,
    concrete,
    barrier,
    rustMetal,
    gunmetal,
    depotFloor,
    stoneTile,
    brickFacade,
    woodCrate,
  ];

  return {
    asphalt,
    concrete,
    barrier,
    rustMetal,
    gunmetal,
    depotFloor,
    stoneTile,
    brickFacade,
    woodCrate,
    dispose: () => {
      for (const set of allSets) {
        set.map.dispose();
        set.normalMap.dispose();
        set.roughnessMap.dispose();
      }
    },
  };
}
