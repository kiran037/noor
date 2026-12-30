import * as THREE from 'three';
import { createButterflyWingTexture } from '../utils/textures.js';
import { createSeededRandom } from '../utils/performance.js';
import { getTerrainHeight } from '../scenes/terrain.js';

/**
 * Animated flapping butterflies fluttering gracefully over the meadow.
 * Includes a gentle hero butterfly that occasionally drifts across the view.
 */

export function createButterflies(count = 14) {
  const group = new THREE.Group();
  group.name = 'butterflies';
  const rand = createSeededRandom(7321);

  const palettes = [
    ['#fff3d8', '#f5b8c7', '#7b5563'], // blush & champagne
    ['#ffe7bf', '#f5ad6f', '#6b4738'], // golden amber
    ['#eee2ff', '#bfa1ea', '#574870'], // dreamy lavender
    ['#fffaf0', '#f7d8b5', '#877263'], // ivory silk
  ];

  const wingGeo = new THREE.PlaneGeometry(0.18, 0.22);
  wingGeo.translate(0.09, 0, 0);

  const wingMaterials = palettes.map(([a, b, c]) => {
    const tex = createButterflyWingTexture(a, b, c);
    return new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      side: THREE.DoubleSide,
      alphaTest: 0.05,
    });
  });

  const bodyGeo = new THREE.CapsuleGeometry(0.012, 0.11, 4, 6);
  bodyGeo.rotateX(Math.PI / 2);
  const bodyMat = new THREE.MeshBasicMaterial({ color: '#4d3a3a' });

  const butterflies = [];

  for (let i = 0; i < count; i++) {
    const bf = new THREE.Group();
    const mat = wingMaterials[i % wingMaterials.length];

    const leftWing = new THREE.Mesh(wingGeo, mat);
    const rightWing = new THREE.Mesh(wingGeo, mat);
    rightWing.scale.x = -1;
    const body = new THREE.Mesh(bodyGeo, bodyMat);

    bf.add(leftWing, rightWing, body);

    const cx = (rand() - 0.5) * 26;
    const cz = 22 - rand() * 64;
    const baseH = 1.1 + rand() * 2.6;
    const scale = i === 0 ? 0.85 : 0.65 + rand() * 0.45;
    bf.scale.setScalar(scale);

    group.add(bf);
    butterflies.push({
      mesh: bf,
      leftWing,
      rightWing,
      cx,
      cz,
      baseH,
      radiusX: 2.2 + rand() * 4.5,
      radiusZ: 2.0 + rand() * 4.2,
      speed: 0.25 + rand() * 0.28,
      flapSpeed: 9 + rand() * 6,
      phase: rand() * Math.PI * 2,
      prevPos: new THREE.Vector3(cx, baseH, cz),
      isHero: i === 0,
    });
  }

  const targetPos = new THREE.Vector3();

  function update(elapsed, cameraPos) {
    for (let i = 0; i < butterflies.length; i++) {
      const b = butterflies[i];
      const t = elapsed * b.speed + b.phase;

      if (b.isHero && cameraPos) {
        // Gentle hero butterfly drifting gracefully off-center (never blocking the center sightline)
        const drift = elapsed * 0.38 + 0.85;
        targetPos.set(
          cameraPos.x + 2.4 + Math.sin(drift) * 3.8,
          cameraPos.y - 0.15 + Math.sin(drift * 2.1) * 0.55,
          cameraPos.z - 6.8 + Math.cos(drift * 0.75) * 2.1
        );
      } else {
        const x = b.cx + Math.sin(t) * b.radiusX + Math.sin(t * 2.1) * 0.6;
        const z = b.cz + Math.cos(t * 0.82) * b.radiusZ;
        const ground = getTerrainHeight(x, z);
        const y = ground + b.baseH + Math.sin(t * 2.7) * 0.45;
        targetPos.set(x, y, z);
      }

      // Face along direction of flight smoothly
      const dx = targetPos.x - b.prevPos.x;
      const dz = targetPos.z - b.prevPos.z;
      if (dx * dx + dz * dz > 0.00001) {
        b.mesh.rotation.y = Math.atan2(dx, dz);
      }
      b.mesh.position.copy(targetPos);
      b.prevPos.copy(targetPos);

      // Variable natural wing flutter with gentle gliding pauses
      const glide = Math.sin(elapsed * 1.2 + b.phase) > 0.72 ? 0.32 : 1.0;
      const flap = Math.sin(elapsed * b.flapSpeed + b.phase) * 0.92 * glide + 0.18;
      b.leftWing.rotation.z = flap;
      b.rightWing.rotation.z = -flap;
      b.mesh.rotation.x = Math.sin(elapsed * 2.1 + b.phase) * 0.08;
    }
  }

  return { group, update };
}
