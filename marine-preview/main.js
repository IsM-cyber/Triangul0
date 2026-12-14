import {
  WEAPON_SPECS,
  createInitialPreviewState,
  getMotionTrackerBlips,
  selectWeapon,
  stepPreviewSimulation,
  triggerReload,
} from './marineLogic.js';
import { MarinePreviewRenderer, drawMotionTracker } from './marineRenderer.js';

class ColonialMarineAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.lastBlipAt = 0;
  }

  _ensureCtx() {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playPulseShot(smartgun = false) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;

    // Punchy 80s M41A transient burst
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = smartgun ? 'sawtooth' : 'square';
    osc.frequency.setValueAtTime(smartgun ? 240 : 320, t);
    osc.frequency.exponentialRampToValueAtTime(58, t + 0.065);
    gain.gain.setValueAtTime(0.08, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.075);

    // Filtered noise burst for mechanical bark
    const len = Math.floor(ctx.sampleRate * 0.05);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = smartgun ? 1400 : 1950;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.11, t);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    noise.connect(filter).connect(nGain).connect(ctx.destination);
    noise.start(t);
  }

  playFlamerBurst() {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.08);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.7;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.045, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(t);
  }

  playTrackerBlip(closestNormDist) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const pitch = 780 + (1 - Math.min(1, closestNormDist)) * 520;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitch, t);
    gain.gain.setValueAtTime(0.032, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.095);
  }

  playXenoDie() {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(640, t);
    osc.frequency.exponentialRampToValueAtTime(140, t + 0.18);
    gain.gain.setValueAtTime(0.06, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.19);
  }

  playFootstep(lateral = false, wet = false) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = (lateral ? 115 : 95) * (0.92 + Math.random() * 0.16);
    osc.frequency.setValueAtTime(baseFreq, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.045);
    gain.gain.setValueAtTime(lateral ? 0.024 : 0.032, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.055);

    if (wet) {
      const len = Math.floor(ctx.sampleRate * 0.06);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.32));
      }
      const splash = ctx.createBufferSource();
      splash.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1450, t);
      bp.frequency.exponentialRampToValueAtTime(2600, t + 0.055);
      bp.Q.value = 1.8;
      const sGain = ctx.createGain();
      sGain.gain.setValueAtTime(0.042, t);
      sGain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
      splash.connect(bp).connect(sGain).connect(ctx.destination);
      splash.start(t);
    }
  }
}

const canvas = document.getElementById('marine-canvas');
const reticleEl = document.getElementById('tactical-reticle');
const trackerCanvas = document.getElementById('tracker-canvas');
const renderer = new MarinePreviewRenderer(canvas, reticleEl);
const audio = new ColonialMarineAudio();
const state = createInitialPreviewState();

const input = {
  up: false,
  down: false,
  left: false,
  right: false,
  firing: false,
  mouseClientX: window.innerWidth * 0.65,
  mouseClientY: window.innerHeight * 0.45,
  mouseWorldX: state.marine.x + 120,
  mouseWorldY: state.marine.y,
};
state.pointerClientX = input.mouseClientX;
state.pointerClientY = input.mouseClientY;

const uiRefs = {
  hpText: document.getElementById('hud-hp'),
  ammoText: document.getElementById('hud-ammo'),
  weaponText: document.getElementById('hud-weapon'),
  killsText: document.getElementById('hud-kills'),
  trackerDist: document.getElementById('tracker-dist'),
  trackerWrap: document.getElementById('tracker-panel'),
  zoomBtns: Array.from(document.querySelectorAll('[data-zoom]')),
  weaponBtns: Array.from(document.querySelectorAll('[data-weapon]')),
  btnPitch: document.getElementById('btn-pitch'),
  btnFlashlight: document.getElementById('btn-flashlight'),
  btnXenos: document.getElementById('btn-xenos'),
  btnMute: document.getElementById('btn-mute'),
  btnReload: document.getElementById('btn-reload'),
  btnReset: document.getElementById('btn-reset'),
};

function syncHud() {
  const m = state.marine;
  const spec = WEAPON_SPECS[state.weaponId];
  const reloading = state.reloadingUntilMs > state.timeMs;

  if (uiRefs.hpText) uiRefs.hpText.textContent = `${Math.round(m.hp)}`;
  if (uiRefs.weaponText) uiRefs.weaponText.textContent = spec.shortLabel;
  if (uiRefs.ammoText) {
    uiRefs.ammoText.textContent = reloading
      ? 'RECARGANDO'
      : `${String(state.ammo[spec.id]).padStart(2, '0')} / ${spec.magSize}`;
  }
  if (uiRefs.killsText) uiRefs.killsText.textContent = `${state.kills}`;

  for (const btn of uiRefs.zoomBtns) {
    const val = Number(btn.getAttribute('data-zoom'));
    btn.classList.toggle('active', val === state.zoomScale);
  }
  for (const btn of uiRefs.weaponBtns) {
    const wId = btn.getAttribute('data-weapon');
    btn.classList.toggle('active', wId === state.weaponId);
  }
  if (uiRefs.btnPitch) {
    const is3d = state.cameraPitchMode !== 'top';
    uiRefs.btnPitch.classList.toggle('active', is3d);
    uiRefs.btnPitch.textContent = is3d ? '3D [C]' : '90° [C]';
  }
  if (uiRefs.btnFlashlight) {
    uiRefs.btnFlashlight.classList.toggle('active', state.flashlightOn);
    uiRefs.btnFlashlight.textContent = state.flashlightOn ? 'Linterna ON [F]' : 'Linterna OFF [F]';
  }
  if (uiRefs.btnXenos) {
    uiRefs.btnXenos.classList.toggle('active', state.showXenos);
    uiRefs.btnXenos.textContent = state.showXenos ? 'Xenomorfos ON [X]' : 'Xenomorfos OFF [X]';
  }
  if (uiRefs.btnMute) {
    uiRefs.btnMute.classList.toggle('active', !state.muted);
    uiRefs.btnMute.textContent = state.muted ? 'Sonido OFF [M]' : 'Sonido ON [M]';
  }
  if (uiRefs.trackerWrap) {
    uiRefs.trackerWrap.style.display = state.showXenos && state.trackerOn ? 'flex' : 'none';
  }
}

function handleResize() {
  renderer.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1);
}
window.addEventListener('resize', handleResize);
handleResize();

function clearHeldInputs() {
  input.up = false;
  input.down = false;
  input.left = false;
  input.right = false;
  input.firing = false;
}
window.addEventListener('blur', clearHeldInputs);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) clearHeldInputs();
});

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'w' || e.key === 'ArrowUp') input.up = true;
  if (k === 's' || e.key === 'ArrowDown') input.down = true;
  if (k === 'a' || e.key === 'ArrowLeft') input.left = true;
  if (k === 'd' || e.key === 'ArrowRight') input.right = true;
  if (k === '1') {
    selectWeapon(state, 'pulse');
    syncHud();
  }
  if (k === '2') {
    selectWeapon(state, 'smartgun');
    syncHud();
  }
  if (k === '3') {
    selectWeapon(state, 'flamer');
    syncHud();
  }
  if (k === 'f' && !e.repeat) {
    state.flashlightOn = !state.flashlightOn;
    syncHud();
  }
  if (k === 'x' && !e.repeat) {
    state.showXenos = !state.showXenos;
    syncHud();
  }
  if (k === 'm' && !e.repeat) {
    state.muted = !state.muted;
    audio.muted = state.muted;
    syncHud();
  }
  if (k === 'c' && !e.repeat) {
    state.cameraPitchMode = state.cameraPitchMode === 'top' ? '3d' : 'top';
    syncHud();
  }
  if (k === 'r' && !e.repeat) {
    triggerReload(state);
    syncHud();
  }
});

window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'w' || e.key === 'ArrowUp') input.up = false;
  if (k === 's' || e.key === 'ArrowDown') input.down = false;
  if (k === 'a' || e.key === 'ArrowLeft') input.left = false;
  if (k === 'd' || e.key === 'ArrowRight') input.right = false;
});

window.addEventListener('mousemove', (e) => {
  input.mouseClientX = e.clientX;
  input.mouseClientY = e.clientY;
});
canvas.addEventListener('mousedown', (e) => {
  if (e.button === 0) {
    input.mouseClientX = e.clientX;
    input.mouseClientY = e.clientY;
    input.firing = true;
  }
});
window.addEventListener('mouseup', (e) => {
  if (e.button === 0) input.firing = false;
});

// Wire toolbar controls cleanly & blur after click so WASD stays active
for (const btn of uiRefs.zoomBtns) {
  btn.addEventListener('click', (e) => {
    const z = Number(btn.getAttribute('data-zoom'));
    if (z === 1 || z === 2 || z === 3) {
      state.zoomScale = z;
      syncHud();
    }
    e.currentTarget.blur();
  });
}
for (const btn of uiRefs.weaponBtns) {
  btn.addEventListener('click', (e) => {
    const wId = btn.getAttribute('data-weapon');
    selectWeapon(state, wId);
    syncHud();
    e.currentTarget.blur();
  });
}
if (uiRefs.btnPitch) {
  uiRefs.btnPitch.addEventListener('click', (e) => {
    state.cameraPitchMode = state.cameraPitchMode === 'top' ? '3d' : 'top';
    syncHud();
    e.currentTarget.blur();
  });
}
if (uiRefs.btnFlashlight) {
  uiRefs.btnFlashlight.addEventListener('click', (e) => {
    state.flashlightOn = !state.flashlightOn;
    syncHud();
    e.currentTarget.blur();
  });
}
if (uiRefs.btnXenos) {
  uiRefs.btnXenos.addEventListener('click', (e) => {
    state.showXenos = !state.showXenos;
    syncHud();
    e.currentTarget.blur();
  });
}
if (uiRefs.btnMute) {
  uiRefs.btnMute.addEventListener('click', (e) => {
    state.muted = !state.muted;
    audio.muted = state.muted;
    syncHud();
    e.currentTarget.blur();
  });
}
if (uiRefs.btnReload) {
  uiRefs.btnReload.addEventListener('click', (e) => {
    triggerReload(state);
    syncHud();
    e.currentTarget.blur();
  });
}
if (uiRefs.btnReset) {
  uiRefs.btnReset.addEventListener('click', (e) => {
    const fresh = createInitialPreviewState();
    fresh.zoomScale = state.zoomScale;
    fresh.cameraPitchMode = state.cameraPitchMode;
    fresh.flashlightOn = state.flashlightOn;
    fresh.showXenos = state.showXenos;
    fresh.muted = state.muted;
    Object.assign(state, fresh);
    state.pointerClientX = input.mouseClientX;
    state.pointerClientY = input.mouseClientY;
    syncHud();
    e.currentTarget.blur();
  });
}

// Expose state safely for debugging/verification without touching Triangul0 globals
window.__MARINE_PREVIEW = { state, renderer };
document.body.dataset.state = 'playing';
syncHud();

let lastTs = performance.now();
let lastHudSync = 0;

function tick(now) {
  const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
  lastTs = now;

  const worldPtr = renderer.screenToWorld(input.mouseClientX, input.mouseClientY, state);
  input.mouseWorldX = worldPtr.x;
  input.mouseWorldY = worldPtr.y;

  stepPreviewSimulation(state, input, dt);

  // Consume sound cues cleanly
  while (state.events.length > 0) {
    const ev = state.events.shift();
    if (ev.type === 'fire') {
      if (ev.weaponId === 'flamer') audio.playFlamerBurst();
      else audio.playPulseShot(ev.weaponId === 'smartgun');
    } else if (ev.type === 'xeno_die') {
      audio.playXenoDie();
    } else if (ev.type === 'footstep') {
      audio.playFootstep(Boolean(ev.lateral), Boolean(ev.wet));
    }
  }

  state.pointerClientX = input.mouseClientX;
  state.pointerClientY = input.mouseClientY;
  renderer.render(state);

  // Update CRT Motion Tracker & periodic sonar ping
  if (state.showXenos && state.trackerOn && trackerCanvas) {
    const blips = getMotionTrackerBlips(state, 540);
    drawMotionTracker(trackerCanvas, blips, state.timeMs);

    const movingBlips = blips.filter((b) => b.moving);
    if (movingBlips.length > 0) {
      let minNorm = 1;
      let minM = 99;
      for (let i = 0; i < movingBlips.length; i++) {
        if (movingBlips[i].normDist < minNorm) minNorm = movingBlips[i].normDist;
        if (movingBlips[i].distMeters < minM) minM = movingBlips[i].distMeters;
      }
      if (uiRefs.trackerDist) {
        uiRefs.trackerDist.textContent = `${String(minM).padStart(2, '0')}m`;
      }
      const pingInterval = Math.max(260, 420 + minNorm * 780);
      if (now - audio.lastBlipAt >= pingInterval) {
        audio.lastBlipAt = now;
        audio.playTrackerBlip(minNorm);
      }
    } else if (uiRefs.trackerDist) {
      uiRefs.trackerDist.textContent = '--m';
    }
  }

  if (now - lastHudSync > 80) {
    lastHudSync = now;
    syncHud();
  }

  if (renderer.isSoftwareGl) {
    setTimeout(() => requestAnimationFrame(tick), 70);
  } else {
    requestAnimationFrame(tick);
  }
}

requestAnimationFrame(tick);
