import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { createProceduralTextures } from './textures';
import { createTurbineMaterials } from './materials';
import { createTurbineAssembly } from './turbineAssembly';
import { createNeuralParticles } from './neuralParticles';

export interface ProjectedAnchor {
  x: number;
  y: number;
  visible: boolean;
}

export interface CalloutScreenFrame {
  explodeProgress: number;
  width: number;
  height: number;
  topology: ProjectedAnchor;
  thermal: ProjectedAnchor;
  stress: ProjectedAnchor;
}

export interface TurbineViewportProps {
  isExploded: boolean;
  isWireframe: boolean;
  resetSignal: number;
  onFrameProject: (frame: CalloutScreenFrame) => void;
}

// Module-scope reusable scratch objects (zero GC allocations inside render loop)
const _worldPos = new THREE.Vector3();
const _ndcPos = new THREE.Vector3();
const _heroCamPos = new THREE.Vector3();
const _heroTarget = new THREE.Vector3(0, 0.04, 0);

/**
 * Computes a responsive 45-degree isometric hero camera position so the entire
 * mechanical turbine (including exploded states) frames cleanly on both
 * portrait mobile screens and wide desktop monitors.
 */
function getHeroCameraPosition(width: number, height: number, out: THREE.Vector3): THREE.Vector3 {
  const aspect = Math.max(0.45, width / Math.max(1, height));
  // Pull back smoothly on narrow portrait screens so the horizontal exploded axis stays framed
  const distanceScale = aspect < 0.85 ? 1.48 : aspect < 1.15 ? 1.2 : 1.0;
  return out.set(5.35 * distanceScale, 3.35 * distanceScale, 5.55 * distanceScale);
}

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function TurbineViewport({
  isExploded,
  isWireframe,
  resetSignal,
  onFrameProject,
}: TurbineViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  // Store reactive UI state in refs so the WebGL lifecycle mounts once and never tears down
  const targetExplodeRef = useRef(isExploded ? 1 : 0);
  const targetWireframeRef = useRef(isWireframe ? 1 : 0);
  const onFrameProjectRef = useRef(onFrameProject);
  const resetHandlerRef = useRef<(() => void) | null>(null);

  targetExplodeRef.current = isExploded ? 1 : 0;
  targetWireframeRef.current = isWireframe ? 1 : 0;
  onFrameProjectRef.current = onFrameProject;

  // Trigger smooth camera reset when resetSignal increments
  useEffect(() => {
    if (resetSignal > 0 && resetHandlerRef.current) {
      resetHandlerRef.current();
    }
  }, [resetSignal]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    const initWidth = container.clientWidth || window.innerWidth;
    const initHeight = container.clientHeight || window.innerHeight;

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(initWidth, initHeight);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x0b111a, 1);

    const canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'none';
    container.appendChild(canvas);

    // Scene & atmospheric depth matched to #0B111A
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0B111A');
    scene.fog = new THREE.FogExp2('#0B111A', 0.044);

    // Procedural Studio PMREM Environment Reflections (required for realistic metallic PBR)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // Camera configured at 45-degree isometric hero angle
    const camera = new THREE.PerspectiveCamera(38, initWidth / initHeight, 0.1, 100);
    getHeroCameraPosition(initWidth, initHeight, _heroCamPos);
    camera.position.copy(_heroCamPos);
    camera.lookAt(_heroTarget);

    // Smooth mobile-first OrbitControls
    const controls = new OrbitControls(camera, canvas);
    controls.target.copy(_heroTarget);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.rotateSpeed = 0.78;
    controls.zoomSpeed = 0.85;
    controls.minDistance = 4.0;
    controls.maxDistance = 14.5;
    controls.minPolarAngle = 0.25;
    controls.maxPolarAngle = Math.PI * 0.56;
    controls.autoRotate = !prefersReducedMotion;
    controls.autoRotateSpeed = 0.52;

    // Camera reset animation state (cancels immediately on user touch/drag)
    let isResettingCamera = false;

    const handleControlStart = () => {
      // Pause idle auto-rotation and cancel any camera reset the moment user interacts
      controls.autoRotate = false;
      isResettingCamera = false;
    };
    controls.addEventListener('start', handleControlStart);

    resetHandlerRef.current = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      getHeroCameraPosition(w, h, _heroCamPos);
      isResettingCamera = true;
      controls.autoRotate = false;
    };

    // =========================================================================
    // STUDIO LIGHTING RIG (Warm Amber #F59E0B + Cool Cyan #38BDF8 Rim Highlights)
    // =========================================================================
    const hemiLight = new THREE.HemisphereLight(0x8ec5fc, 0x0b111a, 0.9);
    scene.add(hemiLight);

    // Warm key directional light with tight orthographic shadow frustum
    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.9);
    keyLight.position.set(5.5, 7.5, 6.2);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.width = 1024;
      keyLight.shadow.mapSize.height = 1024;
      const d = 5.5;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 22;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    // Cyan studio rim light (left-back-top) carving metallic contours
    const cyanRimLight = new THREE.DirectionalLight(0x38bdf8, 2.35);
    cyanRimLight.position.set(-6.5, 4.2, -4.8);
    scene.add(cyanRimLight);

    // Warm amber studio rim light (right-low-back) highlighting blade bevels & anodized collars
    const amberRimLight = new THREE.DirectionalLight(0xf59e0b, 1.85);
    amberRimLight.position.set(6.2, -1.2, -5.2);
    scene.add(amberRimLight);

    // Internal neural core cyan point light illuminating inner rotor & stator cavities
    const corePointLight = new THREE.PointLight(0x38bdf8, 2.4, 8.5, 1.8);
    corePointLight.position.set(0, 0.1, 0);
    scene.add(corePointLight);

    // Soft studio RectAreaLight strips on hardware GPU for elongated metallic reflections
    const rectLights: THREE.RectAreaLight[] = [];
    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const topStrip = new THREE.RectAreaLight(0x38bdf8, 2.2, 6.5, 1.2);
      topStrip.position.set(-2.5, 5.2, 2.8);
      topStrip.lookAt(0, 0, 0);
      scene.add(topStrip);
      rectLights.push(topStrip);

      const warmStrip = new THREE.RectAreaLight(0xf59e0b, 1.6, 5.2, 1.0);
      warmStrip.position.set(4.5, 2.2, -3.5);
      warmStrip.lookAt(0, 0, 0);
      scene.add(warmStrip);
      rectLights.push(warmStrip);
    }

    // =========================================================================
    // PROCEDURAL TEXTURES, MATERIALS, FLOOR GRID & HERO TURBINE ASSEMBLY
    // =========================================================================
    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const textures = createProceduralTextures(maxAnisotropy);
    const materials = createTurbineMaterials(textures, isSoftwareGl);

    // Engineered CAD floor grid (standard + blueprint cross-fade layer)
    const floorY = -2.28;
    const floorGeo = new THREE.PlaneGeometry(24, 24);
    const floorBaseMat = new THREE.MeshBasicMaterial({
      map: textures.floorGridMap,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorBaseMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = floorY;
    scene.add(floorMesh);

    const floorBlueprintMat = new THREE.MeshBasicMaterial({
      map: textures.floorGridBlueprintMap,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const floorBlueprintMesh = new THREE.Mesh(floorGeo, floorBlueprintMat);
    floorBlueprintMesh.rotation.x = -Math.PI / 2;
    floorBlueprintMesh.position.y = floorY + 0.01;
    scene.add(floorBlueprintMesh);

    // Soft elliptical contact shadow directly beneath suspended turbine
    const shadowGeo = new THREE.PlaneGeometry(7.2, 7.2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    });
    const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = floorY + 0.025;
    scene.add(contactShadow);

    // Parallax wrapper group so subtle pointer tilt never fights OrbitControls
    const parallaxGroup = new THREE.Group();
    scene.add(parallaxGroup);

    const assembly = createTurbineAssembly(materials);
    parallaxGroup.add(assembly.root);

    const neuralParticles = createNeuralParticles(textures.particleGlowMap);
    parallaxGroup.add(neuralParticles.group);

    // Pre-compile shaders on hardware GPU to avoid first-frame hitch
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // =========================================================================
    // POINTER PARALLAX TILT (Desktop hover; unobtrusive on touch devices)
    // =========================================================================
    const pointerTarget = { x: 0, y: 0 };
    const pointerCurrent = { x: 0, y: 0 };

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointerTarget.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerTarget.y = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    };

    const handlePointerLeave = () => {
      pointerTarget.x = 0;
      pointerTarget.y = 0;
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerleave', handlePointerLeave, { passive: true });

    // =========================================================================
    // RESIZE & WEBGL CONTEXT LOSS RECOVERY
    // =========================================================================
    let viewportWidth = initWidth;
    let viewportHeight = initHeight;

    const handleResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      if (w <= 0 || h <= 0) return;
      viewportWidth = w;
      viewportHeight = h;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);
    window.addEventListener('resize', handleResize);

    let contextLost = false;
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
    };
    const handleContextRestored = () => {
      contextLost = false;
    };
    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);

    // =========================================================================
    // ANIMATION LOOP (Continuous with software-GL fenceSync pacing)
    // =========================================================================
    const clock = new THREE.Clock();
    let explodeProgress = targetExplodeRef.current;
    let wireframeProgress = targetWireframeRef.current;
    let disposed = false;
    let frameId = 0;
    let isTimeoutId = false;

    const projectFramePayload: CalloutScreenFrame = {
      explodeProgress: 0,
      width: initWidth,
      height: initHeight,
      topology: { x: 0, y: 0, visible: false },
      thermal: { x: 0, y: 0, visible: false },
      stress: { x: 0, y: 0, visible: false },
    };

    const projectAnchor = (anchor: THREE.Object3D, out: ProjectedAnchor) => {
      anchor.getWorldPosition(_worldPos);
      _ndcPos.copy(_worldPos).project(camera);
      out.visible = _ndcPos.z > -1 && _ndcPos.z < 1;
      out.x = (_ndcPos.x * 0.5 + 0.5) * viewportWidth;
      out.y = (-_ndcPos.y * 0.5 + 0.5) * viewportHeight;
    };

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        isTimeoutId = true;
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          isTimeoutId = true;
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          isTimeoutId = true;
          frameId = window.setTimeout(cb, 80);
        }
      };
      isTimeoutId = true;
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;

      const delta = Math.min(clock.getDelta(), 0.08);
      const elapsed = clock.getElapsedTime();

      // 1. Frame-rate independent exponential damping for Explode & Wireframe modes
      const motionLambda = prefersReducedMotion ? 16 : 5.2;
      explodeProgress = THREE.MathUtils.damp(
        explodeProgress,
        targetExplodeRef.current,
        motionLambda,
        delta
      );
      wireframeProgress = THREE.MathUtils.damp(
        wireframeProgress,
        targetWireframeRef.current,
        6.0,
        delta
      );

      // 2. Smooth pointer parallax tilt
      pointerCurrent.x = THREE.MathUtils.damp(pointerCurrent.x, pointerTarget.x, 4.5, delta);
      pointerCurrent.y = THREE.MathUtils.damp(pointerCurrent.y, pointerTarget.y, 4.5, delta);
      const parallaxAmp = prefersReducedMotion ? 0 : 0.085;
      parallaxGroup.rotation.y = pointerCurrent.x * parallaxAmp;
      parallaxGroup.rotation.x = pointerCurrent.y * parallaxAmp * 0.65;

      // 3. Smooth Reset Camera easing back to 45-degree isometric hero angle
      if (isResettingCamera) {
        const camLambda = prefersReducedMotion ? 18 : 6.2;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _heroCamPos.x, camLambda, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _heroCamPos.y, camLambda, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _heroCamPos.z, camLambda, delta);

        controls.target.x = THREE.MathUtils.damp(controls.target.x, _heroTarget.x, camLambda, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _heroTarget.y, camLambda, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _heroTarget.z, camLambda, delta);

        if (
          camera.position.distanceToSquared(_heroCamPos) < 0.0012 &&
          controls.target.distanceToSquared(_heroTarget) < 0.0005
        ) {
          camera.position.copy(_heroCamPos);
          controls.target.copy(_heroTarget);
          isResettingCamera = false;
          controls.autoRotate = !prefersReducedMotion;
        }
      }

      // 4. Update materials, mechanical kinematics, neural particles, and floor grid
      materials.setWireframeBlend(wireframeProgress);
      assembly.update(elapsed, delta, explodeProgress, wireframeProgress);
      neuralParticles.update(elapsed, delta, explodeProgress, wireframeProgress);

      // Stretch contact shadow along Z slightly as assembly explodes
      contactShadow.scale.set(1 + explodeProgress * 0.14, 1 + explodeProgress * 0.65, 1);
      shadowMat.opacity = THREE.MathUtils.lerp(0.68, 0.25, wireframeProgress);
      floorBaseMat.opacity = THREE.MathUtils.lerp(0.92, 0.22, wireframeProgress);
      floorBlueprintMat.opacity = wireframeProgress * 0.95;

      // Subtle core point light breathing
      corePointLight.intensity =
        THREE.MathUtils.lerp(2.2, 3.1, explodeProgress) + Math.sin(elapsed * 2.4) * 0.25;

      controls.update();

      if (!contextLost) {
        renderer.render(scene, camera);
      }

      // 5. Project 3D callout anchors to screen coordinates (zero React state updates)
      if (explodeProgress > 0.01) {
        scene.updateMatrixWorld();
        projectAnchor(assembly.anchors.topology, projectFramePayload.topology);
        projectAnchor(assembly.anchors.thermal, projectFramePayload.thermal);
        projectAnchor(assembly.anchors.stress, projectFramePayload.stress);
      }
      projectFramePayload.explodeProgress = explodeProgress;
      projectFramePayload.width = viewportWidth;
      projectFramePayload.height = viewportHeight;
      onFrameProjectRef.current(projectFramePayload);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        isTimeoutId = false;
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      if (isTimeoutId) {
        clearTimeout(frameId);
      } else {
        cancelAnimationFrame(frameId);
      }
      resetHandlerRef.current = null;
      controls.removeEventListener('start', handleControlStart);
      controls.dispose();
      resizeObserver.disconnect();
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerleave', handlePointerLeave);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);

      assembly.dispose();
      neuralParticles.dispose();
      materials.dispose();
      textures.dispose();
      floorGeo.dispose();
      floorBaseMat.dispose();
      floorBlueprintMat.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      envTarget.dispose();
      renderer.dispose();

      if (canvas.parentNode === container) {
        container.removeChild(canvas);
      }
    };
  }, []);

  if (webglUnavailable) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[#0B111A] p-6 text-center">
        <div className="cad-glass-surface max-w-md rounded-xl p-6">
          <h2 className="text-base font-semibold text-slate-100">3D Viewport Unavailable</h2>
          <p className="mt-2 text-sm text-slate-400">
            WebGL rendering is currently disabled in this browser environment. Enable hardware
            acceleration or switch browsers to inspect the interactive 3D turbine assembly.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className="w-full h-full touch-none select-none cursor-grab active:cursor-grabbing"
      aria-label="Interactive 3D Mechanical Turbine and AI Neural Core Assembly"
      role="img"
    />
  );
}
