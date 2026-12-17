import * as THREE from 'three';

export function createPhMeterScreenTexture(maxAnisotropy: number): {
  texture: THREE.CanvasTexture;
  update: (opts: {
    title: string;
    primaryLabel: string;
    secondaryLabel: string;
    accentColor: string;
  }) => void;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(4, maxAnisotropy);

  const update = (opts: {
    title: string;
    primaryLabel: string;
    secondaryLabel: string;
    accentColor: string;
  }) => {
    if (!ctx) return;

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 512, 256);

    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, 492, 236);

    // En-tête appareil
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(20, 20, 472, 46);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.title, 256, 43);

    // Écran LCD principal
    ctx.fillStyle = '#061523';
    ctx.fillRect(36, 82, 440, 148);
    ctx.strokeStyle = opts.accentColor;
    ctx.lineWidth = 3;
    ctx.strokeRect(36, 82, 440, 148);

    ctx.fillStyle = opts.accentColor;
    ctx.font = '700 50px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.primaryLabel, 256, 134);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 24px ui-monospace, monospace';
    ctx.fillText(opts.secondaryLabel, 256, 196);

    texture.needsUpdate = true;
  };

  update({
    title: 'pH-MÈTRE NUMÉRIQUE',
    primaryLabel: 'pH = 7,00',
    secondaryLabel: 'T = 25 °C · pKe = 14,0',
    accentColor: '#34d399',
  });

  return { texture, update };
}

export function createFlaskLabelTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.85)';
    ctx.lineWidth = 3;
    ctx.strokeRect(48, 72, 160, 110);

    ctx.fillStyle = 'rgba(241, 245, 249, 0.92)';
    ctx.font = '700 32px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('100 mL', 128, 115);

    ctx.font = '600 18px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(203, 213, 225, 0.88)';
    ctx.fillText('Fiole jaugée', 128, 145);
    ctx.fillText('±0,1 mL · 20 °C', 128, 168);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}
