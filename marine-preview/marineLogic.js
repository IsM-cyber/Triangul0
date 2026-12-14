// Pure simulation, physics, gait sync, weapons, Xenomorph AI & Motion Tracker logic
// Completely standalone from Triangul0 gameplay files.

export const WORLD_WIDTH = 1200;
export const WORLD_HEIGHT = 820;

export const MARINE_SPEC = Object.freeze({
  radius: 12, // ~24px silhouette matching Triangul0 logical scale at 1x
  walkSpeed: 195,
  backpedalScale: 0.78,
  strafeScale: 0.88,
  maxHp: 100,
});

export const WEAPON_SPECS = Object.freeze({
  pulse: Object.freeze({
    id: 'pulse',
    key: '1',
    name: 'M41A Pulse Rifle',
    shortLabel: 'M41A PULSE',
    fireIntervalMs: 95,
    magSize: 95,
    reloadMs: 1100,
    projectileSpeed: 760,
    damage: 14,
    spreadRad: 0.055,
    recoilKick: 4.5,
    pellets: 1,
    ejectShell: true,
    color: '#ffe08a',
    tracerColor: '#fff1b8',
  }),
  smartgun: Object.freeze({
    id: 'smartgun',
    key: '2',
    name: 'M56 Smartgun',
    shortLabel: 'M56 SMARTGUN',
    fireIntervalMs: 72,
    magSize: 150,
    reloadMs: 1450,
    projectileSpeed: 840,
    damage: 11,
    spreadRad: 0.075,
    recoilKick: 5.5,
    pellets: 1,
    autoTrackRad: 0.38,
    ejectShell: true,
    color: '#ff925c',
    tracerColor: '#ffd2a6',
  }),
  flamer: Object.freeze({
    id: 'flamer',
    key: '3',
    name: 'M240 Incinerator',
    shortLabel: 'M240 FLAMER',
    fireIntervalMs: 42,
    magSize: 120,
    reloadMs: 1300,
    projectileSpeed: 340,
    damage: 6,
    spreadRad: 0.24,
    recoilKick: 1.6,
    pellets: 2,
    ejectShell: false,
    color: '#ff7b29',
    tracerColor: '#ffe38f',
  }),
});

export const XENO_ARCHETYPES = Object.freeze({
  runner: Object.freeze({
    type: 'runner',
    label: 'Runner',
    radius: 10,
    speed: 142,
    hp: 34,
    flankBias: 0.65,
    carapace: '#12161f',
    highlight: '#7ea2c9',
    acidColor: '#8dff2e',
  }),
  drone: Object.freeze({
    type: 'drone',
    label: 'Drone',
    radius: 13,
    speed: 104,
    hp: 58,
    flankBias: 0.25,
    carapace: '#0d1118',
    highlight: '#96b6d8',
    acidColor: '#76ff1a',
  }),
  praetorian: Object.freeze({
    type: 'praetorian',
    label: 'Praetorian',
    radius: 18,
    speed: 74,
    hp: 130,
    flankBias: 0.08,
    carapace: '#090c12',
    highlight: '#b4cbe3',
    acidColor: '#9dff38',
  }),
});

export function createColonyObstacles() {
  // LV-426 Sulaco / Hadley's Hope atmospheric corridor & crate layout
  return [
    // Outer corridor bulkheads (inset slightly for clean wall rim)
    { id: 'wall-n', x: 0, y: 0, w: WORLD_WIDTH, h: 28, kind: 'bulkhead' },
    { id: 'wall-s', x: 0, y: WORLD_HEIGHT - 28, w: WORLD_WIDTH, h: 28, kind: 'bulkhead' },
    { id: 'wall-w', x: 0, y: 28, w: 28, h: WORLD_HEIGHT - 56, kind: 'bulkhead' },
    { id: 'wall-e', x: 0 + WORLD_WIDTH - 28, y: 28, w: 28, h: WORLD_HEIGHT - 56, kind: 'bulkhead' },

    // Structural columns & Weyland-Yutani cargo crates
    { id: 'pillar-nw', x: 240, y: 185, w: 72, h: 72, kind: 'pillar' },
    { id: 'crate-nw', x: 312, y: 205, w: 46, h: 38, kind: 'crate' },

    { id: 'pillar-ne', x: 870, y: 175, w: 76, h: 76, kind: 'pillar' },
    { id: 'crate-ne', x: 822, y: 194, w: 48, h: 42, kind: 'crate' },

    { id: 'bulkhead-mid-top', x: 548, y: 120, w: 104, h: 36, kind: 'bulkhead' },
    { id: 'bulkhead-mid-bot', x: 548, y: 660, w: 104, h: 36, kind: 'bulkhead' },

    { id: 'crate-sw', x: 250, y: 530, w: 84, h: 52, kind: 'crate' },
    { id: 'pillar-se', x: 870, y: 525, w: 74, h: 74, kind: 'pillar' },
    { id: 'crate-se', x: 790, y: 550, w: 54, h: 44, kind: 'crate' },
  ];
}

export function createColonyEnvironment() {
  return {
    puddles: [
      { id: 'puddle-center', x: 520, y: 360, rx: 56, ry: 34, rot: 0.28, seed: 0.17 },
      { id: 'puddle-nw', x: 390, y: 270, rx: 44, ry: 28, rot: -0.45, seed: 0.43 },
      { id: 'puddle-ne', x: 755, y: 285, rx: 48, ry: 30, rot: 0.6, seed: 0.69 },
      { id: 'puddle-sw', x: 420, y: 550, rx: 52, ry: 32, rot: -0.2, seed: 0.84 },
      { id: 'puddle-se', x: 735, y: 525, rx: 42, ry: 26, rot: 0.35, seed: 0.29 },
    ],
    steamVents: [
      { id: 'vent-top', x: 598, y: 158, angle: Math.PI * 0.5, nextBurstMs: 300, activeUntilMs: 1400 },
      { id: 'vent-nw', x: 314, y: 222, angle: 0.15, nextBurstMs: 1100, activeUntilMs: 0 },
      { id: 'vent-se', x: 868, y: 562, angle: Math.PI - 0.15, nextBurstMs: 1900, activeUntilMs: 0 },
    ],
  };
}

export function computeMarineArmPose(recoilOffset = 0, weaponId = 'pulse') {
  // Subtle shoulder-absorbed kick (max ~1.6px on gun/wrists; shoulders stay planted at 0)
  const kick = Math.min(1.6, Math.max(0, recoilOffset) * 0.24);
  if (weaponId === 'smartgun') {
    return {
      gunKickX: -kick,
      rightArm: [
        [0.0, 7.6],
        [4.2 - kick * 0.35, 6.2],
        [6.8 - kick, 4.1],
      ],
      rightElbowPad: [4.1 - kick * 0.35, 6.2],
      leftArm: [
        [0.4, -7.6],
        [8.6 - kick * 0.4, -5.2],
        [16.6 - kick * 0.85, -2.0],
      ],
      leftElbowPad: [8.4 - kick * 0.4, -5.2],
    };
  }
  return {
    gunKickX: -kick,
    rightArm: [
      [0.0, 7.6],
      [4.1 - kick * 0.3, 5.4],
      [6.9 - kick, 2.8],
    ],
    rightElbowPad: [4.0 - kick * 0.3, 5.4],
    leftArm: [
      [0.4, -7.6],
      [8.9 - kick * 0.35, -4.4],
      [17.2 - kick * 0.8, -0.7],
    ],
    leftElbowPad: [8.7 - kick * 0.35, -4.4],
  };
}

export function normalizeAngle(angle) {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function lerpAngle(from, to, t) {
  const diff = normalizeAngle(to - from);
  return normalizeAngle(from + diff * Math.min(1, Math.max(0, t)));
}

export function resolveCircleObstacles(x, y, radius, obstacles) {
  let cx = x;
  let cy = y;
  for (let i = 0; i < obstacles.length; i++) {
    const ob = obstacles[i];
    const nearestX = Math.max(ob.x, Math.min(cx, ob.x + ob.w));
    const nearestY = Math.max(ob.y, Math.min(cy, ob.y + ob.h));
    const dx = cx - nearestX;
    const dy = cy - nearestY;
    const distSq = dx * dx + dy * dy;

    if (distSq < radius * radius) {
      if (distSq > 1e-6) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        cx += (dx / dist) * push;
        cy += (dy / dist) * push;
      } else {
        // Center ended up inside AABB: eject out of shortest face
        const leftPen = cx - ob.x;
        const rightPen = ob.x + ob.w - cx;
        const topPen = cy - ob.y;
        const bottomPen = ob.y + ob.h - cy;
        const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
        if (minPen === leftPen) cx = ob.x - radius;
        else if (minPen === rightPen) cx = ob.x + ob.w + radius;
        else if (minPen === topPen) cy = ob.y - radius;
        else cy = ob.y + ob.h + radius;
      }
    }
  }
  cx = Math.max(28 + radius, Math.min(WORLD_WIDTH - 28 - radius, cx));
  cy = Math.max(28 + radius, Math.min(WORLD_HEIGHT - 28 - radius, cy));
  return { x: cx, y: cy };
}

export function segmentIntersectsRect(x1, y1, x2, y2, rect) {
  const minX = rect.x;
  const maxX = rect.x + rect.w;
  const minY = rect.y;
  const maxY = rect.y + rect.h;

  let t0 = 0;
  let t1 = 1;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const p = [-dx, dx, -dy, dy];
  const q = [x1 - minX, maxX - x1, y1 - minY, maxY - y1];

  for (let i = 0; i < 4; i++) {
    if (Math.abs(p[i]) < 1e-8) {
      if (q[i] < 0) return false;
    } else {
      const t = q[i] / p[i];
      if (p[i] < 0) {
        if (t > t1) return false;
        if (t > t0) t0 = t;
      } else {
        if (t < t0) return false;
        if (t < t1) t1 = t;
      }
    }
  }
  return t0 <= t1;
}

export function pointHitsObstacles(x, y, radius, obstacles) {
  for (let i = 0; i < obstacles.length; i++) {
    const ob = obstacles[i];
    const nx = Math.max(ob.x, Math.min(x, ob.x + ob.w));
    const ny = Math.max(ob.y, Math.min(y, ob.y + ob.h));
    const dx = x - nx;
    const dy = y - ny;
    if (dx * dx + dy * dy <= radius * radius) return ob;
  }
  return null;
}

function createSpawnedXeno(type, x, y, index) {
  const arch = XENO_ARCHETYPES[type] || XENO_ARCHETYPES.drone;
  return {
    id: `xeno_${type}_${index}_${Math.floor(Math.random() * 100000)}`,
    type: arch.type,
    x,
    y,
    vx: 0,
    vy: 0,
    radius: arch.radius,
    speed: arch.speed,
    hp: arch.hp,
    maxHp: arch.hp,
    flankBias: arch.flankBias,
    flankSign: index % 2 === 0 ? 1 : -1,
    angle: Math.atan2(WORLD_HEIGHT * 0.5 - y, WORLD_WIDTH * 0.5 - x),
    tailPhase: Math.random() * Math.PI * 2,
    legPhase: Math.random() * Math.PI * 2,
    hitFlashMs: 0,
    lungeCooldownMs: 0,
    lungeActiveMs: 0,
    movingSpeed: 0,
    dyingMs: 0,
  };
}

export function createInitialPreviewState() {
  const obstacles = createColonyObstacles();
  const env = createColonyEnvironment();
  const spawnSlots = [
    { type: 'drone', x: 185, y: 120 },
    { type: 'runner', x: 1020, y: 145 },
    { type: 'drone', x: 1030, y: 690 },
    { type: 'runner', x: 175, y: 695 },
    { type: 'praetorian', x: 980, y: 410 },
  ];

  return {
    timeMs: 0,
    zoomScale: 2, // 1 = exact Triangul0 logical size, 2 = tactical default, 3 = detail inspect
    cameraPitchMode: '3d', // '3d' angled cenital (~77deg) or 'top' (~88deg straight down)
    flashlightOn: true,
    trackerOn: true,
    muted: false,
    showXenos: true,
    paused: false,
    marine: {
      x: WORLD_WIDTH * 0.5,
      y: WORLD_HEIGHT * 0.5,
      vx: 0,
      vy: 0,
      radius: MARINE_SPEC.radius,
      aimAngle: 0,
      legAngle: 0,
      walkPhase: 0,
      strideBlend: 0,
      moveForwardAxis: 0,
      moveStrafeAxis: 0,
      breathPhase: 0,
      recoilOffset: 0,
      muzzleFlashMs: 0,
      muzzleAngle: 0,
      hp: MARINE_SPEC.maxHp,
      maxHp: MARINE_SPEC.maxHp,
      hurtFlashMs: 0,
      hurtCooldownMs: 0,
      wetBootMs: 0,
    },
    weaponId: 'pulse',
    ammo: {
      pulse: WEAPON_SPECS.pulse.magSize,
      smartgun: WEAPON_SPECS.smartgun.magSize,
      flamer: WEAPON_SPECS.flamer.magSize,
    },
    reloadingUntilMs: 0,
    lastFireAtMs: -999,
    kills: 0,
    shotsFired: 0,
    smartgunTarget: null,
    camera: {
      x: WORLD_WIDTH * 0.5,
      y: WORLD_HEIGHT * 0.5,
      shake: 0,
    },
    obstacles,
    puddles: env.puddles,
    steamVents: env.steamVents,
    xenos: spawnSlots.map((slot, idx) => createSpawnedXeno(slot.type, slot.x, slot.y, idx)),
    projectiles: [],
    particles: [],
    casings: [],
    acidStains: [],
    scorchStains: [],
    corpses: [],
    ripples: [],
    footprints: [],
    events: [], // ephemeral sound/effect cues consumed by main loop
  };
}

export function selectWeapon(state, weaponId) {
  if (!WEAPON_SPECS[weaponId]) return false;
  if (state.weaponId === weaponId) return false;
  state.weaponId = weaponId;
  state.reloadingUntilMs = 0;
  return true;
}

export function triggerReload(state) {
  const spec = WEAPON_SPECS[state.weaponId];
  if (!spec) return false;
  if (state.reloadingUntilMs > state.timeMs) return false;
  if (state.ammo[spec.id] >= spec.magSize) return false;
  state.reloadingUntilMs = state.timeMs + spec.reloadMs;
  state.events.push({ type: 'reload', weaponId: spec.id });
  return true;
}

export function findSmartgunTarget(marineX, marineY, aimAngle, xenos, autoTrackRad) {
  let bestTarget = null;
  let bestScore = Infinity;
  for (let i = 0; i < xenos.length; i++) {
    const xeno = xenos[i];
    if (!xeno || xeno.dyingMs > 0) continue;
    const dx = xeno.x - marineX;
    const dy = xeno.y - marineY;
    const dist = Math.hypot(dx, dy);
    if (dist > 440 || dist < 12) continue;
    const ang = Math.atan2(dy, dx);
    const diff = Math.abs(normalizeAngle(ang - aimAngle));
    if (diff <= autoTrackRad) {
      const score = diff * 180 + dist * 0.15;
      if (score < bestScore) {
        bestScore = score;
        bestTarget = { id: xeno.id, x: xeno.x, y: xeno.y, angle: ang, dist };
      }
    }
  }
  return bestTarget;
}

export function computeSmartgunAngle(marineX, marineY, aimAngle, xenos, autoTrackRad) {
  const target = findSmartgunTarget(marineX, marineY, aimAngle, xenos, autoTrackRad);
  return target ? target.angle : aimAngle;
}

export function isPointInsidePuddle(x, y, puddle) {
  const dx = x - puddle.x;
  const dy = y - puddle.y;
  const c = Math.cos(-puddle.rot);
  const s = Math.sin(-puddle.rot);
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  return (lx * lx) / (puddle.rx * puddle.rx) + (ly * ly) / (puddle.ry * puddle.ry) <= 1;
}

export function pointInAnyPuddle(x, y, puddles) {
  if (!puddles) return false;
  for (let i = 0; i < puddles.length; i++) {
    if (isPointInsidePuddle(x, y, puddles[i])) return true;
  }
  return false;
}

export function tryFireWeapon(state, randFn = Math.random) {
  const spec = WEAPON_SPECS[state.weaponId];
  if (!spec) return false;
  if (state.reloadingUntilMs > state.timeMs) return false;
  if (state.timeMs - state.lastFireAtMs < spec.fireIntervalMs) return false;

  if (state.ammo[spec.id] <= 0) {
    triggerReload(state);
    return false;
  }

  state.lastFireAtMs = state.timeMs;
  state.ammo[spec.id] -= 1;
  state.shotsFired += 1;

  const m = state.marine;
  const muzzleDist = m.radius + (spec.id === 'smartgun' ? 14 : 11);
  let baseAngle = m.aimAngle;
  if (spec.id === 'smartgun' && state.showXenos) {
    baseAngle = computeSmartgunAngle(m.x, m.y, m.aimAngle, state.xenos, spec.autoTrackRad);
  }

  const tipX = m.x + Math.cos(m.aimAngle) * muzzleDist;
  const tipY = m.y + Math.sin(m.aimAngle) * muzzleDist;

  if (spec.id === 'flamer') {
    for (let p = 0; p < spec.pellets; p++) {
      const spread = (randFn() - 0.5) * spec.spreadRad;
      const ang = baseAngle + spread;
      const spd = spec.projectileSpeed * (0.82 + randFn() * 0.36);
      state.projectiles.push({
        kind: 'flame',
        x: tipX,
        y: tipY,
        prevX: tipX,
        prevY: tipY,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        lifeMs: 420 + randFn() * 140,
        maxLifeMs: 560,
        radius: 6.5 + randFn() * 5,
        damage: spec.damage,
        color: spec.color,
        seed: randFn(),
        rot: ang + (randFn() - 0.5) * 1.6,
        spin: (randFn() - 0.5) * 7.5,
        variant: Math.floor(randFn() * 4),
      });
    }
    if (state.particles.length < 360 && randFn() < 0.72) {
      const eAng = baseAngle + (randFn() - 0.5) * 0.5;
      const eSpd = 120 + randFn() * 145;
      state.particles.push({
        kind: 'ember',
        x: tipX,
        y: tipY,
        prevX: tipX,
        prevY: tipY,
        vx: Math.cos(eAng) * eSpd,
        vy: Math.sin(eAng) * eSpd,
        size: 1.2 + randFn() * 1.1,
        lifeMs: 280 + randFn() * 240,
        maxLifeMs: 520,
        color: '#ffaa44',
      });
    }
    state.events.push({ type: 'fire', weaponId: spec.id });
  } else {
    const spread = (randFn() - 0.5) * spec.spreadRad;
    const ang = baseAngle + spread;
    state.projectiles.push({
      kind: 'bullet',
      x: tipX,
      y: tipY,
      prevX: tipX,
      prevY: tipY,
      spawnX: tipX,
      spawnY: tipY,
      vx: Math.cos(ang) * spec.projectileSpeed,
      vy: Math.sin(ang) * spec.projectileSpeed,
      lifeMs: 950,
      maxLifeMs: 950,
      radius: spec.id === 'smartgun' ? 2.6 : 2.1,
      damage: spec.damage,
      color: spec.color,
      tracerColor: spec.tracerColor,
    });

    if (spec.ejectShell && state.casings.length < 180) {
      const ejectAng = m.aimAngle + Math.PI * 0.52 + (randFn() - 0.5) * 0.35;
      const ejectSpd = 65 + randFn() * 55;
      state.casings.push({
        x: m.x + Math.cos(m.aimAngle) * 5,
        y: m.y + Math.sin(m.aimAngle) * 5,
        vx: Math.cos(ejectAng) * ejectSpd,
        vy: Math.sin(ejectAng) * ejectSpd,
        rot: randFn() * Math.PI * 2,
        vRot: (randFn() - 0.5) * 18,
        lifeMs: 3200,
      });
    }
    if (state.particles.length < 360) {
      const smokeAng = baseAngle + (randFn() - 0.5) * 0.48;
      const smokeSpd = 22 + randFn() * 38;
      state.particles.push({
        kind: 'smoke',
        x: tipX,
        y: tipY,
        vx: Math.cos(smokeAng) * smokeSpd,
        vy: Math.sin(smokeAng) * smokeSpd,
        size: 3.6 + randFn() * 2.4,
        growRate: 13.5,
        rot: randFn() * Math.PI * 2,
        vRot: (randFn() - 0.5) * 3.4,
        variant: Math.floor(randFn() * 3),
        lifeMs: 320 + randFn() * 220,
        maxLifeMs: 540,
        color: 'rgba(190, 206, 218, 0.38)',
      });
    }
    state.events.push({ type: 'fire', weaponId: spec.id });
  }

  m.recoilOffset = Math.min(7, m.recoilOffset + spec.recoilKick);
  m.muzzleFlashMs = spec.id === 'flamer' ? 48 : 55;
  m.muzzleAngle = baseAngle;
  state.camera.shake = Math.min(5, state.camera.shake + (spec.id === 'smartgun' ? 1.1 : 0.7));

  if (state.ammo[spec.id] <= 0) {
    state.reloadingUntilMs = state.timeMs + spec.reloadMs;
    state.events.push({ type: 'reload', weaponId: spec.id });
  }
  return true;
}

export function spawnAcidSplatter(state, x, y, impactAngle, xenoType, randFn = Math.random) {
  const arch = XENO_ARCHETYPES[xenoType] || XENO_ARCHETYPES.drone;
  const count = xenoType === 'praetorian' ? 18 : 11;
  const baseAng = impactAngle;

  for (let i = 0; i < count; i++) {
    const spread = (randFn() - 0.5) * 1.85;
    const ang = baseAng + spread;
    const spd = 45 + randFn() * (xenoType === 'praetorian' ? 185 : 135);
    if (state.particles.length < 360) {
      state.particles.push({
        kind: 'acid',
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 1.5 + randFn() * 2.5,
        lifeMs: 260 + randFn() * 260,
        maxLifeMs: 520,
        color: arch.acidColor,
      });
    }
    if (randFn() < 0.78) {
      const dist = 3 + randFn() * (xenoType === 'praetorian' ? 42 : 28);
      state.acidStains.push({
        x: x + Math.cos(ang) * dist,
        y: y + Math.sin(ang) * dist,
        radius: 2.2 + randFn() * (xenoType === 'praetorian' ? 7.2 : 4.8),
        color: arch.acidColor,
        alpha: 0.45 + randFn() * 0.3,
        shapeSeed: randFn(),
        splatAngle: ang,
      });
      if (state.acidStains.length > 420) {
        state.acidStains.shift();
      }
    }
  }
}

export function stepPreviewSimulation(state, input, rawDt, randFn = Math.random) {
  if (state.paused) return;
  const dt = Math.min(Math.max(rawDt || 0, 0), 0.05);
  state.timeMs += dt * 1000;
  const m = state.marine;

  // Complete reload when timer finishes
  if (state.reloadingUntilMs > 0 && state.timeMs >= state.reloadingUntilMs) {
    const spec = WEAPON_SPECS[state.weaponId];
    if (spec) {
      state.ammo[spec.id] = spec.magSize;
    }
    state.reloadingUntilMs = 0;
  }

  // Movement vector
  let moveX = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let moveY = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  const moveLen = Math.hypot(moveX, moveY);
  if (moveLen > 0) {
    moveX /= moveLen;
    moveY /= moveLen;
  }

  // Aim vector
  if (Number.isFinite(input.mouseWorldX) && Number.isFinite(input.mouseWorldY)) {
    const adx = input.mouseWorldX - m.x;
    const ady = input.mouseWorldY - m.y;
    if (adx * adx + ady * ady > 1) {
      m.aimAngle = Math.atan2(ady, adx);
    }
  }

  // Directional speed scaling (slight penalty when strafing/backpedaling while aiming elsewhere)
  let speedScale = 1;
  if (moveLen > 0) {
    const moveAngle = Math.atan2(moveY, moveX);
    const alignment = Math.cos(normalizeAngle(moveAngle - m.aimAngle));
    if (alignment < -0.35) {
      speedScale = MARINE_SPEC.backpedalScale;
    } else if (Math.abs(alignment) < 0.5) {
      speedScale = MARINE_SPEC.strafeScale;
    }
  }

  const targetVx = moveX * MARINE_SPEC.walkSpeed * speedScale;
  const targetVy = moveY * MARINE_SPEC.walkSpeed * speedScale;
  const accel = Math.min(1, dt * 14);
  m.vx += (targetVx - m.vx) * accel;
  m.vy += (targetVy - m.vy) * accel;

  const prevX = m.x;
  const prevY = m.y;
  const resolved = resolveCircleObstacles(
    m.x + m.vx * dt,
    m.y + m.vy * dt,
    m.radius,
    state.obstacles
  );
  m.x = resolved.x;
  m.y = resolved.y;

  const stepDist = Math.hypot(m.x - prevX, m.y - prevY);
  const actualSpeed = dt > 1e-5 ? stepDist / dt : 0;

  const inPuddle = pointInAnyPuddle(m.x, m.y, state.puddles);
  if (inPuddle) {
    m.wetBootMs = 2600;
  } else {
    m.wetBootMs = Math.max(0, (m.wetBootMs || 0) - dt * 1000);
  }

  // Distance-synced tactical walk/strafe gait (pelvis stays aligned with combat stance,
  // turning only slightly toward diagonal motion — never twisting 90 degrees sideways)
  if (stepDist > 0.05) {
    const travelAng = Math.atan2(m.y - prevY, m.x - prevX);
    const relTravel = normalizeAngle(travelAng - m.aimAngle);
    const targetFwd = Math.cos(relTravel);
    const targetStrafe = Math.sin(relTravel);
    const axisLerp = Math.min(1, dt * 16);
    m.moveForwardAxis += (targetFwd - m.moveForwardAxis) * axisLerp;
    m.moveStrafeAxis += (targetStrafe - m.moveStrafeAxis) * axisLerp;

    const lateralRatio = Math.abs(targetStrafe);
    const cadence = 0.24 + lateralRatio * 0.08;
    const prevCycle = Math.floor(m.walkPhase / Math.PI);
    m.walkPhase += stepDist * cadence;
    const currCycle = Math.floor(m.walkPhase / Math.PI);
    if (currCycle !== prevCycle) {
      state.events.push({ type: 'footstep', lateral: lateralRatio > 0.6, wet: inPuddle });
      if (inPuddle && state.ripples) {
        state.ripples.push({
          x: m.x + (randFn() - 0.5) * 6,
          y: m.y + (randFn() - 0.5) * 6,
          radius: 3,
          maxRadius: 19,
          alpha: 0.7,
        });
        if (state.ripples.length > 42) state.ripples.shift();
      }
      if ((m.wetBootMs || 0) > 0 && state.footprints) {
        const isLeft = currCycle % 2 === 0;
        const latSide = isLeft ? -4.5 : 4.5;
        state.footprints.push({
          x: m.x - Math.sin(m.legAngle) * latSide,
          y: m.y + Math.cos(m.legAngle) * latSide,
          angle: m.legAngle,
          lifeMs: 2800,
          maxLifeMs: 2800,
        });
        if (state.footprints.length > 48) state.footprints.shift();
      }
    }

    m.strideBlend = Math.min(1, m.strideBlend + dt * 11);
    const hipCant =
      targetFwd >= -0.25 ? targetStrafe * 0.28 : -targetStrafe * 0.22;
    const desiredLegAngle = normalizeAngle(m.aimAngle + hipCant);
    m.legAngle = lerpAngle(m.legAngle, desiredLegAngle, dt * 16);
  } else {
    m.strideBlend = Math.max(0, m.strideBlend - dt * 11);
    m.moveForwardAxis *= Math.max(0, 1 - dt * 10);
    m.moveStrafeAxis *= Math.max(0, 1 - dt * 10);
    m.legAngle = lerpAngle(m.legAngle, m.aimAngle, dt * 7);
  }

  // Update Smartgun live lock target for reticle HUD
  if (state.weaponId === 'smartgun' && state.showXenos) {
    state.smartgunTarget = findSmartgunTarget(
      m.x,
      m.y,
      m.aimAngle,
      state.xenos,
      WEAPON_SPECS.smartgun.autoTrackRad
    );
  } else {
    state.smartgunTarget = null;
  }

  m.breathPhase += dt * (actualSpeed > 25 ? 6.5 : 2.8);
  m.recoilOffset = Math.max(0, m.recoilOffset - dt * 28);
  m.muzzleFlashMs = Math.max(0, m.muzzleFlashMs - dt * 1000);
  m.hurtFlashMs = Math.max(0, m.hurtFlashMs - dt * 1000);
  m.hurtCooldownMs = Math.max(0, m.hurtCooldownMs - dt * 1000);
  state.camera.shake = Math.max(0, state.camera.shake - dt * 14);

  // Ambient dripping colony ripples, steam pipe vents & sizzling acid smoke
  if (state.puddles && state.ripples && randFn() < dt * 2.2) {
    const p = state.puddles[Math.floor(randFn() * state.puddles.length)];
    if (p) {
      state.ripples.push({
        x: p.x + (randFn() - 0.5) * p.rx * 1.1,
        y: p.y + (randFn() - 0.5) * p.ry * 1.1,
        radius: 1.5,
        maxRadius: 12 + randFn() * 6,
        alpha: 0.45,
      });
      if (state.ripples.length > 42) state.ripples.shift();
    }
  }
  if (state.steamVents) {
    for (let i = 0; i < state.steamVents.length; i++) {
      const vent = state.steamVents[i];
      if (state.timeMs >= vent.nextBurstMs) {
        vent.activeUntilMs = state.timeMs + 1400 + randFn() * 900;
        vent.nextBurstMs = vent.activeUntilMs + 2400 + randFn() * 2200;
      }
      if (state.timeMs <= vent.activeUntilMs && randFn() < dt * 18 && state.particles.length < 360) {
        const sAng = vent.angle + (randFn() - 0.5) * 0.45;
        const sSpd = 38 + randFn() * 44;
        state.particles.push({
          kind: 'steam',
          x: vent.x,
          y: vent.y,
          vx: Math.cos(sAng) * sSpd,
          vy: Math.sin(sAng) * sSpd,
          size: 5.5 + randFn() * 4.5,
          growRate: 17,
          rot: randFn() * Math.PI * 2,
          vRot: (randFn() - 0.5) * 2.2,
          variant: Math.floor(randFn() * 3),
          lifeMs: 750 + randFn() * 450,
          maxLifeMs: 1200,
          color: 'rgba(180, 212, 232, 0.22)',
        });
      }
    }
  }
  if (state.acidStains.length > 0 && randFn() < dt * 5.5 && state.particles.length < 360) {
    const stain = state.acidStains[Math.floor(randFn() * state.acidStains.length)];
    if (stain) {
      state.particles.push({
        kind: 'acid_fume',
        x: stain.x + (randFn() - 0.5) * 4,
        y: stain.y + (randFn() - 0.5) * 4,
        vx: (randFn() - 0.5) * 10,
        vy: -14 - randFn() * 14,
        size: 2.6 + randFn() * 2.4,
        growRate: 6.5,
        rot: randFn() * Math.PI * 2,
        vRot: (randFn() - 0.5) * 2.4,
        variant: Math.floor(randFn() * 3),
        lifeMs: 420 + randFn() * 280,
        maxLifeMs: 700,
        color: 'rgba(145, 255, 85, 0.34)',
      });
    }
  }

  // Trigger firing when mouse/fire key held
  if (input.firing) {
    tryFireWeapon(state, randFn);
  }

  // Update projectiles
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const p = state.projectiles[i];
    p.prevX = p.x;
    p.prevY = p.y;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.lifeMs -= dt * 1000;

    if (p.kind === 'flame') {
      p.vx *= Math.pow(0.28, dt);
      p.vy *= Math.pow(0.28, dt);
      p.radius += dt * 30;
      p.rot = (p.rot || 0) + (p.spin || 0) * dt;
      if (randFn() < 0.08 && state.scorchStains.length < 180) {
        state.scorchStains.push({
          x: p.x,
          y: p.y,
          radius: 4.5 + randFn() * 6.5,
          alpha: 0.3,
          seed: randFn(),
          emberMs: 1350,
          maxEmberMs: 1350,
        });
      }
    }

    if (p.lifeMs <= 0 || pointHitsObstacles(p.x, p.y, p.kind === 'flame' ? 4 : p.radius, state.obstacles)) {
      if (p.kind === 'bullet' && state.particles.length < 360) {
        for (let s = 0; s < 5; s++) {
          const sparkAng = Math.atan2(-p.vy, -p.vx) + (randFn() - 0.5) * 1.45;
          const sparkSpd = 85 + randFn() * 145;
          state.particles.push({
            kind: 'spark',
            x: p.prevX,
            y: p.prevY,
            prevX: p.prevX,
            prevY: p.prevY,
            vx: Math.cos(sparkAng) * sparkSpd,
            vy: Math.sin(sparkAng) * sparkSpd,
            size: 1.35,
            lifeMs: 140 + randFn() * 120,
            maxLifeMs: 260,
            color: '#ffd97d',
          });
        }
      }
      state.projectiles.splice(i, 1);
      continue;
    }

    // Check hit vs active Xenomorphs
    if (state.showXenos) {
      let consumed = false;
      for (let j = state.xenos.length - 1; j >= 0; j--) {
        const xeno = state.xenos[j];
        if (!xeno || xeno.dyingMs > 0) continue;
        const hitDist = xeno.radius + p.radius;
        const dx = p.x - xeno.x;
        const dy = p.y - xeno.y;
        if (dx * dx + dy * dy <= hitDist * hitDist) {
          const hitAng = Math.atan2(p.vy, p.vx);
          xeno.hp -= p.damage;
          xeno.hitFlashMs = 70;
          xeno.x += Math.cos(hitAng) * (p.kind === 'flame' ? 1.5 : 5);
          xeno.y += Math.sin(hitAng) * (p.kind === 'flame' ? 1.5 : 5);

          if (p.kind === 'bullet') {
            spawnAcidSplatter(state, xeno.x, xeno.y, hitAng, xeno.type, randFn);
          }

          if (xeno.hp <= 0) {
            xeno.dyingMs = 340;
            state.kills += 1;
            spawnAcidSplatter(state, xeno.x, xeno.y, hitAng, xeno.type, randFn);
            if (state.corpses) {
              state.corpses.push({
                x: xeno.x,
                y: xeno.y,
                angle: xeno.angle,
                radius: xeno.radius,
                type: xeno.type,
                lifeMs: 14000,
                maxLifeMs: 14000,
              });
              if (state.corpses.length > 24) {
                state.corpses.shift();
              }
            }
            state.events.push({ type: 'xeno_die', xenoType: xeno.type });
          }

          if (p.kind === 'bullet') {
            consumed = true;
            break;
          }
        }
      }
      if (consumed) {
        state.projectiles.splice(i, 1);
      }
    }
  }

  // Update brass shell casings
  for (let i = state.casings.length - 1; i >= 0; i--) {
    const c = state.casings[i];
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.vx *= Math.pow(0.015, dt);
    c.vy *= Math.pow(0.015, dt);
    c.rot += c.vRot * dt;
    c.vRot *= Math.pow(0.03, dt);
    c.lifeMs -= dt * 1000;
    if (c.lifeMs <= 0) {
      state.casings.splice(i, 1);
    }
  }

  // Update particles & fade corpse decals / scorch embers
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const pt = state.particles[i];
    pt.prevX = pt.x;
    pt.prevY = pt.y;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vx *= Math.pow(0.12, dt);
    pt.vy *= Math.pow(0.12, dt);
    if (pt.vRot) {
      pt.rot = (pt.rot || 0) + pt.vRot * dt;
    }
    if (pt.growRate) {
      pt.size += pt.growRate * dt;
    }
    pt.lifeMs -= dt * 1000;
    if (pt.lifeMs <= 0) {
      state.particles.splice(i, 1);
    }
  }
  for (let i = 0; i < state.scorchStains.length; i++) {
    const sc = state.scorchStains[i];
    if (sc.emberMs > 0) {
      sc.emberMs = Math.max(0, sc.emberMs - dt * 1000);
    }
  }
  if (state.corpses) {
    for (let i = state.corpses.length - 1; i >= 0; i--) {
      state.corpses[i].lifeMs -= dt * 1000;
      if (state.corpses[i].lifeMs <= 0) {
        state.corpses.splice(i, 1);
      }
    }
  }
  if (state.ripples) {
    for (let i = state.ripples.length - 1; i >= 0; i--) {
      const rp = state.ripples[i];
      rp.radius += dt * 32;
      if (rp.radius >= rp.maxRadius) {
        state.ripples.splice(i, 1);
      }
    }
  }
  if (state.footprints) {
    for (let i = state.footprints.length - 1; i >= 0; i--) {
      state.footprints[i].lifeMs -= dt * 1000;
      if (state.footprints[i].lifeMs <= 0) {
        state.footprints.splice(i, 1);
      }
    }
  }

  // Update Xenomorph stalkers
  if (state.showXenos) {
    const spawnCorners = [
      { x: 115, y: 110 },
      { x: 1085, y: 110 },
      { x: 1085, y: 710 },
      { x: 115, y: 710 },
    ];
    for (let i = state.xenos.length - 1; i >= 0; i--) {
      const xeno = state.xenos[i];
      if (xeno.hitFlashMs > 0) xeno.hitFlashMs = Math.max(0, xeno.hitFlashMs - dt * 1000);

      if (xeno.dyingMs > 0) {
        xeno.dyingMs -= dt * 1000;
        if (xeno.dyingMs <= 0) {
          const slot = spawnCorners[Math.floor(randFn() * spawnCorners.length)];
          state.xenos[i] = createSpawnedXeno(xeno.type, slot.x, slot.y, i);
        }
        continue;
      }

      const toMx = m.x - xeno.x;
      const toMy = m.y - xeno.y;
      const dist = Math.hypot(toMx, toMy) || 1;
      const dirX = toMx / dist;
      const dirY = toMy / dist;

      // Stalkers flank when far, lunge when within ~150px
      const perpX = -dirY * xeno.flankSign;
      const perpY = dirX * xeno.flankSign;
      const flankWeight = dist > 140 ? xeno.flankBias : 0.08;
      let moveSpd = xeno.speed;

      xeno.lungeCooldownMs = Math.max(0, xeno.lungeCooldownMs - dt * 1000);
      if (xeno.lungeActiveMs > 0) {
        xeno.lungeActiveMs = Math.max(0, xeno.lungeActiveMs - dt * 1000);
        moveSpd *= 1.65;
      } else if (dist < 145 && dist > 38 && xeno.lungeCooldownMs <= 0) {
        xeno.lungeActiveMs = 260;
        xeno.lungeCooldownMs = 1500;
      }

      const desiredX = dirX + perpX * flankWeight;
      const desiredY = dirY + perpY * flankWeight;
      const dLen = Math.hypot(desiredX, desiredY) || 1;
      xeno.vx = (desiredX / dLen) * moveSpd;
      xeno.vy = (desiredY / dLen) * moveSpd;

      const xPrevX = xeno.x;
      const xPrevY = xeno.y;
      const res = resolveCircleObstacles(
        xeno.x + xeno.vx * dt,
        xeno.y + xeno.vy * dt,
        xeno.radius,
        state.obstacles
      );
      xeno.x = res.x;
      xeno.y = res.y;

      const moved = Math.hypot(xeno.x - xPrevX, xeno.y - xPrevY);
      xeno.movingSpeed = dt > 1e-5 ? moved / dt : 0;
      xeno.angle = lerpAngle(xeno.angle, Math.atan2(toMy, toMx), dt * 10);
      xeno.tailPhase += dt * (4.2 + (xeno.movingSpeed / 40));
      xeno.legPhase += moved * 0.28;

      // Keep minimum separation between Xenomorphs
      for (let j = i - 1; j >= 0; j--) {
        const other = state.xenos[j];
        if (!other || other.dyingMs > 0) continue;
        const sdx = xeno.x - other.x;
        const sdy = xeno.y - other.y;
        const minSep = xeno.radius + other.radius + 4;
        const sDist = Math.hypot(sdx, sdy);
        if (sDist > 0.01 && sDist < minSep) {
          const push = (minSep - sDist) * 0.5;
          xeno.x += (sdx / sDist) * push;
          xeno.y += (sdy / sDist) * push;
          other.x -= (sdx / sDist) * push;
          other.y -= (sdy / sDist) * push;
        }
      }

      // Soft contact knockback against Marine (preview regenerates/stays fun)
      const cdx = m.x - xeno.x;
      const cdy = m.y - xeno.y;
      const minContact = m.radius + xeno.radius;
      const cDist = Math.hypot(cdx, cdy);
      if (cDist > 0.01 && cDist < minContact) {
        const push = minContact - cDist;
        m.x += (cdx / cDist) * push;
        m.y += (cdy / cDist) * push;
        if (m.hurtCooldownMs <= 0) {
          m.hurtFlashMs = 180;
          m.hurtCooldownMs = 650;
          m.hp = Math.max(25, m.hp - 10); // keeps sandbox playable cleanly
          state.camera.shake = Math.min(5, state.camera.shake + 2.2);
          state.events.push({ type: 'marine_hit' });
        }
      }
    }
  }

  // Smooth camera tracking with subtle tactical aim look-ahead
  const aimLead = 34;
  const targetCamX = m.x + Math.cos(m.aimAngle) * aimLead;
  const targetCamY = m.y + Math.sin(m.aimAngle) * aimLead;
  const camLerp = Math.min(1, dt * 8.5);
  state.camera.x += (targetCamX - state.camera.x) * camLerp;
  state.camera.y += (targetCamY - state.camera.y) * camLerp;
}

export function getMotionTrackerBlips(state, maxRange = 540) {
  if (!state.showXenos) return [];
  const m = state.marine;
  const blips = [];
  for (let i = 0; i < state.xenos.length; i++) {
    const xeno = state.xenos[i];
    if (!xeno || xeno.dyingMs > 0) continue;
    const dx = xeno.x - m.x;
    const dy = xeno.y - m.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= maxRange) {
      // Relative angle rotated so Marine's aim points UP (-PI/2) on tracker screen
      const worldAng = Math.atan2(dy, dx);
      const relAngle = normalizeAngle(worldAng - m.aimAngle - Math.PI * 0.5);
      const normDist = Math.min(1, dist / maxRange);
      blips.push({
        id: xeno.id,
        normDist,
        relAngle,
        distMeters: Math.max(1, Math.round(dist * 0.08)),
        moving: xeno.movingSpeed > 15,
      });
    }
  }
  return blips;
}

export function computeMarineFootOffsets(marine) {
  const hipCant = normalizeAngle((marine.legAngle || 0) - (marine.aimAngle || 0));
  const fwdAim = marine.moveForwardAxis || 0;
  const strafeAim = marine.moveStrafeAxis || 0;

  // Express travel vector inside leg/pelvis space so foot swing matches true travel vector
  const cosC = Math.cos(hipCant);
  const sinC = Math.sin(hipCant);
  const localFwd = fwdAim * cosC + strafeAim * sinC;
  const localStrafe = -fwdAim * sinC + strafeAim * cosC;

  const blend = marine.strideBlend || 0;
  const phaseSin = Math.sin(marine.walkPhase || 0);
  const s = phaseSin * blend;
  const leftSwing = s;
  const rightSwing = -s;

  // Combat-ready idle brace (left foot slightly forward, right slightly anchored back)
  const brace = 1 - blend * 0.55;
  const fwdAmp = 6.6;

  // Step-out & catch-up tactical sidestep: leading foot steps out past shoulder (~9.8px),
  // trailing foot glides toward hip centerline (~1.4px) without crossing or pinching.
  const stepA = (0.5 + 0.5 * phaseSin) * blend;
  const stepB = (0.5 - 0.5 * phaseSin) * blend;
  const latMag = Math.min(1, Math.abs(localStrafe));
  const rightStrafeOff =
    localStrafe >= 0 ? stepA * 5.0 * latMag : -stepB * 3.4 * latMag;
  const leftStrafeOff =
    localStrafe <= 0 ? -stepA * 5.0 * latMag : stepB * 3.4 * latMag;

  const leftX = 1.6 * brace + leftSwing * localFwd * fwdAmp;
  const leftY = -4.8 + leftStrafeOff;
  const rightX = -1.5 * brace + rightSwing * localFwd * fwdAmp;
  const rightY = 4.8 + rightStrafeOff;

  const leftLift = Math.max(0, Math.cos(marine.walkPhase || 0)) * blend;
  const rightLift = Math.max(0, -Math.cos(marine.walkPhase || 0)) * blend;

  return {
    leftX,
    leftY,
    leftLift,
    rightX,
    rightY,
    rightLift,
    hipCant,
  };
}

export function computeObstacleShadowPolygons(lightX, lightY, obstacles, shadowLen = 520) {
  const quads = [];
  for (let i = 0; i < obstacles.length; i++) {
    const ob = obstacles[i];
    if (!ob || (typeof ob.id === 'string' && ob.id.startsWith('wall-'))) continue;

    const x1 = ob.x;
    const y1 = ob.y;
    const x2 = ob.x + ob.w;
    const y2 = ob.y + ob.h;

    const backEdges = [];
    // Edges facing away from light cast shadow quads behind obstacle
    if (lightY >= y1) backEdges.push([x1, y1, x2, y1]); // top
    if (lightX <= x2) backEdges.push([x2, y1, x2, y2]); // right
    if (lightY <= y2) backEdges.push([x2, y2, x1, y2]); // bottom
    if (lightX >= x1) backEdges.push([x1, y2, x1, y1]); // left

    for (let e = 0; e < backEdges.length; e++) {
      const edge = backEdges[e];
      const ax = edge[0];
      const ay = edge[1];
      const bx = edge[2];
      const by = edge[3];

      const adx = ax - lightX;
      const ady = ay - lightY;
      const aLen = Math.hypot(adx, ady) || 1;
      const bdx = bx - lightX;
      const bdy = by - lightY;
      const bLen = Math.hypot(bdx, bdy) || 1;

      quads.push([
        [ax, ay],
        [bx, by],
        [bx + (bdx / bLen) * shadowLen, by + (bdy / bLen) * shadowLen],
        [ax + (adx / aLen) * shadowLen, ay + (ady / aLen) * shadowLen],
      ]);
    }
  }
  return quads;
}

export const WORLD_SCALE_3D = 0.05;

export function simToWorld3D(simX, simY, heightY = 0) {
  return {
    x: (simX - WORLD_WIDTH * 0.5) * WORLD_SCALE_3D,
    y: heightY,
    z: (simY - WORLD_HEIGHT * 0.5) * WORLD_SCALE_3D,
  };
}

export function world3DToSim(worldX, worldZ) {
  return {
    x: worldX / WORLD_SCALE_3D + WORLD_WIDTH * 0.5,
    y: worldZ / WORLD_SCALE_3D + WORLD_HEIGHT * 0.5,
  };
}

export function computeCenitalCameraPose(camX, camY, zoomScale = 2, pitchMode = '3d') {
  const target = simToWorld3D(camX, camY, 0.42);
  const heights = { 1: 24.5, 2: 14.0, 3: 8.8 };
  const height = heights[zoomScale] || heights[2];
  const tiltRatio = pitchMode === 'top' ? 0.035 : 0.23;
  return {
    fov: 38,
    height,
    tiltRatio,
    target,
    position: {
      x: target.x,
      y: target.y + height,
      z: target.z + height * tiltRatio,
    },
  };
}


