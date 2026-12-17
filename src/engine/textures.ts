import * as THREE from 'three';
import { getPitchDims, TURF_PALETTES } from '../core/tuning';
import type { MatchFormat, TurfVariant } from '../core/types';

export function createTurfTexture(
  format: MatchFormat,
  turf: TurfVariant,
  isWet: boolean,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const dims = getPitchDims(format);
  const palette = TURF_PALETTES[turf];

  const width = 2048;
  const height = 1280;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const apronMarginX = 110;
  const apronMarginY = 90;
  const fieldW = width - apronMarginX * 2;
  const fieldH = height - apronMarginY * 2;

  // Outer apron with subtle gradient vignette
  ctx.fillStyle = palette.apron;
  ctx.fillRect(0, 0, width, height);

  // Base synthetic water turf
  ctx.fillStyle = palette.turf;
  ctx.fillRect(apronMarginX, apronMarginY, fieldW, fieldH);

  // Alternating directional turf brush stripes
  const bands = 18;
  const bandW = fieldW / bands;
  for (let i = 0; i < bands; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.028)' : 'rgba(0,0,0,0.032)';
    ctx.fillRect(apronMarginX + i * bandW, apronMarginY, bandW, fieldH);
  }

  // Subtle watered synthetic pile grain & realistic wear near circles
  for (let i = 0; i < 18000; i++) {
    const rx = Math.random() * width;
    const ry = Math.random() * height;
    ctx.fillStyle =
      isWet && Math.random() > 0.6
        ? 'rgba(186, 230, 253, 0.06)'
        : Math.random() > 0.5
        ? 'rgba(255,255,255,0.02)'
        : 'rgba(0,0,0,0.025)';
    ctx.fillRect(rx, ry, 2, 2);
  }

  const mToPxX = fieldW / dims.length;
  const mToPxY = fieldH / dims.width;
  const left = apronMarginX;
  const right = apronMarginX + fieldW;
  const top = apronMarginY;
  const bottom = apronMarginY + fieldH;
  const midX = (left + right) / 2;
  const midY = (top + bottom) / 2;

  ctx.strokeStyle = 'rgba(248, 250, 252, 0.92)';
  ctx.fillStyle = 'rgba(248, 250, 252, 0.92)';
  ctx.lineWidth = 4.5;

  // Outer boundary
  ctx.strokeRect(left, top, fieldW, fieldH);

  // Center line
  ctx.beginPath();
  ctx.moveTo(midX, top);
  ctx.lineTo(midX, bottom);
  ctx.stroke();

  // Center spot
  ctx.beginPath();
  ctx.arc(midX, midY, 5, 0, Math.PI * 2);
  ctx.fill();

  // 23m lines
  const d23 = dims.line23m * mToPxX;
  ctx.beginPath();
  ctx.moveTo(left + d23, top);
  ctx.lineTo(left + d23, bottom);
  ctx.moveTo(right - d23, top);
  ctx.lineTo(right - d23, bottom);
  ctx.stroke();

  // Shooting circles (D-arcs)
  const radX = dims.circleRadius * mToPxX;
  const radY = dims.circleRadius * mToPxY;
  const goalHalfY = (dims.goalWidth / 2) * mToPxY;

  ctx.beginPath();
  ctx.ellipse(left, midY - goalHalfY, radX, radY, 0, -Math.PI / 2, 0);
  ctx.lineTo(left + radX, midY + goalHalfY);
  ctx.ellipse(left, midY + goalHalfY, radX, radY, 0, 0, Math.PI / 2);
  ctx.stroke();

  if (format === '11v11') {
    ctx.save();
    ctx.setLineDash([12, 16]);
    ctx.lineWidth = 3;
    const rad5X = (dims.circleRadius + 5) * mToPxX;
    const rad5Y = (dims.circleRadius + 5) * mToPxY;
    ctx.beginPath();
    ctx.ellipse(left, midY - goalHalfY, rad5X, rad5Y, 0, -Math.PI / 2, 0);
    ctx.lineTo(left + rad5X, midY + goalHalfY);
    ctx.ellipse(left, midY + goalHalfY, rad5X, rad5Y, 0, 0, Math.PI / 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(right, midY - goalHalfY, rad5X, rad5Y, 0, Math.PI, Math.PI * 1.5);
    ctx.moveTo(right - rad5X, midY - goalHalfY);
    ctx.lineTo(right - rad5X, midY + goalHalfY);
    ctx.ellipse(right, midY + goalHalfY, rad5X, rad5Y, 0, Math.PI / 2, Math.PI);
    ctx.stroke();
    ctx.restore();
  }

  ctx.beginPath();
  ctx.ellipse(right, midY - goalHalfY, radX, radY, 0, Math.PI, Math.PI * 1.5);
  ctx.moveTo(right - radX, midY - goalHalfY);
  ctx.lineTo(right - radX, midY + goalHalfY);
  ctx.ellipse(right, midY + goalHalfY, radX, radY, 0, Math.PI / 2, Math.PI);
  ctx.stroke();

  // Penalty spots (6.4m)
  const pSpotX = dims.penaltySpotDist * mToPxX;
  ctx.beginPath();
  ctx.arc(left + pSpotX, midY, 5.5, 0, Math.PI * 2);
  ctx.arc(right - pSpotX, midY, 5.5, 0, Math.PI * 2);
  ctx.fill();

  // PC marks
  const pc5 = 5 * mToPxY;
  const pc10 = 10 * mToPxY;
  ctx.lineWidth = 4;
  [midY - goalHalfY - pc5, midY - goalHalfY - pc10, midY + goalHalfY + pc5, midY + goalHalfY + pc10].forEach(
    (py) => {
      ctx.beginPath();
      ctx.moveTo(left - 8, py);
      ctx.lineTo(left, py);
      ctx.moveTo(right, py);
      ctx.lineTo(right + 8, py);
      ctx.stroke();
    }
  );

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, maxAnisotropy);
  texture.needsUpdate = true;
  return texture;
}

export function createTurfRoughnessTexture(isWet: boolean): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const baseVal = isWet ? 90 : 175;
  ctx.fillStyle = `rgb(${baseVal},${baseVal},${baseVal})`;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 6500; i++) {
    const v = Math.max(40, Math.min(235, baseVal + (Math.random() - 0.5) * 65));
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 3, 3);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 5);
  return tex;
}

export function createGoalNetTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(241, 245, 249, 0.78)';
  ctx.lineWidth = 3;
  const step = 16;
  for (let i = 0; i <= size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 6);
  return tex;
}

export function createLedBoardTexture(homeShort: string, awayShort: string, accent: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 1024, 0);
  grad.addColorStop(0, '#07090E');
  grad.addColorStop(0.5, '#111827');
  grad.addColorStop(1, '#07090E');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 128);

  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 1024, 5);
  ctx.fillRect(0, 123, 1024, 5);

  ctx.font = '700 46px "Outfit", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#F8FAFC';
  ctx.fillText(`STICK PRO SERIES   ·   ${homeShort} vs ${awayShort}   ·   GLOBAL HOCKEY`, 40, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 3, 32, 32, 30);
  grad.addColorStop(0, 'rgba(0,0,0,0.48)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.16)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

export function createPlayerIndicatorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  // Soft broadcast spotlight glow (no harsh wireframe ring)
  const glow = ctx.createRadialGradient(64, 64, 24, 64, 64, 58);
  glow.addColorStop(0, 'rgba(61, 255, 184, 0.0)');
  glow.addColorStop(0.62, 'rgba(61, 255, 184, 0.16)');
  glow.addColorStop(0.76, 'rgba(61, 255, 184, 0.65)');
  glow.addColorStop(0.84, 'rgba(61, 255, 184, 0.12)');
  glow.addColorStop(1, 'rgba(61, 255, 184, 0.0)');

  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(64, 64, 58, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createJerseyTexture(
  primary: string,
  secondary: string,
  accent: string,
  jerseyNumber: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Base fabric fill
  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle vertical athletic weave & chest sash
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let x = 0; x < 256; x += 8) {
    ctx.fillRect(x, 0, 3, 256);
  }

  // Diagonal kit trim band on front/sides
  ctx.fillStyle = secondary;
  ctx.globalAlpha = 0.22;
  ctx.fillRect(0, 140, 256, 26);
  ctx.globalAlpha = 1;

  ctx.fillStyle = accent;
  ctx.fillRect(0, 136, 256, 4);

  // Back jersey number (Cylinder/Lathe UV maps back around u ~ 0.0 / 1.0 and front around 0.5)
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 72px "Outfit", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 4;
  // Back number (UV x = 0.25 or 0.75 depending on orientation; draw on back & subtle chest number)
  ctx.fillText(String(jerseyNumber), 64, 118);

  ctx.font = '800 32px "Outfit", sans-serif';
  ctx.fillText(String(jerseyNumber), 192, 92);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
