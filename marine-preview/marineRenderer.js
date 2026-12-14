import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  WORLD_SCALE_3D,
  computeCenitalCameraPose,
  simToWorld3D,
  world3DToSim,
} from './marineLogic.js';
import {
  buildColonyArena,
  createColonialMarineRig,
  createXenomorphRig,
} from './marineModels3d.js';
import { createColonyTexturePack } from './marineTextures3d.js';

function detectSoftwareWebGL() {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
    const isSw = /SwiftShader|llvmpipe|Software|Microsoft Basic Render/i.test(rendererStr);
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    return isSw;
  } catch {
    return false;
  }
}

export class MarinePreviewRenderer {
  constructor(canvas, reticleEl = null) {
    this.canvas = canvas;
    this.reticleEl = reticleEl;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.width = 1280;
    this.height = 720;
    this.dpr = 1;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x04070b);
    this.scene.fog = new THREE.FogExp2(0x04070b, 0.0135);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envTarget.texture;
    this.scene.environmentIntensity = 0.36;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.25, 160);

    const maxAniso = this.isSoftwareGl ? 1 : Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.textures = createColonyTexturePack(maxAniso);

    // Lighting rig: gritty LV-426 atmospheric contrast — deep shadows + crisp cool steel rim + tactical flashlight
    this.hemiLight = new THREE.HemisphereLight(0x4b7499, 0x070c12, 0.56);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xa4cdf2, 1.58);
    this.keyLight.position.set(12, 26, 9);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 4;
    this.keyLight.shadow.camera.far = 65;
    const d = 24;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0008;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.rimLight = new THREE.DirectionalLight(0x3b769c, 0.72);
    this.rimLight.position.set(-14, 15, -11);
    this.scene.add(this.rimLight);

    // Marine tactical flashlight
    this.flashlight = new THREE.SpotLight(0xdcf3ff, 78, 30, 0.48, 0.65, 1.2);
    this.flashlight.castShadow = !this.isSoftwareGl;
    this.flashlight.shadow.mapSize.set(1024, 1024);
    this.flashlight.shadow.camera.near = 0.4;
    this.flashlight.shadow.camera.far = 26;
    this.flashlight.shadow.bias = -0.001;
    this.scene.add(this.flashlight);
    this.scene.add(this.flashlight.target);

    // Dynamic weapon lights (muzzle flash & flamer stream)
    this.muzzleLight = new THREE.PointLight(0xffb84d, 0, 14, 1.5);
    this.scene.add(this.muzzleLight);
    this.flamerLight = new THREE.PointLight(0xff6a1a, 0, 16, 1.4);
    this.scene.add(this.flamerLight);

    this.arena = null;
    this.marineRig = createColonialMarineRig(this.textures, !this.isSoftwareGl);
    this.scene.add(this.marineRig.root);

    this.xenoRigs = new Map();

    // Smartgun live lock ground ring
    this.smartgunLockGroup = new THREE.Group();
    const lockRingMat = new THREE.MeshBasicMaterial({
      color: 0xff6b52,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const lockRing = new THREE.Mesh(new THREE.RingGeometry(0.68, 0.8, 24), lockRingMat);
    lockRing.rotation.x = -Math.PI * 0.5;
    this.smartgunLockGroup.add(lockRing);
    this.smartgunLockGroup.visible = false;
    this.scene.add(this.smartgunLockGroup);

    // Pre-allocated VFX & Decal Pools
    this._initPools();

    // Pre-allocated math helpers for zero-GC updates and raycast aiming
    this._raycaster = new THREE.Raycaster();
    this._ndc = new THREE.Vector2();
    this._aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.78);
    this._hitPoint = new THREE.Vector3();
    this._camTarget = new THREE.Vector3();
    this._lastObstaclesRef = null;
  }

  _initPools() {
    this._poolDisposables = [];
    const reg = (o) => {
      this._poolDisposables.push(o);
      return o;
    };

    // 1. Projectiles: tapered glowing capsule tracers (zero blocky edges)
    const bulletGeo = reg(new THREE.CapsuleGeometry(0.017, 0.86, 4, 8));
    bulletGeo.rotateZ(Math.PI * 0.5);
    const bulletMatPulse = reg(new THREE.MeshBasicMaterial({ color: 0xfff0a8 }));
    const bulletMatSmart = reg(new THREE.MeshBasicMaterial({ color: 0xff925c }));
    this.bulletMatPulse = bulletMatPulse;
    this.bulletMatSmart = bulletMatSmart;
    this.bulletPool = [];
    for (let i = 0; i < 72; i++) {
      const m = new THREE.Mesh(bulletGeo, bulletMatPulse);
      m.visible = false;
      this.scene.add(m);
      this.bulletPool.push(m);
    }

    // Flame + cloud billboard sprites
    this.flamePool = [];
    for (let i = 0; i < 120; i++) {
      const mat = reg(
        new THREE.SpriteMaterial({
          map: this.textures.flameSprites[i % 3],
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const sp = new THREE.Sprite(mat);
      sp.visible = false;
      this.scene.add(sp);
      this.flamePool.push(sp);
    }

    this.cloudPool = [];
    for (let i = 0; i < 180; i++) {
      const mat = reg(
        new THREE.SpriteMaterial({
          map: this.textures.smokeSprites[0],
          transparent: true,
          depthWrite: false,
        })
      );
      const sp = new THREE.Sprite(mat);
      sp.visible = false;
      this.scene.add(sp);
      this.cloudPool.push(sp);
    }

    // Sparks / embers / acid droplets
    const sparkGeo = reg(new THREE.SphereGeometry(0.06, 6, 5));
    this.sparkPool = [];
    for (let i = 0; i < 160; i++) {
      const mat = reg(new THREE.MeshBasicMaterial({ color: 0xffd97d, transparent: true }));
      const m = new THREE.Mesh(sparkGeo, mat);
      m.visible = false;
      this.scene.add(m);
      this.sparkPool.push(m);
    }

    // Brass shell casings
    const casingGeo = reg(new THREE.CylinderGeometry(0.025, 0.025, 0.14, 6));
    casingGeo.rotateZ(Math.PI * 0.5);
    const casingMat = reg(
      new THREE.MeshStandardMaterial({ color: 0xd9a23b, roughness: 0.25, metalness: 0.85 })
    );
    this.casingPool = [];
    for (let i = 0; i < 120; i++) {
      const m = new THREE.Mesh(casingGeo, casingMat);
      m.visible = false;
      this.scene.add(m);
      this.casingPool.push(m);
    }

    // Ground decals: Acid splatters, Scorches, Footprints, Ripples, Corpses
    const decalGeo = reg(new THREE.PlaneGeometry(1, 1));
    decalGeo.rotateX(-Math.PI * 0.5);

    this.acidPool = [];
    for (let i = 0; i < 240; i++) {
      const mat = reg(
        new THREE.MeshBasicMaterial({
          map: this.textures.acidDecalMap,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        })
      );
      const m = new THREE.Mesh(decalGeo, mat);
      m.visible = false;
      this.scene.add(m);
      this.acidPool.push(m);
    }

    this.scorchPool = [];
    for (let i = 0; i < 140; i++) {
      const mat = reg(
        new THREE.MeshBasicMaterial({
          map: this.textures.scorchDecalMap,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        })
      );
      const m = new THREE.Mesh(decalGeo, mat);
      m.visible = false;
      this.scene.add(m);
      this.scorchPool.push(m);
    }

    const fpGeo = reg(new THREE.PlaneGeometry(0.24, 0.14));
    fpGeo.rotateX(-Math.PI * 0.5);
    this.footprintPool = [];
    for (let i = 0; i < 48; i++) {
      const mat = reg(
        new THREE.MeshBasicMaterial({
          map: this.textures.bootPrintMap,
          transparent: true,
          depthWrite: false,
        })
      );
      const m = new THREE.Mesh(fpGeo, mat);
      m.visible = false;
      this.scene.add(m);
      this.footprintPool.push(m);
    }

    const rippleGeo = reg(new THREE.RingGeometry(0.84, 1.0, 24));
    rippleGeo.rotateX(-Math.PI * 0.5);
    this.ripplePool = [];
    for (let i = 0; i < 42; i++) {
      const mat = reg(
        new THREE.MeshBasicMaterial({
          color: 0xbfe8ff,
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      const m = new THREE.Mesh(rippleGeo, mat);
      m.visible = false;
      this.scene.add(m);
      this.ripplePool.push(m);
    }

    // Slumped Xenomorph corpse carcasses (sculpted curved carapace + curled tail + acid base)
    const corpseThoraxGeo = reg(new THREE.CapsuleGeometry(0.18, 0.56, 6, 10));
    corpseThoraxGeo.rotateZ(Math.PI * 0.5);
    corpseThoraxGeo.scale(1.0, 0.55, 0.92);
    const corpseHeadGeo = reg(new THREE.CapsuleGeometry(0.11, 0.42, 6, 10));
    corpseHeadGeo.rotateZ(Math.PI * 0.5);
    corpseHeadGeo.scale(1.0, 0.62, 0.78);
    const corpseTailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.34, 0.09, 0.02),
      new THREE.Vector3(-0.62, 0.07, 0.16),
      new THREE.Vector3(-0.82, 0.05, -0.08),
    ]);
    const corpseTailGeo = reg(new THREE.TubeGeometry(corpseTailCurve, 8, 0.04, 6, false));
    const corpsePoolMat = reg(
      new THREE.MeshBasicMaterial({
        map: this.textures.acidDecalMap,
        transparent: true,
        depthWrite: false,
      })
    );
    const corpseChitinMat = reg(
      new THREE.MeshStandardMaterial({
        map: this.textures.chitinMap,
        bumpMap: this.textures.chitinBump,
        bumpScale: 0.03,
        color: 0x15202e,
        roughness: 0.28,
        metalness: 0.28,
        transparent: true,
      })
    );
    this.corpsePool = [];
    for (let i = 0; i < 24; i++) {
      const g = new THREE.Group();
      const pool = new THREE.Mesh(decalGeo, corpsePoolMat.clone());
      pool.scale.set(1.85, 1, 1.42);
      pool.position.y = 0.015;
      const body = new THREE.Mesh(corpseThoraxGeo, corpseChitinMat.clone());
      body.position.set(-0.08, 0.11, 0);
      const head = new THREE.Mesh(corpseHeadGeo, body.material);
      head.position.set(0.36, 0.1, 0.06);
      head.rotation.y = -0.34;
      const tail = new THREE.Mesh(corpseTailGeo, body.material);
      g.add(pool, body, head, tail);
      g.visible = false;
      this.scene.add(g);
      this.corpsePool.push({ group: g, poolMat: pool.material, bodyMat: body.material });
    }

    // Subtle atmospheric airborne dust motes drifting across corridor beams
    const dustCount = 140;
    const dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dustPos[i * 3] = (((i * 73) % 100) / 100 - 0.5) * 54;
      dustPos[i * 3 + 1] = 0.45 + ((i * 37) % 100) / 100 * 3.4;
      dustPos[i * 3 + 2] = (((i * 119) % 100) / 100 - 0.5) * 36;
    }
    const dustGeo = reg(new THREE.BufferGeometry());
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dustMat = reg(
      new THREE.PointsMaterial({
        color: 0xaad4f5,
        size: 0.09,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
      })
    );
    this.dustMotes = new THREE.Points(dustGeo, dustMat);
    this.scene.add(this.dustMotes);
  }

  _ensureArena(state) {
    if (this._lastObstaclesRef === state.obstacles && this.arena) return;
    if (this.arena) {
      this.scene.remove(this.arena.group);
      this.arena.dispose();
    }
    this.arena = buildColonyArena(state.obstacles, state.puddles, this.textures, !this.isSoftwareGl);
    this.scene.add(this.arena.group);
    this._lastObstaclesRef = state.obstacles;
  }

  resize(width, height, dpr = 1) {
    this.width = Math.max(320, Math.floor(width));
    this.height = Math.max(240, Math.floor(height));
    this.dpr = this.isSoftwareGl ? 1 : Math.min(2, Math.max(1, dpr));
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(this.width, this.height, false);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
  }

  screenToWorld(clientX, clientY, state) {
    this._ensureArena(state);
    this._updateCamera(state, () => 0.5, false);

    const rect = this.canvas.getBoundingClientRect();
    const w = rect.width || this.width;
    const h = rect.height || this.height;
    this._ndc.x = ((clientX - rect.left) / w) * 2 - 1;
    this._ndc.y = -((clientY - rect.top) / h) * 2 + 1;

    this._raycaster.setFromCamera(this._ndc, this.camera);
    const hit = this._raycaster.ray.intersectPlane(this._aimPlane, this._hitPoint);
    if (!hit) {
      return { x: state.marine.x + 120, y: state.marine.y };
    }
    return world3DToSim(hit.x, hit.z);
  }

  _updateCamera(state, randFn, applyShake = true) {
    const pose = computeCenitalCameraPose(
      state.camera.x,
      state.camera.y,
      state.zoomScale,
      state.cameraPitchMode
    );
    const shakeAmp = applyShake && state.camera.shake > 0 ? state.camera.shake * 0.05 : 0;
    const sx = shakeAmp ? (randFn() - 0.5) * shakeAmp : 0;
    const sz = shakeAmp ? (randFn() - 0.5) * shakeAmp : 0;

    if (this.camera.fov !== pose.fov) {
      this.camera.fov = pose.fov;
      this.camera.updateProjectionMatrix();
    }
    this.camera.position.set(pose.position.x + sx, pose.position.y, pose.position.z + sz);
    this._camTarget.set(pose.target.x + sx, pose.target.y, pose.target.z + sz);
    this.camera.lookAt(this._camTarget);
    this.camera.updateMatrixWorld();
  }

  render(state, randFn = Math.random) {
    this._ensureArena(state);
    this._updateCamera(state, randFn, true);

    // 1. Arena pulsing emergency beacons, water sheen & drifting colony dust
    this.arena.update(state.timeMs);
    if (this.dustMotes) {
      this.dustMotes.position.x = Math.sin(state.timeMs * 0.00022) * 0.85;
      this.dustMotes.position.z = Math.cos(state.timeMs * 0.00018) * 0.65;
    }

    // 2. Colonial Marine 3D articulated rig + lights
    this.marineRig.update(state);
    const m = state.marine;
    const mp = simToWorld3D(m.x, m.y, 0);

    // Keep shadow frustum centered around Marine for sharp 3D shadows everywhere
    this.keyLight.position.set(mp.x + 12, 26, mp.z + 9);
    this.keyLight.target.position.set(mp.x, 0, mp.z);
    this.keyLight.target.updateMatrixWorld();

    // Shoulder tactical flashlight SpotLight
    const cosA = Math.cos(m.aimAngle);
    const sinA = Math.sin(m.aimAngle);
    this.flashlight.visible = state.flashlightOn;
    if (state.flashlightOn) {
      this.flashlight.position.set(mp.x + cosA * 0.18 + sinA * 0.3, 1.24, mp.z + sinA * 0.18 - cosA * 0.3);
      this.flashlight.target.position.set(mp.x + cosA * 9.5, 0.18, mp.z + sinA * 9.5);
      this.flashlight.target.updateMatrixWorld();
    }

    // Muzzle flash PointLight
    if (m.muzzleFlashMs > 0) {
      this.muzzleLight.intensity = (m.muzzleFlashMs / 55) * 18;
      this.muzzleLight.position.set(mp.x + cosA * 1.15, 1.05, mp.z + sinA * 1.15);
    } else {
      this.muzzleLight.intensity = 0;
    }

    // 3. Xenomorph Rigs (create / update / hide unused)
    const activeIds = new Set();
    if (state.showXenos) {
      for (let i = 0; i < state.xenos.length; i++) {
        const xeno = state.xenos[i];
        activeIds.add(xeno.id);
        let rig = this.xenoRigs.get(xeno.id);
        if (!rig || rig.type !== xeno.type) {
          if (rig) {
            this.scene.remove(rig.root);
            rig.dispose();
          }
          rig = createXenomorphRig(xeno.type, this.textures, !this.isSoftwareGl);
          this.scene.add(rig.root);
          this.xenoRigs.set(xeno.id, rig);
        }
        rig.root.visible = true;
        rig.update(xeno);
      }
    }
    for (const [id, rig] of this.xenoRigs.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(rig.root);
        rig.dispose();
        this.xenoRigs.delete(id);
      }
    }

    // Smartgun auto-track lock ring
    if (state.weaponId === 'smartgun' && state.showXenos && state.smartgunTarget) {
      const tp = simToWorld3D(state.smartgunTarget.x, state.smartgunTarget.y, 0.05);
      this.smartgunLockGroup.visible = true;
      this.smartgunLockGroup.position.set(tp.x, tp.y, tp.z);
      this.smartgunLockGroup.rotation.y = state.timeMs * 0.004;
    } else {
      this.smartgunLockGroup.visible = false;
    }

    // 4. Pooled Projectiles (bullets & flames)
    let bIdx = 0;
    let fIdx = 0;
    let flameCenterSumX = 0;
    let flameCenterSumZ = 0;
    let flameCount = 0;

    for (let i = 0; i < state.projectiles.length; i++) {
      const p = state.projectiles[i];
      if (p.kind === 'flame') {
        if (fIdx < this.flamePool.length) {
          const sp = this.flamePool[fIdx++];
          const lifeRatio = Math.max(0, Math.min(1, p.lifeMs / p.maxLifeMs));
          const wp = simToWorld3D(p.x, p.y, 0.88 + (1 - lifeRatio) * 0.42);
          sp.position.set(wp.x, wp.y, wp.z);
          const sz = p.radius * WORLD_SCALE_3D * 2.5;
          sp.scale.set(sz, sz, 1);
          sp.material.map = this.textures.flameSprites[p.variant % 3];
          sp.material.opacity = Math.min(0.92, lifeRatio * 1.15);
          sp.material.rotation = p.rot || 0;
          sp.visible = true;
          flameCenterSumX += wp.x;
          flameCenterSumZ += wp.z;
          flameCount++;
        }
      } else if (bIdx < this.bulletPool.length) {
        const bm = this.bulletPool[bIdx++];
        const wp = simToWorld3D(p.x, p.y, 0.94);
        bm.position.set(wp.x, wp.y, wp.z);
        bm.rotation.y = -Math.atan2(p.vy, p.vx);
        bm.material = p.color === '#ff925c' ? this.bulletMatSmart : this.bulletMatPulse;
        bm.visible = true;
      }
    }
    for (; bIdx < this.bulletPool.length; bIdx++) this.bulletPool[bIdx].visible = false;
    for (; fIdx < this.flamePool.length; fIdx++) this.flamePool[fIdx].visible = false;

    if (flameCount > 0) {
      this.flamerLight.intensity = Math.min(22, 6 + flameCount * 0.9);
      this.flamerLight.position.set(flameCenterSumX / flameCount, 1.35, flameCenterSumZ / flameCount);
    } else {
      this.flamerLight.intensity = 0;
    }

    // 5. Pooled Particles (smoke, steam, acid fumes, sparks, embers, acid droplets)
    let cIdx = 0;
    let sIdx = 0;
    for (let i = 0; i < state.particles.length; i++) {
      const pt = state.particles[i];
      const alpha = Math.max(0, Math.min(1, pt.lifeMs / (pt.maxLifeMs || 350)));
      if (pt.kind === 'smoke' || pt.kind === 'steam' || pt.kind === 'acid_fume') {
        if (cIdx < this.cloudPool.length) {
          const sp = this.cloudPool[cIdx++];
          const baseY = pt.kind === 'acid_fume' ? 0.16 + (1 - alpha) * 0.65 : pt.kind === 'steam' ? 0.35 + (1 - alpha) * 1.05 : 0.92 + (1 - alpha) * 0.55;
          const wp = simToWorld3D(pt.x, pt.y, baseY);
          sp.position.set(wp.x, wp.y, wp.z);
          const sc = pt.size * WORLD_SCALE_3D * 2.2;
          sp.scale.set(sc, sc, 1);
          const bank =
            pt.kind === 'steam'
              ? this.textures.steamSprites
              : pt.kind === 'acid_fume'
              ? this.textures.acidFumeSprites
              : this.textures.smokeSprites;
          sp.material.map = bank[(pt.variant || 0) % 3];
          sp.material.opacity = alpha * (pt.kind === 'steam' ? 0.48 : 0.52);
          sp.material.rotation = pt.rot || 0;
          sp.visible = true;
        }
      } else if (sIdx < this.sparkPool.length) {
        const sm = this.sparkPool[sIdx++];
        const wp = simToWorld3D(pt.x, pt.y, pt.kind === 'acid' ? 0.38 * alpha + 0.05 : 0.85 * alpha + 0.12);
        sm.position.set(wp.x, wp.y, wp.z);
        sm.rotation.y = -Math.atan2(pt.vy || 0, pt.vx || 1);
        const sLen = pt.kind === 'acid' ? 0.65 : 1.15;
        sm.scale.set(sLen, pt.size * 0.7, pt.size * 0.7);
        sm.material.color.set(pt.color || '#ffd97d');
        sm.material.opacity = alpha;
        sm.visible = true;
      }
    }
    for (; cIdx < this.cloudPool.length; cIdx++) this.cloudPool[cIdx].visible = false;
    for (; sIdx < this.sparkPool.length; sIdx++) this.sparkPool[sIdx].visible = false;

    // 6. Shell casings
    let csIdx = 0;
    for (let i = 0; i < state.casings.length && csIdx < this.casingPool.length; i++) {
      const c = state.casings[i];
      const cm = this.casingPool[csIdx++];
      const wp = simToWorld3D(c.x, c.y, 0.032);
      cm.position.set(wp.x, wp.y, wp.z);
      cm.rotation.y = c.rot;
      cm.visible = true;
    }
    for (; csIdx < this.casingPool.length; csIdx++) this.casingPool[csIdx].visible = false;

    // 7. Ground Decals (Acid splatters, Scorches, Boot prints, Water ripples, Corpses)
    let aIdx = 0;
    for (let i = Math.max(0, state.acidStains.length - this.acidPool.length); i < state.acidStains.length; i++) {
      const a = state.acidStains[i];
      const am = this.acidPool[aIdx++];
      const wp = simToWorld3D(a.x, a.y, 0.017);
      am.position.set(wp.x, wp.y, wp.z);
      const sz = a.radius * WORLD_SCALE_3D * 2.5;
      am.scale.set(sz, 1, sz * 0.82);
      am.rotation.y = -(a.splatAngle || 0);
      am.material.opacity = Math.min(0.88, a.alpha);
      am.visible = true;
    }
    for (; aIdx < this.acidPool.length; aIdx++) this.acidPool[aIdx].visible = false;

    let scIdx = 0;
    for (let i = Math.max(0, state.scorchStains.length - this.scorchPool.length); i < state.scorchStains.length; i++) {
      const sc = state.scorchStains[i];
      const scm = this.scorchPool[scIdx++];
      const wp = simToWorld3D(sc.x, sc.y, 0.014);
      scm.position.set(wp.x, wp.y, wp.z);
      const sz = sc.radius * WORLD_SCALE_3D * 2.4;
      scm.scale.set(sz, 1, sz);
      scm.material.opacity = sc.alpha * 1.4;
      scm.visible = true;
    }
    for (; scIdx < this.scorchPool.length; scIdx++) this.scorchPool[scIdx].visible = false;

    let fpIdx = 0;
    if (state.footprints) {
      for (let i = 0; i < state.footprints.length && fpIdx < this.footprintPool.length; i++) {
        const fp = state.footprints[i];
        const fpm = this.footprintPool[fpIdx++];
        const wp = simToWorld3D(fp.x, fp.y, 0.019);
        fpm.position.set(wp.x, wp.y, wp.z);
        fpm.rotation.y = -fp.angle;
        fpm.material.opacity = Math.max(0, fp.lifeMs / fp.maxLifeMs) * 0.48;
        fpm.visible = true;
      }
    }
    for (; fpIdx < this.footprintPool.length; fpIdx++) this.footprintPool[fpIdx].visible = false;

    let rpIdx = 0;
    if (state.ripples) {
      for (let i = 0; i < state.ripples.length && rpIdx < this.ripplePool.length; i++) {
        const rp = state.ripples[i];
        const rpm = this.ripplePool[rpIdx++];
        const wp = simToWorld3D(rp.x, rp.y, 0.022);
        rpm.position.set(wp.x, wp.y, wp.z);
        const s = rp.radius * WORLD_SCALE_3D;
        rpm.scale.set(s, 1, s);
        const fade = Math.max(0, 1 - rp.radius / rp.maxRadius);
        rpm.material.opacity = rp.alpha * fade;
        rpm.visible = true;
      }
    }
    for (; rpIdx < this.ripplePool.length; rpIdx++) this.ripplePool[rpIdx].visible = false;

    let coIdx = 0;
    if (state.corpses) {
      for (let i = 0; i < state.corpses.length && coIdx < this.corpsePool.length; i++) {
        const co = state.corpses[i];
        const com = this.corpsePool[coIdx++];
        const wp = simToWorld3D(co.x, co.y, 0);
        com.group.position.set(wp.x, 0, wp.z);
        com.group.rotation.y = -co.angle;
        const sc = (co.radius / 13) * 1.1;
        com.group.scale.set(sc, sc, sc);
        const fade = Math.max(0, Math.min(1, co.lifeMs / 2500));
        com.poolMat.opacity = fade * 0.72;
        com.bodyMat.opacity = fade * 0.92;
        com.group.visible = true;
      }
    }
    for (; coIdx < this.corpsePool.length; coIdx++) this.corpsePool[coIdx].group.visible = false;

    // 8. Sync Tactical SVG Crosshair cleanly without touching WebGL canvas
    if (this.reticleEl && Number.isFinite(state.pointerClientX) && Number.isFinite(state.pointerClientY)) {
      this.reticleEl.style.transform = `translate3d(${state.pointerClientX}px, ${state.pointerClientY}px, 0)`;
      this.reticleEl.dataset.weapon = state.weaponId;
      this.reticleEl.dataset.lock = state.weaponId === 'smartgun' && state.smartgunTarget ? '1' : '0';
    }

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    if (this.arena) this.arena.dispose();
    this.marineRig.dispose();
    for (const rig of this.xenoRigs.values()) rig.dispose();
    this.xenoRigs.clear();
    for (const o of this._poolDisposables) {
      if (typeof o.dispose === 'function') o.dispose();
    }
    this.textures.dispose();
    this.envTarget.dispose();
    this.renderer.dispose();
  }
}

export function drawMotionTracker(canvas, blips, timeMs) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const cx = w * 0.5;
  const cy = h * 0.84;
  const maxR = h * 0.72;

  ctx.clearRect(0, 0, w, h);

  // Phosphor dark CRT screen
  ctx.fillStyle = '#041218';
  ctx.fillRect(0, 0, w, h);

  // Range arcs (120 degree forward wedge)
  const startA = -Math.PI * 0.5 - 0.92;
  const endA = -Math.PI * 0.5 + 0.92;

  ctx.strokeStyle = 'rgba(56, 219, 255, 0.25)';
  ctx.lineWidth = 1;
  for (let ring = 1; ring <= 4; ring++) {
    ctx.beginPath();
    ctx.arc(cx, cy, (maxR * ring) / 4, startA, endA);
    ctx.stroke();
  }

  // Cone edges
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(startA) * maxR, cy + Math.sin(startA) * maxR);
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(endA) * maxR, cy + Math.sin(endA) * maxR);
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx, cy - maxR);
  ctx.stroke();

  // Animated sonar sweep arc
  const pulse = (timeMs % 1050) / 1050;
  const pulseR = maxR * pulse;
  ctx.strokeStyle = `rgba(72, 238, 255, ${(1 - pulse) * 0.65})`;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, pulseR, startA, endA);
  ctx.stroke();

  // Marine origin marker
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx, cy, 2.5, 0, Math.PI * 2);
  ctx.fill();

  // Contact blips
  for (let i = 0; i < blips.length; i++) {
    const b = blips[i];
    const clampedAng = Math.max(-0.88, Math.min(0.88, b.relAngle));
    const drawAng = -Math.PI * 0.5 + clampedAng;
    const distR = Math.max(8, b.normDist * maxR);
    const bx = cx + Math.cos(drawAng) * distR;
    const by = cy + Math.sin(drawAng) * distR;

    const blipGlow = b.moving ? 0.95 : 0.45;
    ctx.fillStyle = `rgba(110, 255, 235, ${blipGlow * 0.35})`;
    ctx.beginPath();
    ctx.arc(bx, by, 5.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = b.moving ? '#a6fff4' : '#40b8b0';
    ctx.beginPath();
    ctx.arc(bx, by, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
}
