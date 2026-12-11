import * as THREE from 'three';

export function createCompassFloorTexture(
  maxAnisotropy: number,
  academicPeriod: string
): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(cx, cy, 40, cx, cy, 490);
  grad.addColorStop(0, '#1B3F6E');
  grad.addColorStop(0.68, '#102746');
  grad.addColorStop(1, 'rgba(12, 30, 56, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, 490, 0, Math.PI * 2);
  ctx.fill();

  const rings = [210, 310, 395, 445];
  rings.forEach((r, idx) => {
    ctx.strokeStyle = idx === 2 ? 'rgba(245, 163, 26, 0.72)' : 'rgba(95, 164, 234, 0.35)';
    ctx.lineWidth = idx === 2 ? 3 : 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  });

  for (let i = 0; i < 72; i++) {
    const angle = (i / 72) * Math.PI * 2;
    const isMajor = i % 6 === 0;
    const r0 = isMajor ? 395 : 412;
    const r1 = 434;
    ctx.strokeStyle = isMajor ? 'rgba(245, 163, 26, 0.9)' : 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = isMajor ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * r0, cy + Math.sin(angle) * r0);
    ctx.lineTo(cx + Math.cos(angle) * r1, cy + Math.sin(angle) * r1);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(245, 163, 26, 0.85)';
  ctx.font = '700 22px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('IX-H  ·  SMPN 1 BOJONGSARI', cx, cy + 350);
  ctx.fillStyle = 'rgba(234, 241, 248, 0.68)';
  ctx.font = '600 18px "IBM Plex Mono", monospace';
  ctx.fillText(`PERIODE ${academicPeriod}`, cx, cy - 350);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.max(1, maxAnisotropy);
  texture.needsUpdate = true;
  return texture;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size / 2;
  const grad = ctx.createRadialGradient(cx, cx, 10, cx, cx, cx);
  grad.addColorStop(0, 'rgba(3, 10, 22, 0.85)');
  grad.addColorStop(0.55, 'rgba(5, 14, 30, 0.35)');
  grad.addColorStop(1, 'rgba(5, 14, 30, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function createBrushedRoughnessTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    const shade = 108 + Math.floor(((Math.sin(y * 0.7) + Math.cos(y * 2.3)) * 0.5 + 0.5) * 44);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(0, y, size, 1);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 3);
  texture.colorSpace = THREE.NoColorSpace;
  texture.needsUpdate = true;
  return texture;
}
