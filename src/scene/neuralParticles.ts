import * as THREE from 'three';

export interface NeuralParticleSystem {
  group: THREE.Group;
  update: (elapsed: number, delta: number, explodeProgress: number, wireframeProgress: number) => void;
  dispose: () => void;
}

interface StreamCurveData {
  curve: THREE.CatmullRomCurve3;
  baseRadiusScale: number;
  line: THREE.Line;
}

const _samplePt = new THREE.Vector3();

/**
 * Generates glowing cyan AI neural particle streams and subtle energy filaments
 * weaving continuously through the mechanical actuator joints and around the core.
 */
export function createNeuralParticles(glowTexture: THREE.Texture): NeuralParticleSystem {
  const group = new THREE.Group();
  group.name = 'NeuralParticleStreams';

  const streamCount = 8;
  const particlesPerStream = 54;
  const totalParticles = streamCount * particlesPerStream;

  const streams: StreamCurveData[] = [];
  const geometriesToDispose: THREE.BufferGeometry[] = [];
  const materialsToDispose: THREE.Material[] = [];

  const filamentMaterial = new THREE.LineBasicMaterial({
    color: new THREE.Color('#38bdf8'),
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  materialsToDispose.push(filamentMaterial);

  // Build 8 sculpted 3D pathways threading from intake -> actuator joints -> neural core -> exhaust
  for (let s = 0; s < streamCount; s++) {
    const baseAngle = (s / streamCount) * Math.PI * 2;
    const isJointStream = s % 2 === 0;
    const pts: THREE.Vector3[] = [];
    const controlSteps = 14;

    for (let k = 0; k <= controlSteps; k++) {
      const u = k / controlSteps; // 0 (front intake) -> 1 (rear exhaust)
      const z = THREE.MathUtils.lerp(2.15, -2.35, u);

      // Pinch smoothly into the neural core around u = 0.5, flare around actuator joints
      const corePinch = Math.exp(-Math.pow((u - 0.5) * 4.4, 2));
      const baseR = isJointStream
        ? THREE.MathUtils.lerp(1.48, 0.72, corePinch) + Math.sin(u * Math.PI * 2) * 0.16
        : THREE.MathUtils.lerp(1.16, 0.56, corePinch) + Math.cos(u * Math.PI * 3) * 0.12;

      const swirl = baseAngle + u * Math.PI * (isJointStream ? 1.35 : -1.85);
      pts.push(new THREE.Vector3(Math.cos(swirl) * baseR, Math.sin(swirl) * baseR, z));
    }

    const curve = new THREE.CatmullRomCurve3(pts);
    const lineGeo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(72));
    geometriesToDispose.push(lineGeo);
    const line = new THREE.Line(lineGeo, filamentMaterial);
    group.add(line);

    streams.push({
      curve,
      baseRadiusScale: isJointStream ? 1.0 : 0.85,
      line,
    });
  }

  // Particle buffers
  const positions = new Float32Array(totalParticles * 3);
  const colors = new Float32Array(totalParticles * 3);
  const particleProgress = new Float32Array(totalParticles);
  const particleSpeed = new Float32Array(totalParticles);
  const particleStreamIdx = new Uint8Array(totalParticles);
  const particleJitter = new Float32Array(totalParticles * 2);

  const colorCyan = new THREE.Color('#38bdf8');
  const colorIce = new THREE.Color('#bae6fd');
  const colorAmber = new THREE.Color('#f59e0b');
  const tmpColor = new THREE.Color();

  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < totalParticles; i++) {
    const sIdx = i % streamCount;
    particleStreamIdx[i] = sIdx;
    particleProgress[i] = rand();
    particleSpeed[i] = 0.14 + rand() * 0.16;
    particleJitter[i * 2] = (rand() - 0.5) * 0.14;
    particleJitter[i * 2 + 1] = (rand() - 0.5) * 0.14;

    const r = rand();
    if (r < 0.7) {
      tmpColor.copy(colorCyan);
    } else if (r < 0.92) {
      tmpColor.copy(colorIce);
    } else {
      tmpColor.copy(colorAmber);
    }
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  const particleGeo = new THREE.BufferGeometry();
  particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  particleGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometriesToDispose.push(particleGeo);

  const particleMat = new THREE.PointsMaterial({
    size: 0.16,
    map: glowTexture,
    vertexColors: true,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  materialsToDispose.push(particleMat);

  const points = new THREE.Points(particleGeo, particleMat);
  points.frustumCulled = false;
  group.add(points);

  const update = (
    elapsed: number,
    delta: number,
    explodeProgress: number,
    wireframeProgress: number
  ) => {
    const posAttr = particleGeo.attributes.position as THREE.BufferAttribute;
    const zStretch = 1 + explodeProgress * 0.72;
    const rStretch = 1 + explodeProgress * 0.22;

    // Stretch filament lines gracefully to match the exploded turbine length
    for (let s = 0; s < streams.length; s++) {
      streams[s].line.scale.set(rStretch, rStretch, zStretch);
    }

    filamentMaterial.opacity =
      THREE.MathUtils.lerp(0.18, 0.42, Math.max(explodeProgress * 0.7, wireframeProgress)) +
      Math.sin(elapsed * 2.2) * 0.03;

    particleMat.size = THREE.MathUtils.lerp(0.16, 0.2, explodeProgress);

    for (let i = 0; i < totalParticles; i++) {
      let u = particleProgress[i] + delta * particleSpeed[i];
      if (u > 1) u -= 1;
      particleProgress[i] = u;

      const stream = streams[particleStreamIdx[i]];
      stream.curve.getPointAt(u, _samplePt);

      const jx = particleJitter[i * 2];
      const jy = particleJitter[i * 2 + 1];
      const wave = Math.sin(elapsed * 2.6 + i * 0.7) * 0.035;

      posAttr.setXYZ(
        i,
        (_samplePt.x + jx + wave) * rStretch,
        (_samplePt.y + jy - wave) * rStretch,
        _samplePt.z * zStretch
      );
    }

    posAttr.needsUpdate = true;
  };

  const dispose = () => {
    for (let i = 0; i < geometriesToDispose.length; i++) {
      geometriesToDispose[i].dispose();
    }
    for (let i = 0; i < materialsToDispose.length; i++) {
      materialsToDispose[i].dispose();
    }
  };

  return { group, update, dispose };
}
