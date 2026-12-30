import * as THREE from 'three';

function makeCanvasTexture(width, height, drawFn, repeatX = 1, repeatY = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  drawFn(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function addNoise(ctx, w, h, amount = 18, step = 2) {
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const v = (Math.random() - 0.5) * amount * 2;
      ctx.fillStyle = v > 0 ? `rgba(255,255,255,${v / 255})` : `rgba(0,0,0,${-v / 255})`;
      ctx.fillRect(x, y, step, step);
    }
  }
}

export function createMilitaryMaterials() {
  // Ground tactical asphalt / dusty compound floor
  const groundTex = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#4f5149';
      ctx.fillRect(0, 0, w, h);
      addNoise(ctx, w, h, 22, 2);
      ctx.strokeStyle = 'rgba(30,32,28,0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, w - 2, h - 2);
      ctx.beginPath();
      ctx.moveTo(w / 2, 0);
      ctx.lineTo(w / 2, h);
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.stroke();
      // Dusty patches
      ctx.fillStyle = 'rgba(138, 126, 98, 0.14)';
      for (let i = 0; i < 12; i++) {
        ctx.beginPath();
        ctx.arc(Math.random() * w, Math.random() * h, 10 + Math.random() * 24, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    22,
    22
  );

  // Concrete wall panels
  const concreteTex = makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#7b7c74';
    ctx.fillRect(0, 0, w, h);
    addNoise(ctx, w, h, 18, 2);
    ctx.strokeStyle = 'rgba(35,36,33,0.5)';
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, w - 4, h - 4);
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();
    // Tie holes
    ctx.fillStyle = 'rgba(30,30,28,0.55)';
    for (const px of [36, w - 36]) {
      for (const py of [36, h / 2 - 36, h / 2 + 36, h - 36]) {
        ctx.beginPath();
        ctx.arc(px, py, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });

  // Heavy Bunker reinforced dark concrete
  const bunkerTex = makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#5c605a';
    ctx.fillRect(0, 0, w, h);
    addNoise(ctx, w, h, 20, 2);
    ctx.fillStyle = 'rgba(20, 24, 22, 0.35)';
    ctx.fillRect(0, h - 32, w, 32);
    ctx.strokeStyle = 'rgba(25,28,26,0.6)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);
    ctx.fillStyle = 'rgba(218, 175, 58, 0.35)';
    ctx.fillRect(0, h - 36, w, 5);
  });

  // Concrete floor / ramp
  const floorTex = makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#686b64';
    ctx.fillRect(0, 0, w, h);
    addNoise(ctx, w, h, 16, 2);
    ctx.strokeStyle = 'rgba(40,42,38,0.45)';
    ctx.lineWidth = 2;
    for (let i = 0; i < h; i += 32) {
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(w, i);
      ctx.stroke();
    }
  });

  // Wooden military ammo crate
  const crateTex = makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#7e6342';
    ctx.fillRect(0, 0, w, h);
    // Planks
    ctx.strokeStyle = '#4e3b24';
    ctx.lineWidth = 4;
    for (let y = 0; y < h; y += 42) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    // Frame border & diagonal brace
    ctx.lineWidth = 18;
    ctx.strokeStyle = '#695032';
    ctx.strokeRect(9, 9, w - 18, h - 18);
    ctx.beginPath();
    ctx.moveTo(16, 16);
    ctx.lineTo(w - 16, h - 16);
    ctx.stroke();
    addNoise(ctx, w, h, 14, 2);
    // Military stencil
    ctx.fillStyle = 'rgba(24,24,20,0.65)';
    ctx.font = 'bold 28px monospace';
    ctx.fillText('AMMO 5.56', 44, 138);
  });

  // Sandbag wall texture
  const sandbagTex = makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#9c8c69';
    ctx.fillRect(0, 0, w, h);
    const rows = 8;
    const cols = 4;
    const rh = h / rows;
    const cw = w / cols;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (cw / 2);
      for (let c = -1; c <= cols; c++) {
        const x = c * cw + offset;
        const y = r * rh;
        const shade = 148 + ((r * 7 + c * 13) % 24) - 12;
        ctx.fillStyle = `rgb(${shade}, ${Math.round(shade * 0.9)}, ${Math.round(shade * 0.68)})`;
        ctx.beginPath();
        ctx.roundRect(x + 2, y + 2, cw - 4, rh - 4, 8);
        ctx.fill();
        ctx.strokeStyle = 'rgba(55,46,32,0.55)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    addNoise(ctx, w, h, 12, 2);
  });

  // Hazard concrete jersey barrier
  const hazardTex = makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#6f726c';
    ctx.fillRect(0, 0, w, h);
    addNoise(ctx, w, h, 18, 2);
    // Top yellow-black caution stripe
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 14, w, 34);
    ctx.clip();
    ctx.fillStyle = '#d4a017';
    ctx.fillRect(0, 14, w, 34);
    ctx.fillStyle = '#1b1d1c';
    for (let x = -60; x < w + 60; x += 36) {
      ctx.beginPath();
      ctx.moveTo(x, 14);
      ctx.lineTo(x + 18, 14);
      ctx.lineTo(x + 4, 48);
      ctx.lineTo(x - 14, 48);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  });

  // Corrugated steel military shipping containers
  function makeContainerTex(baseHex, stripeHex, label) {
    return makeCanvasTexture(256, 256, (ctx, w, h) => {
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 16) {
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fillRect(x, 0, 6, h);
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(x + 8, 0, 6, h);
      }
      ctx.strokeStyle = 'rgba(15,18,16,0.6)';
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.fillStyle = stripeHex;
      ctx.fillRect(14, 34, w - 28, 14);
      ctx.fillStyle = 'rgba(235,235,220,0.75)';
      ctx.font = 'bold 26px monospace';
      ctx.fillText(label, 28, 138);
      addNoise(ctx, w, h, 14, 2);
    });
  }

  return {
    ground: new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.92, metalness: 0.05 }),
    concrete: new THREE.MeshStandardMaterial({ map: concreteTex, roughness: 0.88, metalness: 0.05 }),
    concrete_wall: new THREE.MeshStandardMaterial({ map: concreteTex, roughness: 0.9, metalness: 0.05 }),
    bunker: new THREE.MeshStandardMaterial({ map: bunkerTex, roughness: 0.85, metalness: 0.08 }),
    concrete_floor: new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.88, metalness: 0.06 }),
    crate: new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.82, metalness: 0.08 }),
    sandbag: new THREE.MeshStandardMaterial({ map: sandbagTex, roughness: 0.95, metalness: 0.02 }),
    hazard: new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.85, metalness: 0.1 }),
    container_olive: new THREE.MeshStandardMaterial({
      map: makeContainerTex('#415239', '#2b3626', 'UNIT-04'),
      roughness: 0.65,
      metalness: 0.35,
    }),
    container_tan: new THREE.MeshStandardMaterial({
      map: makeContainerTex('#8f7a57', '#5c4d35', 'CARGO-9'),
      roughness: 0.68,
      metalness: 0.3,
    }),
    container_blue: new THREE.MeshStandardMaterial({
      map: makeContainerTex('#354c61', '#223240', 'NATO-7'),
      roughness: 0.65,
      metalness: 0.35,
    }),
  };
}
