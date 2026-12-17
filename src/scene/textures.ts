import * as THREE from 'three';

export function createBenchTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Paillasse de laboratoire gris-ardoise mat
    ctx.fillStyle = '#1b2434';
    ctx.fillRect(0, 0, size, size);

    // Grain très léger pour réalisme optique
    ctx.fillStyle = 'rgba(255, 255, 255, 0.018)';
    for (let i = 0; i < 650; i++) {
      const x = (i * 73) % size;
      const y = (i * 137) % size;
      ctx.fillRect(x, y, 2, 2);
    }

    // Quadrillage discret de paillasse (5 cm)
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.09)';
    ctx.lineWidth = 1;
    const step = 64;
    for (let p = 0; p <= size; p += step) {
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }

    // Lignes principales tous les 256 px
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 1.5;
    for (let p = 0; p <= size; p += 256) {
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(4, 4);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(4, maxAnisotropy);
  texture.needsUpdate = true;
  return texture;
}

export function createBatteryFaceTexture(maxAnisotropy: number): {
  texture: THREE.CanvasTexture;
  update: (voltage: number, isClosed: boolean) => void;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(4, maxAnisotropy);

  const update = (voltage: number, isClosed: boolean) => {
    if (!ctx) return;

    // Boîtier face avant
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, 512, 256);

    // Cadre de façade
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, 492, 236);

    // Bandeau titre
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(22, 22, 468, 50);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GÉNÉRATEUR DC · PILE RÉGLABLE', 256, 47);

    // Écran LCD tension
    ctx.fillStyle = isClosed && voltage > 0 ? '#06281e' : '#0b1322';
    ctx.fillRect(96, 88, 320, 90);
    ctx.strokeStyle = isClosed && voltage > 0 ? '#10b981' : '#334155';
    ctx.lineWidth = 3;
    ctx.strokeRect(96, 88, 320, 90);

    ctx.fillStyle = isClosed && voltage > 0 ? '#34d399' : '#94a3b8';
    ctx.font = '700 48px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`U = ${voltage.toFixed(1).replace('.', ',')} V`, 256, 134);

    // Repères de polarité (- à gauche, + à droite)
    ctx.fillStyle = '#3b82f6';
    ctx.beginPath();
    ctx.arc(72, 212, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 28px system-ui, sans-serif';
    ctx.fillText('−', 72, 213);

    ctx.fillStyle = '#64748b';
    ctx.font = '600 18px system-ui, sans-serif';
    ctx.fillText('0 – 12 V CONTINU', 256, 213);

    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(440, 212, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 28px system-ui, sans-serif';
    ctx.fillText('+', 440, 213);

    texture.needsUpdate = true;
  };

  update(6.0, false);
  return { texture, update };
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      4,
      size / 2,
      size / 2,
      size / 2
    );
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.28)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createBulbHaloTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      2,
      size / 2,
      size / 2,
      size / 2
    );
    grad.addColorStop(0, 'rgba(255, 248, 210, 1)');
    grad.addColorStop(0.28, 'rgba(251, 191, 36, 0.68)');
    grad.addColorStop(0.65, 'rgba(245, 158, 11, 0.18)');
    grad.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
