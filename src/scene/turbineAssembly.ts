import * as THREE from 'three';
import type { TurbineMaterialLibrary } from './materials';

export interface CalloutAnchors {
  topology: THREE.Object3D;
  thermal: THREE.Object3D;
  stress: THREE.Object3D;
}

export interface TurbineAssemblyHandle {
  root: THREE.Group;
  anchors: CalloutAnchors;
  update: (elapsed: number, delta: number, explodeProgress: number, wireframeProgress: number) => void;
  dispose: () => void;
}

interface ExplodablePart {
  group: THREE.Group;
  basePos: THREE.Vector3;
  explodeOffset: THREE.Vector3;
}

/**
 * Constructs a detailed futuristic Mechanical Turbine & AI Neural Core assembly
 * aligned along the Z axis, composed of 7 major functional sub-assemblies with
 * beveled ExtrudeGeometry airfoil blades, LatheGeometry shrouds, instanced
 * socket bolts, articulated actuator struts, and paired CAD blueprint edges.
 */
export function createTurbineAssembly(materials: TurbineMaterialLibrary): TurbineAssemblyHandle {
  const root = new THREE.Group();
  root.name = 'MechanicalTurbineAssembly';

  const geometriesToDispose: THREE.BufferGeometry[] = [];
  const edgeOverlays: THREE.LineSegments[] = [];
  const wireOverlays: THREE.Mesh[] = [];
  const explodableParts: ExplodablePart[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(geo: T): T => {
    geometriesToDispose.push(geo);
    return geo;
  };

  /**
   * Adds a mesh with paired CAD blueprint feature edges (EdgesGeometry) and
   * optional structural wireframe lattice so CAD Wireframe mode is razor-sharp.
   */
  const addCadMesh = (
    parent: THREE.Object3D,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    options?: {
      edgeAccent?: 'cyan' | 'amber';
      edgeThreshold?: number;
      includeWireLattice?: boolean;
      castShadow?: boolean;
      receiveShadow?: boolean;
      renderOrder?: number;
    }
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = options?.castShadow ?? true;
    mesh.receiveShadow = options?.receiveShadow ?? true;
    if (options?.renderOrder !== undefined) {
      mesh.renderOrder = options.renderOrder;
    }
    parent.add(mesh);

    const edgeGeo = trackGeo(new THREE.EdgesGeometry(geometry, options?.edgeThreshold ?? 22));
    const edgeMat =
      options?.edgeAccent === 'amber'
        ? materials.blueprintEdgeAmber
        : materials.blueprintEdgeCyan;
    const edges = new THREE.LineSegments(edgeGeo, edgeMat);
    edges.visible = false;
    mesh.add(edges);
    edgeOverlays.push(edges);

    if (options?.includeWireLattice) {
      const wireMesh = new THREE.Mesh(geometry, materials.blueprintWireGrid);
      wireMesh.scale.setScalar(1.002);
      wireMesh.visible = false;
      mesh.add(wireMesh);
      wireOverlays.push(wireMesh);
    }

    return mesh;
  };

  // =========================================================================
  // 1. FRONT INTAKE COWLING & TOPOLOGY-OPTIMIZED SHROUD (explodes +Z)
  // =========================================================================
  const frontCasingGroup = new THREE.Group();
  frontCasingGroup.name = 'FrontIntakeCowling';
  root.add(frontCasingGroup);
  explodableParts.push({
    group: frontCasingGroup,
    basePos: new THREE.Vector3(0, 0, 0),
    explodeOffset: new THREE.Vector3(0, 0, 2.1),
  });

  // Aerodynamic bell-mouth LatheGeometry rotated onto Z axis
  const intakeProfile: THREE.Vector2[] = [
    new THREE.Vector2(1.28, 1.55),
    new THREE.Vector2(1.42, 1.62),
    new THREE.Vector2(1.56, 1.56),
    new THREE.Vector2(1.68, 1.34),
    new THREE.Vector2(1.74, 0.96),
    new THREE.Vector2(1.70, 0.68),
    new THREE.Vector2(1.52, 0.68),
    new THREE.Vector2(1.44, 0.88),
    new THREE.Vector2(1.32, 1.24),
    new THREE.Vector2(1.24, 1.46),
    new THREE.Vector2(1.28, 1.55),
  ];
  const intakeCowlingGeo = trackGeo(new THREE.LatheGeometry(intakeProfile, 64));
  intakeCowlingGeo.rotateX(Math.PI / 2);
  intakeCowlingGeo.computeVertexNormals();
  addCadMesh(frontCasingGroup, intakeCowlingGeo, materials.brushedTitanium, {
    includeWireLattice: true,
    edgeThreshold: 20,
  });

  // Warm amber anodized intake trim flange
  const intakeCollarGeo = trackGeo(new THREE.TorusGeometry(1.49, 0.055, 18, 64));
  const intakeCollar = addCadMesh(frontCasingGroup, intakeCollarGeo, materials.amberAnodized, {
    edgeAccent: 'amber',
    edgeThreshold: 26,
  });
  intakeCollar.position.z = 1.58;

  // Inner cyan telemetry optical ring recessed in intake throat
  const intakeGlowRingGeo = trackGeo(new THREE.TorusGeometry(1.29, 0.018, 12, 64));
  const intakeGlowRing = new THREE.Mesh(intakeGlowRingGeo, materials.neuralCyanEmissive);
  intakeGlowRing.position.z = 1.43;
  frontCasingGroup.add(intakeGlowRing);

  // 8 Topology-optimized outer radial structural ribs
  const ribShape = new THREE.Shape();
  ribShape.moveTo(0, -0.05);
  ribShape.lineTo(0.82, -0.04);
  ribShape.lineTo(0.92, 0.14);
  ribShape.lineTo(0.76, 0.22);
  ribShape.lineTo(0.14, 0.16);
  ribShape.lineTo(0, 0.06);
  ribShape.closePath();
  const ribGeo = trackGeo(
    new THREE.ExtrudeGeometry(ribShape, {
      depth: 0.08,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2,
    })
  );
  ribGeo.center();

  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const ribHolder = new THREE.Group();
    ribHolder.rotation.z = angle;
    const rib = addCadMesh(ribHolder, ribGeo, materials.darkMachinedAlloy, {
      edgeThreshold: 22,
    });
    rib.rotation.y = Math.PI / 2;
    rib.position.set(1.66, 0, 1.12);
    frontCasingGroup.add(ribHolder);
  }

  // Instanced precision hex socket bolts around front flange (24 bolts)
  const boltGeo = trackGeo(new THREE.CylinderGeometry(0.036, 0.036, 0.07, 6));
  boltGeo.rotateX(Math.PI / 2);
  const frontBolts = new THREE.InstancedMesh(boltGeo, materials.polishedChrome, 24);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * 1.62, Math.sin(a) * 1.62, 0.72);
    dummy.rotation.set(0, 0, a);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    frontBolts.setMatrixAt(i, dummy.matrix);
  }
  frontBolts.instanceMatrix.needsUpdate = true;
  frontBolts.computeBoundingSphere();
  frontCasingGroup.add(frontBolts);

  // =========================================================================
  // 2. FRONT COMPRESSOR STATOR RING (explodes +Z moderate)
  // =========================================================================
  const frontStatorGroup = new THREE.Group();
  frontStatorGroup.name = 'FrontStatorRing';
  root.add(frontStatorGroup);
  explodableParts.push({
    group: frontStatorGroup,
    basePos: new THREE.Vector3(0, 0, 0),
    explodeOffset: new THREE.Vector3(0, 0, 1.25),
  });

  // Carbon-composite outer stator barrel
  const statorBarrelGeo = trackGeo(
    new THREE.CylinderGeometry(1.48, 1.48, 0.42, 48, 1, true)
  );
  statorBarrelGeo.rotateX(Math.PI / 2);
  const statorBarrelMat = materials.carbonComposite;
  statorBarrelMat.side = THREE.DoubleSide;
  const statorBarrel = addCadMesh(frontStatorGroup, statorBarrelGeo, statorBarrelMat, {
    includeWireLattice: true,
    edgeThreshold: 25,
  });
  statorBarrel.position.z = 0.92;

  // Machined stator retaining ring
  const statorRingGeo = trackGeo(new THREE.TorusGeometry(1.46, 0.06, 16, 48));
  const statorRing = addCadMesh(frontStatorGroup, statorRingGeo, materials.darkMachinedAlloy);
  statorRing.position.z = 0.72;

  // 16 Beveled airfoil stator guide vanes
  const vaneShape = new THREE.Shape();
  vaneShape.moveTo(0, -0.02);
  vaneShape.quadraticCurveTo(0.18, 0.045, 0.36, 0.008);
  vaneShape.quadraticCurveTo(0.18, -0.032, 0, -0.02);
  const vaneGeo = trackGeo(
    new THREE.ExtrudeGeometry(vaneShape, {
      depth: 0.62,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 2,
    })
  );
  vaneGeo.translate(-0.18, 0, 0);

  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2;
    const vanePivot = new THREE.Group();
    vanePivot.position.z = 0.92;
    vanePivot.rotation.z = angle;

    const vane = addCadMesh(vanePivot, vaneGeo, materials.darkMachinedAlloy, {
      edgeThreshold: 24,
    });
    vane.rotation.x = Math.PI / 2;
    vane.rotation.y = 0.36;
    vane.position.set(0, 1.44, 0);
    frontStatorGroup.add(vanePivot);
  }

  // =========================================================================
  // 3. PRIMARY FRONT TURBINE ROTOR BLADES (spins +Z, explodes +Z)
  // =========================================================================
  const frontRotorGroup = new THREE.Group();
  frontRotorGroup.name = 'PrimaryRotorBlades';
  root.add(frontRotorGroup);
  explodableParts.push({
    group: frontRotorGroup,
    basePos: new THREE.Vector3(0, 0, 0),
    explodeOffset: new THREE.Vector3(0, 0, 0.62),
  });

  const frontRotorSpinner = new THREE.Group();
  frontRotorGroup.add(frontRotorSpinner);

  // Sculpted aerodynamic nose cone (LatheGeometry)
  const noseProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.001, 1.62),
    new THREE.Vector2(0.14, 1.54),
    new THREE.Vector2(0.32, 1.32),
    new THREE.Vector2(0.46, 1.02),
    new THREE.Vector2(0.52, 0.66),
    new THREE.Vector2(0.48, 0.44),
    new THREE.Vector2(0.28, 0.44),
  ];
  const noseGeo = trackGeo(new THREE.LatheGeometry(noseProfile, 40));
  noseGeo.rotateX(Math.PI / 2);
  noseGeo.computeVertexNormals();
  addCadMesh(frontRotorSpinner, noseGeo, materials.darkMachinedAlloy, {
    includeWireLattice: true,
    edgeThreshold: 22,
  });

  // Glowing cyan precision nose ring
  const noseCyanRingGeo = trackGeo(new THREE.TorusGeometry(0.42, 0.016, 12, 48));
  const noseCyanRing = new THREE.Mesh(noseCyanRingGeo, materials.neuralCyanEmissive);
  noseCyanRing.position.z = 1.12;
  frontRotorSpinner.add(noseCyanRing);

  // Polished chrome central drive hub collar
  const rotorHubGeo = trackGeo(new THREE.CylinderGeometry(0.54, 0.58, 0.42, 32));
  rotorHubGeo.rotateX(Math.PI / 2);
  const rotorHub = addCadMesh(frontRotorSpinner, rotorHubGeo, materials.polishedChrome);
  rotorHub.position.z = 0.66;

  // 14 Swept beveled titanium turbine blades (ExtrudeGeometry airfoil)
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(-0.22, -0.018);
  bladeShape.bezierCurveTo(-0.08, 0.052, 0.12, 0.044, 0.24, 0.004);
  bladeShape.bezierCurveTo(0.10, -0.022, -0.08, -0.032, -0.22, -0.018);

  const bladeGeo = trackGeo(
    new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.78,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.01,
      bevelSegments: 2,
      steps: 4,
    })
  );
  // Subtle aerodynamic twist along blade span (z depth before rotation)
  const bPos = bladeGeo.attributes.position;
  for (let i = 0; i < bPos.count; i++) {
    const x = bPos.getX(i);
    const y = bPos.getY(i);
    const z = bPos.getZ(i);
    const spanT = THREE.MathUtils.clamp(z / 0.78, 0, 1);
    const twist = spanT * 0.48;
    const taper = 1 - spanT * 0.22;
    const rx = (x * Math.cos(twist) - y * Math.sin(twist)) * taper;
    const ry = (x * Math.sin(twist) + y * Math.cos(twist)) * taper;
    bPos.setXYZ(i, rx, ry, z);
  }
  bladeGeo.computeVertexNormals();

  for (let i = 0; i < 14; i++) {
    const angle = (i / 14) * Math.PI * 2;
    const bladeHolder = new THREE.Group();
    bladeHolder.position.z = 0.68;
    bladeHolder.rotation.z = angle;

    const blade = addCadMesh(bladeHolder, bladeGeo, materials.brushedTitanium, {
      edgeThreshold: 24,
    });
    blade.rotation.x = -Math.PI / 2;
    blade.rotation.y = 0.56;
    blade.position.y = 0.48;
    frontRotorSpinner.add(bladeHolder);
  }

  // =========================================================================
  // 4. AI NEURAL CORE & CONCENTRIC CONTAINMENT RINGS (Centerpiece Z = 0)
  // =========================================================================
  const neuralCoreGroup = new THREE.Group();
  neuralCoreGroup.name = 'AINeuralCore';
  root.add(neuralCoreGroup);

  // Inner faceted AI processor core + geodesic synaptic cage
  const coreProcessorGroup = new THREE.Group();
  neuralCoreGroup.add(coreProcessorGroup);

  const innerCoreGeo = trackGeo(new THREE.IcosahedronGeometry(0.44, 1));
  const innerCoreMesh = addCadMesh(coreProcessorGroup, innerCoreGeo, materials.darkMachinedAlloy, {
    edgeThreshold: 1,
    includeWireLattice: true,
  });
  innerCoreMesh.castShadow = false;

  const coreGlowSphereGeo = trackGeo(new THREE.OctahedronGeometry(0.32, 2));
  const coreGlowSphere = new THREE.Mesh(coreGlowSphereGeo, materials.neuralCyanEmissive);
  coreProcessorGroup.add(coreGlowSphere);

  // Synaptic glowing nodes around the inner icosahedron vertices
  const nodeGeo = trackGeo(new THREE.SphereGeometry(0.032, 12, 12));
  const icoPos = innerCoreGeo.attributes.position;
  const uniqueVerts: THREE.Vector3[] = [];
  for (let i = 0; i < icoPos.count; i++) {
    const vx = icoPos.getX(i);
    const vy = icoPos.getY(i);
    const vz = icoPos.getZ(i);
    const exists = uniqueVerts.some(
      (v) => Math.abs(v.x - vx) < 0.01 && Math.abs(v.y - vy) < 0.01 && Math.abs(v.z - vz) < 0.01
    );
    if (!exists) {
      uniqueVerts.push(new THREE.Vector3(vx, vy, vz));
    }
  }
  const synapticNodes = new THREE.InstancedMesh(
    nodeGeo,
    materials.neuralCyanEmissive,
    uniqueVerts.length
  );
  uniqueVerts.forEach((v, idx) => {
    dummy.position.copy(v).multiplyScalar(1.06);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    synapticNodes.setMatrixAt(idx, dummy.matrix);
  });
  synapticNodes.instanceMatrix.needsUpdate = true;
  synapticNodes.computeBoundingSphere();
  coreProcessorGroup.add(synapticNodes);

  // Translucent optical containment shell surrounding the neural core
  const glassShellGeo = trackGeo(new THREE.SphereGeometry(0.76, 36, 28));
  const glassShell = new THREE.Mesh(glassShellGeo, materials.neuralGlass);
  glassShell.renderOrder = 4;
  neuralCoreGroup.add(glassShell);

  // Counter-rotating gimbal ring A (Front core ring, explodes slightly +Z)
  const coreRingFrontGroup = new THREE.Group();
  neuralCoreGroup.add(coreRingFrontGroup);
  explodableParts.push({
    group: coreRingFrontGroup,
    basePos: new THREE.Vector3(0, 0, 0),
    explodeOffset: new THREE.Vector3(0, 0, 0.34),
  });

  const coreRingFrontSpinner = new THREE.Group();
  coreRingFrontGroup.add(coreRingFrontSpinner);

  const gimbalRingAGeo = trackGeo(new THREE.TorusGeometry(0.96, 0.068, 18, 64));
  const gimbalRingA = addCadMesh(coreRingFrontSpinner, gimbalRingAGeo, materials.brushedTitanium, {
    includeWireLattice: true,
    edgeThreshold: 24,
  });
  gimbalRingA.position.z = 0.14;

  const cyanConduitAGeo = trackGeo(new THREE.TorusGeometry(0.96, 0.018, 10, 64));
  const cyanConduitA = new THREE.Mesh(cyanConduitAGeo, materials.neuralCyanEmissive);
  cyanConduitA.position.z = 0.21;
  coreRingFrontSpinner.add(cyanConduitA);

  // Copper induction coil segments mounted on gimbal ring A
  const coilArcGeo = trackGeo(new THREE.TorusGeometry(1.1, 0.052, 14, 24, Math.PI * 0.34));
  for (let i = 0; i < 4; i++) {
    const coil = addCadMesh(coreRingFrontSpinner, coilArcGeo, materials.copperCoil, {
      edgeAccent: 'amber',
      edgeThreshold: 26,
    });
    coil.rotation.z = (i * Math.PI) / 2 + 0.25;
    coil.position.z = 0.1;
  }

  // Counter-rotating gimbal ring B (Rear core ring, explodes slightly -Z)
  const coreRingRearGroup = new THREE.Group();
  neuralCoreGroup.add(coreRingRearGroup);
  explodableParts.push({
    group: coreRingRearGroup,
    basePos: new THREE.Vector3(0, 0, 0),
    explodeOffset: new THREE.Vector3(0, 0, -0.34),
  });

  const coreRingRearSpinner = new THREE.Group();
  coreRingRearGroup.add(coreRingRearSpinner);

  const gimbalRingBGeo = trackGeo(new THREE.TorusGeometry(1.18, 0.075, 18, 64));
  const gimbalRingB = addCadMesh(coreRingRearSpinner, gimbalRingBGeo, materials.darkMachinedAlloy, {
    includeWireLattice: true,
    edgeThreshold: 22,
  });
  gimbalRingB.position.z = -0.14;

  const amberCollarBGeo = trackGeo(new THREE.TorusGeometry(1.18, 0.022, 10, 64));
  const amberCollarB = addCadMesh(coreRingRearSpinner, amberCollarBGeo, materials.amberAnodized, {
    edgeAccent: 'amber',
  });
  amberCollarB.position.z = -0.22;

  // Machined sensor bridges around core ring B
  const bridgeGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.28, 0.24));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const bridge = addCadMesh(coreRingRearSpinner, bridgeGeo, materials.brushedTitanium);
    bridge.position.set(Math.cos(a) * 1.18, Math.sin(a) * 1.18, -0.14);
    bridge.rotation.z = a;
  }

  // =========================================================================
  // 5. SECONDARY COUNTER-ROTATING IMPELLED ROTOR (spins -Z, explodes -Z)
  // =========================================================================
  const rearRotorGroup = new THREE.Group();
  rearRotorGroup.name = 'SecondaryRotor';
  root.add(rearRotorGroup);
  explodableParts.push({
    group: rearRotorGroup,
    basePos: new THREE.Vector3(0, 0, 0),
    explodeOffset: new THREE.Vector3(0, 0, -0.82),
  });

  const rearRotorSpinner = new THREE.Group();
  rearRotorGroup.add(rearRotorSpinner);

  const rearShaftGeo = trackGeo(new THREE.CylinderGeometry(0.46, 0.36, 0.72, 32));
  rearShaftGeo.rotateX(Math.PI / 2);
  const rearShaft = addCadMesh(rearRotorSpinner, rearShaftGeo, materials.polishedChrome);
  rearShaft.position.z = -0.68;

  const rearAmberRingGeo = trackGeo(new THREE.TorusGeometry(0.5, 0.032, 14, 48));
  const rearAmberRing = addCadMesh(rearRotorSpinner, rearAmberRingGeo, materials.amberAnodized, {
    edgeAccent: 'amber',
  });
  rearAmberRing.position.z = -0.52;

  // 12 High-pressure counter-pitched impeller blades
  const rearBladeGeo = trackGeo(
    new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.64,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.01,
      bevelSegments: 2,
    })
  );
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const holder = new THREE.Group();
    holder.position.z = -0.66;
    holder.rotation.z = a;

    const blade = addCadMesh(holder, rearBladeGeo, materials.brushedTitanium, {
      edgeThreshold: 24,
    });
    blade.rotation.x = -Math.PI / 2;
    blade.rotation.y = -0.52;
    blade.position.y = 0.42;
    rearRotorSpinner.add(holder);
  }

  // =========================================================================
  // 6. ARTICULATED ROBOTIC ACTUATOR STRUTS (4 radial struts, explode radially!)
  // =========================================================================
  const strutBarGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 1.38, 20));
  strutBarGeo.rotateX(Math.PI / 2);
  const pistonRodGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 2.38, 16));
  pistonRodGeo.rotateX(Math.PI / 2);
  const clevisGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.24, 0.26));
  const servoCollarGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.18, 20));
  servoCollarGeo.rotateX(Math.PI / 2);
  const strutFiberGeo = trackGeo(new THREE.CylinderGeometry(0.016, 0.016, 2.1, 10));
  strutFiberGeo.rotateX(Math.PI / 2);

  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);

    const strutGroup = new THREE.Group();
    strutGroup.name = `RoboticActuatorStrut_${i}`;
    root.add(strutGroup);

    const radialBase = 1.58;
    const basePos = new THREE.Vector3(dx * radialBase, dy * radialBase, -0.15);
    strutGroup.position.copy(basePos);
    strutGroup.rotation.z = angle;

    // Explode radially outward from turbine centerline!
    explodableParts.push({
      group: strutGroup,
      basePos: basePos.clone(),
      explodeOffset: new THREE.Vector3(dx * 0.68, dy * 0.68, -0.15),
    });

    // Outer actuator housing barrel
    const barrel = addCadMesh(strutGroup, strutBarGeo, materials.darkMachinedAlloy, {
      includeWireLattice: true,
    });
    barrel.position.z = -0.35;

    // Polished chrome hydraulic piston rod extending through barrel
    const rod = addCadMesh(strutGroup, pistonRodGeo, materials.polishedChrome);
    rod.position.z = 0.05;

    // Front and rear clevis mounts
    const frontClevis = addCadMesh(strutGroup, clevisGeo, materials.brushedTitanium);
    frontClevis.position.set(-0.04, 0, 1.05);

    const rearClevis = addCadMesh(strutGroup, clevisGeo, materials.brushedTitanium);
    rearClevis.position.set(-0.04, 0, -1.05);

    // Amber anodized servo actuator collar
    const servo = addCadMesh(strutGroup, servoCollarGeo, materials.amberAnodized, {
      edgeAccent: 'amber',
    });
    servo.position.z = 0.34;

    // Glowing cyan neural telemetry conduit running along the actuator
    const fiber = new THREE.Mesh(strutFiberGeo, materials.neuralCyanEmissive);
    fiber.position.set(0.14, 0, 0);
    strutGroup.add(fiber);
  }

  // =========================================================================
  // 7. REAR ACTUATOR HOUSING & VECTORED EXHAUST NOZZLE (explodes -Z)
  // =========================================================================
  const rearExhaustGroup = new THREE.Group();
  rearExhaustGroup.name = 'RearActuatorExhaust';
  root.add(rearExhaustGroup);
  explodableParts.push({
    group: rearExhaustGroup,
    basePos: new THREE.Vector3(0, 0, 0),
    explodeOffset: new THREE.Vector3(0, 0, -1.95),
  });

  // Heavy finned rear turbine casing (LatheGeometry)
  const rearProfile: THREE.Vector2[] = [
    new THREE.Vector2(1.56, -0.78),
    new THREE.Vector2(1.68, -0.82),
    new THREE.Vector2(1.68, -1.04),
    new THREE.Vector2(1.58, -1.08),
    new THREE.Vector2(1.58, -1.24),
    new THREE.Vector2(1.66, -1.28),
    new THREE.Vector2(1.62, -1.52),
    new THREE.Vector2(1.42, -1.84),
    new THREE.Vector2(1.18, -2.02),
    new THREE.Vector2(1.04, -1.96),
    new THREE.Vector2(1.22, -1.62),
    new THREE.Vector2(1.36, -1.16),
    new THREE.Vector2(1.38, -0.78),
    new THREE.Vector2(1.56, -0.78),
  ];
  const rearShellGeo = trackGeo(new THREE.LatheGeometry(rearProfile, 56));
  rearShellGeo.rotateX(Math.PI / 2);
  rearShellGeo.computeVertexNormals();
  addCadMesh(rearExhaustGroup, rearShellGeo, materials.darkMachinedAlloy, {
    includeWireLattice: true,
    edgeThreshold: 20,
  });

  // 12 Overlapping beveled vectored exhaust nozzle petals
  const petalShape = new THREE.Shape();
  petalShape.moveTo(-0.22, 0);
  petalShape.lineTo(0.22, 0);
  petalShape.lineTo(0.15, 0.56);
  petalShape.lineTo(-0.15, 0.56);
  petalShape.closePath();

  const petalGeo = trackGeo(
    new THREE.ExtrudeGeometry(petalShape, {
      depth: 0.045,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.01,
      bevelSegments: 2,
    })
  );
  petalGeo.translate(0, 0, -0.022);

  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const petalPivot = new THREE.Group();
    petalPivot.rotation.z = a;
    petalPivot.position.z = -1.92;

    const petal = addCadMesh(petalPivot, petalGeo, materials.brushedTitanium, {
      edgeThreshold: 22,
    });
    petal.position.y = 1.14;
    petal.rotation.x = -Math.PI * 0.58;
    rearExhaustGroup.add(petalPivot);
  }

  // Warm amber thermal afterburner ring inside exhaust throat
  const thermalRingGeo = trackGeo(new THREE.TorusGeometry(0.96, 0.036, 14, 56));
  const thermalRing = new THREE.Mesh(thermalRingGeo, materials.thermalAmberEmissive);
  thermalRing.position.z = -1.94;
  rearExhaustGroup.add(thermalRing);

  // Rear center exhaust tailcone
  const tailConeGeo = trackGeo(new THREE.ConeGeometry(0.42, 1.05, 32));
  tailConeGeo.rotateX(-Math.PI / 2);
  const tailCone = addCadMesh(rearExhaustGroup, tailConeGeo, materials.carbonComposite, {
    edgeThreshold: 24,
  });
  tailCone.position.z = -1.58;

  // Instanced rear flange bolts (24 bolts)
  const rearBolts = new THREE.InstancedMesh(boltGeo, materials.amberAnodized, 24);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * 1.56, Math.sin(a) * 1.56, -0.82);
    dummy.rotation.set(0, 0, a);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    rearBolts.setMatrixAt(i, dummy.matrix);
  }
  rearBolts.instanceMatrix.needsUpdate = true;
  rearBolts.computeBoundingSphere();
  rearExhaustGroup.add(rearBolts);

  // =========================================================================
  // 8. 3D CALLOUT ANCHORS (Attached directly to their exploding sub-assemblies)
  // =========================================================================
  const topologyAnchor = new THREE.Object3D();
  topologyAnchor.position.set(0.92, 1.52, 1.32);
  frontCasingGroup.add(topologyAnchor);

  const thermalAnchor = new THREE.Object3D();
  thermalAnchor.position.set(-0.35, 1.24, 0.08);
  neuralCoreGroup.add(thermalAnchor);

  const stressAnchor = new THREE.Object3D();
  stressAnchor.position.set(1.28, -0.92, -1.42);
  rearExhaustGroup.add(stressAnchor);

  // =========================================================================
  // PER-FRAME UPDATE (Zero GC allocations)
  // =========================================================================
  let lastEdgesVisible = false;
  let lastWireVisible = false;

  const update = (
    elapsed: number,
    delta: number,
    explodeProgress: number,
    wireframeProgress: number
  ) => {
    // 1. Continuous smooth counter-rotation of turbine rotors & neural core
    const speedFactor = THREE.MathUtils.lerp(1.0, 0.65, explodeProgress);
    frontRotorSpinner.rotation.z += delta * 1.35 * speedFactor;
    rearRotorSpinner.rotation.z -= delta * 1.75 * speedFactor;

    coreRingFrontSpinner.rotation.z += delta * 0.42;
    coreRingRearSpinner.rotation.z -= delta * 0.34;
    coreProcessorGroup.rotation.y += delta * 0.55;
    coreProcessorGroup.rotation.x = Math.sin(elapsed * 0.65) * 0.25;

    // Gentle core heartbeat pulse
    const corePulse = 1 + Math.sin(elapsed * 2.4) * 0.045;
    coreGlowSphere.scale.setScalar(corePulse);

    // 2. Subtle suspended hover float on entire assembly
    root.position.y = Math.sin(elapsed * 1.1) * 0.06;

    // 3. Explode View axial & radial separation
    for (let i = 0; i < explodableParts.length; i++) {
      const p = explodableParts[i];
      p.group.position.set(
        p.basePos.x + p.explodeOffset.x * explodeProgress,
        p.basePos.y + p.explodeOffset.y * explodeProgress,
        p.basePos.z + p.explodeOffset.z * explodeProgress
      );
    }

    // 4. Toggle blueprint edge & wireframe lattice visibility cleanly
    const showEdges = wireframeProgress > 0.03;
    if (showEdges !== lastEdgesVisible) {
      lastEdgesVisible = showEdges;
      for (let i = 0; i < edgeOverlays.length; i++) {
        edgeOverlays[i].visible = showEdges;
      }
    }

    const showWire = wireframeProgress > 0.1;
    if (showWire !== lastWireVisible) {
      lastWireVisible = showWire;
      for (let i = 0; i < wireOverlays.length; i++) {
        wireOverlays[i].visible = showWire;
      }
    }
  };

  const dispose = () => {
    for (let i = 0; i < geometriesToDispose.length; i++) {
      geometriesToDispose[i].dispose();
    }
  };

  return {
    root,
    anchors: {
      topology: topologyAnchor,
      thermal: thermalAnchor,
      stress: stressAnchor,
    },
    update,
    dispose,
  };
}
