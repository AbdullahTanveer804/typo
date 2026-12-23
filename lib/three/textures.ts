import * as THREE from 'three';

function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  isColor = true,
  anisotropy = 4,
): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = repeatX > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  texture.wrapT = repeatY > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.anisotropy = anisotropy;
  if (isColor) {
    texture.colorSpace = THREE.SRGBColorSpace;
  }
  texture.needsUpdate = true;
  return texture;
}

export interface WoodTextureOptions {
  base?: string;
  grainDark?: string;
  grainLight?: string;
  planks?: number;
  repeatX?: number;
  repeatY?: number;
  seed?: number;
}

export function createWoodTexture(options: WoodTextureOptions = {}): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const {
    base = '#4a3120',
    grainDark = '#291a10',
    grainLight = '#63432c',
    planks = 6,
    repeatX = 1,
    repeatY = 1,
    seed = 42,
  } = options;

  const size = 512;
  const rng = createRng(seed);

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  const plankHeight = size / planks;

  for (let p = 0; p < planks; p++) {
    const y0 = p * plankHeight;
    // Slight per-plank tonal variation
    const toneShift = (rng() - 0.5) * 0.16;
    ctx.fillStyle =
      toneShift > 0
        ? `rgba(210, 165, 115, ${toneShift})`
        : `rgba(18, 10, 5, ${-toneShift})`;
    ctx.fillRect(0, y0, size, plankHeight);

    // Fine wood grain fibers
    for (let i = 0; i < 65; i++) {
      const gy = y0 + rng() * plankHeight;
      const amp = 1 + rng() * 3.5;
      const freq = 0.008 + rng() * 0.015;
      const phase = rng() * Math.PI * 2;
      const isDark = rng() > 0.35;

      ctx.strokeStyle = isDark ? grainDark : grainLight;
      ctx.globalAlpha = isDark ? 0.18 + rng() * 0.25 : 0.12 + rng() * 0.18;
      ctx.lineWidth = 0.8 + rng() * 1.8;
      ctx.beginPath();

      bCtx.strokeStyle = isDark ? '#585858' : '#a2a2a2';
      bCtx.globalAlpha = 0.28;
      bCtx.lineWidth = 1;
      bCtx.beginPath();

      for (let x = 0; x <= size; x += 12) {
        const yy = gy + Math.sin(x * freq + phase) * amp;
        if (x === 0) {
          ctx.moveTo(x, yy);
          bCtx.moveTo(x, yy);
        } else {
          ctx.lineTo(x, yy);
          bCtx.lineTo(x, yy);
        }
      }
      ctx.stroke();
      bCtx.stroke();
    }

    ctx.globalAlpha = 1;
    bCtx.globalAlpha = 1;

    // Subtle knot
    if (rng() > 0.62) {
      const kx = 40 + rng() * (size - 80);
      const ky = y0 + plankHeight * (0.25 + rng() * 0.5);
      const rx = 10 + rng() * 14;
      const ry = 4 + rng() * 5;
      const grad = ctx.createRadialGradient(kx, ky, 1, kx, ky, rx);
      grad.addColorStop(0, 'rgba(20, 11, 6, 0.55)');
      grad.addColorStop(0.6, 'rgba(42, 26, 14, 0.2)');
      grad.addColorStop(1, 'rgba(42, 26, 14, 0)');
      ctx.save();
      ctx.translate(kx, ky);
      ctx.scale(1, ry / rx);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Plank seam
    ctx.fillStyle = 'rgba(14, 8, 4, 0.65)';
    ctx.fillRect(0, y0, size, 2);
    bCtx.fillStyle = '#202020';
    bCtx.fillRect(0, y0, size, 2);
  }

  // Subtle surface scratches & wear for lived-in desk look
  for (let i = 0; i < 40; i++) {
    const sx = rng() * size;
    const sy = rng() * size;
    const len = 8 + rng() * 35;
    const ang = (rng() - 0.5) * 0.5;
    ctx.strokeStyle = 'rgba(220, 190, 145, 0.08)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
    ctx.stroke();
  }

  return {
    map: finalizeTexture(colorCanvas, repeatX, repeatY, true),
    bumpMap: finalizeTexture(bumpCanvas, repeatX, repeatY, false),
  };
}

export function createPlasterWallTexture(seed = 101): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const rng = createRng(seed);

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  ctx.fillStyle = '#3c4034'; // Aged olive-charcoal WWII plaster
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Mottled damp/aged plaster clouds
  for (let i = 0; i < 220; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 18 + rng() * 68;
    const warm = rng() > 0.45;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(
      0,
      warm ? 'rgba(98, 92, 68, 0.14)' : 'rgba(26, 28, 22, 0.16)',
    );
    grad.addColorStop(1, 'rgba(60, 64, 52, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    const bGrad = bCtx.createRadialGradient(x, y, 0, x, y, r * 0.7);
    bGrad.addColorStop(
      0,
      warm ? 'rgba(170,170,170,0.18)' : 'rgba(90,90,90,0.18)',
    );
    bGrad.addColorStop(1, 'rgba(128,128,128,0)');
    bCtx.fillStyle = bGrad;
    bCtx.beginPath();
    bCtx.arc(x, y, r * 0.7, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Fine plaster speckles
  for (let i = 0; i < 3200; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const alpha = 0.04 + rng() * 0.08;
    ctx.fillStyle = rng() > 0.5 ? `rgba(220,210,180,${alpha})` : `rgba(18,18,14,${alpha})`;
    ctx.fillRect(x, y, 1.5, 1.5);
  }

  // Hairline crack
  ctx.strokeStyle = 'rgba(20, 22, 16, 0.32)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  let cx = size * 0.3;
  let cy = size * 0.18;
  ctx.moveTo(cx, cy);
  for (let i = 0; i < 16; i++) {
    cx += (rng() - 0.35) * 20;
    cy += 10 + rng() * 16;
    ctx.lineTo(cx, cy);
  }
  ctx.stroke();

  return {
    map: finalizeTexture(colorCanvas, 2, 1, true),
    bumpMap: finalizeTexture(bumpCanvas, 2, 1, false),
  };
}

export function createWornMetalTexture(
  base = '#454a3b',
  seed = 77,
): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const rng = createRng(seed);

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Brushed noise
  for (let i = 0; i < 1200; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const w = 4 + rng() * 18;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,250,235,0.035)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(x, y, w, 1);
    bCtx.fillStyle = rng() > 0.5 ? '#8f8f8f' : '#707070';
    bCtx.fillRect(x, y, w, 1);
  }

  // Subtle edge wear / chips
  for (let i = 0; i < 36; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 1 + rng() * 3.5;
    ctx.fillStyle = 'rgba(180, 178, 165, 0.08)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  return {
    map: finalizeTexture(canvas, 1, 1, true),
    bumpMap: finalizeTexture(bumpCanvas, 1, 1, false),
  };
}

export function createPaperTexture(
  variant: 'blank' | 'typed' = 'blank',
  seed = 202,
): THREE.CanvasTexture {
  const width = 384;
  const height = 512;
  const rng = createRng(seed);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Archival warm cream paper
  const grad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.48,
    40,
    width * 0.5,
    height * 0.5,
    width * 0.85,
  );
  grad.addColorStop(0, '#eee4c9');
  grad.addColorStop(0.75, '#e2d3ae');
  grad.addColorStop(1, '#c9b48a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle paper fiber grain
  for (let i = 0; i < 1600; i++) {
    const x = rng() * width;
    const y = rng() * height;
    ctx.fillStyle =
      rng() > 0.5 ? 'rgba(90, 68, 38, 0.045)' : 'rgba(255, 250, 235, 0.07)';
    ctx.fillRect(x, y, 2, 1.5);
  }

  if (variant === 'typed') {
    ctx.fillStyle = 'rgba(32, 28, 24, 0.72)';
    ctx.font = 'bold 14px "Courier New", monospace';
    ctx.fillText('DISPATCH // CLASSIFIED', 36, 52);

    ctx.strokeStyle = 'rgba(32, 28, 24, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(36, 62);
    ctx.lineTo(width - 36, 62);
    ctx.stroke();

    // Red SECRET stamp
    ctx.save();
    ctx.translate(width - 96, 86);
    ctx.rotate(-0.18);
    ctx.strokeStyle = 'rgba(155, 36, 30, 0.76)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(-42, -14, 84, 28);
    ctx.fillStyle = 'rgba(155, 36, 30, 0.82)';
    ctx.font = 'bold 15px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('SECRET', 0, 5);
    ctx.restore();

    // Simulated typewritten lines
    ctx.fillStyle = 'rgba(30, 26, 22, 0.58)';
    for (let row = 0; row < 18; row++) {
      const y = 108 + row * 19;
      const lineLen = (row % 5 === 4 ? 0.48 : 0.72 + rng() * 0.22) * (width - 72);
      for (let x = 36; x < 36 + lineLen; x += 6 + rng() * 5) {
        if (rng() < 0.14) continue;
        ctx.fillRect(x, y, 4 + rng() * 3, 2.6);
      }
    }
  } else {
    // Subtle aged margin border for blank sheet stack look
    ctx.strokeStyle = 'rgba(130, 108, 72, 0.18)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(10, 10, width - 20, height - 20);
  }

  return finalizeTexture(canvas, 1, 1, true);
}

export function createClassifiedFolderTexture(
  label = 'SECRET',
  fileNum?: number,
): THREE.CanvasTexture {
  const width = 384;
  const height = 280;
  const rng = createRng(fileNum ? 300 + fileNum : 303);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#c5a265';
  ctx.fillRect(0, 0, width, height);

  // Subtle manila aging mottling
  for (let i = 0; i < 650; i++) {
    const x = rng() * width;
    const y = rng() * height;
    ctx.fillStyle =
      rng() > 0.5 ? 'rgba(92, 66, 28, 0.06)' : 'rgba(245, 225, 180, 0.07)';
    ctx.fillRect(x, y, 3, 2);
  }

  // Darker edge vignette
  const grad = ctx.createRadialGradient(
    width / 2,
    height / 2,
    60,
    width / 2,
    height / 2,
    width * 0.68,
  );
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(65,42,16,0.28)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Stamp box
  ctx.save();
  ctx.translate(width * 0.52, height * 0.44);
  ctx.rotate(-0.14);
  ctx.strokeStyle = 'rgba(150, 30, 26, 0.8)';
  ctx.lineWidth = 4;
  ctx.strokeRect(-86, -24, 172, 48);
  ctx.fillStyle = 'rgba(150, 30, 26, 0.84)';
  ctx.font = 'bold 28px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, 2);
  ctx.restore();

  if (fileNum !== undefined) {
    ctx.fillStyle = 'rgba(38, 28, 18, 0.78)';
    ctx.font = 'bold 16px "Courier New", monospace';
    ctx.fillText(`FILE NO. ${String(fileNum).padStart(3, '0')}`, 26, height - 30);
  }

  return finalizeTexture(canvas, 1, 1, true);
}

export function createNameplateTexture(text = 'TYPO · MODEL IV'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#181512';
  ctx.fillRect(0, 0, 512, 96);

  ctx.strokeStyle = '#c89b3c';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 496, 80);

  ctx.fillStyle = '#dfc074';
  ctx.font = 'bold 42px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 50);

  return finalizeTexture(canvas, 1, 1, true);
}

export function createCorkboardMapTexture(): THREE.CanvasTexture {
  const width = 1024;
  const height = 640;
  const rng = createRng(909);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Cork backing
  ctx.fillStyle = '#6f4e32';
  ctx.fillRect(0, 0, width, height);
  for (let i = 0; i < 4500; i++) {
    const x = rng() * width;
    const y = rng() * height;
    ctx.fillStyle =
      rng() > 0.48 ? 'rgba(52, 32, 16, 0.22)' : 'rgba(160, 122, 78, 0.18)';
    ctx.fillRect(x, y, 2 + rng() * 3, 2 + rng() * 3);
  }

  // Pinned tactical survey map sheet
  const mx = 74;
  const my = 56;
  const mw = 610;
  const mh = 510;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#d8c7a2';
  ctx.fillRect(mx, my, mw, mh);
  ctx.restore();

  // Map grid
  ctx.strokeStyle = 'rgba(72, 62, 46, 0.24)';
  ctx.lineWidth = 1;
  for (let x = mx + 30; x < mx + mw; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, my + 24);
    ctx.lineTo(x, my + mh - 24);
    ctx.stroke();
  }
  for (let y = my + 30; y < my + mh; y += 48) {
    ctx.beginPath();
    ctx.moveTo(mx + 24, y);
    ctx.lineTo(mx + mw - 24, y);
    ctx.stroke();
  }

  // Coastline / contour lines
  ctx.strokeStyle = 'rgba(58, 70, 56, 0.55)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(mx + 40, my + 360);
  ctx.bezierCurveTo(mx + 190, my + 290, mx + 260, my + 170, mx + 410, my + 190);
  ctx.bezierCurveTo(mx + 490, my + 200, mx + 540, my + 120, mx + 590, my + 100);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(92, 72, 48, 0.4)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.ellipse(
      mx + 230 + i * 70,
      my + 330 - i * 32,
      65 + i * 18,
      36 + i * 10,
      -0.3,
      0,
      Math.PI * 2,
    );
    ctx.stroke();
  }

  // Map header
  ctx.fillStyle = 'rgba(42, 34, 24, 0.8)';
  ctx.font = 'bold 20px "Courier New", monospace';
  ctx.fillText('SECTOR 4 — FIELD SURVEY', mx + 28, my + 42);
  ctx.font = '13px "Courier New", monospace';
  ctx.fillText('SCALE 1:50,000 · RESTRICTED', mx + 28, my + 62);

  // Red tactical circles
  ctx.strokeStyle = 'rgba(164, 42, 36, 0.72)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(mx + 240, my + 260, 44, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(mx + 455, my + 185, 32, 0, Math.PI * 2);
  ctx.stroke();

  // Secondary pinned note cards on the right side of the corkboard
  const notes = [
    { x: 720, y: 68, w: 235, h: 170, tilt: 0.04, title: 'PRIORITY MEMO', color: '#e5d8b8' },
    { x: 735, y: 270, w: 225, h: 150, tilt: -0.05, title: 'CODEBOOK REF.', color: '#d7b878' },
    { x: 718, y: 446, w: 245, h: 120, tilt: 0.025, title: 'DISPATCH LOG', color: '#dfd3b6' },
  ];

  for (const n of notes) {
    ctx.save();
    ctx.translate(n.x + n.w / 2, n.y + n.h / 2);
    ctx.rotate(n.tilt);
    ctx.shadowColor = 'rgba(0,0,0,0.38)';
    ctx.shadowBlur = 12;
    ctx.fillStyle = n.color;
    ctx.fillRect(-n.w / 2, -n.h / 2, n.w, n.h);
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = '#2d241b';
    ctx.font = 'bold 14px "Courier New", monospace';
    ctx.fillText(n.title, -n.w / 2 + 16, -n.h / 2 + 28);
    ctx.fillStyle = 'rgba(45, 36, 27, 0.55)';
    for (let r = 0; r < 5; r++) {
      const ly = -n.h / 2 + 48 + r * 16;
      if (ly > n.h / 2 - 18) break;
      ctx.fillRect(-n.w / 2 + 16, ly, (0.55 + rng() * 0.3) * (n.w - 32), 2.5);
    }
    ctx.restore();
  }

  return finalizeTexture(canvas, 1, 1, true);
}

export function createClockFaceTexture(): THREE.CanvasTexture {
  const size = 512;
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.45;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Aged parchment dial
  const grad = ctx.createRadialGradient(cx, cy - 20, 20, cx, cy, r * 1.05);
  grad.addColorStop(0, '#eee4cb');
  grad.addColorStop(0.8, '#d9c89f');
  grad.addColorStop(1, '#b59f72');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Outer track rings
  ctx.strokeStyle = '#241e18';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.94, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.89, 0, Math.PI * 2);
  ctx.stroke();

  // 60 minute ticks
  for (let i = 0; i < 60; i++) {
    const angle = (i / 60) * Math.PI * 2 - Math.PI / 2;
    const isHour = i % 5 === 0;
    const inner = r * (isHour ? 0.8 : 0.86);
    const outer = r * 0.93;
    ctx.strokeStyle = '#241e18';
    ctx.lineWidth = isHour ? 5 : 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
    ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer);
    ctx.stroke();
  }

  // Hour numerals
  ctx.fillStyle = '#1f1a15';
  ctx.font = 'bold 42px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let h = 1; h <= 12; h++) {
    const angle = (h / 12) * Math.PI * 2 - Math.PI / 2;
    const nr = r * 0.67;
    ctx.fillText(String(h), cx + Math.cos(angle) * nr, cy + Math.sin(angle) * nr);
  }

  // Sub-label
  ctx.fillStyle = 'rgba(36, 30, 24, 0.72)';
  ctx.font = 'bold 16px "Courier New", monospace';
  ctx.fillText('TYPO · HQ', cx, cy + r * 0.34);

  return finalizeTexture(canvas, 1, 1, true);
}
