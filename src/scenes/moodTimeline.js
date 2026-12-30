import * as THREE from 'three';

/**
 * Vibrant, sunlit Keukenhof golden-hour lighting timeline.
 * Keeps pink tulips richly pink, greenery lush spring-emerald,
 * and shadows luminous & soft — zero muddy darkness or blown-out white!
 */

const MOOD_STOPS = [
  {
    t: 0.0, // Soft Rose-Gold Dawn
    skyTop: new THREE.Color('#4a4e7c'),
    skyMid: new THREE.Color('#cda0be'),
    skyHorizon: new THREE.Color('#fad6cb'),
    sunColor: new THREE.Color('#ffebdc'),
    sunDir: new THREE.Vector3(0.06, 0.16, -0.98).normalize(),
    sunIntensity: 0.68,
    sunScaleBoost: 0.12,
    fogColor: new THREE.Color('#e6cfd2'),
    fogDensity: 0.0115,
    dirColor: new THREE.Color('#ffeedd'),
    dirIntensity: 2.15,
    hemiSky: new THREE.Color('#f4e2ee'),
    hemiGround: new THREE.Color('#5a8654'),
    hemiIntensity: 1.54,
    cloudTint: new THREE.Color('#ffeff2'),
    ridgeNear: new THREE.Color('#958aa8'),
    ridgeMid: new THREE.Color('#8881a4'),
    ridgeFar: new THREE.Color('#77739a'),
    godRayOpacity: 0.036,
    fireflyVis: 0.28,
  },
  {
    t: 0.20, // Dreamy Pastel Spring Golden Hour — Peak Blush & Rose Tulip Vibrancy
    skyTop: new THREE.Color('#6a96c4'),
    skyMid: new THREE.Color('#c2d3e8'),
    skyHorizon: new THREE.Color('#fae8e2'),
    sunColor: new THREE.Color('#fff1e2'),
    sunDir: new THREE.Vector3(0.28, 0.36, -0.89).normalize(),
    sunIntensity: 0.6,
    sunScaleBoost: 0.0,
    fogColor: new THREE.Color('#e4e0e2'),
    fogDensity: 0.0082,
    dirColor: new THREE.Color('#fff4e8'),
    dirIntensity: 2.25,
    hemiSky: new THREE.Color('#eef0fa'),
    hemiGround: new THREE.Color('#5d8f52'),
    hemiIntensity: 1.65,
    cloudTint: new THREE.Color('#fff9fa'),
    ridgeNear: new THREE.Color('#a4afc0'),
    ridgeMid: new THREE.Color('#b6bfcf'),
    ridgeFar: new THREE.Color('#c8ceda'),
    godRayOpacity: 0.038,
    fireflyVis: 0.14,
  },
  {
    t: 0.43, // Soft Rose & Warm Gold Horizon Revelation
    skyTop: new THREE.Color('#5c4b7a'),
    skyMid: new THREE.Color('#df9aad'),
    skyHorizon: new THREE.Color('#fbd0b2'),
    sunColor: new THREE.Color('#ffe8ca'),
    sunDir: new THREE.Vector3(0.0, 0.13, -0.99).normalize(),
    sunIntensity: 0.72,
    sunScaleBoost: 0.34,
    fogColor: new THREE.Color('#e8c7c4'),
    fogDensity: 0.0086,
    dirColor: new THREE.Color('#ffe4ce'),
    dirIntensity: 2.15,
    hemiSky: new THREE.Color('#f8d5de'),
    hemiGround: new THREE.Color('#5c7f50'),
    hemiIntensity: 1.5,
    cloudTint: new THREE.Color('#ffeaeb'),
    ridgeNear: new THREE.Color('#9c8396'),
    ridgeMid: new THREE.Color('#ac8d9d'),
    ridgeFar: new THREE.Color('#bc9ba6'),
    godRayOpacity: 0.048,
    fireflyVis: 0.38,
  },
  {
    t: 0.63, // Enchanted Cherry Blossom Clearing
    skyTop: new THREE.Color('#504274'),
    skyMid: new THREE.Color('#c489a8'),
    skyHorizon: new THREE.Color('#f6c4be'),
    sunColor: new THREE.Color('#ffe2cc'),
    sunDir: new THREE.Vector3(-0.14, 0.13, -0.98).normalize(),
    sunIntensity: 0.66,
    sunScaleBoost: 0.22,
    fogColor: new THREE.Color('#d2b2be'),
    fogDensity: 0.01,
    dirColor: new THREE.Color('#ffe0d2'),
    dirIntensity: 2.08,
    hemiSky: new THREE.Color('#e8cae0'),
    hemiGround: new THREE.Color('#53774c'),
    hemiIntensity: 1.48,
    cloudTint: new THREE.Color('#f8dbe0'),
    ridgeNear: new THREE.Color('#837494'),
    ridgeMid: new THREE.Color('#74678a'),
    ridgeFar: new THREE.Color('#645a7d'),
    godRayOpacity: 0.04,
    fireflyVis: 0.78,
  },
  {
    t: 0.775, // Quiet Bench Under Sakura Canopy
    skyTop: new THREE.Color('#3f3762'),
    skyMid: new THREE.Color('#aa7898'),
    skyHorizon: new THREE.Color('#f2bca8'),
    sunColor: new THREE.Color('#ffdfbc'),
    sunDir: new THREE.Vector3(0.18, 0.1, -0.98).normalize(),
    sunIntensity: 0.64,
    sunScaleBoost: 0.26,
    fogColor: new THREE.Color('#c2a0ae'),
    fogDensity: 0.0105,
    dirColor: new THREE.Color('#ffd8c2'),
    dirIntensity: 1.98,
    hemiSky: new THREE.Color('#debed8'),
    hemiGround: new THREE.Color('#4a6944'),
    hemiIntensity: 1.42,
    cloudTint: new THREE.Color('#f4d2d6'),
    ridgeNear: new THREE.Color('#746584'),
    ridgeMid: new THREE.Color('#655878'),
    ridgeFar: new THREE.Color('#564b6d'),
    godRayOpacity: 0.036,
    fireflyVis: 0.92,
  },
  {
    t: 1.0, // Soft Blush-Gold Finale Paradise (Guarvi — I love you.)
    skyTop: new THREE.Color('#584a7a'),
    skyMid: new THREE.Color('#d894a4'),
    skyHorizon: new THREE.Color('#fbd0b6'),
    sunColor: new THREE.Color('#ffe8ca'),
    sunDir: new THREE.Vector3(0.0, 0.17, -0.98).normalize(),
    sunIntensity: 0.72,
    sunScaleBoost: 0.34,
    fogColor: new THREE.Color('#e6c4c0'),
    fogDensity: 0.008,
    dirColor: new THREE.Color('#ffe4cc'),
    dirIntensity: 2.2,
    hemiSky: new THREE.Color('#f8d6de'),
    hemiGround: new THREE.Color('#5e8252'),
    hemiIntensity: 1.56,
    cloudTint: new THREE.Color('#ffecef'),
    ridgeNear: new THREE.Color('#978098'),
    ridgeMid: new THREE.Color('#a68ca2'),
    ridgeFar: new THREE.Color('#b69aa9'),
    godRayOpacity: 0.044,
    fireflyVis: 0.7,
  },
];

export function createMoodState() {
  return {
    skyTop: new THREE.Color(),
    skyMid: new THREE.Color(),
    skyHorizon: new THREE.Color(),
    sunColor: new THREE.Color(),
    sunDir: new THREE.Vector3(0, 0.15, -0.98),
    sunIntensity: 0.7,
    sunScaleBoost: 0,
    fogColor: new THREE.Color(),
    fogDensity: 0.01,
    dirColor: new THREE.Color(),
    dirIntensity: 2.2,
    hemiSky: new THREE.Color(),
    hemiGround: new THREE.Color(),
    hemiIntensity: 1.5,
    cloudTint: new THREE.Color(),
    ridgeNear: new THREE.Color(),
    ridgeMid: new THREE.Color(),
    ridgeFar: new THREE.Color(),
    godRayOpacity: 0.045,
    fireflyVis: 0.4,
  };
}

export function sampleMood(progress, out) {
  const t = Math.max(0, Math.min(1, progress));
  let a = MOOD_STOPS[0];
  let b = MOOD_STOPS[MOOD_STOPS.length - 1];

  for (let i = 0; i < MOOD_STOPS.length - 1; i++) {
    if (t >= MOOD_STOPS[i].t && t <= MOOD_STOPS[i + 1].t) {
      a = MOOD_STOPS[i];
      b = MOOD_STOPS[i + 1];
      break;
    }
  }

  const span = Math.max(0.0001, b.t - a.t);
  const f = (t - a.t) / span;
  const s = f * f * (3 - 2 * f);

  out.skyTop.copy(a.skyTop).lerp(b.skyTop, s);
  out.skyMid.copy(a.skyMid).lerp(b.skyMid, s);
  out.skyHorizon.copy(a.skyHorizon).lerp(b.skyHorizon, s);
  out.sunColor.copy(a.sunColor).lerp(b.sunColor, s);
  out.sunDir.copy(a.sunDir).lerp(b.sunDir, s).normalize();
  out.sunIntensity = THREE.MathUtils.lerp(a.sunIntensity, b.sunIntensity, s);
  out.sunScaleBoost = THREE.MathUtils.lerp(a.sunScaleBoost, b.sunScaleBoost, s);
  out.fogColor.copy(a.fogColor).lerp(b.fogColor, s);
  out.fogDensity = THREE.MathUtils.lerp(a.fogDensity, b.fogDensity, s);
  out.dirColor.copy(a.dirColor).lerp(b.dirColor, s);
  out.dirIntensity = THREE.MathUtils.lerp(a.dirIntensity, b.dirIntensity, s);
  out.hemiSky.copy(a.hemiSky).lerp(b.hemiSky, s);
  out.hemiGround.copy(a.hemiGround).lerp(b.hemiGround, s);
  out.hemiIntensity = THREE.MathUtils.lerp(a.hemiIntensity, b.hemiIntensity, s);
  out.cloudTint.copy(a.cloudTint).lerp(b.cloudTint, s);
  out.ridgeNear.copy(a.ridgeNear).lerp(b.ridgeNear, s);
  out.ridgeMid.copy(a.ridgeMid).lerp(b.ridgeMid, s);
  out.ridgeFar.copy(a.ridgeFar).lerp(b.ridgeFar, s);
  out.godRayOpacity = THREE.MathUtils.lerp(a.godRayOpacity, b.godRayOpacity, s);
  out.fireflyVis = THREE.MathUtils.lerp(a.fireflyVis, b.fireflyVis, s);
  return out;
}
