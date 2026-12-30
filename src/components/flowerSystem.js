import * as THREE from 'three';
import {
  fbm2D,
  createSeededRandom,
} from '../utils/performance.js';
import {
  getTerrainHeight,
  getDistanceToPath,
  getPondFactor,
  getGardenZone,
  MEMORY_CLEARING_CENTER,
  BENCH_POS,
} from '../scenes/terrain.js';

/**
 * Merges sub-geometries while tagging:
 *   aPart = 0 -> stem / foliage (uses aBaseColor)
 *   aPart = 1 -> petals (tinted by instanceColor + velvety base-to-rim gradient)
 *   aPart = 2 -> center / stamen (uses aBaseColor)
 *   aSway = 0..1 height factor for wind & cursor bending
 *   aPetalV = 0..1 local petal gradient (dark velvety base -> luminous pearly rim)
 */
function mergeTaggedGeometries(items) {
  let totalVerts = 0;
  let totalIndices = 0;
  const prepared = items.map(
    ({ geo, part, stemColor, centerColor, maxH = 0.7 }) => {
      const g = geo.clone();
      if (!g.attributes.normal) g.computeVertexNormals();
      const count = g.attributes.position.count;
      const idx = g.index ? g.index.array : null;
      const existingPV = g.attributes.aPetalV || null;
      totalVerts += count;
      totalIndices += idx ? idx.length : count;
      return { g, count, idx, part, stemColor, centerColor, maxH, existingPV };
    }
  );

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const partAttr = new Float32Array(totalVerts);
  const swayAttr = new Float32Array(totalVerts);
  const petalVAttr = new Float32Array(totalVerts);
  const baseColors = new Float32Array(totalVerts * 3);
  const indices = new Uint32Array(totalIndices);

  let vOffset = 0;
  let iOffset = 0;

  for (const item of prepared) {
    const p = item.g.attributes.position;
    const n = item.g.attributes.normal;
    for (let i = 0; i < item.count; i++) {
      const vx = p.getX(i);
      const vy = p.getY(i);
      const vz = p.getZ(i);
      positions[(vOffset + i) * 3] = vx;
      positions[(vOffset + i) * 3 + 1] = vy;
      positions[(vOffset + i) * 3 + 2] = vz;
      normals[(vOffset + i) * 3] = n.getX(i);
      normals[(vOffset + i) * 3 + 1] = n.getY(i);
      normals[(vOffset + i) * 3 + 2] = n.getZ(i);
      partAttr[vOffset + i] = item.part;
      swayAttr[vOffset + i] = Math.max(0, Math.min(1, vy / item.maxH));
      petalVAttr[vOffset + i] = item.existingPV
        ? item.existingPV.getX(i)
        : Math.max(0, Math.min(1, vy / item.maxH));

      const col =
        item.part === 0
          ? item.stemColor
          : item.part === 2
          ? item.centerColor
          : { r: 1, g: 1, b: 1 };
      baseColors[(vOffset + i) * 3] = col.r;
      baseColors[(vOffset + i) * 3 + 1] = col.g;
      baseColors[(vOffset + i) * 3 + 2] = col.b;
    }

    if (item.idx) {
      for (let i = 0; i < item.idx.length; i++) {
        indices[iOffset + i] = item.idx[i] + vOffset;
      }
      iOffset += item.idx.length;
    } else {
      for (let i = 0; i < item.count; i++) {
        indices[iOffset + i] = vOffset + i;
      }
      iOffset += item.count;
    }
    vOffset += item.count;
    item.g.dispose();
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  out.setAttribute('aPart', new THREE.BufferAttribute(partAttr, 1));
  out.setAttribute('aSway', new THREE.BufferAttribute(swayAttr, 1));
  out.setAttribute('aPetalV', new THREE.BufferAttribute(petalVAttr, 1));
  out.setAttribute('aBaseColor', new THREE.BufferAttribute(baseColors, 3));
  out.setIndex(new THREE.BufferAttribute(indices, 1));
  return out;
}

/** Smooth high-craft cupped botanical petal with velvety base-to-tip UV tag */
function createCuppedPetalGeometry(
  width = 0.14,
  length = 0.24,
  cup = 0.058,
  arch = 0.05,
  tipRound = 0.9,
  segsX = 6,
  segsY = 8
) {
  const geo = new THREE.PlaneGeometry(width, length, segsX, segsY);
  geo.translate(0, length * 0.5, 0);
  const pos = geo.attributes.position;
  const pv = new Float32Array(pos.count);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const v = Math.max(0, Math.min(1, y / length));
    const u = Math.max(-1, Math.min(1, x / (width * 0.5)));
    pv[i] = v;

    // Silky teardrop width curve tapering gently to stem base and rounding beautifully at rim
    const widthScale = Math.sin(Math.pow(v, 0.68) * Math.PI * tipRound);
    const nx = x * (0.24 + widthScale * 0.9);
    // Deep spoon curvature across width + soft natural lip arch
    const nz =
      (1.0 - u * u) * -cup * Math.sin(Math.pow(v, 0.9) * Math.PI) +
      Math.pow(v, 2.0) * arch;
    pos.setX(i, nx);
    pos.setZ(i, nz);
  }
  geo.setAttribute('aPetalV', new THREE.BufferAttribute(pv, 1));
  geo.computeVertexNormals();
  return geo;
}

/** Long broad arching lance leaf (signature tulip & lily foliage) */
function createBroadLeafGeometry(width = 0.14, length = 0.55, bend = 0.17) {
  const geo = new THREE.PlaneGeometry(width, length, 3, 6);
  geo.translate(0, length * 0.5, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const v = Math.max(0, Math.min(1, y / length));
    const taper = Math.sin(Math.pow(v, 0.65) * Math.PI * 0.96);
    pos.setX(i, x * (0.34 + taper * 0.74));
    const fold = Math.abs(x / (width * 0.5)) * 0.024;
    pos.setZ(i, Math.pow(v, 1.55) * bend + fold);
  }
  geo.computeVertexNormals();
  return geo;
}

function createStemParts(
  height = 0.58,
  curveX = 0.028,
  leafScale = 1.0,
  stemColor
) {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(curveX * 0.45, height * 0.45, curveX * 0.22),
    new THREE.Vector3(curveX, height, 0),
  ]);
  const stem = new THREE.TubeGeometry(curve, 7, 0.015, 5, false);
  const parts = [{ geo: stem, part: 0, stemColor, maxH: height }];

  const l1 = createBroadLeafGeometry(0.1 * leafScale, 0.31 * leafScale, 0.11);
  l1.rotateX(0.75);
  l1.rotateY(0.5);
  l1.translate(curveX * 0.28, height * 0.24, 0.01);
  parts.push({ geo: l1, part: 0, stemColor, maxH: height });

  const l2 = createBroadLeafGeometry(0.09 * leafScale, 0.27 * leafScale, 0.1);
  l2.rotateX(0.84);
  l2.rotateY(3.65);
  l2.translate(curveX * 0.45, height * 0.4, -0.01);
  parts.push({ geo: l2, part: 0, stemColor, maxH: height });

  return { parts, top: new THREE.Vector3(curveX, height, 0) };
}

/**
 * 1. HERO DUTCH PINK TULIP — velvety, smooth 6-petal chalice silhouette
 * Zero clipping, refined proportions, graceful rounded rims & broad arching leaves.
 */
function buildHeroTulipGeometry() {
  const stemColor = new THREE.Color('#4a834e');
  const centerColor = new THREE.Color('#f7dca0');
  const height = 0.72;
  const curveX = 0.024;

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(curveX * 0.4, height * 0.48, 0.01),
    new THREE.Vector3(curveX, height, 0),
  ]);
  const parts = [
    {
      geo: new THREE.TubeGeometry(curve, 8, 0.017, 6, false),
      part: 0,
      stemColor,
      maxH: 1.0,
    },
  ];

  // Twin broad smooth arching lance leaves cradling the stem
  const leafA = createBroadLeafGeometry(0.16, 0.56, 0.16);
  leafA.rotateX(0.3);
  leafA.rotateY(0.45);
  leafA.translate(0.014, 0.03, 0.018);
  parts.push({ geo: leafA, part: 0, stemColor, maxH: 1.0 });

  const leafB = createBroadLeafGeometry(0.145, 0.48, 0.15);
  leafB.rotateX(0.34);
  leafB.rotateY(3.48);
  leafB.translate(-0.01, 0.05, -0.018);
  parts.push({ geo: leafB, part: 0, stemColor, maxH: 1.0 });

  const top = new THREE.Vector3(curveX, height, 0);

  // Outer 3 silky spoon petals swelling into a classic tulip chalice
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const p = createCuppedPetalGeometry(0.22, 0.345, 0.095, -0.042, 0.9, 6, 8);
    p.rotateX(0.32);
    p.rotateY(a);
    p.translate(
      top.x + Math.sin(a) * 0.056,
      top.y - 0.036,
      top.z + Math.cos(a) * 0.056
    );
    parts.push({ geo: p, part: 1, maxH: 1.04 });
  }
  // Inner 3 overlapping spoon petals rotated 60° (clean non-clipping cup)
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 3;
    const p = createCuppedPetalGeometry(0.195, 0.32, 0.088, -0.058, 0.91, 6, 8);
    p.rotateX(0.20);
    p.rotateY(a);
    p.translate(
      top.x + Math.sin(a) * 0.028,
      top.y - 0.026,
      top.z + Math.cos(a) * 0.028
    );
    parts.push({ geo: p, part: 1, maxH: 1.04 });
  }

  const core = new THREE.SphereGeometry(0.036, 8, 6);
  core.translate(top.x, top.y + 0.088, top.z);
  parts.push({ geo: core, part: 2, centerColor, maxH: 1.04 });

  return mergeTaggedGeometries(parts);
}

/** 2. LUSH ENGLISH GARDEN ROSE — three layered spiral cupped whorls */
function buildRoseGeometry() {
  const stemColor = new THREE.Color('#427446');
  const centerColor = new THREE.Color('#f9d8a2');
  const { parts, top } = createStemParts(0.62, 0.026, 1.12, stemColor);

  // Inner tight curled rosebud whorl
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const p = createCuppedPetalGeometry(0.1, 0.145, 0.055, -0.028, 0.9, 4, 5);
    p.rotateX(0.28);
    p.rotateY(a);
    p.translate(top.x + Math.sin(a) * 0.015, top.y - 0.015, top.z + Math.cos(a) * 0.015);
    parts.push({ geo: p, part: 1, maxH: 0.78 });
  }
  // Middle velvety whorl
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.4;
    const p = createCuppedPetalGeometry(0.14, 0.195, 0.062, -0.01, 0.92, 5, 6);
    p.rotateX(0.56);
    p.rotateY(a);
    p.translate(top.x + Math.sin(a) * 0.028, top.y - 0.022, top.z + Math.cos(a) * 0.028);
    parts.push({ geo: p, part: 1, maxH: 0.78 });
  }
  // Outer graceful ruffled whorl
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.18;
    const p = createCuppedPetalGeometry(0.19, 0.235, 0.055, 0.048, 0.92, 5, 6);
    p.rotateX(0.98);
    p.rotateY(a);
    p.translate(top.x + Math.sin(a) * 0.042, top.y - 0.03, top.z + Math.cos(a) * 0.042);
    parts.push({ geo: p, part: 1, maxH: 0.78 });
  }
  const bud = new THREE.SphereGeometry(0.036, 8, 6);
  bud.translate(top.x, top.y + 0.032, top.z);
  parts.push({ geo: bud, part: 2, centerColor, maxH: 0.78 });

  return mergeTaggedGeometries(parts);
}

/** 3. DAISY — delicate ivory radiating petals with soft warm butter-cream dome */
function buildDaisyGeometry() {
  const stemColor = new THREE.Color('#4f844c');
  const centerColor = new THREE.Color('#f4ca62');
  const { parts, top } = createStemParts(0.52, 0.03, 0.84, stemColor);

  const count = 13;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const p = createCuppedPetalGeometry(0.068, 0.215, 0.012, 0.036, 0.92, 3, 5);
    p.rotateX(1.36);
    p.rotateY(a);
    p.translate(top.x + Math.sin(a) * 0.028, top.y, top.z + Math.cos(a) * 0.028);
    parts.push({ geo: p, part: 1, maxH: 0.58 });
  }
  const disc = new THREE.SphereGeometry(0.072, 10, 6);
  disc.scale(1, 0.48, 1);
  disc.translate(top.x, top.y + 0.012, top.z);
  parts.push({ geo: disc, part: 2, centerColor, maxH: 0.58 });

  return mergeTaggedGeometries(parts);
}

/** 4. HYDRANGEA — smooth rounded floret domes (zero faceted crystals!) */
function buildHydrangeaGeometry() {
  const stemColor = new THREE.Color('#3f7245');
  const centerColor = new THREE.Color('#fff9f6');
  const parts = [];

  const bush = new THREE.SphereGeometry(0.36, 12, 9);
  bush.scale(1.18, 0.68, 1.18);
  bush.translate(0, 0.26, 0);
  parts.push({ geo: bush, part: 0, stemColor, maxH: 0.92 });

  const clusters = [
    [0, 0.62, 0, 0.25],
    [-0.21, 0.52, 0.13, 0.19],
    [0.20, 0.50, -0.11, 0.20],
  ];
  for (const [cx, cy, cz, rad] of clusters) {
    for (let i = 0; i < 14; i++) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / 14);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      const fx = cx + Math.sin(phi) * Math.cos(theta) * rad;
      const fy = cy + Math.cos(phi) * rad * 0.78;
      const fz = cz + Math.sin(phi) * Math.sin(theta) * rad;
      const floret = new THREE.SphereGeometry(0.082, 7, 5);
      floret.scale(1.16, 0.68, 1.16);
      floret.translate(fx, fy, fz);
      parts.push({ geo: floret, part: 1, maxH: 0.92 });
    }
    const core = new THREE.SphereGeometry(0.036, 6, 4);
    core.translate(cx, cy + rad * 0.74, cz);
    parts.push({ geo: core, part: 2, centerColor, maxH: 0.92 });
  }
  return mergeTaggedGeometries(parts);
}

/** 5. LAVENDER — graceful vertical spire of soft violet buds */
function buildLavenderGeometry() {
  const stemColor = new THREE.Color('#5a805d');
  const centerColor = new THREE.Color('#9e7fd1');
  const { parts, top } = createStemParts(0.84, 0.02, 0.48, stemColor);

  const tiers = 7;
  for (let t = 0; t < tiers; t++) {
    const y = top.y - 0.16 + t * 0.068;
    const buds = t === tiers - 1 ? 3 : 4;
    const r = t === tiers - 1 ? 0.015 : 0.034 - t * 0.0024;
    for (let b = 0; b < buds; b++) {
      const a = (b / buds) * Math.PI * 2 + t * 0.85;
      const bud = new THREE.SphereGeometry(0.034 - t * 0.002, 6, 5);
      bud.scale(0.86, 1.48, 0.86);
      bud.translate(top.x + Math.cos(a) * r, y, top.z + Math.sin(a) * r);
      parts.push({ geo: bud, part: 1, maxH: 1.18 });
    }
  }
  const tip = new THREE.SphereGeometry(0.026, 6, 5);
  tip.scale(0.8, 1.55, 0.8);
  tip.translate(top.x, top.y + 0.28, top.z);
  parts.push({ geo: tip, part: 2, centerColor, maxH: 1.18 });

  return mergeTaggedGeometries(parts);
}

/** 6. COSMOS — tall graceful pink & ivory swaying disc blooms */
function buildCosmosGeometry() {
  const stemColor = new THREE.Color('#4f844d');
  const centerColor = new THREE.Color('#f7d582');
  const { parts, top } = createStemParts(0.86, 0.048, 0.62, stemColor);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const p = createCuppedPetalGeometry(0.125, 0.235, 0.024, 0.042, 0.94, 4, 6);
    p.rotateX(1.24);
    p.rotateY(a);
    p.translate(top.x + Math.sin(a) * 0.025, top.y, top.z + Math.cos(a) * 0.025);
    parts.push({ geo: p, part: 1, maxH: 0.94 });
  }
  const disc = new THREE.SphereGeometry(0.052, 8, 5);
  disc.scale(1, 0.52, 1);
  disc.translate(top.x, top.y + 0.014, top.z);
  parts.push({ geo: disc, part: 2, centerColor, maxH: 0.94 });

  return mergeTaggedGeometries(parts);
}

/** 7. LILY — elegant flared 6-petal blush & ivory star-trumpet blossom */
function buildLilyGeometry() {
  const stemColor = new THREE.Color('#477b47');
  const centerColor = new THREE.Color('#f5be6b');
  const { parts, top } = createStemParts(0.82, 0.02, 1.28, stemColor);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const p = createCuppedPetalGeometry(0.14, 0.34, 0.044, 0.14, 0.85, 5, 7);
    p.rotateX(i % 2 === 0 ? 0.7 : 0.82);
    p.rotateY(a);
    p.translate(top.x + Math.sin(a) * 0.022, top.y - 0.02, top.z + Math.cos(a) * 0.022);
    parts.push({ geo: p, part: 1, maxH: 1.04 });
  }
  const stamen = new THREE.CylinderGeometry(0.01, 0.028, 0.16, 6);
  stamen.translate(top.x, top.y + 0.075, top.z);
  parts.push({ geo: stamen, part: 2, centerColor, maxH: 1.04 });

  return mergeTaggedGeometries(parts);
}

/** 8. BABY'S BREATH — soft pearly spherical blossom clouds (zero crystal facets!) */
function buildBabysBreathGeometry() {
  const stemColor = new THREE.Color('#5a8658');
  const centerColor = new THREE.Color('#fffdf9');
  const parts = [];
  const mainStem = new THREE.CylinderGeometry(0.008, 0.013, 0.44, 5);
  mainStem.translate(0, 0.22, 0);
  parts.push({ geo: mainStem, part: 0, stemColor, maxH: 0.72 });

  const sprays = [
    [0, 0.56, 0, 0.042],
    [-0.13, 0.48, 0.09, 0.036],
    [0.14, 0.50, -0.08, 0.038],
    [0.08, 0.44, 0.14, 0.032],
    [-0.11, 0.43, -0.13, 0.034],
    [0.03, 0.62, 0.08, 0.036],
    [-0.08, 0.58, 0.02, 0.034],
    [0.09, 0.57, -0.02, 0.032],
  ];
  for (const [sx, sy, sz, sr] of sprays) {
    const puff = new THREE.SphereGeometry(sr, 7, 5);
    puff.translate(sx, sy, sz);
    parts.push({ geo: puff, part: 1, maxH: 0.72 });
  }
  return mergeTaggedGeometries(parts);
}

/** 9. WILDFLOWERS — harmonious soft pink, lavender & ivory meadow accents */
function buildWildflowerGeometry() {
  const stemColor = new THREE.Color('#4f824b');
  const centerColor = new THREE.Color('#f7d58a');
  const { parts, top } = createStemParts(0.46, 0.028, 0.7, stemColor);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const p = createCuppedPetalGeometry(0.092, 0.16, 0.02, 0.03, 0.92, 3, 5);
    p.rotateX(1.22);
    p.rotateY(a);
    p.translate(top.x + Math.sin(a) * 0.018, top.y, top.z + Math.cos(a) * 0.018);
    parts.push({ geo: p, part: 1, maxH: 0.52 });
  }
  const disc = new THREE.SphereGeometry(0.04, 8, 5);
  disc.scale(1, 0.62, 1);
  disc.translate(top.x, top.y + 0.01, top.z);
  parts.push({ geo: disc, part: 2, centerColor, maxH: 0.52 });

  return mergeTaggedGeometries(parts);
}

/**
 * Custom swaying + cursor-reactive + velvety petal-gradient shader.
 * Renders rich darker-rose petal throats fading to pearly sunlit rims!
 */
function createFlowerMaterial(uniforms) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.58,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uCursorWorld = uniforms.uCursorWorld;
    shader.uniforms.uCursorStrength = uniforms.uCursorStrength;
    shader.uniforms.uSunDir = uniforms.uSunDir;
    shader.uniforms.uSunTint = uniforms.uSunTint;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float aPart;
        attribute float aSway;
        attribute float aPetalV;
        attribute vec3 aBaseColor;
        varying float vPart;
        varying float vSway;
        varying float vPetalV;
        varying vec3 vBaseColor;
        varying vec3 vWorldPosCustom;
        uniform float uTime;
        uniform vec3 uCursorWorld;
        uniform float uCursorStrength;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vPart = aPart;
        vSway = aSway;
        vPetalV = aPetalV;
        vBaseColor = aBaseColor;
        vec4 wpInst = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
        float phase = wpInst.x * 0.36 + wpInst.z * 0.30;
        float swayAmt = aSway * aSway;
        float windX = (sin(uTime * 0.92 + phase) + 0.3 * sin(uTime * 1.68 + phase * 1.5)) * 0.078 * swayAmt;
        float windZ = cos(uTime * 0.74 + phase * 0.78) * 0.05 * swayAmt;
        transformed.x += windX;
        transformed.z += windZ;

        vec2 toCursor = wpInst.xz - uCursorWorld.xz;
        float cDist = length(toCursor);
        float cFalloff = smoothstep(3.4, 0.0, cDist) * uCursorStrength * swayAmt;
        vec2 pushDir = cDist > 0.001 ? normalize(toCursor) : vec2(0.0, 1.0);
        transformed.x += pushDir.x * cFalloff * 0.25;
        transformed.z += pushDir.y * cFalloff * 0.25;
        transformed.y += cFalloff * 0.045;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vWorldPosCustom = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying float vPart;
        varying float vSway;
        varying float vPetalV;
        varying vec3 vBaseColor;
        varying vec3 vWorldPosCustom;
        uniform vec3 uSunDir;
        uniform vec3 uSunTint;`
      )
      .replace(
        '#include <color_fragment>',
        `#if defined( USE_COLOR_ALPHA ) || defined( USE_COLOR )
          vec3 petalTint = vColor.rgb;
        #else
          vec3 petalTint = vec3(1.0);
        #endif
        if (vPart < 0.5) {
          diffuseColor.rgb = vBaseColor * (0.86 + 0.24 * vSway);
        } else if (vPart > 1.5) {
          diffuseColor.rgb = vBaseColor;
        } else {
          // Velvety botanical gradient: deeper saturated throat -> soft luminous rim!
          vec3 throat = petalTint * 0.80;
          vec3 rim = mix(petalTint, vec3(1.0, 0.96, 0.97), 0.28);
          diffuseColor.rgb = mix(throat, rim, smoothstep(0.08, 0.95, vPetalV));
        }`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        if (vPart > 0.5 && vPart < 1.5) {
          vec3 viewDirW = normalize(cameraPosition - vWorldPosCustom);
          float backLit = pow(clamp(dot(-viewDirW, normalize(uSunDir)), 0.0001, 1.0), 2.3);
          totalEmissiveRadiance += diffuseColor.rgb * (0.18 + 0.26 * backLit) * mix(vec3(1.0), uSunTint, 0.30);
        } else if (vPart < 0.5) {
          totalEmissiveRadiance += diffuseColor.rgb * 0.05;
        }`
      );
  };

  return mat;
}

/** Lush harmonized spring grass field */
function createGrassField(count, uniforms) {
  const rand = createSeededRandom(9081);
  const geo = new THREE.PlaneGeometry(0.105, 0.54, 1, 3);
  geo.translate(0, 0.27, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = Math.max(0, Math.min(1, y / 0.54));
    pos.setX(i, pos.getX(i) * (1.0 - t * 0.86));
    pos.setZ(i, Math.pow(t, 1.75) * 0.14);
  }
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.86,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uCursorWorld = uniforms.uCursorWorld;
    shader.uniforms.uCursorStrength = uniforms.uCursorStrength;
    shader.uniforms.uSunTint = uniforms.uSunTint;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying float vBladeH;
        uniform float uTime;
        uniform vec3 uCursorWorld;
        uniform float uCursorStrength;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vBladeH = clamp(position.y / 0.54, 0.0, 1.0);
        vec4 wp = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
        float wave = sin(uTime * 1.15 + wp.x * 0.26 + wp.z * 0.21) * 0.105
                   + sin(uTime * 1.95 + wp.x * 0.6 - wp.z * 0.4) * 0.032;
        float bend = vBladeH * vBladeH;
        transformed.x += wave * bend;
        transformed.z += wave * 0.42 * bend;

        vec2 dC = wp.xz - uCursorWorld.xz;
        float cd = length(dC);
        float push = smoothstep(3.0, 0.0, cd) * uCursorStrength * bend;
        vec2 pDir = cd > 0.001 ? normalize(dC) : vec2(0.0, 1.0);
        transformed.x += pDir.x * push * 0.32;
        transformed.z += pDir.y * push * 0.32;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying float vBladeH;
        uniform vec3 uSunTint;`
      )
      .replace(
        '#include <color_fragment>',
        `#if defined( USE_COLOR_ALPHA ) || defined( USE_COLOR )
          vec3 tipCol = vColor.rgb;
        #else
          vec3 tipCol = vec3(0.46, 0.68, 0.38);
        #endif
        vec3 baseCol = vec3(0.20, 0.38, 0.21);
        diffuseColor.rgb = mix(baseCol, tipCol, smoothstep(0.0, 0.9, vBladeH));`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * 0.10 + uSunTint * vBladeH * 0.04;`
      );
  };

  const inst = new THREE.InstancedMesh(geo, mat, count);
  inst.receiveShadow = true;
  inst.frustumCulled = false;

  const dummy = new THREE.Object3D();
  const c1 = new THREE.Color('#4f8446');
  const c2 = new THREE.Color('#6fa254');
  const c3 = new THREE.Color('#8cb564');
  const tmp = new THREE.Color();

  let placed = 0;
  let tries = 0;
  while (placed < count && tries < count * 3) {
    tries++;
    const x = (rand() - 0.5) * 72;
    const z = 35 - rand() * 90;
    const pathDist = getDistanceToPath(x, z);
    if (pathDist < 1.25) continue;
    if (getPondFactor(x, z) > 0.12) continue;
    if (Math.hypot(x - BENCH_POS.x, z - BENCH_POS.z) < 1.75) continue;

    const y = getTerrainHeight(x, z);
    dummy.position.set(x, y - 0.03, z);
    dummy.rotation.set(
      (rand() - 0.5) * 0.16,
      rand() * Math.PI * 2,
      (rand() - 0.5) * 0.16
    );
    const sc = 0.68 + rand() * 0.88;
    dummy.scale.set(sc * (0.85 + rand() * 0.42), sc * (0.7 + rand() * 0.58), sc);
    dummy.updateMatrix();
    inst.setMatrixAt(placed, dummy.matrix);

    tmp.copy(c1).lerp(c2, rand()).lerp(c3, rand() * 0.35);
    inst.setColorAt(placed, tmp);
    placed++;
  }

  inst.count = placed;
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  inst.name = 'meadowGrass';
  return inst;
}

/** Smooth rounded botanical shrubs grounding the garden composition */
function createShrubs(count) {
  const rand = createSeededRandom(5109);
  const geo = new THREE.SphereGeometry(0.52, 12, 9);
  geo.scale(1.26, 0.72, 1.16);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.86,
    metalness: 0.0,
    emissive: '#2c4d2d',
    emissiveIntensity: 0.15,
  });

  const inst = new THREE.InstancedMesh(geo, mat, count);
  inst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const cols = ['#457742', '#52874b', '#629855', '#3e6d3d'];
  const c = new THREE.Color();

  let placed = 0;
  let tries = 0;
  while (placed < count && tries < count * 5) {
    tries++;
    const x = (rand() - 0.5) * 66;
    const z = 34 - rand() * 86;
    if (getDistanceToPath(x, z) < 3.6) continue;
    if (getPondFactor(x, z) > 0.05) continue;
    if (Math.hypot(x - BENCH_POS.x, z - BENCH_POS.z) < 2.8) continue;
    if (Math.hypot(x - MEMORY_CLEARING_CENTER.x, z - MEMORY_CLEARING_CENTER.z) < 4.5) continue;

    const y = getTerrainHeight(x, z);
    const sc = 0.6 + rand() * 1.05;
    dummy.position.set(x, y + 0.1 * sc, z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(sc * (0.9 + rand() * 0.35), sc * (0.72 + rand() * 0.3), sc);
    dummy.updateMatrix();
    inst.setMatrixAt(placed, dummy.matrix);

    c.set(cols[Math.floor(rand() * cols.length)]);
    inst.setColorAt(placed, c);
    placed++;
  }
  inst.count = placed;
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  inst.name = 'gardenShrubs';
  return inst;
}

/** Interactive Hero Memory Blossoms */
function createMemoryFlower(memory, position, glowTexture, index) {
  const group = new THREE.Group();
  group.position.copy(position);
  group.userData = {
    type: 'memoryFlower',
    memory,
    index,
    bloomed: false,
    bloomProgress: 0.22,
    targetBloom: 0.22,
    baseY: position.y,
  };

  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.05, 0.52, 0.02),
    new THREE.Vector3(0, 1.1, 0),
  ]);
  const stemMat = new THREE.MeshStandardMaterial({
    color: '#4c824c',
    roughness: 0.72,
    emissive: '#2c4e2e',
    emissiveIntensity: 0.12,
  });
  const stem = new THREE.Mesh(
    new THREE.TubeGeometry(stemCurve, 10, 0.025, 7, false),
    stemMat
  );
  stem.castShadow = true;
  group.add(stem);

  [-1, 1].forEach((side, j) => {
    const leaf = new THREE.Mesh(createBroadLeafGeometry(0.18, 0.5, 0.16), stemMat);
    leaf.position.set(side * 0.03, 0.34 + j * 0.16, 0);
    leaf.rotation.set(0.62, side > 0 ? 0.55 : -2.55, 0);
    group.add(leaf);
  });

  const head = new THREE.Group();
  head.position.set(0, 1.12, 0);
  head.rotation.x = 0.24;
  group.add(head);

  const petalColor = new THREE.Color(memory.color);
  const glowColor = new THREE.Color(memory.glow);
  const petalMat = new THREE.MeshStandardMaterial({
    color: petalColor,
    emissive: glowColor,
    emissiveIntensity: memory.isHidden ? 0.52 : 0.34,
    roughness: 0.38,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  const petalPivots = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const pivot = new THREE.Group();
    pivot.rotation.y = a;
    const mesh = new THREE.Mesh(
      createCuppedPetalGeometry(0.28, 0.44, 0.11, -0.02, 0.9, 6, 8),
      petalMat
    );
    mesh.position.z = 0.044;
    mesh.rotation.x = 0.34;
    pivot.add(mesh);
    head.add(pivot);
    petalPivots.push({ mesh, layer: 0 });
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const pivot = new THREE.Group();
    pivot.rotation.y = a;
    const mesh = new THREE.Mesh(
      createCuppedPetalGeometry(0.22, 0.36, 0.09, -0.03, 0.9, 5, 7),
      petalMat
    );
    mesh.position.z = 0.028;
    mesh.rotation.x = 0.2;
    pivot.add(mesh);
    head.add(pivot);
    petalPivots.push({ mesh, layer: 1 });
  }

  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.082, 12, 10),
    new THREE.MeshBasicMaterial({ color: '#fff3d6' })
  );
  core.position.y = 0.06;
  head.add(core);

  const haloMat = new THREE.SpriteMaterial({
    map: glowTexture,
    color: glowColor,
    transparent: true,
    opacity: memory.isHidden ? 0.6 : 0.38,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const halo = new THREE.Sprite(haloMat);
  halo.scale.set(1.25, 1.25, 1.25);
  halo.position.y = 0.12;
  head.add(halo);

  const hitMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.62, 8, 8),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitMesh.position.y = 1.12;
  hitMesh.userData = { memoryFlowerGroup: group };
  group.add(hitMesh);

  group.userData.head = head;
  group.userData.petalPivots = petalPivots;
  group.userData.petalMat = petalMat;
  group.userData.halo = halo;
  group.userData.hitMesh = hitMesh;
  return group;
}

/**
 * Main botanical orchestrator — strictly unified dreamy pink paradise palette:
 * Blush Pink, Rose Pink, Deep Pink, Soft White, Lavender & Natural Greens.
 */
export function createFlowerSystem(quality, memories, glowTexture) {
  const group = new THREE.Group();
  group.name = 'flowerSystem';

  const uniforms = {
    uTime: { value: 0 },
    uCursorWorld: { value: new THREE.Vector3(999, 0, 999) },
    uCursorStrength: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.2, 0.35, -0.9).normalize() },
    uSunTint: { value: new THREE.Color('#ffe8d8') },
  };

  const flowerMat = createFlowerMaterial(uniforms);
  const rand = createSeededRandom(202612);

  // Unified pink botanical paradise tulip spectrum (zero harsh orange/yellow/blue!)
  const tulipPalette = [
    '#fac2d3', // blush pink
    '#f282a8', // rose pink
    '#dc4d80', // deep pink
    '#f8d6e1', // soft blush white
    '#ed6e9c', // vibrant rose
    '#f7adc4', // satin pastel pink
    '#fff8f6', // soft ivory white
    '#cdb6e8', // delicate lavender
  ];

  const speciesSpecs = [
    {
      name: 'tulips',
      geo: buildHeroTulipGeometry(),
      count: quality.tulipCount,
      scaleRange: [0.9, 1.34],
      palette: tulipPalette,
      accept(x, z, cluster, pathDist) {
        const zone = getGardenZone(x, z);
        return (
          zone.tulips * 0.56 +
            (pathDist < 9.0 ? 0.38 : 0.16) +
            cluster * 0.44 >
          0.42
        );
      },
      seedOffset: 7.4,
    },
    {
      name: 'roses',
      geo: buildRoseGeometry(),
      count: quality.roseCount,
      scaleRange: [0.88, 1.32],
      palette: ['#f6a8c0', '#ec7ea2', '#f9ceda', '#fff6f4', '#d44f7e'],
      accept(x, z, cluster, pathDist) {
        const zone = getGardenZone(x, z);
        return zone.roses * 0.55 + (pathDist < 6.0 ? 0.28 : 0) + cluster * 0.38 > 0.54;
      },
      seedOffset: 19.2,
    },
    {
      name: 'lavender',
      geo: buildLavenderGeometry(),
      count: quality.lavenderCount,
      scaleRange: [0.88, 1.32],
      palette: ['#a68cd6', '#bfa8e4', '#9478c9', '#cbb9ec'],
      accept(x, z, cluster, pathDist) {
        const zone = getGardenZone(x, z);
        return zone.lavender * 0.72 + (pathDist < 3.6 ? 0.24 : 0) + cluster * 0.32 > 0.56;
      },
      seedOffset: 37.8,
    },
    {
      name: 'hydrangeas',
      geo: buildHydrangeaGeometry(),
      count: quality.hydrangeaCount,
      scaleRange: [0.82, 1.24],
      palette: ['#f7bfd0', '#fbd5e1', '#d1bceb', '#fff8f6'],
      accept(x, z, cluster, pathDist) {
        return pathDist > 2.8 && cluster > 0.48;
      },
      seedOffset: 51.3,
    },
    {
      name: 'cosmos',
      geo: buildCosmosGeometry(),
      count: quality.cosmosCount,
      scaleRange: [0.85, 1.28],
      palette: ['#f6a2c0', '#fbd0df', '#fff9f7', '#ee84aa'],
      accept(x, z, cluster, pathDist) {
        return (pathDist < 9.0 ? 0.22 : 0.1) + cluster * 0.6 > 0.46;
      },
      seedOffset: 63.1,
    },
    {
      name: 'lilies',
      geo: buildLilyGeometry(),
      count: quality.lilyCount,
      scaleRange: [0.86, 1.24],
      palette: ['#fff9f7', '#f9c6d6', '#f7dfe7', '#f09db9'],
      accept(x, z, cluster, pathDist) {
        return (pathDist < 7.0 ? 0.2 : 0.08) + cluster * 0.55 > 0.52;
      },
      seedOffset: 74.9,
    },
    {
      name: 'daisies',
      geo: buildDaisyGeometry(),
      count: quality.daisyCount,
      scaleRange: [0.76, 1.18],
      palette: ['#fffdf9', '#fcf4f6', '#fff8fa'],
      accept(x, z, cluster) {
        return cluster > 0.36;
      },
      seedOffset: 88.2,
    },
    {
      name: 'babysBreath',
      geo: buildBabysBreathGeometry(),
      count: quality.babysBreathCount,
      scaleRange: [0.82, 1.28],
      palette: ['#fffef9', '#fff6f8', '#f9f6fc'],
      accept(x, z, cluster, pathDist) {
        return (pathDist < 5.0 ? 0.3 : 0.05) + cluster * 0.42 > 0.48;
      },
      seedOffset: 102.7,
    },
    {
      name: 'wildflowers',
      geo: buildWildflowerGeometry(),
      count: quality.wildflowerCount,
      scaleRange: [0.74, 1.18],
      palette: ['#f8bed1', '#fff8f6', '#ccb7e8', '#f295b5', '#fde2ea'],
      accept(x, z, cluster) {
        return cluster > 0.32;
      },
      seedOffset: 118.4,
    },
  ];

  const dummy = new THREE.Object3D();
  const col = new THREE.Color();

  for (const spec of speciesSpecs) {
    const inst = new THREE.InstancedMesh(spec.geo, flowerMat, spec.count);
    inst.name = spec.name;
    inst.castShadow = false;
    inst.receiveShadow = true;
    inst.frustumCulled = false;

    let placed = 0;
    let tries = 0;
    while (placed < spec.count && tries < spec.count * 6) {
      tries++;
      const x = (rand() - 0.5) * 76;
      const z = 34 - Math.pow(rand(), 0.9) * 88;
      const pathDist = getDistanceToPath(x, z);

      if (pathDist < (spec.name === 'hydrangeas' ? 2.6 : 1.28)) continue;
      if (getPondFactor(x, z) > 0.08) continue;
      if (Math.hypot(x - BENCH_POS.x, z - BENCH_POS.z) < 1.8) continue;

      const cluster = fbm2D(
        x * 0.085 + spec.seedOffset,
        z * 0.085 - spec.seedOffset * 0.4,
        3
      );
      if (!spec.accept(x, z, cluster, pathDist) && rand() > 0.14) continue;

      // Natural sweeping color drifts for tulips (blush -> rose -> deep pink -> white -> lavender)
      let colorHex;
      if (spec.name === 'tulips') {
        const band = fbm2D(x * 0.06 + 3.2, z * 0.07 - 1.5, 2);
        const r = rand();
        if (band > 0.56) {
          colorHex = spec.palette[Math.floor(r * 6)];
        } else if (band > 0.34) {
          colorHex = spec.palette[r > 0.25 ? Math.floor(r * 4) : 6];
        } else {
          colorHex = spec.palette[r > 0.68 ? 7 : Math.floor(r * 6)];
        }
      } else {
        colorHex = spec.palette[Math.floor(rand() * spec.palette.length)];
      }

      const y = getTerrainHeight(x, z);
      const s =
        spec.scaleRange[0] + rand() * (spec.scaleRange[1] - spec.scaleRange[0]);

      dummy.position.set(x, y - 0.025, z);
      dummy.rotation.set(
        (rand() - 0.5) * 0.14,
        rand() * Math.PI * 2,
        (rand() - 0.5) * 0.14
      );
      dummy.scale.set(s, s * (0.88 + rand() * 0.24), s);
      dummy.updateMatrix();
      inst.setMatrixAt(placed, dummy.matrix);

      col.set(colorHex);
      const bright = 0.94 + rand() * 0.12;
      col.multiplyScalar(bright);
      inst.setColorAt(placed, col);
      placed++;
    }

    inst.count = placed;
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    group.add(inst);
  }

  group.add(createGrassField(quality.grassCount, uniforms));
  group.add(createShrubs(quality.shrubCount));

  // Interactive Memory Clearing flowers (+ 1 hidden rare blossom)
  const memoryFlowers = [];
  const memoryHitTargets = [];
  const visibleMemories = memories.filter((m) => !m.isHidden);
  const hiddenMemory = memories.find((m) => m.isHidden);

  visibleMemories.forEach((mem, i) => {
    const t = visibleMemories.length > 1 ? i / (visibleMemories.length - 1) : 0.5;
    const angle = -0.95 + t * 1.9;
    const radius = 3.2 + (i % 2) * 0.65;
    const fx = MEMORY_CLEARING_CENTER.x + Math.sin(angle) * radius;
    const fz = MEMORY_CLEARING_CENTER.z - Math.cos(angle) * (radius * 0.65);
    const fy = getTerrainHeight(fx, fz);
    const mf = createMemoryFlower(
      mem,
      new THREE.Vector3(fx, fy - 0.02, fz),
      glowTexture,
      i
    );
    group.add(mf);
    memoryFlowers.push(mf);
    memoryHitTargets.push(mf.userData.hitMesh);
  });

  if (hiddenMemory) {
    const hx = BENCH_POS.x - 2.3;
    const hz = BENCH_POS.z + 4.4;
    const hy = getTerrainHeight(hx, hz);
    const mf = createMemoryFlower(
      hiddenMemory,
      new THREE.Vector3(hx, hy - 0.02, hz),
      glowTexture,
      visibleMemories.length
    );
    mf.scale.setScalar(1.08);
    group.add(mf);
    memoryFlowers.push(mf);
    memoryHitTargets.push(mf.userData.hitMesh);
  }

  return {
    group,
    uniforms,
    memoryFlowers,
    memoryHitTargets,
    bloomFlower(mfGroup) {
      mfGroup.userData.bloomed = true;
      mfGroup.userData.targetBloom = 1.0;
    },
    update(elapsed, dt, hoveredMemoryGroup = null) {
      uniforms.uTime.value = elapsed;

      for (let i = 0; i < memoryFlowers.length; i++) {
        const mf = memoryFlowers[i];
        const ud = mf.userData;
        const isHovered = hoveredMemoryGroup === mf;

        const target = ud.bloomed ? 1.0 : isHovered ? 0.54 : 0.22;
        ud.bloomProgress += (target - ud.bloomProgress) * Math.min(1, dt * 3.8);

        const b = ud.bloomProgress;
        for (const p of ud.petalPivots) {
          const closed = p.layer === 0 ? 0.34 : 0.16;
          const open = p.layer === 0 ? 1.32 : 0.86;
          p.mesh.rotation.x = closed + (open - closed) * b;
        }

        mf.rotation.z = Math.sin(elapsed * 0.95 + i * 1.7) * 0.036;
        mf.rotation.x = Math.cos(elapsed * 0.72 + i * 1.3) * 0.024;

        const pulse = 0.88 + Math.sin(elapsed * 1.9 + i * 1.4) * 0.12;
        const haloScale = (ud.bloomed ? 1.85 : isHovered ? 1.54 : 1.15) * pulse;
        ud.halo.scale.setScalar(haloScale);
        ud.halo.material.opacity =
          (ud.bloomed ? 0.65 : isHovered ? 0.56 : ud.memory.isHidden ? 0.52 : 0.35) *
          pulse;
        ud.petalMat.emissiveIntensity =
          ud.bloomed ? 0.62 : isHovered ? 0.5 : ud.memory.isHidden ? 0.45 : 0.28;
      }
    },
  };
}
