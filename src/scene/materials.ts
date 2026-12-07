import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';

export interface TurbineMaterialLibrary {
  brushedTitanium: THREE.MeshPhysicalMaterial;
  darkMachinedAlloy: THREE.MeshStandardMaterial;
  polishedChrome: THREE.MeshPhysicalMaterial;
  carbonComposite: THREE.MeshStandardMaterial;
  amberAnodized: THREE.MeshPhysicalMaterial;
  copperCoil: THREE.MeshStandardMaterial;
  neuralCyanEmissive: THREE.MeshStandardMaterial;
  thermalAmberEmissive: THREE.MeshStandardMaterial;
  neuralGlass: THREE.MeshPhysicalMaterial;
  // Blueprint CAD overlay materials
  blueprintEdgeCyan: THREE.LineBasicMaterial;
  blueprintEdgeAmber: THREE.LineBasicMaterial;
  blueprintWireGrid: THREE.MeshBasicMaterial;
  setWireframeBlend: (t: number) => void;
  dispose: () => void;
}

interface MaterialBlendState {
  mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
  baseColor: THREE.Color;
  baseEmissive: THREE.Color;
  baseEmissiveIntensity: number;
  baseMetalness: number;
  baseRoughness: number;
  baseOpacity: number;
  baseTransparent: boolean;
  blueprintColor: THREE.Color;
  blueprintEmissive: THREE.Color;
  blueprintOpacity: number;
}

const BLUEPRINT_SHELL_DARK = new THREE.Color('#0c2138');
const BLUEPRINT_EMISSIVE_CYAN = new THREE.Color('#0ea5e9');
const BLUEPRINT_EMISSIVE_AMBER = new THREE.Color('#d97706');

export function createTurbineMaterials(
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean
): TurbineMaterialLibrary {
  // Primary aerospace brushed titanium (low roughness, high metalness + anisotropy)
  const brushedTitanium = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#94a3b8'),
    metalness: 0.92,
    roughness: 0.22,
    roughnessMap: textures.brushedRoughness,
    bumpMap: textures.brushedBump,
    bumpScale: 0.008,
    anisotropy: isSoftwareGl ? 0 : 0.72,
    anisotropyRotation: Math.PI * 0.25,
    clearcoat: 0.15,
    clearcoatRoughness: 0.35,
    envMapIntensity: 1.25,
  });

  // Heavy dark machined gunmetal alloy (distinct roughness >= +0.25 higher than chrome)
  const darkMachinedAlloy = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#273244'),
    metalness: 0.82,
    roughness: 0.48,
    roughnessMap: textures.brushedRoughness,
    bumpMap: textures.brushedBump,
    bumpScale: 0.006,
    envMapIntensity: 1.0,
  });

  // High-polish chrome for hydraulic actuator rods & central rotor shaft
  const polishedChrome = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#dce7f5'),
    metalness: 0.98,
    roughness: 0.11,
    clearcoat: 0.4,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.45,
  });

  // Matte-satin carbon-slate shroud (high roughness contrast against titanium)
  const carbonComposite = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#334155'),
    map: textures.carbonMap,
    roughnessMap: textures.carbonRoughness,
    metalness: 0.25,
    roughness: 0.62,
    envMapIntensity: 0.75,
  });

  // Warm amber anodized aluminum accent collars & actuator rings (#F59E0B)
  const amberAnodized = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#f59e0b'),
    metalness: 0.88,
    roughness: 0.24,
    roughnessMap: textures.brushedRoughness,
    clearcoat: 0.35,
    clearcoatRoughness: 0.2,
    envMapIntensity: 1.3,
  });

  // Wound copper induction coils surrounding the neural core
  const copperCoil = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#d97706'),
    metalness: 0.9,
    roughness: 0.3,
    envMapIntensity: 1.2,
  });

  // Glowing cyan AI neural optical core & fiber channels (#38BDF8)
  const neuralCyanEmissive = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#38bdf8'),
    emissive: new THREE.Color('#38bdf8'),
    emissiveIntensity: 2.1,
    metalness: 0.15,
    roughness: 0.2,
    toneMapped: false,
  });

  // Warm amber thermal exhaust & core accent glow (#F59E0B)
  const thermalAmberEmissive = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#fbbf24'),
    emissive: new THREE.Color('#f59e0b'),
    emissiveIntensity: 1.8,
    metalness: 0.2,
    roughness: 0.22,
    toneMapped: false,
  });

  // Optical containment glass around the AI neural core (software-GL safe)
  const neuralGlass = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#bae6fd'),
    metalness: 0.05,
    roughness: 0.08,
    transmission: isSoftwareGl ? 0 : 0.86,
    ior: 1.52,
    thickness: 0.45,
    attenuationColor: new THREE.Color('#38bdf8'),
    attenuationDistance: 1.8,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    transparent: true,
    opacity: isSoftwareGl ? 0.26 : 0.92,
    depthWrite: false,
    envMapIntensity: 1.4,
  });

  // Crisp CAD Blueprint feature edges (invisible in PBR mode, luminous in CAD Wireframe)
  const blueprintEdgeCyan = new THREE.LineBasicMaterial({
    color: new THREE.Color('#38bdf8'),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const blueprintEdgeAmber = new THREE.LineBasicMaterial({
    color: new THREE.Color('#f59e0b'),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  // Subtle structural wireframe lattice overlay for authentic CAD blueprint mesh look
  const blueprintWireGrid = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#1d8cd8'),
    wireframe: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const blendableStates: MaterialBlendState[] = [
    captureState(brushedTitanium, BLUEPRINT_SHELL_DARK, BLUEPRINT_EMISSIVE_CYAN, 0.22),
    captureState(darkMachinedAlloy, BLUEPRINT_SHELL_DARK, BLUEPRINT_EMISSIVE_CYAN, 0.18),
    captureState(polishedChrome, BLUEPRINT_SHELL_DARK, BLUEPRINT_EMISSIVE_CYAN, 0.24),
    captureState(carbonComposite, BLUEPRINT_SHELL_DARK, BLUEPRINT_EMISSIVE_CYAN, 0.16),
    captureState(amberAnodized, new THREE.Color('#271908'), BLUEPRINT_EMISSIVE_AMBER, 0.26),
    captureState(copperCoil, new THREE.Color('#271908'), BLUEPRINT_EMISSIVE_AMBER, 0.26),
  ];

  let lastWireframeFlag = false;

  const setWireframeBlend = (rawT: number) => {
    const t = THREE.MathUtils.clamp(rawT, 0, 1);
    const isBlending = t > 0.015;

    for (let i = 0; i < blendableStates.length; i++) {
      const s = blendableStates[i];
      s.mat.color.copy(s.baseColor).lerp(s.blueprintColor, t);
      s.mat.emissive.copy(s.baseEmissive).lerp(s.blueprintEmissive, t);
      s.mat.emissiveIntensity = THREE.MathUtils.lerp(s.baseEmissiveIntensity, 0.35, t);
      s.mat.metalness = THREE.MathUtils.lerp(s.baseMetalness, 0.1, t);
      s.mat.roughness = THREE.MathUtils.lerp(s.baseRoughness, 0.75, t);
      s.mat.opacity = THREE.MathUtils.lerp(s.baseOpacity, s.blueprintOpacity, t);

      const shouldTransparent = s.baseTransparent || isBlending;
      if (s.mat.transparent !== shouldTransparent) {
        s.mat.transparent = shouldTransparent;
        s.mat.depthWrite = !isBlending;
        s.mat.needsUpdate = true;
      }
    }

    // Brighten core emissives subtly in blueprint mode
    neuralCyanEmissive.emissiveIntensity = THREE.MathUtils.lerp(2.1, 2.75, t);
    thermalAmberEmissive.emissiveIntensity = THREE.MathUtils.lerp(1.8, 2.4, t);

    // Cross-fade CAD feature edges and structural wireframe lattice
    blueprintEdgeCyan.opacity = THREE.MathUtils.smoothstep(t, 0.04, 0.92) * 0.92;
    blueprintEdgeAmber.opacity = THREE.MathUtils.smoothstep(t, 0.06, 0.94) * 0.88;
    blueprintWireGrid.opacity = THREE.MathUtils.smoothstep(t, 0.12, 1.0) * 0.22;

    if (lastWireframeFlag !== isBlending) {
      lastWireframeFlag = isBlending;
    }
  };

  const dispose = () => {
    brushedTitanium.dispose();
    darkMachinedAlloy.dispose();
    polishedChrome.dispose();
    carbonComposite.dispose();
    amberAnodized.dispose();
    copperCoil.dispose();
    neuralCyanEmissive.dispose();
    thermalAmberEmissive.dispose();
    neuralGlass.dispose();
    blueprintEdgeCyan.dispose();
    blueprintEdgeAmber.dispose();
    blueprintWireGrid.dispose();
  };

  return {
    brushedTitanium,
    darkMachinedAlloy,
    polishedChrome,
    carbonComposite,
    amberAnodized,
    copperCoil,
    neuralCyanEmissive,
    thermalAmberEmissive,
    neuralGlass,
    blueprintEdgeCyan,
    blueprintEdgeAmber,
    blueprintWireGrid,
    setWireframeBlend,
    dispose,
  };
}

function captureState(
  mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
  blueprintColor: THREE.Color,
  blueprintEmissive: THREE.Color,
  blueprintOpacity: number
): MaterialBlendState {
  return {
    mat,
    baseColor: mat.color.clone(),
    baseEmissive: mat.emissive.clone(),
    baseEmissiveIntensity: mat.emissiveIntensity,
    baseMetalness: mat.metalness,
    baseRoughness: mat.roughness,
    baseOpacity: mat.opacity,
    baseTransparent: mat.transparent,
    blueprintColor,
    blueprintEmissive,
    blueprintOpacity,
  };
}
