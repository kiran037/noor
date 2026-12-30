import * as THREE from 'three';
import { createSeededRandom } from '../utils/performance.js';
import { createBokehTexture } from '../utils/textures.js';

/**
 * Living atmospheric particle system:
 * 1. Real curved 3D drifting flower petals (InstancedMesh)
 * 2. Sunlit golden dust motes
 * 3. Warm pulsing fireflies (awaken as sunset turns into dusk)
 * 4. Interactive golden sparkle burst pool for Memory Flowers
 */

function createPetalGeometry() {
  const geo = new THREE.PlaneGeometry(0.11, 0.15, 2, 3);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const v = Math.max(0, Math.min(1, (y + 0.075) / 0.15));
    const widthScale = Math.sin(Math.pow(v, 0.7) * Math.PI * 0.94);
    pos.setX(i, x * (0.3 + widthScale * 0.8));
    pos.setZ(i, (x * x * -4.2) + Math.sin(v * Math.PI) * 0.025);
  }
  geo.computeVertexNormals();
  return geo;
}

export function createParticleSystem(quality, glowTexture) {
  const group = new THREE.Group();
  group.name = 'particleSystem';
  const rand = createSeededRandom(5512);
  const bokehTex = createBokehTexture(128);

  // 1. Drifting 3D Petals
  const petalCount = quality.petalCount;
  const petalGeo = createPetalGeometry();
  const petalMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.65,
    metalness: 0.0,
    side: THREE.DoubleSide,
    emissive: new THREE.Color('#ffdfb8'),
    emissiveIntensity: 0.16,
  });
  const petalInst = new THREE.InstancedMesh(petalGeo, petalMat, petalCount);
  petalInst.frustumCulled = false;

  const petalPalette = ['#fac9d8', '#fff6f6', '#f2a4be', '#fde4eb', '#ddd0f2'];
  const petalData = [];
  const pCol = new THREE.Color();
  for (let i = 0; i < petalCount; i++) {
    petalData.push({
      x: (rand() - 0.5) * 34,
      y: 0.6 + rand() * 14,
      z: 34 - rand() * 84,
      vx: 0.18 + rand() * 0.25,
      vy: -(0.18 + rand() * 0.24),
      vz: (rand() - 0.5) * 0.16,
      rx: rand() * Math.PI * 2,
      ry: rand() * Math.PI * 2,
      rz: rand() * Math.PI * 2,
      srx: (rand() - 0.5) * 1.6,
      sry: (rand() - 0.5) * 1.4,
      srz: (rand() - 0.5) * 1.5,
      phase: rand() * Math.PI * 2,
      scale: 0.65 + rand() * 0.78,
    });
    pCol.set(petalPalette[Math.floor(rand() * petalPalette.length)]);
    petalInst.setColorAt(i, pCol);
  }
  if (petalInst.instanceColor) petalInst.instanceColor.needsUpdate = true;
  group.add(petalInst);

  // 2. Sunlit Golden Dust Motes
  const dustCount = quality.dustCount;
  const dustPositions = new Float32Array(dustCount * 3);
  const dustSeeds = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPositions[i * 3] = (rand() - 0.5) * 44;
    dustPositions[i * 3 + 1] = 0.5 + rand() * 12;
    dustPositions[i * 3 + 2] = 36 - rand() * 90;
    dustSeeds[i * 3] = rand() * Math.PI * 2;
    dustSeeds[i * 3 + 1] = 0.35 + rand() * 0.75;
    dustSeeds[i * 3 + 2] = rand() * 0.5;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  const dustMat = new THREE.PointsMaterial({
    map: bokehTex,
    color: '#ffe9c6',
    size: 0.22,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.frustumCulled = false;
  group.add(dustPoints);

  // 3. Warm Pulsing Fireflies (brighter toward dusk / memory clearing / bench)
  const ffCount = quality.fireflyCount;
  const ffPositions = new Float32Array(ffCount * 3);
  const ffBases = new Float32Array(ffCount * 3);
  const ffPhases = new Float32Array(ffCount);
  for (let i = 0; i < ffCount; i++) {
    const bx = (rand() - 0.5) * 38;
    const by = 0.7 + rand() * 5.5;
    const bz = 26 - rand() * 78;
    ffBases[i * 3] = bx;
    ffBases[i * 3 + 1] = by;
    ffBases[i * 3 + 2] = bz;
    ffPositions[i * 3] = bx;
    ffPositions[i * 3 + 1] = by;
    ffPositions[i * 3 + 2] = bz;
    ffPhases[i] = rand() * Math.PI * 2;
  }
  const ffGeo = new THREE.BufferGeometry();
  ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPositions, 3));
  const ffMat = new THREE.PointsMaterial({
    map: glowTexture,
    color: '#ffdf8c',
    size: 0.42,
    transparent: true,
    opacity: 0.25,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const fireflies = new THREE.Points(ffGeo, ffMat);
  fireflies.frustumCulled = false;
  group.add(fireflies);

  // 4. Burst Pool for Interactive Memory Flower Clicks
  const burstMax = 140;
  const burstPos = new Float32Array(burstMax * 3);
  const burstVel = [];
  const burstLife = new Float32Array(burstMax);
  for (let i = 0; i < burstMax; i++) {
    burstPos[i * 3 + 1] = -999;
    burstVel.push(new THREE.Vector3());
    burstLife[i] = 0;
  }
  const burstGeo = new THREE.BufferGeometry();
  burstGeo.setAttribute('position', new THREE.BufferAttribute(burstPos, 3));
  const burstMat = new THREE.PointsMaterial({
    map: glowTexture,
    color: '#ffebc2',
    size: 0.36,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const burstPoints = new THREE.Points(burstGeo, burstMat);
  burstPoints.frustumCulled = false;
  group.add(burstPoints);

  let burstCursor = 0;
  const dummy = new THREE.Object3D();

  function triggerBurst(worldPos, count = 28) {
    for (let i = 0; i < count; i++) {
      const idx = (burstCursor + i) % burstMax;
      burstPos[idx * 3] = worldPos.x + (Math.random() - 0.5) * 0.25;
      burstPos[idx * 3 + 1] = worldPos.y + 0.1 + (Math.random() - 0.5) * 0.15;
      burstPos[idx * 3 + 2] = worldPos.z + (Math.random() - 0.5) * 0.25;

      const angle = Math.random() * Math.PI * 2;
      const spd = 0.6 + Math.random() * 1.9;
      burstVel[idx].set(
        Math.cos(angle) * spd,
        1.1 + Math.random() * 2.2,
        Math.sin(angle) * spd
      );
      burstLife[idx] = 1.0 + Math.random() * 0.6;
    }
    burstCursor = (burstCursor + count) % burstMax;
    burstGeo.attributes.position.needsUpdate = true;
  }

  function update(elapsed, dt, fireflyVisibility = 0.4, cursorWorld = null) {
    // Update drifting 3D petals
    for (let i = 0; i < petalCount; i++) {
      const p = petalData[i];
      p.x += (p.vx + Math.sin(elapsed * 0.5 + p.phase) * 0.28) * dt;
      p.y += p.vy * dt;
      p.z += (p.vz + Math.cos(elapsed * 0.42 + p.phase) * 0.2) * dt;
      p.rx += p.srx * dt;
      p.ry += p.sry * dt;
      p.rz += p.srz * dt;

      // Subtle upward flutter swirl when cursor passes near
      if (cursorWorld && cursorWorld.x < 500) {
        const dx = p.x - cursorWorld.x;
        const dz = p.z - cursorWorld.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < 10.0) {
          const boost = (1.0 - dSq / 10.0) * dt;
          p.y += boost * 2.2;
          p.x += (dx * 0.4) * boost;
          p.z += (dz * 0.4) * boost;
        }
      }

      if (p.y < -0.5) {
        p.y = 11 + (i % 5) * 0.8;
      }
      if (p.x > 18) p.x = -18;
      if (p.x < -18) p.x = 18;

      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.rx, p.ry, p.rz);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      petalInst.setMatrixAt(i, dummy.matrix);
    }
    petalInst.instanceMatrix.needsUpdate = true;

    // Gentle upward float for golden dust motes
    const dAttr = dustGeo.attributes.position;
    for (let i = 0; i < dustCount; i++) {
      let y = dAttr.getY(i) + dustSeeds[i * 3 + 1] * 0.14 * dt;
      if (y > 12.5) y = 0.6;
      const x = dAttr.getX(i) + Math.sin(elapsed * 0.3 + dustSeeds[i * 3]) * 0.002;
      dAttr.setXY(i, x, y);
    }
    dAttr.needsUpdate = true;

    // Organic wandering fireflies
    const fAttr = ffGeo.attributes.position;
    for (let i = 0; i < ffCount; i++) {
      const ph = ffPhases[i];
      const bx = ffBases[i * 3];
      const by = ffBases[i * 3 + 1];
      const bz = ffBases[i * 3 + 2];
      fAttr.setXYZ(
        i,
        bx + Math.sin(elapsed * 0.55 + ph) * 1.15,
        by + Math.sin(elapsed * 0.82 + ph * 1.4) * 0.55,
        bz + Math.cos(elapsed * 0.48 + ph * 0.9) * 1.05
      );
    }
    fAttr.needsUpdate = true;
    ffMat.opacity =
      fireflyVisibility * (0.72 + Math.sin(elapsed * 2.4) * 0.18);

    // Update sparkle burst pool
    let anyActive = false;
    for (let i = 0; i < burstMax; i++) {
      if (burstLife[i] > 0) {
        anyActive = true;
        burstLife[i] -= dt * 0.85;
        burstVel[i].y -= 1.25 * dt; // soft gentle drift down
        burstVel[i].multiplyScalar(0.985);
        burstPos[i * 3] += burstVel[i].x * dt;
        burstPos[i * 3 + 1] += burstVel[i].y * dt;
        burstPos[i * 3 + 2] += burstVel[i].z * dt;
        if (burstLife[i] <= 0) {
          burstPos[i * 3 + 1] = -999;
        }
      }
    }
    if (anyActive) {
      burstGeo.attributes.position.needsUpdate = true;
    }
  }

  return { group, triggerBurst, update };
}
