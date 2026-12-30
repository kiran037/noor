import * as THREE from 'three';
import { createPaperGrainTexture } from '../utils/textures.js';
import { smoothstep } from '../utils/performance.js';

/**
 * Floating 3D Polaroid-inspired photograph gallery.
 * Automatically probes `public/images/girlfriend/photo-01.jpg ... photo-08.jpg`
 * (gracefully skipping any missing files).
 * Smoothly interpolates between:
 *   - Sunrise Revelation Arc (floating out of the golden horizon)
 *   - Finale Sky Crown (panoramic halo above the glowing garden)
 */

function resolveUrl(relPath) {
  const base = import.meta.env.BASE_URL || './';
  const cleanBase = base.endsWith('/') ? base : `${base}/`;
  const cleanRel = relPath.startsWith('/') ? relPath.slice(1) : relPath;
  return `${cleanBase}${cleanRel}`;
}

function loadImageIfExists(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/** Draw image with clean aspect-cover crop into crisp texture canvas */
function createPhotoTexture(img, targetW = 768, targetH = 920) {
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');

  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const srcRatio = iw / Math.max(ih, 1);
  const dstRatio = targetW / targetH;

  let sx = 0, sy = 0, sw = iw, sh = ih;
  if (srcRatio > dstRatio) {
    sw = ih * dstRatio;
    sx = (iw - sw) * 0.5;
  } else {
    sh = iw / dstRatio;
    sy = (ih - sh) * 0.5;
  }

  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);

  // Subtle warm filmic vignette edge
  const grad = ctx.createRadialGradient(
    targetW * 0.5, targetH * 0.5, targetW * 0.25,
    targetW * 0.5, targetH * 0.5, targetW * 0.78
  );
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(32,20,16,0.16)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, targetW, targetH);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export async function createPhotoGallery(photoConfig, isMobile = false, onProgress = null) {
  const group = new THREE.Group();
  group.name = 'photoGallery';

  const paperTex = createPaperGrainTexture(256);
  const frameMat = new THREE.MeshStandardMaterial({
    map: paperTex,
    color: '#fdf9f2',
    roughness: 0.78,
    metalness: 0.02,
    emissive: '#ffdfbe',
    emissiveIntensity: 0.1,
    transparent: true,
    opacity: 0,
  });

  const loadedPhotos = [];
  const urls = photoConfig.filenames.map((name) => ({
    name,
    url: resolveUrl(`${photoConfig.basePath}${name}`),
    caption: photoConfig.captions?.[name] || '',
  }));

  const totalUrls = urls.length;
  let completedCount = 0;
  onProgress?.(0, totalUrls);

  const results = await Promise.all(
    urls.map(async (item) => {
      const img = await loadImageIfExists(item.url);
      completedCount += 1;
      onProgress?.(completedCount, totalUrls);
      return img ? { ...item, img } : null;
    })
  );

  results.filter(Boolean).forEach((item) => loadedPhotos.push(item));

  const frames = [];
  const hitTargets = [];

  const frameW = isMobile ? 2.05 : 2.55;
  const frameH = isMobile ? 2.58 : 3.2;
  const photoW = frameW * 0.86;
  const photoH = frameH * 0.77;
  const cardGeo = new THREE.BoxGeometry(frameW, frameH, 0.055);
  const photoGeo = new THREE.PlaneGeometry(photoW, photoH);
  const trimGeo = new THREE.PlaneGeometry(frameW + 0.12, frameH + 0.12);

  const count = loadedPhotos.length;

  loadedPhotos.forEach((photo, i) => {
    const tex = createPhotoTexture(photo.img);
    const holder = new THREE.Group();

    const perFrameMat = frameMat.clone();
    const card = new THREE.Mesh(cardGeo, perFrameMat);
    holder.add(card);

    const imgMat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0,
      toneMapped: false,
    });
    const imgMesh = new THREE.Mesh(photoGeo, imgMat);
    imgMesh.position.set(0, frameH * 0.055, 0.032);
    holder.add(imgMesh);

    // Delicate soft warm back glow halo rim
    const glowMat = new THREE.MeshBasicMaterial({
      color: '#ffe3bd',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const glow = new THREE.Mesh(trimGeo, glowMat);
    glow.position.z = -0.04;
    holder.add(glow);

    // Compute Sunrise Revelation Arc positions (comfortably centered & unclipped)
    const t = count > 1 ? i / (count - 1) : 0.5;
    const arcSpan = isMobile ? 1.05 : 1.38;
    const angle = (t - 0.5) * arcSpan;
    const arcRadius = isMobile ? 11.2 : 14.8;
    const sunriseCenterZ = -13.5;
    const sunrisePos = new THREE.Vector3(
      Math.sin(angle) * arcRadius,
      8.2 + Math.cos(angle * 1.4) * 1.15 + (i % 2 === 0 ? 0.65 : -0.65),
      sunriseCenterZ - Math.cos(angle) * (isMobile ? 7.8 : 9.4)
    );

    // Compute Golden Hour Finale Sky Crown positions (Act V, grand wide crescent)
    const fSpan = isMobile ? 1.15 : 1.55;
    const fAngle = (t - 0.5) * fSpan;
    const fRadius = isMobile ? 14.5 : 21.0;
    const finalePos = new THREE.Vector3(
      Math.sin(fAngle) * fRadius,
      9.4 + Math.cos(fAngle * 1.5) * 2.0 + (i % 2) * 1.0,
      -24.0 - Math.cos(fAngle) * 10.5
    );

    // Starting emergence point tucked deep inside the glowing sun horizon
    const emergeStart = new THREE.Vector3(0, 6.2, -52);

    const rotZ = (t - 0.5) * -0.14 + (i % 2 === 0 ? 0.045 : -0.045);

    holder.userData = {
      type: 'photoFrame',
      index: i,
      photo,
      sunrisePos,
      finalePos,
      emergeStart,
      baseRotY: -angle * 0.52,
      baseRotZ: rotZ,
      finaleRotY: -fAngle * 0.42,
      perFrameMat,
      imgMat,
      glowMat,
      phase: i * 1.17,
      hoverMix: 0,
    };

    card.userData = { photoFrameGroup: holder };
    imgMesh.userData = { photoFrameGroup: holder };
    hitTargets.push(card, imgMesh);

    holder.visible = false;
    group.add(holder);
    frames.push(holder);
  });

  const tmpPos = new THREE.Vector3();

  function update(elapsed, dt, scrollProgress, hoveredFrame = null) {
    if (!frames.length) return;

    // Visibility windows:
    // Sunrise reveal: enters smoothly from 0.27 -> 0.56
    // Softly dims/drifts upward during Memory Clearing & Letter (0.58 -> 0.80)
    // Returns gloriously for Finale Crown (0.81 -> 1.0)
    const sunriseReveal = smoothstep(0.28, 0.40, scrollProgress);
    const sunriseExit = 1.0 - smoothstep(0.54, 0.65, scrollProgress);
    const finaleReveal = smoothstep(0.81, 0.94, scrollProgress);

    const overallVis = Math.max(sunriseReveal * sunriseExit, finaleReveal);
    const toFinaleBlend = smoothstep(0.68, 0.84, scrollProgress);

    for (let i = 0; i < frames.length; i++) {
      const f = frames[i];
      const ud = f.userData;

      // Stagger each frame emerging from the golden sunlight one by one
      const staggerStart = 0.28 + i * 0.016;
      const staggerIn = smoothstep(staggerStart, staggerStart + 0.095, scrollProgress);
      const localVis = Math.max(staggerIn * sunriseExit, finaleReveal);

      f.visible = localVis > 0.01;
      if (!f.visible) continue;

      const isHovered = hoveredFrame === f;
      ud.hoverMix += ((isHovered ? 1 : 0) - ud.hoverMix) * Math.min(1, dt * 6);

      // Blend target anchor between Sunrise Arc and Finale Sky Crown
      tmpPos.copy(ud.emergeStart).lerp(ud.sunrisePos, staggerIn);
      if (toFinaleBlend > 0) {
        tmpPos.lerp(ud.finalePos, toFinaleBlend);
      }

      // Gentle buoyant breathing drift
      const floatY = Math.sin(elapsed * 0.72 + ud.phase) * 0.22;
      const floatX = Math.cos(elapsed * 0.45 + ud.phase) * 0.08;
      f.position.set(tmpPos.x + floatX, tmpPos.y + floatY, tmpPos.z);

      // Subtle rotation into view + gentle hover straighten
      const spinIn = (1.0 - staggerIn) * (i % 2 === 0 ? 0.55 : -0.55);
      const targetRotY =
        THREE.MathUtils.lerp(ud.baseRotY, ud.finaleRotY, toFinaleBlend) *
          (1.0 - ud.hoverMix * 0.45) +
        spinIn;
      const targetRotZ =
        ud.baseRotZ * (1.0 - ud.hoverMix) +
        Math.sin(elapsed * 0.5 + ud.phase) * 0.025;
      f.rotation.set(
        Math.cos(elapsed * 0.6 + ud.phase) * 0.025,
        targetRotY,
        targetRotZ
      );

      const scale =
        (0.76 + 0.24 * staggerIn) *
        (1.0 + toFinaleBlend * 0.22) *
        (1.0 + ud.hoverMix * 0.085);
      f.scale.setScalar(scale);

      ud.perFrameMat.opacity = localVis * 0.96;
      ud.imgMat.opacity = localVis;
      ud.glowMat.opacity =
        localVis * (0.14 + ud.hoverMix * 0.28) * Math.max(0.4, overallVis);
    }
  }

  return { group, frames, hitTargets, loadedPhotos, update };
}
