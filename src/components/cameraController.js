import * as THREE from 'three';
import { getPathX, getTerrainHeight, BENCH_POS, MEMORY_CLEARING_CENTER } from '../scenes/terrain.js';

/**
 * Keyframed cinematic camera controller.
 * Uses exact chapter-aligned progress keys [0..1] interpolated with smooth
 * Catmull-Rom splines so every act frames its hero subject with precision:
 *   0.00  -> Dawn opening arch vista
 *   0.18  -> Living flower meadow (low sweeping path view)
 *   0.43  -> Sunrise Revelation & crisp floating 8-photo Polaroid arc
 *   0.63  -> Memory Garden Clearing (facing the 5 glowing blossoms directly)
 *   0.775 -> Quiet Bench (cedar bench & cherry tree framed left, letter right)
 *   0.96  -> Panoramic Golden Hour Finale pullback
 */

export function createCameraController(camera, isMobile = false) {
  const pathZ = (z) => getPathX(z);
  const gY = (x, z) => getTerrainHeight(x, z);

  const keyframes = [
    {
      t: 0.0,
      pos: new THREE.Vector3(pathZ(36) - 0.8, gY(pathZ(36), 36) + (isMobile ? 4.0 : 3.4), 35.5),
      look: new THREE.Vector3(pathZ(18), gY(pathZ(18), 18) + 2.1, 16),
    },
    {
      t: 0.19,
      // Elevated sweeping shot showcasing full scale of the pink tulip paradise, pond, bridge & sakura alley
      pos: new THREE.Vector3(pathZ(13.8) + 0.6, gY(pathZ(13.8), 13.8) + 2.75, 14.5),
      look: new THREE.Vector3(-1.4, gY(0, 2) + 1.15, 0.0),
    },
    {
      t: 0.25,
      // Clean unobstructed close-up showcasing velvety cupped pink tulips without lens clipping
      pos: new THREE.Vector3(pathZ(9.2) + 1.5, gY(pathZ(9.2) + 1.5, 9.2) + 1.42, 9.6),
      look: new THREE.Vector3(pathZ(4.5) + 1.85, gY(pathZ(4.5) + 1.85, 4.5) + 0.88, 4.2),
    },
    {
      t: 0.43,
      pos: new THREE.Vector3(0.0, gY(0, 2) + (isMobile ? 6.6 : 6.0), isMobile ? 7.8 : 5.2),
      look: new THREE.Vector3(0.0, 7.6, -23),
    },
    {
      t: 0.63,
      pos: new THREE.Vector3(
        MEMORY_CLEARING_CENTER.x + 0.6,
        MEMORY_CLEARING_CENTER.y + 2.45,
        MEMORY_CLEARING_CENTER.z + (isMobile ? 7.8 : 6.4)
      ),
      look: new THREE.Vector3(
        MEMORY_CLEARING_CENTER.x,
        MEMORY_CLEARING_CENTER.y + 1.05,
        MEMORY_CLEARING_CENTER.z - 2.4
      ),
    },
    {
      t: 0.775,
      // Bench positioned comfortably on the LEFT third so the handwritten letter sits clean on the RIGHT
      pos: new THREE.Vector3(
        BENCH_POS.x - (isMobile ? 1.8 : 2.2),
        BENCH_POS.y + (isMobile ? 2.4 : 2.0),
        BENCH_POS.z + (isMobile ? 7.8 : 6.8)
      ),
      look: new THREE.Vector3(
        BENCH_POS.x + (isMobile ? 0.0 : 2.2),
        BENCH_POS.y + 1.25,
        BENCH_POS.z - 0.5
      ),
    },
    {
      t: 0.96,
      pos: new THREE.Vector3(0.0, gY(0, 14) + (isMobile ? 10.6 : 9.4), isMobile ? 18.5 : 15.8),
      look: new THREE.Vector3(0.0, 6.6, -25),
    },
    {
      t: 1.0,
      pos: new THREE.Vector3(0.0, gY(0, 15) + (isMobile ? 10.8 : 9.6), isMobile ? 19.2 : 16.5),
      look: new THREE.Vector3(0.0, 6.7, -25),
    },
  ];

  const desiredPos = new THREE.Vector3();
  const desiredLook = new THREE.Vector3();
  const currentPos = keyframes[0].pos.clone();
  const currentLook = keyframes[0].look.clone();
  const smoothedPointer = new THREE.Vector2(0, 0);

  camera.position.copy(currentPos);
  camera.lookAt(currentLook);

  // Smooth Catmull-Rom interpolation across arbitrary keyed `t` values
  function sampleKeyed(t, prop, out) {
    const n = keyframes.length;
    if (t <= keyframes[0].t) return out.copy(keyframes[0][prop]);
    if (t >= keyframes[n - 1].t) return out.copy(keyframes[n - 1][prop]);

    let i = 0;
    while (i < n - 2 && t > keyframes[i + 1].t) i++;

    const k0 = keyframes[Math.max(0, i - 1)];
    const k1 = keyframes[i];
    const k2 = keyframes[i + 1];
    const k3 = keyframes[Math.min(n - 1, i + 2)];

    const u = (t - k1.t) / Math.max(0.0001, k2.t - k1.t);
    const u2 = u * u;
    const u3 = u2 * u;

    const p0 = k0[prop], p1 = k1[prop], p2 = k2[prop], p3 = k3[prop];
    out.set(
      0.5 * ((2 * p1.x) + (-p0.x + p2.x) * u + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * u2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * u3),
      0.5 * ((2 * p1.y) + (-p0.y + p2.y) * u + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * u2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * u3),
      0.5 * ((2 * p1.z) + (-p0.z + p2.z) * u + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * u2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * u3)
    );
    return out;
  }

  function update(elapsed, dt, scrollProgress, pointerNDC, openingDrift = 0, reducedMotion = false) {
    const t = Math.max(0, Math.min(1, scrollProgress));
    sampleKeyed(t, 'pos', desiredPos);
    sampleKeyed(t, 'look', desiredLook);

    if (openingDrift > 0) {
      desiredPos.z -= openingDrift * 3.8;
      desiredPos.y -= openingDrift * 0.4;
    }

    smoothedPointer.x += (pointerNDC.x - smoothedPointer.x) * Math.min(1, dt * 3.2);
    smoothedPointer.y += (pointerNDC.y - smoothedPointer.y) * Math.min(1, dt * 3.2);

    const parallaxAmp = reducedMotion ? 0.1 : isMobile ? 0.32 : 0.65;
    desiredPos.x += smoothedPointer.x * parallaxAmp;
    desiredPos.y += smoothedPointer.y * parallaxAmp * 0.45;

    if (!reducedMotion) {
      desiredPos.x += Math.sin(elapsed * 0.28) * 0.14;
      desiredPos.y += Math.sin(elapsed * 0.41 + 1.2) * 0.09;
    }

    const damping = Math.min(1, dt * (reducedMotion ? 8.0 : 4.2));
    currentPos.lerp(desiredPos, damping);
    currentLook.lerp(desiredLook, damping);

    camera.position.copy(currentPos);
    camera.lookAt(currentLook);
  }

  return { update };
}
