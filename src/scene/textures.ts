import * as THREE from 'three';

function finalizeColorTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

export const SCHOOL_LOGO_URL =
  '/assets/aistudio/704992523_122112965624883358_6724498318257214437_n-removebg-preview_a0ed7a55.png';

export function createSchoolSignTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 340;
  const ctx = canvas.getContext('2d')!;

  const drawSign = (logoImg?: HTMLImageElement) => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Rich royal-blue gradient background with pink & gold school border
    const bg = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    bg.addColorStop(0, '#1e3a8a');
    bg.addColorStop(0.5, '#1d4ed8');
    bg.addColorStop(1, '#2563eb');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Top and bottom pink ribbons
    ctx.fillStyle = '#f472b6';
    ctx.fillRect(0, 0, canvas.width, 18);
    ctx.fillRect(0, canvas.height - 18, canvas.width, 18);

    // Inner gold frame
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 8;
    ctx.strokeRect(24, 30, canvas.width - 48, canvas.height - 60);

    // Crisp bright circular medallion for the official school logo on the left
    const cx = 158;
    const cy = canvas.height / 2;
    const badgeR = 102;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, badgeR, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#fbbf24';
    ctx.stroke();

    if (logoImg && logoImg.naturalWidth > 0) {
      // Fit logo proportionally inside medallion with clean breathing room
      const maxDim = badgeR * 1.72;
      const ratio = Math.min(maxDim / logoImg.naturalWidth, maxDim / logoImg.naturalHeight);
      const drawW = logoImg.naturalWidth * ratio;
      const drawH = logoImg.naturalHeight * ratio;
      ctx.drawImage(logoImg, cx - drawW / 2, cy - drawH / 2 + 2, drawW, drawH);
    }
    ctx.restore();

    // Main Thai School Title
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 66px "Prompt", "Sarabun", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(15, 23, 42, 0.45)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 3;
    ctx.fillText('โรงเรียนอนุบาลกาฬสินธุ์', 612, 134);

    // Subtitle
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.fillStyle = '#fde68a';
    ctx.font = '600 30px "Prompt", "Sarabun", sans-serif';
    ctx.fillText('ANUBAN KALASIN SCHOOL  ·  อ.เมือง จ.กาฬสินธุ์', 612, 222);
  };

  drawSign();
  const texture = finalizeColorTexture(canvas, maxAnisotropy);

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    drawSign(img);
    texture.needsUpdate = true;
  };
  img.src = SCHOOL_LOGO_URL;

  return texture;
}

export function createGateArchSignTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#be185d';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, canvas.width - 28, canvas.height - 28);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 64px "Prompt", "Sarabun", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('โรงเรียนอนุบาลกาฬสินธุ์', canvas.width / 2, canvas.height / 2 + 2);

  return finalizeColorTexture(canvas, maxAnisotropy);
}

export function createThaiFlagTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 342;
  const ctx = canvas.getContext('2d')!;

  const h = canvas.height;
  // Standard Thai Trirong flag ratio 1:1:2:1:1
  ctx.fillStyle = '#ef3340';
  ctx.fillRect(0, 0, canvas.width, h / 6);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, h / 6, canvas.width, h / 6);
  ctx.fillStyle = '#1d3582';
  ctx.fillRect(0, (h * 2) / 6, canvas.width, (h * 2) / 6);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, (h * 4) / 6, canvas.width, h / 6);
  ctx.fillStyle = '#ef3340';
  ctx.fillRect(0, (h * 5) / 6, canvas.width, h / 6);

  return finalizeColorTexture(canvas, maxAnisotropy);
}

export function createDomeCourtTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 768;
  const ctx = canvas.getContext('2d')!;

  // Outer light turquoise concrete apron
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Cheerful sports court blue-teal base
  const pad = 42;
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(pad, pad, canvas.width - pad * 2, canvas.height - pad * 2);

  // Inner painted warm coral/amber keys
  ctx.fillStyle = '#fb923c';
  ctx.fillRect(canvas.width / 2 - 72, pad, 144, 128);
  ctx.fillRect(canvas.width / 2 - 72, canvas.height - pad - 128, 144, 128);

  // Center circle warm yellow
  ctx.beginPath();
  ctx.arc(canvas.width / 2, canvas.height / 2, 64, 0, Math.PI * 2);
  ctx.fillStyle = '#fde047';
  ctx.fill();

  // Crisp white court lines
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 8;
  ctx.strokeRect(pad, pad, canvas.width - pad * 2, canvas.height - pad * 2);

  // Center line
  ctx.beginPath();
  ctx.moveTo(pad, canvas.height / 2);
  ctx.lineTo(canvas.width - pad, canvas.height / 2);
  ctx.stroke();

  // Center circle outline
  ctx.beginPath();
  ctx.arc(canvas.width / 2, canvas.height / 2, 64, 0, Math.PI * 2);
  ctx.stroke();

  // Free throw arcs
  ctx.beginPath();
  ctx.arc(canvas.width / 2, pad + 128, 56, 0, Math.PI);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(canvas.width / 2, canvas.height - pad - 128, 56, Math.PI, Math.PI * 2);
  ctx.stroke();

  return finalizeColorTexture(canvas, maxAnisotropy);
}

export function createRoadTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Smooth charcoal asphalt
  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle asphalt grain
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let i = 0; i < 900; i++) {
    const x = (i * 73) % canvas.width;
    const y = (i * 41) % canvas.height;
    ctx.fillRect(x, y, 3, 3);
  }

  // White edge lines
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 14, canvas.width, 8);
  ctx.fillRect(0, canvas.height - 22, canvas.width, 8);

  // Dashed yellow center divider
  ctx.fillStyle = '#fbbf24';
  for (let x = 20; x < canvas.width; x += 96) {
    ctx.fillRect(x, canvas.height / 2 - 5, 52, 10);
  }

  return finalizeColorTexture(canvas, maxAnisotropy, 6, 1);
}

export function createCourtyardPavingTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#e7ddd0';
  ctx.fillRect(0, 0, 512, 512);

  // Warm cute low-poly paving blocks
  const tile = 64;
  const palette = ['#ede3d5', '#e4d7c5', '#ebe0d1', '#dfd1be'];
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const offset = row % 2 === 0 ? 0 : tile / 2;
      ctx.fillStyle = palette[(row * 3 + col * 5) % palette.length];
      ctx.fillRect(col * tile - offset, row * tile, tile - 3, tile - 3);
      if (offset > 0 && col === 0) {
        ctx.fillRect(512 - offset, row * tile, offset - 3, tile - 3);
      }
    }
  }

  return finalizeColorTexture(canvas, maxAnisotropy, 10, 10);
}

export function createPoolFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0ea5e9';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Tile grid
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= canvas.width; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }
  for (let y = 0; y <= canvas.height; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }

  // Dark blue bottom T-lines for 6 lanes
  ctx.fillStyle = '#0369a1';
  const lanes = 6;
  const laneH = canvas.height / lanes;
  for (let i = 0; i < lanes; i++) {
    const cy = laneH * (i + 0.5);
    ctx.fillRect(46, cy - 4, canvas.width - 92, 8);
    ctx.fillRect(46, cy - 16, 10, 32);
    ctx.fillRect(canvas.width - 56, cy - 16, 10, 32);
  }

  return finalizeColorTexture(canvas, maxAnisotropy);
}
