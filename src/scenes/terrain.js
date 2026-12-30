import * as THREE from 'three';
import { fbm2D, smoothstep, createSeededRandom } from '../utils/performance.js';
import {
  createStoneTexture,
  createMeadowGroundTexture,
} from '../utils/textures.js';

/**
 * Shared deterministic world geometry, garden zones, pond basin & path math.
 * Every flower, shrub, tree, stone, bridge, lantern, bench & camera waypoint
 * queries getTerrainHeight(x, z) so the whole garden blends organically.
 */

export function getPathX(z) {
  return Math.sin(z * 0.068) * 3.8 + Math.sin(z * 0.025 + 0.9) * 2.2;
}

export function getDistanceToPath(x, z) {
  return Math.abs(x - getPathX(z));
}

/** Reflective Garden Pond nestled gently in the tulip valley left of the path */
export const POND_CENTER = new THREE.Vector2(-8.6, 5.2);
export const POND_RX = 5.6;
export const POND_RZ = 4.2;
export const POND_WATER_Y = 0.05;

export function getPondFactor(x, z) {
  const dx = (x - POND_CENTER.x) / POND_RX;
  const dz = (z - POND_CENTER.y) / POND_RZ;
  // Slightly organic kidney shape
  const wobble = Math.sin(Math.atan2(dz, dx) * 3.0 + 0.8) * 0.12;
  const d = Math.hypot(dx, dz) + wobble;
  return 1.0 - smoothstep(0.68, 1.08, d);
}

export function getTerrainHeight(x, z) {
  const pathDist = getDistanceToPath(x, z);

  // Soft rolling European botanical garden swells
  const macroHills =
    (fbm2D((x + 40) * 0.022, (z + 60) * 0.022, 4) - 0.44) * 6.0;
  const microUndulation =
    (fbm2D((x - 15) * 0.085, (z + 25) * 0.085, 2) - 0.5) * 0.72;

  // Framing hillside bowls so flower drifts climb visually into the horizon
  const lateralRise = Math.pow(Math.max(0, Math.abs(x) - 13) * 0.044, 1.5) * 4.2;
  const horizonRise = smoothstep(-4, -64, z) * 3.2;
  const openingFlatten = 1.0 - smoothstep(14, 34, z) * 0.45;
  const pathBlend = smoothstep(1.3, 5.4, pathDist);

  // Terrace for the quiet cherry-blossom bench
  const benchX = getPathX(-31.5) + 4.4;
  const benchZ = -31.5;
  const benchFlat = smoothstep(2.4, 7.2, Math.hypot(x - benchX, z - benchZ));

  // Terrace for the Memory Clearing
  const memX = getPathX(-17) - 2.6;
  const memZ = -17;
  const memFlat = smoothstep(3.4, 9.0, Math.hypot(x - memX, z - memZ));

  let h = (macroHills * 0.78 + lateralRise) * openingFlatten + horizonRise;
  h += microUndulation * pathBlend;
  h = h * (0.42 + 0.58 * pathBlend);

  const benchTarget = 2.05;
  h = benchTarget + (h - benchTarget) * benchFlat;

  const memTarget = 1.1;
  h = memTarget + (h - memTarget) * (0.35 + 0.65 * memFlat);

  // Carve the serene reflective garden pond smoothly below water level
  const pond = getPondFactor(x, z);
  if (pond > 0.001) {
    const targetBed = POND_WATER_Y - 0.95;
    h = h + (targetBed - h) * Math.pow(pond, 0.75);
  }

  return h;
}

export const BENCH_POS = (() => {
  const z = -31.5;
  const x = getPathX(z) + 4.4;
  const y = getTerrainHeight(x, z);
  return new THREE.Vector3(x, y, z);
})();

export const MEMORY_CLEARING_CENTER = (() => {
  const z = -17.0;
  const x = getPathX(z) - 2.6;
  const y = getTerrainHeight(x, z);
  return new THREE.Vector3(x, y, z);
})();

/**
 * Determine botanical garden zone weights organically (zero rectangular edges!).
 * Returns normalized blend strengths for:
 *   tulips, roses, lavender, cherry, wildflower
 */
export function getGardenZone(x, z) {
  // Smooth organic domain warping so zones flow naturally into each other
  const wx = x + (fbm2D(x * 0.06 + 5, z * 0.06, 2) - 0.5) * 6.5;
  const wz = z + (fbm2D(x * 0.06 - 3, z * 0.06 + 9, 2) - 0.5) * 6.5;

  const tulips = Math.max(
    1.0 - smoothstep(10, 28, Math.abs(wz - 12)) * 0.65,
    smoothstep(-2, -38, wz) * 0.45
  );
  const roses = 1.0 - smoothstep(4, 15, Math.abs(wz - 24));
  const lavender =
    smoothstep(-1, 12, wx) * (1.0 - smoothstep(5, 21, Math.abs(wz + 3)));
  const cherry = 1.0 - smoothstep(8, 22, Math.abs(wz + 22));
  const pondEdge = smoothstep(0.0, 0.35, getPondFactor(x, z) * 0.45);

  return { tulips, roses, lavender, cherry, pondEdge };
}

/**
 * Lush richly-textured meadow terrain with vertex color zones.
 */
export function createTerrainMesh(segments = 140) {
  const width = 175;
  const depth = 190;
  const geometry = new THREE.PlaneGeometry(width, depth, segments, segments);
  geometry.rotateX(-Math.PI / 2);

  const pos = geometry.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  const colSpringGreen = new THREE.Color('#5a8f50');
  const colLushEmerald = new THREE.Color('#447543');
  const colSunlitLime = new THREE.Color('#84b064');
  const colPathCream = new THREE.Color('#ede2d4');
  const colTulipHint = new THREE.Color('#8ca06b');
  const colLavenderSlope = new THREE.Color('#7c8086');
  const colPondBed = new THREE.Color('#56686c');
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i) - 14;
    const y = getTerrainHeight(x, z);
    pos.setZ(i, z);
    pos.setY(i, y);

    const n = fbm2D(x * 0.065, z * 0.065, 3);
    const pathDist = getDistanceToPath(x, z);
    const pathMask = 1.0 - smoothstep(0.75, 2.55, pathDist);
    const hillSun = smoothstep(0.6, 5.4, y);
    const pond = getPondFactor(x, z);
    const zone = getGardenZone(x, z);

    tmp.copy(colLushEmerald).lerp(colSpringGreen, smoothstep(0.22, 0.72, n));
    tmp.lerp(colSunlitLime, hillSun * 0.42 + n * 0.22);
    tmp.lerp(colTulipHint, zone.tulips * 0.14);
    tmp.lerp(colLavenderSlope, zone.lavender * 0.22);
    tmp.lerp(colPathCream, pathMask * 0.85);
    tmp.lerp(colPondBed, smoothstep(0.15, 0.65, pond));

    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();

  const groundTex = createMeadowGroundTexture(512);
  const material = new THREE.MeshStandardMaterial({
    map: groundTex,
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.0,
    side: THREE.FrontSide,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.name = 'meadowTerrain';
  return mesh;
}

/**
 * Shimmering reflective garden pond with custom GLSL sky/sun reflection & ripples.
 */
export function createGardenPond() {
  const group = new THREE.Group();
  group.name = 'gardenPond';

  const waterGeo = new THREE.CircleGeometry(1.0, 48);
  waterGeo.rotateX(-Math.PI / 2);
  waterGeo.scale(POND_RX * 0.96, 1, POND_RZ * 0.96);

  const waterUniforms = {
    uTime: { value: 0 },
    uSkyColor: { value: new THREE.Color('#c8dce8') },
    uSunColor: { value: new THREE.Color('#ffe5b4') },
    uDeepColor: { value: new THREE.Color('#3b6470') },
  };

  const waterMat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: waterUniforms,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSkyColor;
      uniform vec3 uSunColor;
      uniform vec3 uDeepColor;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      void main() {
        vec2 c = (vUv - 0.5) * 2.0;
        float edge = length(c);
        float alpha = smoothstep(1.0, 0.72, edge) * 0.9;

        float rip1 = sin(vWorldPos.x * 3.0 + uTime * 1.15 + sin(vWorldPos.z * 2.0));
        float rip2 = cos(vWorldPos.z * 3.8 - uTime * 0.92 + vWorldPos.x * 1.5);
        float ripple = (rip1 + rip2) * 0.25 + 0.5;

        // Soft dreamy pink-sky & golden shimmer reflection on calm pond surface
        vec3 base = mix(uDeepColor, uSkyColor, 0.52 + ripple * 0.16);
        base = mix(base, vec3(0.96, 0.80, 0.84), 0.22 * (1.0 - edge));
        float shimmer = pow(max(ripple, 0.001), 4.5) * 0.32;
        vec3 col = base + uSunColor * shimmer;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const water = new THREE.Mesh(waterGeo, waterMat);
  water.position.set(POND_CENTER.x, POND_WATER_Y, POND_CENTER.y);
  group.add(water);

  // Cute lily pads + floating pink waterlily/blossom petals on the pond
  const rand = createSeededRandom(3344);
  const padGeo = new THREE.CircleGeometry(0.42, 16, 0.22, Math.PI * 1.82);
  padGeo.rotateX(-Math.PI / 2);
  const padMat = new THREE.MeshStandardMaterial({
    color: '#4f8245',
    roughness: 0.72,
    side: THREE.DoubleSide,
  });
  const blossomGeo = new THREE.DodecahedronGeometry(0.11, 1);
  const blossomMat = new THREE.MeshStandardMaterial({
    color: '#fbc4d6',
    emissive: '#f5a1bd',
    emissiveIntensity: 0.25,
    roughness: 0.48,
  });

  for (let i = 0; i < 16; i++) {
    const a = rand() * Math.PI * 2;
    const r = 0.28 + rand() * 0.52;
    const px = POND_CENTER.x + Math.cos(a) * POND_RX * r;
    const pz = POND_CENTER.y + Math.sin(a) * POND_RZ * r;
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.set(px, POND_WATER_Y + 0.015, pz);
    pad.rotation.y = rand() * Math.PI * 2;
    pad.scale.setScalar(0.65 + rand() * 0.7);
    group.add(pad);

    if (rand() > 0.55) {
      const fl = new THREE.Mesh(blossomGeo, blossomMat);
      fl.position.set(px + (rand() - 0.5) * 0.14, POND_WATER_Y + 0.06, pz + (rand() - 0.5) * 0.14);
      fl.scale.set(1.2, 0.6, 1.2);
      group.add(fl);
    }
  }

  return { group, waterUniforms };
}

/**
 * Light cream European flagstone & cobblestone bordered pathway.
 */
export function createSteppingPath() {
  const group = new THREE.Group();
  group.name = 'steppingPath';
  const rand = createSeededRandom(4409);
  const stoneTex = createStoneTexture(256);

  // Larger irregular cream flagstones forming the center walkway
  const shape = new THREE.Shape();
  const pts = 10;
  for (let i = 0; i < pts; i++) {
    const a = (i / pts) * Math.PI * 2;
    const r = 0.62 + Math.sin(a * 3.0) * 0.07 + Math.cos(a * 2.0) * 0.05;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r * 0.8;
    if (i === 0) shape.moveTo(px, py);
    else shape.lineTo(px, py);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.085,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);

  const mat = new THREE.MeshStandardMaterial({
    map: stoneTex,
    color: new THREE.Color('#f4ebdc'),
    roughness: 0.82,
    metalness: 0.02,
  });

  const stoneCoords = [];
  for (let z = 34; z >= -48; z -= 1.18 + rand() * 0.28) {
    const x = getPathX(z) + (rand() - 0.5) * 0.52;
    stoneCoords.push({
      x,
      z,
      scale: 0.84 + rand() * 0.42,
      rotY: rand() * Math.PI * 2,
    });
  }

  // Side path stones leading to the quiet bench
  const branchStartX = getPathX(-30.5);
  for (let i = 0; i < 4; i++) {
    const t = i / 3.4;
    const bx = branchStartX + t * (BENCH_POS.x - branchStartX - 1.2);
    const bz = -30.5 + t * (BENCH_POS.z - -30.5 + 0.3);
    stoneCoords.push({
      x: bx + (rand() - 0.5) * 0.2,
      z: bz + (rand() - 0.5) * 0.2,
      scale: 0.7 + rand() * 0.25,
      rotY: rand() * Math.PI * 2,
    });
  }

  // Short picturesque path spur toward the wooden bridge & pond
  for (let i = 0; i < 4; i++) {
    const t = i / 3.2;
    const px = THREE.MathUtils.lerp(getPathX(5.2) - 1.1, POND_CENTER.x + POND_RX - 0.5, t);
    stoneCoords.push({
      x: px,
      z: 5.2 + (rand() - 0.5) * 0.25,
      scale: 0.68 + rand() * 0.2,
      rotY: rand() * Math.PI * 2,
    });
  }

  const inst = new THREE.InstancedMesh(geo, mat, stoneCoords.length);
  inst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  stoneCoords.forEach((s, i) => {
    const y = getTerrainHeight(s.x, s.z);
    const hx = getTerrainHeight(s.x + 0.4, s.z) - getTerrainHeight(s.x - 0.4, s.z);
    const hz = getTerrainHeight(s.x, s.z + 0.4) - getTerrainHeight(s.x, s.z - 0.4);
    dummy.position.set(s.x, y + 0.016, s.z);
    dummy.rotation.set(hz * 0.55, s.rotY, -hx * 0.55);
    dummy.scale.set(
      s.scale,
      0.85 + rand() * 0.25,
      s.scale * (0.88 + rand() * 0.24)
    );
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);

    const warmth = 0.94 + rand() * 0.1;
    color.setRGB(warmth, warmth * 0.96, warmth * 0.91);
    inst.setColorAt(i, color);
  });

  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  group.add(inst);

  // Small cobblestone border edging stones lining both sides of the garden walkway
  const cobGeo = new THREE.DodecahedronGeometry(0.18, 1);
  cobGeo.scale(1.15, 0.52, 0.95);
  const cobMat = new THREE.MeshStandardMaterial({
    map: stoneTex,
    color: '#dfd5c5',
    roughness: 0.88,
  });

  const cobCoords = [];
  for (let z = 32; z >= -44; z -= 0.72) {
    [-1, 1].forEach((side) => {
      if (rand() > 0.22) {
        cobCoords.push({
          x: getPathX(z) + side * (1.28 + rand() * 0.18),
          z: z + (rand() - 0.5) * 0.2,
          s: 0.72 + rand() * 0.55,
          ry: rand() * Math.PI * 2,
        });
      }
    });
  }

  const cobInst = new THREE.InstancedMesh(cobGeo, cobMat, cobCoords.length);
  cobInst.receiveShadow = true;
  cobCoords.forEach((c, i) => {
    const y = getTerrainHeight(c.x, c.z);
    dummy.position.set(c.x, y + 0.03, c.z);
    dummy.rotation.set(0, c.ry, 0);
    dummy.scale.setScalar(c.s);
    dummy.updateMatrix();
    cobInst.setMatrixAt(i, dummy.matrix);
  });
  cobInst.instanceMatrix.needsUpdate = true;
  group.add(cobInst);

  return group;
}
