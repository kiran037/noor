import * as THREE from 'three';
import { createSeededRandom, fbm2D } from '../utils/performance.js';
import {
  createCloudTexture,
  createWoodTexture,
  createStoneTexture,
  createFoliageCardTexture,
} from '../utils/textures.js';
import {
  getTerrainHeight,
  getPathX,
  getDistanceToPath,
  getPondFactor,
  POND_CENTER,
  POND_RX,
  POND_RZ,
  POND_WATER_Y,
  BENCH_POS,
} from '../scenes/terrain.js';

/**
 * Custom GLSL Atmospheric Sky Dome with vibrant Keukenhof golden-hour palettes.
 */
export function createSkySystem(quality, glowTexture) {
  const group = new THREE.Group();
  group.name = 'skySystem';

  const skyUniforms = {
    uTopColor: { value: new THREE.Color('#3b5582') },
    uMidColor: { value: new THREE.Color('#b692b0') },
    uHorizonColor: { value: new THREE.Color('#ffd3a8') },
    uSunColor: { value: new THREE.Color('#fff0c8') },
    uSunDir: { value: new THREE.Vector3(0.08, 0.16, -0.98).normalize() },
    uSunIntensity: { value: 0.72 },
    uTime: { value: 0 },
  };

  const skyGeo = new THREE.SphereGeometry(230, 48, 32);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform float uSunIntensity;
      uniform float uTime;
      varying vec3 vWorldDir;

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, -0.15, 1.0);

        float tLow = smoothstep(-0.04, 0.24, h);
        float tHigh = smoothstep(0.18, 0.85, h);
        vec3 col = mix(uHorizonColor, uMidColor, tLow);
        col = mix(col, uTopColor, tHigh);

        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0001);
        float haloWide = pow(sunDot, 5.0) * 0.28 * uSunIntensity;
        float haloMid = pow(sunDot, 26.0) * 0.42 * uSunIntensity;
        float sunDisc = smoothstep(0.9968, 0.9988, sunDot) * 0.88 * uSunIntensity;

        col += uHorizonColor * haloWide * 0.48;
        col += uSunColor * (haloMid + sunDisc);

        float band = exp(-abs(dir.y - 0.11) * 16.0);
        float wisp = 0.5 + 0.5 * sin(dir.x * 7.0 + uTime * 0.08 + sin(dir.z * 5.0));
        col += uSunColor * band * wisp * 0.055 * uSunIntensity;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  group.add(new THREE.Mesh(skyGeo, skyMat));

  const sunGlowMat = new THREE.SpriteMaterial({
    map: glowTexture,
    color: '#ffe2ad',
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sunSprite = new THREE.Sprite(sunGlowMat);
  sunSprite.scale.set(54, 54, 1);
  group.add(sunSprite);

  const sunInnerMat = new THREE.SpriteMaterial({
    map: glowTexture,
    color: '#fff6e0',
    transparent: true,
    opacity: 0.36,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sunInner = new THREE.Sprite(sunInnerMat);
  sunInner.scale.set(22, 22, 1);
  group.add(sunInner);

  const cloudTex = createCloudTexture(512, 256);
  const rand = createSeededRandom(3194);
  const clouds = [];
  for (let i = 0; i < quality.cloudCount; i++) {
    const mat = new THREE.SpriteMaterial({
      map: cloudTex,
      color: '#fff5ec',
      transparent: true,
      opacity: 0.48 + rand() * 0.28,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    const x = (rand() - 0.5) * 195;
    const y = 20 + rand() * 28;
    const z = -66 - rand() * 90;
    const w = 36 + rand() * 46;
    sprite.position.set(x, y, z);
    sprite.scale.set(w, w * 0.48, 1);
    group.add(sprite);
    clouds.push({ sprite, baseX: x, speed: 0.35 + rand() * 0.42, mat });
  }

  // Ultra-soft Fresnel-faded volumetric golden sunbeams
  const rayGeo = new THREE.CylinderGeometry(1.4, 7.2, 44, 18, 1, true);
  const rayMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color('#ffe1b2') },
      uOpacity: { value: 0.045 },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        float vert = smoothstep(0.0, 0.38, vUv.y) * smoothstep(1.0, 0.42, vUv.y);
        float edge = pow(clamp(abs(dot(normalize(vNormalView), normalize(vViewDir))), 0.0, 1.0), 2.5);
        float pulse = 0.85 + 0.15 * sin(uTime * 0.4 + vUv.x * 6.283);
        gl_FragColor = vec4(uColor, vert * edge * uOpacity * pulse);
      }
    `,
  });

  [
    [-8, 15, 6, 0.28],
    [10, 17, -14, 0.24],
    [-4, 16, -28, 0.22],
    [6, 18, -46, 0.26],
  ].forEach(([rx, ry, rz, tilt]) => {
    const m = new THREE.Mesh(rayGeo, rayMat);
    m.position.set(rx, ry, rz);
    m.rotation.z = tilt;
    m.rotation.x = 0.24;
    group.add(m);
  });

  // Soft distant layered mountain silhouettes framing the horizon
  const ridgeConfigs = [
    { z: -92, height: 18, width: 240, color: '#9ea6b8', opacity: 0.84, offset: 0 },
    { z: -120, height: 26, width: 280, color: '#8e96b0', opacity: 0.72, offset: 42 },
    { z: -152, height: 34, width: 320, color: '#7d83a2', opacity: 0.56, offset: 95 },
  ];
  const ridgeMaterials = [];
  for (const rc of ridgeConfigs) {
    const shape = new THREE.Shape();
    shape.moveTo(-rc.width / 2, -20);
    const steps = 68;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = -rc.width / 2 + t * rc.width;
      const centerDip = 0.42 + 0.58 * Math.min(1, Math.abs(x) / 58);
      const n = fbm2D(x * 0.025 + rc.offset, rc.z * 0.015, 4);
      shape.lineTo(x, (4 + n * rc.height) * centerDip);
    }
    shape.lineTo(rc.width / 2, -20);
    shape.closePath();

    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(rc.color),
      transparent: true,
      opacity: rc.opacity,
      depthWrite: true,
    });
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat);
    mesh.position.set(0, -2.5, rc.z);
    group.add(mesh);
    ridgeMaterials.push(mat);
  }

  return {
    group,
    skyUniforms,
    update(elapsed, mood) {
      skyUniforms.uTime.value = elapsed;
      rayMat.uniforms.uTime.value = elapsed;
      skyUniforms.uTopColor.value.copy(mood.skyTop);
      skyUniforms.uMidColor.value.copy(mood.skyMid);
      skyUniforms.uHorizonColor.value.copy(mood.skyHorizon);
      skyUniforms.uSunColor.value.copy(mood.sunColor);
      skyUniforms.uSunDir.value.copy(mood.sunDir);
      skyUniforms.uSunIntensity.value = mood.sunIntensity;

      const sunDist = 162;
      sunSprite.position.copy(mood.sunDir).multiplyScalar(sunDist);
      sunInner.position.copy(mood.sunDir).multiplyScalar(sunDist - 4);
      sunSprite.material.color.copy(mood.sunColor);
      sunSprite.material.opacity = 0.25 + 0.22 * mood.sunIntensity;
      sunInner.material.opacity = 0.28 + 0.24 * mood.sunIntensity;
      const sunScale = 52 + mood.sunScaleBoost * 22;
      sunSprite.scale.set(sunScale, sunScale, 1);
      sunInner.scale.set(sunScale * 0.36, sunScale * 0.36, 1);

      for (let i = 0; i < clouds.length; i++) {
        const c = clouds[i];
        c.sprite.position.x = ((c.baseX + elapsed * c.speed + 98) % 196) - 98;
        c.mat.color.copy(mood.cloudTint);
      }

      ridgeMaterials[0].color.copy(mood.ridgeNear);
      ridgeMaterials[1].color.copy(mood.ridgeMid);
      ridgeMaterials[2].color.copy(mood.ridgeFar);

      rayMat.uniforms.uColor.value.copy(mood.sunColor);
      rayMat.uniforms.uOpacity.value = mood.godRayOpacity;
    },
  };
}

/**
 * Airy, painterly Studio-Ghibli & botanical broadleaf + sakura blossom trees!
 * Uses twisting tapered multi-branch trunks + layered alpha-cutout frond cards
 * instead of solid blobby spheres.
 */
export function createTrees(quality) {
  const group = new THREE.Group();
  group.name = 'trees';
  const rand = createSeededRandom(6102);

  const barkMat = new THREE.MeshStandardMaterial({
    color: '#735440',
    roughness: 0.9,
  });

  const blossomCardTex = createFoliageCardTexture('blossom', 256);
  const leafCardTex = createFoliageCardTexture('leaf', 256);
  const emeraldCardTex = createFoliageCardTexture('emerald', 256);

  const makeCanopyMat = (tex, emissive, emInt) =>
    new THREE.MeshStandardMaterial({
      map: tex,
      alphaTest: 0.32,
      side: THREE.DoubleSide,
      roughness: 0.82,
      metalness: 0.0,
      emissive: new THREE.Color(emissive),
      emissiveIntensity: emInt,
    });

  const blossomMat = makeCanopyMat(blossomCardTex, '#ffd8e6', 0.24);
  const leafMat = makeCanopyMat(leafCardTex, '#6f9c4e', 0.14);
  const emeraldMat = makeCanopyMat(emeraldCardTex, '#548244', 0.12);

  // Curved slight cup card gives lush volume from EVERY camera angle
  const cardGeo = new THREE.PlaneGeometry(2.35, 2.15, 2, 2);
  const cPos = cardGeo.attributes.position;
  for (let i = 0; i < cPos.count; i++) {
    const x = cPos.getX(i);
    const y = cPos.getY(i);
    cPos.setZ(i, -(x * x + y * y) * 0.14);
  }
  cardGeo.computeVertexNormals();

  function buildTree(kind = 'blossom', scale = 1.0) {
    const tree = new THREE.Group();
    const isBlossom = kind === 'blossom';
    const mat =
      isBlossom ? blossomMat : kind === 'emerald' ? emeraldMat : leafMat;

    const trunkH = 3.1 + rand() * 1.4;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3((rand() - 0.5) * 0.45, trunkH * 0.42, (rand() - 0.5) * 0.45),
      new THREE.Vector3((rand() - 0.5) * 0.65, trunkH, (rand() - 0.5) * 0.55),
    ]);
    const trunk = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 9, 0.22, 7, false),
      barkMat
    );
    trunk.castShadow = quality.enableShadows;
    trunk.receiveShadow = true;
    tree.add(trunk);

    const top = curve.getPoint(1);
    const branchTips = [top.clone().add(new THREE.Vector3(0, 0.9, 0))];

    const branchCount = 4;
    for (let b = 0; b < branchCount; b++) {
      const ang = (b / branchCount) * Math.PI * 2 + rand() * 0.6;
      const spread = 1.45 + rand() * 0.95;
      const startPt = curve.getPoint(0.55 + rand() * 0.35);
      const tip = new THREE.Vector3(
        top.x + Math.cos(ang) * spread,
        top.y + 0.35 + rand() * 0.95,
        top.z + Math.sin(ang) * spread
      );
      const bCurve = new THREE.CatmullRomCurve3([
        startPt,
        startPt.clone().lerp(tip, 0.5).add(new THREE.Vector3(0, 0.38, 0)),
        tip,
      ]);
      const branch = new THREE.Mesh(
        new THREE.TubeGeometry(bCurve, 6, 0.085, 5, false),
        barkMat
      );
      tree.add(branch);
      branchTips.push(tip);
    }

    // Attach airy crossed foliage/blossom frond clusters around every branch tip
    const cardsPerTip = isBlossom ? 4 : 3;
    for (const tip of branchTips) {
      for (let c = 0; c < cardsPerTip; c++) {
        const card = new THREE.Mesh(cardGeo, mat);
        card.position.set(
          tip.x + (rand() - 0.5) * 1.1,
          tip.y + (rand() - 0.5) * 0.85,
          tip.z + (rand() - 0.5) * 1.1
        );
        card.rotation.set(
          (rand() - 0.5) * 1.1,
          (c / cardsPerTip) * Math.PI + rand() * 0.7,
          (rand() - 0.5) * 0.5
        );
        const s = 0.78 + rand() * 0.55;
        card.scale.set(s, s * (0.85 + rand() * 0.3), s);
        tree.add(card);
      }
    }

    tree.scale.setScalar(scale);
    return tree;
  }

  // Hero lush cherry blossom tree overarching the quiet Love Letter bench
  const heroBenchTree = buildTree('blossom', 1.48);
  heroBenchTree.position.set(
    BENCH_POS.x + 2.1,
    getTerrainHeight(BENCH_POS.x + 2.1, BENCH_POS.z - 1.0) - 0.14,
    BENCH_POS.z - 1.0
  );
  group.add(heroBenchTree);

  // Cherry Blossom Path alley (Zone D) framing the approach into the Memory Clearing & Bench
  [
    [getPathX(-12) - 5.2, -12, 'blossom', 1.18],
    [getPathX(-14) + 5.6, -14, 'blossom', 1.24],
    [getPathX(-22) - 6.2, -22, 'blossom', 1.28],
    [getPathX(-24) + 5.8, -24, 'blossom', 1.22],
    [getPathX(-29) - 5.4, -29, 'blossom', 1.16],
  ].forEach(([tx, tz, kind, sc]) => {
    const t = buildTree(kind, sc);
    t.position.set(tx, getTerrainHeight(tx, tz) - 0.18, tz);
    group.add(t);
  });

  // Grand cherry blossom framing pair beside the Rose Garden entrance arches
  const gateX = getPathX(24);
  [
    [gateX - 6.8, 22.8, 'blossom', 1.22],
    [gateX + 7.2, 23.2, 'blossom', 1.18],
    [POND_CENTER.x - POND_RX - 1.2, POND_CENTER.y + 1.4, 'blossom', 1.14],
  ].forEach(([tx, tz, kind, sc]) => {
    const t = buildTree(kind, sc);
    t.position.set(tx, getTerrainHeight(tx, tz) - 0.18, tz);
    group.add(t);
  });

  // Mature leafy grove trees framing rolling pink tulip & lavender valleys
  let placed = 0;
  let tries = 0;
  while (placed < quality.treeCount && tries < quality.treeCount * 6) {
    tries++;
    const side = rand() > 0.5 ? 1 : -1;
    const x = side * (9.5 + rand() * 30);
    const z = 28 - rand() * 84;
    if (getDistanceToPath(x, z) < 7.8) continue;
    if (getPondFactor(x, z) > 0.0) continue;
    if (z < -34 && Math.abs(x) < 18) continue;
    if (Math.hypot(x - BENCH_POS.x, z - BENCH_POS.z) < 6.2) continue;

    const r = rand();
    const kind = r > 0.62 ? 'blossom' : r > 0.3 ? 'leaf' : 'emerald';
    const tree = buildTree(kind, 0.85 + rand() * 0.72);
    tree.position.set(x, getTerrainHeight(x, z) - 0.22, z);
    tree.rotation.y = rand() * Math.PI * 2;
    group.add(tree);
    placed++;
  }

  return group;
}

/**
 * Dual romantic rose-draped garden arches & climbing rose trellises (Zone B).
 */
export function createGardenArch() {
  const group = new THREE.Group();
  group.name = 'gardenArch';
  const rand = createSeededRandom(8210);

  const ironMat = new THREE.MeshStandardMaterial({
    color: '#5a504e',
    roughness: 0.54,
    metalness: 0.42,
  });
  const leafCardTex = createFoliageCardTexture('emerald', 256);
  const leafCardMat = new THREE.MeshStandardMaterial({
    map: leafCardTex,
    alphaTest: 0.34,
    side: THREE.DoubleSide,
    roughness: 0.78,
    emissive: '#385c39',
    emissiveIntensity: 0.22,
  });
  const roseColors = ['#f6a2bd', '#facad8', '#fff8f6', '#ea729c', '#d85582'];

  // Delicate sculpted rosette cluster geometry (replaces chunky round balls!)
  const makeRosette = (hex) => {
    const r = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      color: hex,
      roughness: 0.48,
      emissive: hex,
      emissiveIntensity: 0.24,
      side: THREE.DoubleSide,
    });
    const pGeo = new THREE.CircleGeometry(0.11, 7);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const p = new THREE.Mesh(pGeo, mat);
      p.position.set(Math.cos(a) * 0.058, Math.sin(a) * 0.058, 0.015);
      p.rotation.x = 0.28;
      p.rotation.y = a;
      r.add(p);
    }
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.048, 7, 5),
      new THREE.MeshStandardMaterial({ color: hex, roughness: 0.42, emissive: hex, emissiveIntensity: 0.3 })
    );
    core.position.z = 0.028;
    r.add(core);
    return r;
  };
  const leafCardGeo = new THREE.PlaneGeometry(0.68, 0.62);

  function buildArchAt(zPos) {
    const aGroup = new THREE.Group();
    const x = getPathX(zPos);
    const y = getTerrainHeight(x, zPos);
    aGroup.position.set(x, y - 0.08, zPos);

    const archR = 2.75;
    const legH = 2.65;
    const createHalfPost = (offsetZ) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-archR, 0, offsetZ),
        new THREE.Vector3(-archR, legH, offsetZ),
        new THREE.Vector3(-archR * 0.7, legH + archR * 0.72, offsetZ),
        new THREE.Vector3(0, legH + archR, offsetZ),
        new THREE.Vector3(archR * 0.7, legH + archR * 0.72, offsetZ),
        new THREE.Vector3(archR, legH, offsetZ),
        new THREE.Vector3(archR, 0, offsetZ),
      ]);
      return new THREE.Mesh(
        new THREE.TubeGeometry(curve, 38, 0.055, 8, false),
        ironMat
      );
    };
    aGroup.add(createHalfPost(-0.34), createHalfPost(0.34));

    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      const angle = t * Math.PI;
      const rung = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.022, 0.7, 6),
        ironMat
      );
      rung.rotation.x = Math.PI / 2;
      rung.position.set(Math.cos(angle) * archR, legH + Math.sin(angle) * archR, 0);
      aGroup.add(rung);
    }

    // Airy alpha-painted vine leaf cards + delicate layered pink/white climbing rosettes
    for (let i = 0; i < 64; i++) {
      const angle = rand() * Math.PI;
      const sideZ = (rand() - 0.5) * 0.85;
      const onArch = i % 3 !== 0;
      const px = onArch
        ? Math.cos(angle) * (archR + (rand() - 0.5) * 0.22)
        : (rand() > 0.5 ? 1 : -1) * (archR + (rand() - 0.5) * 0.18);
      const py = onArch
        ? legH + Math.sin(angle) * (archR + (rand() - 0.5) * 0.18)
        : 0.4 + rand() * legH;

      const card = new THREE.Mesh(leafCardGeo, leafCardMat);
      card.position.set(px, py, sideZ);
      card.rotation.set((rand() - 0.5) * 1.4, rand() * Math.PI, (rand() - 0.5) * 1.0);
      card.scale.setScalar(0.72 + rand() * 0.42);
      aGroup.add(card);

      if (rand() > 0.28) {
        const rc = roseColors[Math.floor(rand() * roseColors.length)];
        const ros = makeRosette(rc);
        ros.position.set(
          px + (rand() - 0.5) * 0.24,
          py + (rand() - 0.5) * 0.22,
          sideZ + (rand() > 0.5 ? 0.18 : -0.18)
        );
        ros.rotation.set((rand() - 0.5) * 0.8, (rand() - 0.5) * 1.4, rand() * 3.14);
        ros.scale.setScalar(0.78 + rand() * 0.58);
        aGroup.add(ros);
      }
    }
    return aGroup;
  }

  // Primary entrance arch + romantic second rose arch framing the tulip vista
  group.add(buildArchAt(25.2));
  group.add(buildArchAt(18.0));

  // Flanking rose-covered lattice trellis panels connecting the two arches
  const woodMat = new THREE.MeshStandardMaterial({ color: '#ede4d6', roughness: 0.78 });
  [-1, 1].forEach((side) => {
    const zMid = 21.6;
    const tx = getPathX(zMid) + side * 3.8;
    const ty = getTerrainHeight(tx, zMid);
    const panel = new THREE.Group();
    panel.position.set(tx, ty, zMid);

    [-1.4, 1.4].forEach((dz) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.2, 0.11), woodMat);
      post.position.set(0, 1.1, dz);
      panel.add(post);
    });
    for (let r = 0; r < 4; r++) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 2.9), woodMat);
      rail.position.set(0, 0.55 + r * 0.52, 0);
      panel.add(rail);
    }
    for (let i = 0; i < 18; i++) {
      const pz = (rand() - 0.5) * 2.7;
      const py = 0.55 + rand() * 1.55;
      const lf = new THREE.Mesh(leafCardGeo, leafCardMat);
      lf.position.set((rand() - 0.5) * 0.2, py, pz);
      lf.rotation.set(0, Math.PI * 0.5 + (rand() - 0.5) * 0.6, rand() * 1.5);
      lf.scale.setScalar(0.68 + rand() * 0.38);
      panel.add(lf);
      if (rand() > 0.32) {
        const rc = roseColors[Math.floor(rand() * roseColors.length)];
        const ros = makeRosette(rc);
        ros.position.set(side < 0 ? 0.18 : -0.18, py + 0.05, pz);
        ros.rotation.y = side < 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        ros.scale.setScalar(0.8 + rand() * 0.45);
        panel.add(ros);
      }
    }
    group.add(panel);
  });

  return group;
}

/**
 * Small charming arched wooden garden bridge across the edge of the pond.
 */
export function createGardenBridge() {
  const group = new THREE.Group();
  group.name = 'gardenBridge';
  const woodTex = createWoodTexture(256);
  const woodMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    color: '#b08666',
    roughness: 0.78,
  });

  // Span right across the right-hand cove of the pond
  const bx = POND_CENTER.x + POND_RX * 0.45;
  const bz = POND_CENTER.y;
  group.position.set(bx, POND_WATER_Y + 0.14, bz);
  group.rotation.y = 0.22;

  const span = 5.4;
  const width = 1.65;
  const planks = 18;
  for (let i = 0; i < planks; i++) {
    const t = i / (planks - 1) - 0.5;
    const x = t * span;
    const archY = Math.cos(t * Math.PI) * 0.62;
    const plank = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.08, width),
      woodMat
    );
    plank.position.set(x, archY, 0);
    plank.rotation.z = Math.sin(t * Math.PI) * -0.34;
    plank.castShadow = true;
    plank.receiveShadow = true;
    group.add(plank);
  }

  // Graceful curved handrails + posts
  [-width * 0.48, width * 0.48].forEach((sideZ) => {
    const pts = [];
    for (let i = 0; i <= 6; i++) {
      const t = i / 6 - 0.5;
      const x = t * span;
      const archY = Math.cos(t * Math.PI) * 0.62;
      pts.push(new THREE.Vector3(x, archY + 0.88, sideZ));
      if (i % 2 === 0) {
        const post = new THREE.Mesh(
          new THREE.BoxGeometry(0.1, 0.92, 0.1),
          woodMat
        );
        post.position.set(x, archY + 0.45, sideZ);
        group.add(post);
      }
    }
    const rail = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.055, 6, false),
      woodMat
    );
    group.add(rail);
  });

  return group;
}

/**
 * Vintage glowing garden lanterns, mossy boulders, and low European wooden fencing.
 */
export function createGardenDetails(glowTexture) {
  const group = new THREE.Group();
  group.name = 'gardenDetails';
  const rand = createSeededRandom(4920);

  // 1. Warm Vintage Garden Lanterns lining the winding cobblestone path
  const ironMat = new THREE.MeshStandardMaterial({
    color: '#463f3d',
    roughness: 0.52,
    metalness: 0.45,
  });
  const glassMat = new THREE.MeshBasicMaterial({
    color: '#ffebd0',
  });

  const lanternSpots = [
    [getPathX(21.5) - 2.1, 21.5],
    [getPathX(12.5) + 2.2, 12.5],
    [getPathX(3.5) - 2.2, 3.5],
    [getPathX(-7.5) + 2.2, -7.5],
    [getPathX(-17.5) - 5.2, -17.5],
    [BENCH_POS.x - 1.65, BENCH_POS.z + 0.35], // glowing warmly beside the Love Letter bench!
  ];

  const lanternHalos = [];
  lanternSpots.forEach(([lx, lz]) => {
    const ly = getTerrainHeight(lx, lz);
    const l = new THREE.Group();
    l.position.set(lx, ly - 0.04, lz);

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.052, 2.05, 8), ironMat);
    pole.position.y = 1.02;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.04), ironMat);
    arm.position.set(0.14, 1.98, 0);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.14, 6), ironMat);
    cap.position.set(0.28, 1.92, 0);
    const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.22, 6), glassMat);
    bulb.position.set(0.28, 1.76, 0);

    const haloMat = new THREE.SpriteMaterial({
      map: glowTexture,
      color: '#ffd994',
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const halo = new THREE.Sprite(haloMat);
    halo.position.set(0.28, 1.76, 0);
    halo.scale.set(1.85, 1.85, 1.85);
    lanternHalos.push(halo);

    l.add(pole, arm, cap, bulb, halo);
    group.add(l);
  });

  // 2. Moss-covered decorative garden boulders (especially around the pond & bends)
  const stoneTex = createStoneTexture(256);
  const rockMat = new THREE.MeshStandardMaterial({
    map: stoneTex,
    color: '#9ca090',
    roughness: 0.9,
  });
  const rockGeo = new THREE.DodecahedronGeometry(0.5, 1);

  for (let i = 0; i < 24; i++) {
    let rx, rz;
    if (i < 12) {
      // Natural stone rim framing the pond shore
      const a = (i / 12) * Math.PI * 2 + rand() * 0.3;
      rx = POND_CENTER.x + Math.cos(a) * (POND_RX * (0.94 + rand() * 0.15));
      rz = POND_CENTER.y + Math.sin(a) * (POND_RZ * (0.94 + rand() * 0.15));
    } else {
      rx = (rand() - 0.5) * 44;
      rz = 26 - rand() * 64;
      if (getDistanceToPath(rx, rz) < 3.2) continue;
    }
    const ry = getTerrainHeight(rx, rz);
    const rock = new THREE.Mesh(rockGeo, rockMat);
    rock.position.set(rx, ry + 0.08, rz);
    rock.rotation.set(rand() * 1.4, rand() * Math.PI * 2, rand() * 1.4);
    const sc = 0.65 + rand() * 0.95;
    rock.scale.set(sc * (1.1 + rand() * 0.4), sc * (0.55 + rand() * 0.3), sc);
    rock.receiveShadow = true;
    group.add(rock);
  }

  // 3. Low charming European white-washed garden picket fence curving along the outer right meadow
  const fenceMat = new THREE.MeshStandardMaterial({
    color: '#f2eadc',
    roughness: 0.78,
  });
  const posts = 14;
  for (let i = 0; i < posts; i++) {
    const fz = 26 - i * 3.1;
    const fx = getPathX(fz) + 12.2 + Math.sin(i * 0.45) * 1.6;
    const fy = getTerrainHeight(fx, fz);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.95, 0.14), fenceMat);
    post.position.set(fx, fy + 0.44, fz);
    group.add(post);

    if (i < posts - 1) {
      const nz = 26 - (i + 1) * 3.1;
      const nx = getPathX(nz) + 12.2 + Math.sin((i + 1) * 0.45) * 1.6;
      const ny = getTerrainHeight(nx, nz);
      const mid = new THREE.Vector3((fx + nx) * 0.5, (fy + ny) * 0.5, (fz + nz) * 0.5);
      const len = Math.hypot(nx - fx, nz - fz);
      const ang = Math.atan2(nx - fx, nz - fz);
      [0.34, 0.72].forEach((rh) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, len + 0.1), fenceMat);
        rail.position.set(mid.x, mid.y + rh, mid.z);
        rail.rotation.y = ang;
        group.add(rail);
      });
    }
  }

  return {
    group,
    update(elapsed, fireflyVis) {
      lanternHalos.forEach((h, i) => {
        const flicker = 0.92 + Math.sin(elapsed * 3.1 + i * 2.2) * 0.08;
        h.material.opacity = (0.28 + fireflyVis * 0.48) * flicker;
        const sc = (1.6 + fireflyVis * 0.7) * flicker;
        h.scale.set(sc, sc, 1);
      });
    },
  };
}

/**
 * Handcrafted cedar & wrought-iron quiet garden bench overlooking the sunset valley.
 */
export function createGardenBench(quality) {
  const group = new THREE.Group();
  group.name = 'gardenBench';
  group.position.copy(BENCH_POS);
  group.rotation.y = -0.52;

  const woodTex = createWoodTexture(256);
  const woodMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    color: '#b88d6c',
    roughness: 0.72,
    emissive: '#4d3221',
    emissiveIntensity: 0.14,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: '#463f3d',
    roughness: 0.55,
    metalness: 0.42,
  });

  for (let i = 0; i < 4; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.055, 0.14), woodMat);
    slat.position.set(0, 0.52, -0.22 + i * 0.16);
    slat.castShadow = quality.enableShadows;
    slat.receiveShadow = true;
    group.add(slat);
  }
  for (let i = 0; i < 3; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.12, 0.045), woodMat);
    slat.position.set(0, 0.76 + i * 0.16, -0.32 - i * 0.035);
    slat.rotation.x = -0.22;
    slat.castShadow = quality.enableShadows;
    slat.receiveShadow = true;
    group.add(slat);
  }

  [-0.98, 0.98].forEach((lx) => {
    const frontLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.032, 0.52, 8), ironMat);
    frontLeg.position.set(lx, 0.26, 0.24);
    const backLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.032, 1.12, 8), ironMat);
    backLeg.position.set(lx, 0.55, -0.30);
    backLeg.rotation.x = -0.18;
    const cross = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.62), ironMat);
    cross.position.set(lx, 0.48, -0.02);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.04, 0.64), ironMat);
    arm.position.set(lx, 0.72, -0.04);
    group.add(frontLeg, backLeg, cross, arm);
  });

  // Resting cream wax-sealed envelope on the bench seat
  const envGroup = new THREE.Group();
  envGroup.position.set(0.32, 0.568, 0.02);
  envGroup.rotation.y = -0.28;
  const envelope = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.024, 0.25),
    new THREE.MeshStandardMaterial({
      color: '#fdf5e8',
      roughness: 0.7,
      emissive: '#ffe0a8',
      emissiveIntensity: 0.18,
    })
  );
  const seal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.034, 0.034, 0.014, 12),
    new THREE.MeshStandardMaterial({ color: '#cc5c72', roughness: 0.45 })
  );
  seal.position.y = 0.016;
  envGroup.add(envelope, seal);
  group.add(envGroup);

  return group;
}
