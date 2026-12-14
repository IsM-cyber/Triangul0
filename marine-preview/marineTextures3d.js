import * as THREE from 'three';

function seeded(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function makeTexture(canvas, { srgb = true, repeatX = 1, repeatY = 1, anisotropy = 4 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = repeatX > 1 || repeatY > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeatX > 1 || repeatY > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.repeat.set(repeatX, repeatY);
  }
  tex.anisotropy = Math.min(8, Math.max(1, anisotropy));
  tex.needsUpdate = true;
  return tex;
}

function makeCloudSpriteTexture(size, palette, variant, saltBase) {
  const c = makeCanvas(size, size);
  const cx = c.getContext('2d');
  const half = size * 0.5;
  for (let i = 0; i < 14; i++) {
    const ang = seeded(variant * 37 + i * 11 + saltBase) * Math.PI * 2;
    const dist = seeded(variant * 37 + i * 11 + saltBase + 1) * (size * 0.2);
    const px = half + Math.cos(ang) * dist;
    const py = half + Math.sin(ang) * dist;
    const pr = size * (0.15 + seeded(variant * 37 + i * 11 + saltBase + 2) * 0.17);
    const g = cx.createRadialGradient(px, py, 1, px, py, pr);
    g.addColorStop(0, palette.inner);
    g.addColorStop(0.55, palette.mid);
    g.addColorStop(1, palette.outer);
    cx.fillStyle = g;
    cx.beginPath();
    cx.arc(px, py, pr, 0, Math.PI * 2);
    cx.fill();
  }
  return makeTexture(c, { srgb: true });
}

export function createColonyTexturePack(anisotropy = 4) {
  const disposables = [];
  const reg = (t) => {
    disposables.push(t);
    return t;
  };

  // 1. Gritty Weathered Industrial Colony Deck (1024x1024 organic weathered steel, zero repetitive bright checkerboard!)
  const deckC = makeCanvas(1024, 1024);
  const deckB = makeCanvas(1024, 1024);
  const deckR = makeCanvas(1024, 1024);
  const dc = deckC.getContext('2d');
  const db = deckB.getContext('2d');
  const dr = deckR.getContext('2d');

  dc.fillStyle = '#0d131a';
  dc.fillRect(0, 0, 1024, 1024);
  db.fillStyle = '#787878';
  db.fillRect(0, 0, 1024, 1024);
  dr.fillStyle = '#b4b4b4'; // realistic dark weathered matte/satin steel
  dr.fillRect(0, 0, 1024, 1024);

  // Varied multi-scale steel slab layout (asymmetric industrial deck seams, NOT bright square grid)
  const panels = [
    { x: 0, y: 0, w: 512, h: 340, tone: '#101720', vent: false },
    { x: 512, y: 0, w: 512, h: 340, tone: '#0d141c', vent: true },
    { x: 0, y: 340, w: 340, h: 340, tone: '#0f161f', vent: true },
    { x: 340, y: 340, w: 344, h: 340, tone: '#121a24', vent: false },
    { x: 684, y: 340, w: 340, h: 340, tone: '#0e151d', vent: false },
    { x: 0, y: 680, w: 684, h: 344, tone: '#111821', vent: false },
    { x: 684, y: 680, w: 340, h: 344, tone: '#0d141b', vent: true },
  ];

  for (let p = 0; p < panels.length; p++) {
    const pn = panels[p];
    dc.fillStyle = pn.tone;
    dc.fillRect(pn.x + 2, pn.y + 2, pn.w - 4, pn.h - 4);
    db.fillStyle = '#8e8e8e';
    db.fillRect(pn.x + 2, pn.y + 2, pn.w - 4, pn.h - 4);

    // Subtle dark weld seams & faint bevel edge (never high-contrast white lines)
    dc.strokeStyle = 'rgba(4, 7, 10, 0.75)';
    dc.lineWidth = 3;
    dc.strokeRect(pn.x + 1.5, pn.y + 1.5, pn.w - 3, pn.h - 3);
    dc.strokeStyle = 'rgba(130, 165, 195, 0.045)';
    dc.lineWidth = 1.5;
    dc.strokeRect(pn.x + 4, pn.y + 4, pn.w - 8, pn.h - 8);
    db.strokeStyle = '#383838';
    db.lineWidth = 3;
    db.strokeRect(pn.x + 1.5, pn.y + 1.5, pn.w - 3, pn.h - 3);

    // Fine directional brushed steel patina
    dc.strokeStyle = 'rgba(155, 188, 215, 0.025)';
    dc.lineWidth = 1;
    for (let sy = pn.y + 10; sy < pn.y + pn.h - 8; sy += 9) {
      dc.beginPath();
      dc.moveTo(pn.x + 8, sy);
      dc.lineTo(pn.x + pn.w - 8, sy + (p % 2 === 0 ? 1.5 : -1.5));
      dc.stroke();
    }

    if (pn.vent) {
      // Recessed industrial exhaust bay with dark steel louvers & dim warm pipe below
      const gx = pn.x + 48;
      const gy = pn.y + 48;
      const gw = pn.w - 96;
      const gh = pn.h - 96;
      dc.fillStyle = '#05080c';
      dc.fillRect(gx, gy, gw, gh);
      db.fillStyle = '#202020';
      db.fillRect(gx, gy, gw, gh);
      dr.fillStyle = '#cfcfcf';
      dr.fillRect(gx, gy, gw, gh);

      // Dim oxidized pipe underneath grate
      dc.fillStyle = 'rgba(72, 52, 34, 0.35)';
      dc.fillRect(gx + 14, gy + gh * 0.42, gw - 28, 16);
      dc.fillStyle = 'rgba(34, 62, 78, 0.32)';
      dc.fillRect(gx + gw * 0.45, gy + 14, 14, gh - 28);

      // Slatted heavy dark steel grating bars
      dc.fillStyle = '#151f29';
      db.fillStyle = '#ababab';
      for (let bx = gx + 10; bx < gx + gw - 10; bx += 22) {
        dc.fillRect(bx, gy, 7, gh);
        db.fillRect(bx, gy, 7, gh);
      }
      for (let by = gy + 18; by < gy + gh - 18; by += 44) {
        dc.fillRect(gx, by, gw, 6);
        db.fillRect(gx, by, gw, 6);
      }
    } else {
      // Subtle micro diamond tread speckles (non-intrusive)
      db.fillStyle = '#aaaaaa';
      for (let tx = pn.x + 28; tx < pn.x + pn.w - 28; tx += 36) {
        for (let ty = pn.y + 28; ty < pn.y + pn.h - 28; ty += 36) {
          db.fillRect(tx, ty, 5, 2);
        }
      }
    }

    // Subdued dark bolts along perimeter
    dc.fillStyle = 'rgba(135, 160, 185, 0.14)';
    db.fillStyle = '#c8c8c8';
    for (const [rx, ry] of [
      [pn.x + 14, pn.y + 14],
      [pn.x + pn.w - 18, pn.y + 14],
      [pn.x + 14, pn.y + pn.h - 18],
      [pn.x + pn.w - 18, pn.y + pn.h - 18],
    ]) {
      dc.fillRect(rx, ry, 4, 4);
      db.fillRect(rx, ry, 4, 4);
    }
  }

  // Organic soot, rust, boot scuffs & grime mottling across entire 1024px tile so it reads like real weathered metal
  for (let i = 0; i < 420; i++) {
    const x = seeded(i * 5 + 100) * 1024;
    const y = seeded(i * 5 + 101) * 1024;
    const r = 8 + seeded(i * 5 + 102) * 44;
    const g = dc.createRadialGradient(x, y, 1, x, y, r);
    if (i % 5 === 0) {
      g.addColorStop(0, 'rgba(78, 46, 22, 0.12)');
    } else if (i % 2 === 0) {
      g.addColorStop(0, 'rgba(3, 5, 8, 0.24)');
    } else {
      g.addColorStop(0, 'rgba(26, 38, 50, 0.14)');
    }
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    dc.fillStyle = g;
    dc.beginPath();
    dc.arc(x, y, r, 0, Math.PI * 2);
    dc.fill();

    dr.fillStyle = i % 3 === 0 ? 'rgba(130, 130, 130, 0.2)' : 'rgba(195, 195, 195, 0.18)';
    dr.beginPath();
    dr.arc(x, y, r * 0.75, 0, Math.PI * 2);
    dr.fill();
  }

  // Fine scuff scratches across steel floor
  dc.strokeStyle = 'rgba(165, 195, 220, 0.045)';
  dc.lineWidth = 1.2;
  for (let i = 0; i < 95; i++) {
    const x = seeded(i * 4 + 900) * 980 + 20;
    const y = seeded(i * 4 + 901) * 980 + 20;
    dc.beginPath();
    dc.moveTo(x, y);
    dc.lineTo(x + (seeded(i * 4 + 902) - 0.5) * 34, y + (seeded(i * 4 + 903) - 0.5) * 34);
    dc.stroke();
  }

  const deckMap = reg(makeTexture(deckC, { srgb: true, repeatX: 4, repeatY: 3, anisotropy }));
  const deckBump = reg(makeTexture(deckB, { srgb: false, repeatX: 4, repeatY: 3, anisotropy }));
  const deckRough = reg(makeTexture(deckR, { srgb: false, repeatX: 4, repeatY: 3, anisotropy }));

  // 2. Heavy Colony Bulkhead Brushed Steel (organic riveted plates + rust streaks)
  const blkC = makeCanvas(256, 256);
  const blkB = makeCanvas(256, 256);
  const bc = blkC.getContext('2d');
  const bb = blkB.getContext('2d');
  bc.fillStyle = '#1b242f';
  bc.fillRect(0, 0, 256, 256);
  bb.fillStyle = '#808080';
  bb.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 64) {
    bc.fillStyle = y % 128 === 0 ? '#1f2a36' : '#18212b';
    bc.fillRect(0, y, 256, 61);
    bc.fillStyle = 'rgba(5, 8, 12, 0.72)';
    bc.fillRect(0, y + 61, 256, 3);
    bb.fillStyle = '#323232';
    bb.fillRect(0, y + 61, 256, 3);
  }
  for (let i = 0; i < 180; i++) {
    const x = seeded(i * 4 + 1700) * 256;
    const y = seeded(i * 4 + 1701) * 256;
    const g = bc.createRadialGradient(x, y, 1, x, y, 10 + seeded(i * 4 + 1702) * 14);
    g.addColorStop(0, i % 5 === 0 ? 'rgba(95, 58, 28, 0.16)' : 'rgba(6, 9, 13, 0.22)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    bc.fillStyle = g;
    bc.beginPath();
    bc.arc(x, y, 22, 0, Math.PI * 2);
    bc.fill();
  }
  const bulkheadMap = reg(makeTexture(blkC, { srgb: true, repeatX: 2, repeatY: 1, anisotropy }));
  const bulkheadBump = reg(makeTexture(blkB, { srgb: false, repeatX: 2, repeatY: 1, anisotropy }));

  // 3. Weyland-Yutani Olive Composite Cargo Container Texture
  const crtC = makeCanvas(256, 256);
  const crtB = makeCanvas(256, 256);
  const cc = crtC.getContext('2d');
  const cb = crtB.getContext('2d');
  cc.fillStyle = '#2e3828';
  cc.fillRect(0, 0, 256, 256);
  cb.fillStyle = '#808080';
  cb.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 28) {
    cc.fillStyle = 'rgba(195, 210, 165, 0.06)';
    cc.fillRect(x, 0, 9, 256);
    cc.fillStyle = 'rgba(8, 12, 6, 0.28)';
    cc.fillRect(x + 14, 0, 9, 256);
    cb.fillStyle = '#c8c8c8';
    cb.fillRect(x, 0, 9, 256);
    cb.fillStyle = '#424242';
    cb.fillRect(x + 14, 0, 9, 256);
  }
  // Scratches & dirty grime
  for (let i = 0; i < 65; i++) {
    const x = seeded(i * 4 + 2300) * 256;
    const y = seeded(i * 4 + 2301) * 256;
    cc.fillStyle = 'rgba(10, 14, 8, 0.16)';
    cc.beginPath();
    cc.arc(x, y, 4 + seeded(i * 4 + 2302) * 14, 0, Math.PI * 2);
    cc.fill();
  }
  cc.strokeStyle = 'rgba(205, 214, 182, 0.18)';
  cc.lineWidth = 1.4;
  for (let i = 0; i < 24; i++) {
    const x = seeded(i * 7 + 2200) * 220 + 16;
    const y = seeded(i * 7 + 2201) * 220 + 16;
    cc.beginPath();
    cc.moveTo(x, y);
    cc.lineTo(x + 8 + seeded(i * 7 + 2202) * 16, y + (seeded(i * 7 + 2203) - 0.5) * 10);
    cc.stroke();
  }
  const crateMap = reg(makeTexture(crtC, { srgb: true, anisotropy }));
  const crateBump = reg(makeTexture(crtB, { srgb: false, anisotropy }));

  // 4. USCM Ripstop Woodland Camo BDU Fabric
  const camC = makeCanvas(256, 256);
  const camB = makeCanvas(256, 256);
  const cm = camC.getContext('2d');
  const cmb = camB.getContext('2d');
  cm.fillStyle = '#3b492c';
  cm.fillRect(0, 0, 256, 256);
  cmb.fillStyle = '#808080';
  cmb.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 26; i++) {
    const x = seeded(i * 5 + 310) * 256;
    const y = seeded(i * 5 + 311) * 256;
    const rx = 18 + seeded(i * 5 + 312) * 32;
    const ry = 10 + seeded(i * 5 + 313) * 18;
    const rot = seeded(i * 5 + 314) * Math.PI;
    cm.fillStyle = i % 3 === 0 ? '#242d1a' : i % 3 === 1 ? '#53643d' : '#181e12';
    cm.beginPath();
    cm.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
    cm.fill();
  }
  cmb.strokeStyle = '#9b9b9b';
  cmb.lineWidth = 1;
  for (let i = 0; i < 256; i += 6) {
    cmb.beginPath();
    cmb.moveTo(i, 0);
    cmb.lineTo(i, 256);
    cmb.moveTo(0, i);
    cmb.lineTo(256, i);
    cmb.stroke();
  }
  const camoMap = reg(makeTexture(camC, { srgb: true, repeatX: 2, repeatY: 2, anisotropy }));
  const camoBump = reg(makeTexture(camB, { srgb: false, repeatX: 2, repeatY: 2, anisotropy }));

  // 5. M3 Weathered Composite Armor (deep tactical olive with metallic chips)
  const armC = makeCanvas(256, 256);
  const armB = makeCanvas(256, 256);
  const ac = armC.getContext('2d');
  const ab = armB.getContext('2d');
  ac.fillStyle = '#425132';
  ac.fillRect(0, 0, 256, 256);
  ab.fillStyle = '#858585';
  ab.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 240; i++) {
    const x = seeded(i * 3 + 500) * 256;
    const y = seeded(i * 3 + 501) * 256;
    const r = 2 + seeded(i * 3 + 502) * 9;
    ac.fillStyle = i % 4 === 0 ? 'rgba(22, 28, 16, 0.22)' : 'rgba(90, 110, 68, 0.14)';
    ac.beginPath();
    ac.arc(x, y, r, 0, Math.PI * 2);
    ac.fill();
  }
  ac.strokeStyle = 'rgba(205, 220, 195, 0.26)';
  ab.strokeStyle = '#3c3c3c';
  ac.lineWidth = 1.4;
  ab.lineWidth = 1.6;
  for (let i = 0; i < 36; i++) {
    const x = seeded(i * 7 + 800) * 230 + 10;
    const y = seeded(i * 7 + 801) * 230 + 10;
    const dx = 8 + seeded(i * 7 + 802) * 18;
    const dy = (seeded(i * 7 + 803) - 0.5) * 12;
    ac.beginPath();
    ac.moveTo(x, y);
    ac.lineTo(x + dx, y + dy);
    ac.stroke();
    ab.beginPath();
    ab.moveTo(x, y);
    ab.lineTo(x + dx, y + dy);
    ab.stroke();
  }
  const armorMap = reg(makeTexture(armC, { srgb: true, anisotropy }));
  const armorBump = reg(makeTexture(armB, { srgb: false, anisotropy }));

  // 6. Giger Biomechanical Xenomorph Chitin (ribbed organic sheen)
  const chiC = makeCanvas(256, 256);
  const chiB = makeCanvas(256, 256);
  const chiR = makeCanvas(256, 256);
  const xc = chiC.getContext('2d');
  const xb = chiB.getContext('2d');
  const xr = chiR.getContext('2d');
  xc.fillStyle = '#0f151e';
  xc.fillRect(0, 0, 256, 256);
  xb.fillStyle = '#787878';
  xb.fillRect(0, 0, 256, 256);
  xr.fillStyle = '#3c3c3c';
  xr.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 12) {
    xc.strokeStyle = y % 24 === 0 ? 'rgba(115, 155, 198, 0.24)' : 'rgba(3, 5, 8, 0.65)';
    xc.lineWidth = 3.2;
    xc.beginPath();
    xc.moveTo(0, y);
    xc.bezierCurveTo(84, y + 4, 172, y - 4, 256, y);
    xc.stroke();

    xb.strokeStyle = y % 24 === 0 ? '#ebebeb' : '#242424';
    xb.lineWidth = 4;
    xb.beginPath();
    xb.moveTo(0, y);
    xb.bezierCurveTo(84, y + 4, 172, y - 4, 256, y);
    xb.stroke();
  }
  const chitinMap = reg(makeTexture(chiC, { srgb: true, anisotropy }));
  const chitinBump = reg(makeTexture(chiB, { srgb: false, anisotropy }));
  const chitinRough = reg(makeTexture(chiR, { srgb: false, anisotropy }));

  // 7. Brushed Gunmetal
  const gunC = makeCanvas(64, 64);
  const gc = gunC.getContext('2d');
  gc.fillStyle = '#252b33';
  gc.fillRect(0, 0, 64, 64);
  for (let x = 0; x < 64; x += 2) {
    gc.fillStyle = x % 4 === 0 ? 'rgba(205, 220, 238, 0.1)' : 'rgba(6, 8, 12, 0.28)';
    gc.fillRect(x, 0, 1, 64);
  }
  const gunmetalMap = reg(makeTexture(gunC, { srgb: true, anisotropy }));

  // 8. Soft Feathered Organic Puddle Albedo + Alpha + Caustic Bump (breaks flat polygon shape completely!)
  const pudC = makeCanvas(256, 256);
  const pudB = makeCanvas(256, 256);
  const pc = pudC.getContext('2d');
  const pb = pudB.getContext('2d');
  pb.fillStyle = '#808080';
  pb.fillRect(0, 0, 256, 256);

  // Build soft multi-lobed organic puddle silhouette with feathered wet concrete absorption halo
  const pGrad = pc.createRadialGradient(128, 128, 12, 128, 128, 118);
  pGrad.addColorStop(0, 'rgba(6, 18, 28, 0.88)');
  pGrad.addColorStop(0.55, 'rgba(9, 24, 38, 0.72)');
  pGrad.addColorStop(0.82, 'rgba(5, 14, 22, 0.42)');
  pGrad.addColorStop(1, 'rgba(4, 10, 16, 0)');
  pc.fillStyle = pGrad;
  pc.beginPath();
  for (let i = 0; i <= 48; i++) {
    const th = (i / 48) * Math.PI * 2;
    const w = 0.86 + Math.sin(th * 2 + 0.5) * 0.1 + Math.cos(th * 3 - 0.3) * 0.12 + Math.sin(th * 5 + 1.1) * 0.05;
    const px = 128 + Math.cos(th) * 108 * w;
    const py = 128 + Math.sin(th) * 108 * w;
    if (i === 0) pc.moveTo(px, py);
    else pc.lineTo(px, py);
  }
  pc.closePath();
  pc.fill();

  for (let i = 0; i < 36; i++) {
    const x = 44 + seeded(i * 4 + 3100) * 168;
    const y = 44 + seeded(i * 4 + 3101) * 168;
    const rad = 10 + seeded(i * 4 + 3102) * 24;
    const rg = pc.createRadialGradient(x, y, 1, x, y, rad);
    rg.addColorStop(0, i % 3 === 0 ? 'rgba(65, 118, 152, 0.11)' : 'rgba(6, 16, 26, 0.22)');
    rg.addColorStop(1, 'rgba(0, 0, 0, 0)');
    pc.fillStyle = rg;
    pc.beginPath();
    pc.arc(x, y, rad, 0, Math.PI * 2);
    pc.fill();

    const bg = pb.createRadialGradient(x, y, 1, x, y, rad);
    bg.addColorStop(0, i % 2 === 0 ? '#989898' : '#686868');
    bg.addColorStop(1, 'rgba(128, 128, 128, 0)');
    pb.fillStyle = bg;
    pb.beginPath();
    pb.arc(x, y, rad, 0, Math.PI * 2);
    pb.fill();
  }
  const waterMap = reg(makeTexture(pudC, { srgb: true, anisotropy }));
  const waterBump = reg(makeTexture(pudB, { srgb: false, anisotropy }));

  // 9. Foaming Corrosive Acid Splatter Sprite
  const acdC = makeCanvas(128, 128);
  const adc = acdC.getContext('2d');
  const sg = adc.createRadialGradient(64, 64, 6, 64, 64, 58);
  sg.addColorStop(0, 'rgba(155, 255, 62, 0.86)');
  sg.addColorStop(0.55, 'rgba(72, 185, 16, 0.68)');
  sg.addColorStop(0.84, 'rgba(16, 36, 6, 0.56)');
  sg.addColorStop(1, 'rgba(10, 18, 4, 0)');
  adc.fillStyle = sg;
  adc.beginPath();
  adc.arc(64, 64, 58, 0, Math.PI * 2);
  adc.fill();
  for (let i = 0; i < 65; i++) {
    const a = seeded(i * 3 + 6100) * Math.PI * 2;
    const d = seeded(i * 3 + 6101) * 44;
    const r = 1.5 + seeded(i * 3 + 6102) * 5.2;
    adc.fillStyle = i % 3 === 0 ? 'rgba(225, 255, 160, 0.55)' : 'rgba(20, 52, 6, 0.45)';
    adc.beginPath();
    adc.arc(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, r, 0, Math.PI * 2);
    adc.fill();
  }
  const acidDecalMap = reg(makeTexture(acdC, { srgb: true }));

  // 10. Charred Scorch Soot Decal
  const scoC = makeCanvas(128, 128);
  const scc = scoC.getContext('2d');
  const scg = scc.createRadialGradient(64, 64, 6, 64, 64, 58);
  scg.addColorStop(0, 'rgba(8, 6, 5, 0.92)');
  scg.addColorStop(0.55, 'rgba(18, 14, 12, 0.65)');
  scg.addColorStop(1, 'rgba(0, 0, 0, 0)');
  scc.fillStyle = scg;
  scc.beginPath();
  scc.arc(64, 64, 58, 0, Math.PI * 2);
  scc.fill();
  const scorchDecalMap = reg(makeTexture(scoC, { srgb: true }));

  // 11. Contact AO shadow sprite & Boot Print
  const shC = makeCanvas(64, 64);
  const shx = shC.getContext('2d');
  const shg = shx.createRadialGradient(32, 32, 4, 32, 32, 30);
  shg.addColorStop(0, 'rgba(0, 0, 0, 0.66)');
  shg.addColorStop(0.6, 'rgba(0, 0, 0, 0.3)');
  shg.addColorStop(1, 'rgba(0, 0, 0, 0)');
  shx.fillStyle = shg;
  shx.fillRect(0, 0, 64, 64);
  const contactShadowMap = reg(makeTexture(shC, { srgb: true }));

  const fpC = makeCanvas(32, 16);
  const fpx = fpC.getContext('2d');
  fpx.fillStyle = 'rgba(125, 195, 235, 0.72)';
  fpx.fillRect(4, 3, 14, 10);
  fpx.fillRect(20, 4, 9, 8);
  const bootPrintMap = reg(makeTexture(fpC, { srgb: true }));

  // 12. Volumetric Flashlight Cone Gradient Texture (v=1 top = lamp apex, v=0 bottom = far cone rim)
  const coneC = makeCanvas(64, 256);
  const ccx = coneC.getContext('2d');
  const cg = ccx.createLinearGradient(0, 0, 0, 256);
  cg.addColorStop(0, 'rgba(220, 245, 255, 0.22)');
  cg.addColorStop(0.35, 'rgba(190, 232, 255, 0.09)');
  cg.addColorStop(0.85, 'rgba(160, 215, 245, 0.02)');
  cg.addColorStop(1, 'rgba(150, 205, 240, 0)');
  ccx.fillStyle = cg;
  ccx.fillRect(0, 0, 64, 256);
  const flashlightConeMap = reg(makeTexture(coneC, { srgb: true }));

  // 13. Billboards: Flames, Smoke, Steam, Acid Fume, Muzzle Flash
  const flameSprites = [];
  for (let v = 0; v < 3; v++) {
    const fc = makeCanvas(96, 96);
    const fx = fc.getContext('2d');
    const gOuter = fx.createRadialGradient(48, 48, 4, 48, 48, 44);
    gOuter.addColorStop(0, 'rgba(255, 248, 196, 0.96)');
    gOuter.addColorStop(0.32, 'rgba(255, 162, 42, 0.85)');
    gOuter.addColorStop(0.7, 'rgba(235, 65, 12, 0.42)');
    gOuter.addColorStop(1, 'rgba(85, 14, 4, 0)');
    fx.fillStyle = gOuter;
    fx.fillRect(0, 0, 96, 96);
    for (let t = 0; t < 6; t++) {
      const a = seeded(v * 20 + t * 5 + 700) * Math.PI * 2;
      const d = 6 + seeded(v * 20 + t * 5 + 701) * 16;
      const r = 10 + seeded(v * 20 + t * 5 + 702) * 14;
      const tg = fx.createRadialGradient(48 + Math.cos(a) * d, 48 + Math.sin(a) * d, 1, 48 + Math.cos(a) * d, 48 + Math.sin(a) * d, r);
      tg.addColorStop(0, 'rgba(255, 232, 130, 0.6)');
      tg.addColorStop(1, 'rgba(255, 95, 15, 0)');
      fx.fillStyle = tg;
      fx.beginPath();
      fx.arc(48 + Math.cos(a) * d, 48 + Math.sin(a) * d, r, 0, Math.PI * 2);
      fx.fill();
    }
    flameSprites.push(reg(makeTexture(fc, { srgb: true })));
  }

  const smokeSprites = [0, 1, 2].map((v) =>
    reg(
      makeCloudSpriteTexture(
        64,
        {
          inner: 'rgba(185, 200, 214, 0.48)',
          mid: 'rgba(115, 130, 145, 0.22)',
          outer: 'rgba(60, 72, 82, 0)',
        },
        v,
        100
      )
    )
  );

  const steamSprites = [0, 1, 2].map((v) =>
    reg(
      makeCloudSpriteTexture(
        64,
        {
          inner: 'rgba(202, 232, 250, 0.36)',
          mid: 'rgba(145, 192, 224, 0.16)',
          outer: 'rgba(90, 140, 175, 0)',
        },
        v,
        300
      )
    )
  );

  const acidFumeSprites = [0, 1, 2].map((v) =>
    reg(
      makeCloudSpriteTexture(
        64,
        {
          inner: 'rgba(165, 255, 88, 0.42)',
          mid: 'rgba(95, 215, 36, 0.18)',
          outer: 'rgba(38, 135, 14, 0)',
        },
        v,
        500
      )
    )
  );

  const muzzleSprites = [];
  for (let v = 0; v < 3; v++) {
    const mc = makeCanvas(96, 96);
    const mx = mc.getContext('2d');
    const ox = 20;
    const oy = 48;
    const gg = mx.createRadialGradient(ox + 16, oy, 1, ox + 16, oy, 36);
    gg.addColorStop(0, 'rgba(255, 255, 240, 0.96)');
    gg.addColorStop(0.38, 'rgba(255, 185, 72, 0.65)');
    gg.addColorStop(1, 'rgba(255, 95, 15, 0)');
    mx.fillStyle = gg;
    mx.beginPath();
    mx.arc(ox + 16, oy, 36, 0, Math.PI * 2);
    mx.fill();

    const spikeAngles = [0, 0.1, -0.1, 1.08 + v * 0.08, -1.08 - v * 0.08];
    const spikeLens = [52, 34, 34, 24, 24];
    for (let i = 0; i < spikeAngles.length; i++) {
      const ang = spikeAngles[i];
      const len = spikeLens[i] * (0.9 + seeded(v * 11 + i) * 0.22);
      mx.save();
      mx.translate(ox, oy);
      mx.rotate(ang);
      const sg2 = mx.createLinearGradient(0, 0, len, 0);
      sg2.addColorStop(0, 'rgba(255, 255, 248, 0.98)');
      sg2.addColorStop(0.5, 'rgba(255, 195, 72, 0.72)');
      sg2.addColorStop(1, 'rgba(255, 95, 12, 0)');
      mx.fillStyle = sg2;
      mx.beginPath();
      mx.moveTo(0, -4);
      mx.lineTo(len, 0);
      mx.lineTo(0, 4);
      mx.closePath();
      mx.fill();
      mx.restore();
    }
    muzzleSprites.push(reg(makeTexture(mc, { srgb: true })));
  }

  return {
    deckMap,
    deckBump,
    deckRough,
    bulkheadMap,
    bulkheadBump,
    crateMap,
    crateBump,
    camoMap,
    camoBump,
    armorMap,
    armorBump,
    chitinMap,
    chitinBump,
    chitinRough,
    gunmetalMap,
    waterMap,
    waterBump,
    acidDecalMap,
    scorchDecalMap,
    contactShadowMap,
    bootPrintMap,
    flashlightConeMap,
    flameSprites,
    smokeSprites,
    steamSprites,
    acidFumeSprites,
    muzzleSprites,
    dispose() {
      for (const tex of disposables) {
        tex.dispose();
      }
    },
  };
}
