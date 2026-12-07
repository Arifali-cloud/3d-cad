import * as THREE from 'three';

export interface ProceduralTextureSet {
  brushedRoughness: THREE.CanvasTexture;
  brushedBump: THREE.CanvasTexture;
  carbonMap: THREE.CanvasTexture;
  carbonRoughness: THREE.CanvasTexture;
  floorGridMap: THREE.CanvasTexture;
  floorGridBlueprintMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  particleGlowMap: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates all surface finishes, floor grids, shadows, and particle sprites
 * procedurally via offscreen HTML5 2D canvases (zero external asset requests).
 */
export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. Brushed directional titanium roughness + micro-bump maps
  const brushedRoughness = createBrushedCanvasTexture(512, 512, maxAnisotropy, false);
  const brushedBump = createBrushedCanvasTexture(512, 512, maxAnisotropy, true);

  // 2. Carbon-slate composite weave albedo + roughness
  const { carbonMap, carbonRoughness } = createCarbonWeaveTextures(256, maxAnisotropy);

  // 3. Subtle engineering floor grid (standard slate + vibrant blueprint CAD)
  const floorGridMap = createFloorGridTexture(1024, maxAnisotropy, false);
  const floorGridBlueprintMap = createFloorGridTexture(1024, maxAnisotropy, true);

  // 4. Soft elliptical contact shadow for visual grounding
  const contactShadowMap = createContactShadowTexture(512);

  // 5. Crisp Gaussian glow sprite for cyan AI neural particles
  const particleGlowMap = createParticleGlowTexture(128);

  return {
    brushedRoughness,
    brushedBump,
    carbonMap,
    carbonRoughness,
    floorGridMap,
    floorGridBlueprintMap,
    contactShadowMap,
    particleGlowMap,
    dispose: () => {
      brushedRoughness.dispose();
      brushedBump.dispose();
      carbonMap.dispose();
      carbonRoughness.dispose();
      floorGridMap.dispose();
      floorGridBlueprintMap.dispose();
      contactShadowMap.dispose();
      particleGlowMap.dispose();
    },
  };
}

function createBrushedCanvasTexture(
  width: number,
  height: number,
  maxAnisotropy: number,
  highContrast: boolean
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const base = highContrast ? 128 : 96;
  ctx.fillStyle = `rgb(${base},${base},${base})`;
  ctx.fillRect(0, 0, width, height);

  // Deterministic pseudo-random streaks for machined brushed grain
  let seed = highContrast ? 7919 : 3571;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 1800; i++) {
    const y = Math.floor(rand() * height);
    const x = rand() * width;
    const len = 40 + rand() * 190;
    const delta = (rand() - 0.5) * (highContrast ? 88 : 54);
    const v = Math.max(0, Math.min(255, Math.round(base + delta)));
    ctx.fillStyle = `rgba(${v},${v},${v},0.45)`;
    ctx.fillRect(x, y, len, 1 + (rand() > 0.85 ? 1 : 0));
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = maxAnisotropy;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createCarbonWeaveTextures(size: number, maxAnisotropy: number) {
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  aCtx.fillStyle = '#141c28';
  aCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = 'rgb(155,155,155)';
  rCtx.fillRect(0, 0, size, size);

  const cell = 16;
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const diag = ((x / cell + y / cell) & 1) === 0;
      const gA = aCtx.createLinearGradient(x, y, x + cell, y + cell);
      if (diag) {
        gA.addColorStop(0, '#1e293b');
        gA.addColorStop(0.5, '#111827');
        gA.addColorStop(1, '#1a2434');
      } else {
        gA.addColorStop(0, '#0f172a');
        gA.addColorStop(0.5, '#243144');
        gA.addColorStop(1, '#131d2c');
      }
      aCtx.fillStyle = gA;
      aCtx.fillRect(x + 1, y + 1, cell - 2, cell - 2);

      rCtx.fillStyle = diag ? 'rgb(138,138,138)' : 'rgb(186,186,186)';
      rCtx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
    }
  }

  const carbonMap = new THREE.CanvasTexture(albedoCanvas);
  carbonMap.wrapS = THREE.RepeatWrapping;
  carbonMap.wrapT = THREE.RepeatWrapping;
  carbonMap.repeat.set(6, 6);
  carbonMap.anisotropy = maxAnisotropy;
  carbonMap.colorSpace = THREE.SRGBColorSpace;

  const carbonRoughness = new THREE.CanvasTexture(roughCanvas);
  carbonRoughness.wrapS = THREE.RepeatWrapping;
  carbonRoughness.wrapT = THREE.RepeatWrapping;
  carbonRoughness.repeat.set(6, 6);
  carbonRoughness.anisotropy = maxAnisotropy;
  carbonRoughness.colorSpace = THREE.NoColorSpace;

  return { carbonMap, carbonRoughness };
}

function createFloorGridTexture(
  size: number,
  maxAnisotropy: number,
  blueprint: boolean
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);

  const majorStep = size / 12;
  const minorStep = majorStep / 4;

  // Minor technical subdivisions
  ctx.strokeStyle = blueprint
    ? 'rgba(56, 189, 248, 0.22)'
    : 'rgba(100, 130, 170, 0.10)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i <= size; i += minorStep) {
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
  }
  ctx.stroke();

  // Major grid lines
  ctx.strokeStyle = blueprint
    ? 'rgba(56, 189, 248, 0.48)'
    : 'rgba(56, 189, 248, 0.22)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i <= size; i += majorStep) {
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
  }
  ctx.stroke();

  // Concentric CAD calibration rings centered beneath the turbine
  const cx = size * 0.5;
  const cy = size * 0.5;
  const ringRadii = [size * 0.14, size * 0.26, size * 0.38];
  ringRadii.forEach((r, idx) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle =
      idx === 1
        ? blueprint
          ? 'rgba(245, 158, 11, 0.52)'
          : 'rgba(245, 158, 11, 0.22)'
        : blueprint
          ? 'rgba(56, 189, 248, 0.42)'
          : 'rgba(56, 189, 248, 0.18)';
    ctx.lineWidth = idx === 1 ? 1.5 : 1;
    ctx.setLineDash(idx === 1 ? [8, 10] : []);
    ctx.stroke();
  });
  ctx.setLineDash([]);

  // Precision crosshair ticks at major intersections near center
  ctx.strokeStyle = blueprint
    ? 'rgba(125, 211, 252, 0.72)'
    : 'rgba(148, 163, 184, 0.34)';
  ctx.lineWidth = 1.5;
  for (let y = majorStep * 2; y <= size - majorStep * 2; y += majorStep) {
    for (let x = majorStep * 2; x <= size - majorStep * 2; x += majorStep) {
      ctx.beginPath();
      ctx.moveTo(x - 4, y);
      ctx.lineTo(x + 4, y);
      ctx.moveTo(x, y - 4);
      ctx.lineTo(x, y + 4);
      ctx.stroke();
    }
  }

  // Smooth radial fadeout mask so grid dissolves seamlessly into #0B111A
  ctx.globalCompositeOperation = 'destination-in';
  const mask = ctx.createRadialGradient(cx, cy, size * 0.08, cx, cy, size * 0.49);
  mask.addColorStop(0, 'rgba(255,255,255,1)');
  mask.addColorStop(0.58, 'rgba(255,255,255,0.62)');
  mask.addColorStop(0.84, 'rgba(255,255,255,0.16)');
  mask.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, size, size);
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = maxAnisotropy;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createContactShadowTexture(size: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size / 2;
  const cy = size / 2;
  const grad = ctx.createRadialGradient(cx, cy, size * 0.04, cx, cy, size * 0.48);
  grad.addColorStop(0, 'rgba(2, 6, 12, 0.85)');
  grad.addColorStop(0.45, 'rgba(4, 9, 17, 0.42)');
  grad.addColorStop(0.78, 'rgba(7, 13, 22, 0.12)');
  grad.addColorStop(1, 'rgba(11, 17, 26, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createParticleGlowTexture(size: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const c = size / 2;
  const grad = ctx.createRadialGradient(c, c, 0, c, c, c);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.22, 'rgba(186, 230, 253, 0.92)');
  grad.addColorStop(0.52, 'rgba(56, 189, 248, 0.42)');
  grad.addColorStop(1, 'rgba(56, 189, 248, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
