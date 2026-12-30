/**
 * Device-aware quality profiles & performance utilities
 */

export function detectQualityTier() {
  const width = window.innerWidth;
  const dpr = window.devicePixelRatio || 1;
  const cores = navigator.hardwareConcurrency || 4;
  const memory = navigator.deviceMemory || 4;
  const isMobile = width < 768;

  if (isMobile || memory <= 2 || cores <= 2) {
    return 'low';
  }
  if (width < 1100 || memory <= 4 || cores <= 4 || dpr < 1.25) {
    return 'medium';
  }
  return 'high';
}

export function getQualitySettings(tier = detectQualityTier()) {
  const profiles = {
    low: {
      tier: 'low',
      maxPixelRatio: 1.35,
      enableShadows: false,
      shadowMapSize: 512,
      enablePostProcessing: false,
      tulipCount: 1150,
      roseCount: 240,
      daisyCount: 260,
      hydrangeaCount: 95,
      lavenderCount: 380,
      cosmosCount: 240,
      lilyCount: 120,
      babysBreathCount: 180,
      wildflowerCount: 320,
      shrubCount: 70,
      grassCount: 3800,
      treeCount: 24,
      petalCount: 180,
      fireflyCount: 100,
      dustCount: 180,
      butterflyCount: 14,
      terrainSegments: 100,
      cloudCount: 12,
    },
    medium: {
      tier: 'medium',
      maxPixelRatio: 1.75,
      enableShadows: true,
      shadowMapSize: 1024,
      enablePostProcessing: true,
      tulipCount: 2300,
      roseCount: 440,
      daisyCount: 480,
      hydrangeaCount: 165,
      lavenderCount: 780,
      cosmosCount: 440,
      lilyCount: 220,
      babysBreathCount: 340,
      wildflowerCount: 580,
      shrubCount: 120,
      grassCount: 7600,
      treeCount: 36,
      petalCount: 300,
      fireflyCount: 160,
      dustCount: 320,
      butterflyCount: 20,
      terrainSegments: 132,
      cloudCount: 16,
    },
    high: {
      tier: 'high',
      maxPixelRatio: 2.0,
      enableShadows: true,
      shadowMapSize: 2048,
      enablePostProcessing: true,
      tulipCount: 3800,
      roseCount: 720,
      daisyCount: 760,
      hydrangeaCount: 240,
      lavenderCount: 1250,
      cosmosCount: 680,
      lilyCount: 340,
      babysBreathCount: 520,
      wildflowerCount: 920,
      shrubCount: 175,
      grassCount: 13500,
      treeCount: 46,
      petalCount: 420,
      fireflyCount: 220,
      dustCount: 460,
      butterflyCount: 28,
      terrainSegments: 160,
      cloudCount: 20,
    },
  };

  return profiles[tier] || profiles.medium;
}

/** Deterministic PRNG (Mulberry32) for repeatable natural world layouts */
export function createSeededRandom(seed = 20260401) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth 2D value noise & FBM for organic hills and flower clusters */
export function hash2D(ix, iz) {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

export function valueNoise2D(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);

  const a = hash2D(ix, iz);
  const b = hash2D(ix + 1, iz);
  const c = hash2D(ix, iz + 1);
  const d = hash2D(ix + 1, iz + 1);

  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

export function fbm2D(x, z, octaves = 4) {
  let value = 0;
  let amplitude = 0.5;
  let frequency = 1;
  for (let i = 0; i < octaves; i++) {
    value += amplitude * valueNoise2D(x * frequency, z * frequency);
    frequency *= 2.03;
    amplitude *= 0.5;
  }
  return value;
}

/** Clamp helper */
export const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Safe disposal helper for Three.js objects */
export function disposeObject(obj) {
  if (!obj) return;
  obj.traverse((child) => {
    if (child.geometry) {
      child.geometry.dispose();
    }
    if (child.material) {
      const mats = Array.isArray(child.material)
        ? child.material
        : [child.material];
      mats.forEach((m) => {
        Object.keys(m).forEach((key) => {
          const val = m[key];
          if (val && typeof val === 'object' && typeof val.dispose === 'function') {
            val.dispose();
          }
        });
        m.dispose();
      });
    }
  });
}
