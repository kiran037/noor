import * as THREE from 'three';

/**
 * High-craft procedural CanvasTexture factory for Project NOOR.
 * Keeps all textures local, fast, reusable, and artistically cohesive.
 */

export function createSoftGlowTexture(
  size = 128,
  inner = 'rgba(255,244,218,1)',
  mid = 'rgba(255,214,165,0.45)'
) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, inner);
  grad.addColorStop(0.28, mid);
  grad.addColorStop(0.62, 'rgba(255,196,158,0.12)');
  grad.addColorStop(1.0, 'rgba(255,190,150,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createBokehTexture(size = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size / 2;
  const grad = ctx.createRadialGradient(
    half,
    half,
    half * 0.08,
    half,
    half,
    half * 0.94
  );
  grad.addColorStop(0.0, 'rgba(255,250,236,0.52)');
  grad.addColorStop(0.62, 'rgba(255,232,196,0.28)');
  grad.addColorStop(0.84, 'rgba(255,242,218,0.48)');
  grad.addColorStop(1.0, 'rgba(255,242,218,0.0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(half, half, half * 0.94, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createCloudTexture(width = 512, height = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, width, height);

  const puffs = [
    { x: 0.22, y: 0.62, r: 0.19, a: 0.34 },
    { x: 0.36, y: 0.48, r: 0.24, a: 0.48 },
    { x: 0.50, y: 0.40, r: 0.27, a: 0.58 },
    { x: 0.64, y: 0.50, r: 0.22, a: 0.46 },
    { x: 0.78, y: 0.62, r: 0.18, a: 0.32 },
    { x: 0.43, y: 0.64, r: 0.21, a: 0.42 },
    { x: 0.58, y: 0.64, r: 0.20, a: 0.40 },
  ];

  for (const p of puffs) {
    const cx = p.x * width;
    const cy = p.y * height;
    const rad = p.r * width * 0.58;
    const grad = ctx.createRadialGradient(
      cx,
      cy - rad * 0.18,
      rad * 0.05,
      cx,
      cy,
      rad
    );
    grad.addColorStop(0.0, `rgba(255, 252, 246, ${p.a})`);
    grad.addColorStop(0.55, `rgba(252, 236, 224, ${p.a * 0.62})`);
    grad.addColorStop(1.0, 'rgba(252, 224, 212, 0.0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Airy painterly alpha-cutout foliage & cherry blossom cluster texture.
 * Replaces solid blobby sphere trees with lush, dappled botanical canopies.
 */
export function createFoliageCardTexture(type = 'leaf', size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const half = size * 0.5;
  let seed = type === 'blossom' ? 9123 : type === 'emerald' ? 4411 : 7731;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  if (type === 'blossom') {
    // Soft cherry blossom twig clusters with individual 5-petal blooms
    const palettes = [
      ['#fff5f8', '#fbd3df'],
      ['#ffe4ed', '#f4a9c2'],
      ['#ffd1e0', '#e989ac'],
      ['#fffafd', '#f9c2d4'],
    ];
    for (let i = 0; i < 68; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = Math.pow(rand(), 0.62) * (size * 0.37);
      const cx = half + Math.cos(ang) * dist;
      const cy = half + Math.sin(ang) * dist * 0.88;
      const pr = 9 + rand() * 14;
      const pal = palettes[Math.floor(rand() * palettes.length)];
      const rot = rand() * Math.PI * 2;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot);
      for (let p = 0; p < 5; p++) {
        ctx.save();
        ctx.rotate((p / 5) * Math.PI * 2);
        const pg = ctx.createRadialGradient(0, -pr * 0.65, 1, 0, -pr * 0.55, pr);
        pg.addColorStop(0, pal[0]);
        pg.addColorStop(1, pal[1]);
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.ellipse(0, -pr * 0.56, pr * 0.44, pr * 0.62, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      // Tiny rose-gold stamen center
      ctx.fillStyle = '#f6b8c4';
      ctx.beginPath();
      ctx.arc(0, 0, pr * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else {
    // Layered fresh spring leaf frond cluster (sunlit tips, deeper base leaves)
    const greens =
      type === 'emerald'
        ? ['#47783e', '#5d924b', '#76ad57', '#94c468', '#689e52']
        : ['#528244', '#6ba052', '#86b960', '#a6cf6f', '#77ac58'];

    for (let i = 0; i < 82; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = Math.pow(rand(), 0.65) * (size * 0.39);
      const cx = half + Math.cos(ang) * dist;
      const cy = half + Math.sin(ang) * dist * 0.86;
      const lw = 11 + rand() * 14;
      const ll = 19 + rand() * 22;
      const col = greens[Math.floor(rand() * greens.length)];

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(ang + (rand() - 0.5) * 1.4);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(0, -ll * 0.5);
      ctx.quadraticCurveTo(lw * 0.85, 0, 0, ll * 0.5);
      ctx.quadraticCurveTo(-lw * 0.85, 0, 0, -ll * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Rich painterly tiled spring meadow texture (eliminates flat muddy ground!).
 */
export function createMeadowGroundTexture(size = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Fresh sunlit base green
  ctx.fillStyle = '#5e8846';
  ctx.fillRect(0, 0, size, size);

  let seed = 202612;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Soft mossy patches
  for (let i = 0; i < 240; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 14 + rand() * 44;
    const bright = rand() > 0.45;
    const col = bright
      ? `rgba(128, 168, 78, ${0.12 + rand() * 0.14})`
      : `rgba(62, 98, 46, ${0.14 + rand() * 0.14})`;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(90,130,65,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine grassy stroke texture
  for (let i = 0; i < 2400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 4 + rand() * 9;
    const tilt = (rand() - 0.5) * 0.7;
    ctx.strokeStyle =
      rand() > 0.42
        ? `rgba(148, 186, 92, ${0.22 + rand() * 0.2})`
        : `rgba(58, 92, 44, ${0.22 + rand() * 0.18})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.sin(tilt) * len, y - Math.cos(tilt) * len);
    ctx.stroke();
  }

  // Delicate fallen pink blossom & cream petal flecks for Keukenhof magic
  const flecks = ['#f9c5d5', '#fce0e8', '#fff7ef', '#f3a4be'];
  for (let i = 0; i < 95; i++) {
    ctx.fillStyle = flecks[Math.floor(rand() * flecks.length)];
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.ellipse(
      rand() * size,
      rand() * size,
      2.2 + rand() * 2.8,
      1.3 + rand() * 1.4,
      rand() * Math.PI,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(18, 18);
  tex.anisotropy = 4;
  return tex;
}

export function createButterflyWingTexture(
  primary = '#ffe7cc',
  accent = '#f5a9bc',
  edge = '#6c4f5a'
) {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(6, 58);
  ctx.bezierCurveTo(18, 12, 92, 6, 118, 34);
  ctx.bezierCurveTo(126, 54, 102, 70, 74, 72);
  ctx.bezierCurveTo(96, 86, 94, 116, 62, 120);
  ctx.bezierCurveTo(32, 122, 12, 92, 6, 58);
  ctx.closePath();

  const grad = ctx.createRadialGradient(26, 56, 4, 66, 64, 96);
  grad.addColorStop(0.0, '#fffaf2');
  grad.addColorStop(0.35, primary);
  grad.addColorStop(0.75, accent);
  grad.addColorStop(1.0, edge);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,250,240,0.45)';
  ctx.lineWidth = 1.6;
  const veins = [
    [12, 58, 96, 32],
    [14, 58, 106, 52],
    [16, 62, 76, 70],
    [14, 66, 76, 96],
    [12, 68, 56, 112],
  ];
  for (const [x1, y1, x2, y2] of veins) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo((x1 + x2) * 0.5, (y1 + y2) * 0.5 - 4, x2, y2);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(255,248,232,0.62)';
  ctx.beginPath();
  ctx.arc(98, 32, 3.2, 0, Math.PI * 2);
  ctx.arc(105, 44, 2.5, 0, Math.PI * 2);
  ctx.arc(72, 106, 2.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createStoneTexture(size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ece2d3';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 650; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 1 + Math.random() * 5.5;
    const v = 205 + Math.floor(Math.random() * 44);
    ctx.fillStyle = `rgba(${v}, ${v - 9}, ${v - 20}, ${0.09 + Math.random() * 0.14})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft mossy flecks along natural stone edges
  for (let i = 0; i < 75; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 1 + Math.random() * 3.8;
    ctx.fillStyle = `rgba(116, 152, 86, ${0.12 + Math.random() * 0.14})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createWoodTexture(size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#926b4e';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    const wave = Math.sin(y * 0.11) * 14 + Math.sin(y * 0.03) * 8;
    const shade = 122 + Math.sin((y + wave) * 0.24) * 16 + (Math.random() - 0.5) * 6;
    ctx.fillStyle = `rgb(${Math.floor(shade + 24)}, ${Math.floor(shade - 4)}, ${Math.floor(shade - 26)})`;
    ctx.fillRect(0, y, size, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createPaperGrainTexture(size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#faf5ec';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 228 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgba(${v}, ${v - 7}, ${v - 16}, 0.28)`;
    ctx.fillRect(x, y, 2, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
