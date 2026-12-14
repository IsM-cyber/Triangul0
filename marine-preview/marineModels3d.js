import * as THREE from 'three';
import {
  WORLD_HEIGHT,
  WORLD_SCALE_3D,
  WORLD_WIDTH,
  XENO_ARCHETYPES,
  computeMarineArmPose,
  computeMarineFootOffsets,
  simToWorld3D,
} from './marineLogic.js';

function hash2D(x, y, seed = 1) {
  const n = Math.sin((x || 0) * 127.1 + (y || 0) * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

// Smooth organic muscular limb profile along unit Y (-0.5 to +0.5)
function makeTaperedLimbGeo(rTop, rMid, rBot, segs = 10) {
  const pts = [
    new THREE.Vector2(0.001, -0.5),
    new THREE.Vector2(rBot, -0.46),
    new THREE.Vector2(rBot * 1.06, -0.25),
    new THREE.Vector2(rMid, 0.0),
    new THREE.Vector2(rTop * 1.05, 0.28),
    new THREE.Vector2(rTop, 0.46),
    new THREE.Vector2(0.001, 0.5),
  ];
  return new THREE.LatheGeometry(pts, segs);
}

function makeCapsuleGeo(radius, length, capSegs = 6, radialSegs = 10) {
  return new THREE.CapsuleGeometry(radius, length, capSegs, radialSegs);
}

function makeCenteredBevelExtrude(pts, depth, bevelSize = 0.03, bevelThickness = 0.025, bevelSegments = 3) {
  const shape = new THREE.Shape(pts);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSize,
    bevelThickness,
    bevelSegments,
  });
  geo.translate(0, 0, -depth * 0.5);
  geo.computeVertexNormals();
  return geo;
}

function orientLimbSegment(mesh, x1, y1, z1, x2, y2, z2, tmpA, tmpB, upVec) {
  tmpA.set(x1, y1, z1);
  tmpB.set(x2, y2, z2);
  mesh.position.addVectors(tmpA, tmpB).multiplyScalar(0.5);
  tmpB.sub(tmpA);
  const dist = tmpB.length() || 0.001;
  mesh.scale.set(1, dist, 1);
  tmpB.divideScalar(dist);
  mesh.quaternion.setFromUnitVectors(upVec, tmpB);
}

export function createColonialMarineRig(textures, castShadows = true) {
  const root = new THREE.Group();
  root.name = 'ColonialMarine';

  const mats = [];
  const geos = [];
  const regMat = (m) => {
    mats.push(m);
    return m;
  };
  const regGeo = (g) => {
    geos.push(g);
    return g;
  };

  const camoMat = regMat(
    new THREE.MeshStandardMaterial({
      map: textures.camoMap,
      bumpMap: textures.camoBump,
      bumpScale: 0.03,
      roughness: 0.88,
      metalness: 0.04,
    })
  );
  const armorMat = regMat(
    new THREE.MeshStandardMaterial({
      map: textures.armorMap,
      bumpMap: textures.armorBump,
      bumpScale: 0.035,
      roughness: 0.58,
      metalness: 0.24,
    })
  );
  const leatherMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0x181c19,
      roughness: 0.72,
      metalness: 0.14,
    })
  );
  const gunmetalMat = regMat(
    new THREE.MeshStandardMaterial({
      map: textures.gunmetalMap,
      roughness: 0.36,
      metalness: 0.76,
    })
  );
  const webGearMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0x262e1f,
      roughness: 0.82,
      metalness: 0.08,
    })
  );
  const skinMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xb98c6e,
      roughness: 0.65,
      metalness: 0.03,
    })
  );
  const visorMat = regMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0b161f,
      roughness: 0.12,
      metalness: 0.45,
      clearcoat: 0.9,
      emissive: new THREE.Color(0x071a22),
      emissiveIntensity: 0.35,
    })
  );
  const greenLedMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0x4dff9e,
      emissive: new THREE.Color(0x36ff8c),
      emissiveIntensity: 1.6,
      roughness: 0.2,
    })
  );
  const lampLensMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6f8ff,
      emissive: new THREE.Color(0xcff3ff),
      emissiveIntensity: 2.0,
      roughness: 0.1,
    })
  );

  // Soft ground AO contact shadow
  const shadowMat = regMat(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.82,
    })
  );
  const contactShadow = new THREE.Mesh(regGeo(new THREE.PlaneGeometry(1.38, 1.2)), shadowMat);
  contactShadow.rotation.x = -Math.PI * 0.5;
  contactShadow.position.y = 0.015;
  root.add(contactShadow);

  // 1. LOWER BODY / PELVIS (yaw = -legAngle)
  const pelvisGroup = new THREE.Group();
  root.add(pelvisGroup);

  // Contoured anatomical waist & web belt (elliptical cylinder + cylindrical canteen & rounded pouches)
  const belt = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.24, 0.25, 0.15, 16)), webGearMat);
  belt.scale.set(0.82, 1, 1.14);
  belt.position.set(-0.02, 0.71, 0);
  belt.castShadow = castShadows;
  pelvisGroup.add(belt);

  const pouchGeo = regGeo(makeCapsuleGeo(0.065, 0.08, 4, 8));
  const pouchL = new THREE.Mesh(pouchGeo, armorMat);
  pouchL.position.set(-0.07, 0.7, -0.3);
  pouchL.rotation.z = 0.15;
  const pouchR = new THREE.Mesh(pouchGeo, armorMat);
  pouchR.position.set(-0.07, 0.7, 0.3);
  pouchR.rotation.z = -0.15;
  const canteen = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.075, 0.07, 0.15, 10)), webGearMat);
  canteen.position.set(-0.22, 0.69, -0.18);
  canteen.rotation.x = 0.25;
  pelvisGroup.add(pouchL, pouchR, canteen);

  // Sculpted anatomical thighs, calves, contoured knee pads & curved combat boots
  const thighGeo = regGeo(makeTaperedLimbGeo(0.115, 0.105, 0.088, 10));
  const shinGeo = regGeo(makeTaperedLimbGeo(0.092, 0.098, 0.072, 10));
  const kneeCupGeo = regGeo(new THREE.SphereGeometry(0.085, 10, 8));
  kneeCupGeo.scale(0.85, 1.1, 0.95);

  const bootBodyGeo = regGeo(makeCapsuleGeo(0.078, 0.18, 5, 10));
  bootBodyGeo.rotateZ(Math.PI * 0.5);
  const bootSoleGeo = regGeo(
    makeCenteredBevelExtrude(
      [
        new THREE.Vector2(-0.14, -0.07),
        new THREE.Vector2(0.15, -0.065),
        new THREE.Vector2(0.22, 0.0),
        new THREE.Vector2(0.15, 0.065),
        new THREE.Vector2(-0.14, 0.07),
      ],
      0.04,
      0.02,
      0.015,
      2
    )
  );
  bootSoleGeo.rotateX(-Math.PI * 0.5);

  function buildLeg(sideSign) {
    const legRoot = new THREE.Group();
    const thigh = new THREE.Mesh(thighGeo, camoMat);
    thigh.castShadow = castShadows;
    const shin = new THREE.Mesh(shinGeo, camoMat);
    shin.castShadow = castShadows;
    const knee = new THREE.Mesh(kneeCupGeo, armorMat);
    knee.castShadow = castShadows;

    const footGroup = new THREE.Group();
    const bootUpper = new THREE.Mesh(bootBodyGeo, leatherMat);
    bootUpper.position.set(0.06, 0.085, 0);
    bootUpper.castShadow = castShadows;
    const bootSole = new THREE.Mesh(bootSoleGeo, leatherMat);
    bootSole.position.set(0.05, 0.03, 0);
    bootSole.castShadow = castShadows;
    const ankleCollar = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.076, 0.082, 0.12, 10)), leatherMat);
    ankleCollar.position.set(-0.02, 0.14, 0);
    footGroup.add(bootSole, bootUpper, ankleCollar);

    legRoot.add(thigh, shin, knee, footGroup);
    pelvisGroup.add(legRoot);
    return { legRoot, thigh, shin, knee, footGroup, sideSign };
  }

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  // 2. UPPER BODY / TORSO (yaw = -aimAngle)
  const torsoGroup = new THREE.Group();
  root.add(torsoGroup);

  // Sculpted anatomical Lathe torso (tapered waist -> wide chest -> neck collar)
  const torsoLathePts = [
    new THREE.Vector2(0.001, 0.72),
    new THREE.Vector2(0.23, 0.75),
    new THREE.Vector2(0.25, 0.88),
    new THREE.Vector2(0.3, 1.06),
    new THREE.Vector2(0.27, 1.19),
    new THREE.Vector2(0.15, 1.24),
    new THREE.Vector2(0.001, 1.25),
  ];
  const torsoGeo = regGeo(new THREE.LatheGeometry(torsoLathePts, 16));
  const torsoCore = new THREE.Mesh(torsoGeo, camoMat);
  torsoCore.scale.set(0.8, 1, 1.15);
  torsoCore.castShadow = castShadows;
  torsoGroup.add(torsoCore);

  // Contoured Beveled M3 Ballistic Vest (organic front chestplate + curved rear spinal plate + collar ring)
  const vestProfile = [
    new THREE.Vector2(-0.18, -0.17),
    new THREE.Vector2(0.16, -0.17),
    new THREE.Vector2(0.24, -0.04),
    new THREE.Vector2(0.2, 0.16),
    new THREE.Vector2(-0.08, 0.2),
    new THREE.Vector2(-0.22, 0.14),
    new THREE.Vector2(-0.23, -0.05),
  ];
  const vestGeo = regGeo(makeCenteredBevelExtrude(vestProfile, 0.44, 0.055, 0.05, 4));
  const chestArmor = new THREE.Mesh(vestGeo, armorMat);
  chestArmor.position.set(0.02, 0.99, 0);
  chestArmor.castShadow = castShadows;
  chestArmor.receiveShadow = true;
  torsoGroup.add(chestArmor);

  // Armored collar guard around neck
  const collarRing = new THREE.Mesh(regGeo(new THREE.TorusGeometry(0.18, 0.045, 8, 16)), armorMat);
  collarRing.rotation.x = Math.PI * 0.5;
  collarRing.position.set(0, 1.21, 0);
  torsoGroup.add(collarRing);

  // Curved Dome Shoulder Pauldrons wrapping naturally around deltoids (ZERO square blocks!)
  const pauldronShellGeo = regGeo(
    new THREE.SphereGeometry(0.185, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56)
  );
  pauldronShellGeo.scale(1.12, 0.92, 0.96);

  const pauldronL = new THREE.Mesh(pauldronShellGeo, armorMat);
  pauldronL.position.set(0.0, 1.11, -0.32);
  pauldronL.rotation.x = -0.62;
  pauldronL.castShadow = castShadows;
  const pauldronR = new THREE.Mesh(pauldronShellGeo, armorMat);
  pauldronR.position.set(0.0, 1.11, 0.32);
  pauldronR.rotation.x = 0.62;
  pauldronR.castShadow = castShadows;
  torsoGroup.add(pauldronL, pauldronR);

  // Shoulder tactical lamp housing + lens + subtle volumetric cone
  const lampHousing = new THREE.Mesh(regGeo(makeCapsuleGeo(0.048, 0.11, 5, 10)), gunmetalMat);
  lampHousing.rotation.z = Math.PI * 0.5;
  lampHousing.position.set(0.08, 1.23, -0.31);
  const lampLens = new THREE.Mesh(regGeo(new THREE.CircleGeometry(0.044, 12)), lampLensMat);
  lampLens.rotation.y = Math.PI * 0.5;
  lampLens.position.set(0.18, 1.23, -0.31);
  torsoGroup.add(lampHousing, lampLens);

  const coneLen = 11.5;
  const coneGeo = regGeo(new THREE.ConeGeometry(2.5, coneLen, 24, 1, true));
  coneGeo.translate(0, -coneLen * 0.5, 0);
  coneGeo.rotateZ(Math.PI * 0.5);
  const coneMat = regMat(
    new THREE.MeshBasicMaterial({
      map: textures.flashlightConeMap,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const flashlightCone = new THREE.Mesh(coneGeo, coneMat);
  flashlightCone.position.set(0.19, 1.21, -0.29);
  flashlightCone.rotation.z = -0.05;
  torsoGroup.add(flashlightCone);

  // Backpacks per weapon (curved ergonomic pack / Smartgun steadycam servo / twin pressurized Flamer tanks + braided hose)
  const packPulse = new THREE.Group();
  const packShell = new THREE.Mesh(regGeo(makeCapsuleGeo(0.14, 0.16, 6, 12)), camoMat);
  packShell.scale.set(0.75, 1.0, 1.35);
  packShell.position.set(-0.31, 0.99, 0);
  packShell.castShadow = castShadows;
  const tarpRoll = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.068, 0.068, 0.38, 12)), webGearMat);
  tarpRoll.rotation.x = Math.PI * 0.5;
  tarpRoll.position.set(-0.34, 1.18, 0);
  const radioAntenna = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.008, 0.013, 0.44, 6)), gunmetalMat);
  radioAntenna.position.set(-0.36, 1.38, -0.14);
  packPulse.add(packShell, tarpRoll, radioAntenna);

  const packSmartgun = new THREE.Group();
  const batteryShell = new THREE.Mesh(regGeo(makeCapsuleGeo(0.16, 0.22, 6, 12)), gunmetalMat);
  batteryShell.scale.set(0.78, 1.0, 1.38);
  batteryShell.position.set(-0.33, 1.0, 0);
  batteryShell.castShadow = castShadows;
  // Curved hydraulic steadycam armature boom curving smoothly from battery pack to Smartgun
  const boomCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.26, 0.88, 0.22),
    new THREE.Vector3(-0.14, 0.82, 0.38),
    new THREE.Vector3(0.14, 0.86, 0.32),
    new THREE.Vector3(0.36, 0.93, 0.12),
  ]);
  const servoArm = new THREE.Mesh(regGeo(new THREE.TubeGeometry(boomCurve, 14, 0.032, 8, false)), gunmetalMat);
  servoArm.castShadow = castShadows;
  packSmartgun.add(batteryShell, servoArm);

  const packFlamer = new THREE.Group();
  const tankGeo = regGeo(makeCapsuleGeo(0.095, 0.26, 6, 12));
  const tankL = new THREE.Mesh(tankGeo, armorMat);
  tankL.position.set(-0.33, 1.0, -0.12);
  tankL.castShadow = castShadows;
  const tankR = new THREE.Mesh(tankGeo, armorMat);
  tankR.position.set(-0.33, 1.0, 0.12);
  tankR.castShadow = castShadows;
  const gaugeMat = regMat(new THREE.MeshStandardMaterial({ color: 0xd98326, roughness: 0.38, metalness: 0.65 }));
  const manifold = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.04, 0.04, 0.28, 10)), gaugeMat);
  manifold.rotation.x = Math.PI * 0.5;
  manifold.position.set(-0.33, 1.21, 0);
  const hoseCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.28, 0.84, 0.12),
    new THREE.Vector3(-0.08, 0.78, 0.24),
    new THREE.Vector3(0.24, 0.84, 0.15),
    new THREE.Vector3(0.45, 0.91, 0.04),
  ]);
  const fuelHose = new THREE.Mesh(regGeo(new THREE.TubeGeometry(hoseCurve, 12, 0.025, 7, false)), leatherMat);
  packFlamer.add(tankL, tankR, manifold, fuelHose);

  torsoGroup.add(packPulse, packSmartgun, packFlamer);

  // Sculpted Head + M10 Curved Helmet + Wrap Visor + Headset Mic
  const headGroup = new THREE.Group();
  headGroup.position.set(0.02, 1.34, 0);
  const face = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.14, 14, 12)), skinMat);
  face.scale.set(1.06, 1.1, 0.92);
  face.position.set(0.03, -0.02, 0);

  // M10 curved ergonomic helmet bowl + flared rear/side neck rim
  const helmet = new THREE.Mesh(
    regGeo(new THREE.SphereGeometry(0.195, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62)),
    armorMat
  );
  helmet.scale.set(1.08, 1.0, 0.98);
  helmet.rotation.z = -0.18;
  helmet.position.set(-0.01, 0.015, 0);
  helmet.castShadow = castShadows;

  const helmetCamoBand = new THREE.Mesh(regGeo(new THREE.TorusGeometry(0.192, 0.024, 8, 18)), camoMat);
  helmetCamoBand.rotation.x = Math.PI * 0.5;
  helmetCamoBand.rotation.y = 0.18;
  helmetCamoBand.position.set(-0.01, 0.02, 0);

  // Curved polycarbonate visor wrapping around eyes (NOT a boxy block!)
  const visorArc = new THREE.Mesh(
    regGeo(new THREE.CylinderGeometry(0.152, 0.152, 0.068, 14, 1, false, -Math.PI * 0.32, Math.PI * 0.64)),
    visorMat
  );
  visorArc.rotation.y = Math.PI * 0.5;
  visorArc.position.set(0.025, -0.015, 0);

  // Side tactical IR camera pod + comm microphone
  const irScope = new THREE.Mesh(regGeo(makeCapsuleGeo(0.028, 0.075, 4, 8)), gunmetalMat);
  irScope.rotation.z = Math.PI * 0.5;
  irScope.position.set(0.08, 0.03, 0.185);
  const irLed = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.016, 6, 6)), greenLedMat);
  irLed.position.set(0.145, 0.03, 0.185);
  const micBoom = new THREE.Mesh(
    regGeo(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.0, -0.06, -0.15),
          new THREE.Vector3(0.11, -0.07, -0.11),
          new THREE.Vector3(0.16, -0.06, -0.02),
        ]),
        8,
        0.01,
        5,
        false
      )
    ),
    gunmetalMat
  );
  headGroup.add(face, helmet, helmetCamoBand, visorArc, irScope, irLed, micBoom);
  torsoGroup.add(headGroup);

  // Anatomical Sculpted Arms, Contoured Elbows & Gloved Hands
  const upperArmGeo = regGeo(makeTaperedLimbGeo(0.078, 0.07, 0.06, 10));
  const forearmGeo = regGeo(makeTaperedLimbGeo(0.064, 0.056, 0.044, 10));
  const elbowPadGeo = regGeo(new THREE.SphereGeometry(0.066, 10, 8));
  const handGeo = regGeo(makeCapsuleGeo(0.046, 0.045, 4, 8));
  handGeo.rotateZ(Math.PI * 0.5);

  function makeArm() {
    const upper = new THREE.Mesh(upperArmGeo, camoMat);
    upper.castShadow = castShadows;
    const fore = new THREE.Mesh(forearmGeo, camoMat);
    fore.castShadow = castShadows;
    const elbow = new THREE.Mesh(elbowPadGeo, armorMat);
    const hand = new THREE.Mesh(handGeo, leatherMat);
    torsoGroup.add(upper, fore, elbow, hand);
    return { upper, fore, elbow, hand };
  }
  const rightArm = makeArm();
  const leftArm = makeArm();

  // 3. SCULPTED DETAILED WEAPONS (beveled receivers, fluted barrels, zero toy blocks!)
  const weaponGroup = new THREE.Group();
  weaponGroup.position.set(0, 0.96, 0.06);
  torsoGroup.add(weaponGroup);

  // M41A Pulse Rifle
  const pulseMesh = new THREE.Group();
  const pulseShroudPts = [
    new THREE.Vector2(0.05, -0.05),
    new THREE.Vector2(0.12, -0.08),
    new THREE.Vector2(0.24, -0.02),
    new THREE.Vector2(0.76, -0.02),
    new THREE.Vector2(0.78, 0.07),
    new THREE.Vector2(0.62, 0.1),
    new THREE.Vector2(0.32, 0.1),
    new THREE.Vector2(0.24, 0.06),
    new THREE.Vector2(0.06, 0.05),
  ];
  const pShroud = new THREE.Mesh(
    regGeo(makeCenteredBevelExtrude(pulseShroudPts, 0.075, 0.018, 0.015, 2)),
    armorMat
  );
  pShroud.castShadow = castShadows;
  const pBarrel = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.024, 0.028, 0.48, 10)), gunmetalMat);
  pBarrel.rotation.z = Math.PI * 0.5;
  pBarrel.position.set(0.76, 0.045, 0);
  const pLauncher = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.4, 10)), gunmetalMat);
  pLauncher.rotation.z = Math.PI * 0.5;
  pLauncher.position.set(0.68, -0.035, 0);
  const pMag = new THREE.Mesh(regGeo(makeCapsuleGeo(0.032, 0.14, 4, 8)), gunmetalMat);
  pMag.rotation.z = -0.22;
  pMag.position.set(0.49, -0.1, 0);
  const pCounter = new THREE.Mesh(
    regGeo(makeCapsuleGeo(0.016, 0.032, 3, 6)),
    regMat(new THREE.MeshStandardMaterial({ color: 0xffaa33, emissive: 0xff6600, emissiveIntensity: 1.5 }))
  );
  pCounter.rotation.z = Math.PI * 0.5;
  pCounter.position.set(0.37, 0.065, 0.052);
  pulseMesh.add(pShroud, pBarrel, pLauncher, pMag, pCounter);

  // M56 Smartgun
  const smartMesh = new THREE.Group();
  const smartProfile = [
    new THREE.Vector2(0.08, -0.05),
    new THREE.Vector2(0.72, -0.06),
    new THREE.Vector2(0.8, 0.02),
    new THREE.Vector2(0.74, 0.09),
    new THREE.Vector2(0.22, 0.09),
    new THREE.Vector2(0.08, 0.04),
  ];
  const sBody = new THREE.Mesh(
    regGeo(makeCenteredBevelExtrude(smartProfile, 0.11, 0.022, 0.02, 2)),
    gunmetalMat
  );
  sBody.position.set(0, 0, 0.03);
  sBody.castShadow = castShadows;
  const sDrum = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.14, 14)), armorMat);
  sDrum.position.set(0.42, -0.04, 0.15);
  const sBarrel = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.032, 0.038, 0.72, 12)), gunmetalMat);
  sBarrel.rotation.z = Math.PI * 0.5;
  sBarrel.position.set(0.8, 0.02, 0.02);
  const sBrake = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.046, 0.042, 0.12, 10)), gunmetalMat);
  sBrake.rotation.z = Math.PI * 0.5;
  sBrake.position.set(1.14, 0.02, 0.02);
  const sSensor = new THREE.Mesh(
    regGeo(makeCapsuleGeo(0.028, 0.1, 4, 8)),
    regMat(new THREE.MeshStandardMaterial({ color: 0xff6644, emissive: 0xff3b24, emissiveIntensity: 1.5 }))
  );
  sSensor.rotation.z = Math.PI * 0.5;
  sSensor.position.set(0.68, 0.11, 0.02);
  smartMesh.add(sBody, sDrum, sBarrel, sBrake, sSensor);

  // M240 Incinerator
  const flamerMesh = new THREE.Group();
  const flamerProfile = [
    new THREE.Vector2(0.08, -0.04),
    new THREE.Vector2(0.64, -0.04),
    new THREE.Vector2(0.66, 0.06),
    new THREE.Vector2(0.14, 0.06),
  ];
  const fBody = new THREE.Mesh(
    regGeo(makeCenteredBevelExtrude(flamerProfile, 0.08, 0.018, 0.015, 2)),
    armorMat
  );
  fBody.castShadow = castShadows;
  const fNozzle = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.036, 0.032, 0.56, 12)), gunmetalMat);
  fNozzle.rotation.z = Math.PI * 0.5;
  fNozzle.position.set(0.74, 0.02, 0);
  const fCan = new THREE.Mesh(regGeo(makeCapsuleGeo(0.058, 0.18, 5, 10)), gaugeMat);
  fCan.rotation.z = Math.PI * 0.5;
  fCan.position.set(0.54, -0.08, 0);
  const pilotFlame = new THREE.Mesh(
    regGeo(new THREE.SphereGeometry(0.042, 8, 8)),
    regMat(new THREE.MeshBasicMaterial({ color: 0x88ddff, transparent: true, opacity: 0.9 }))
  );
  pilotFlame.position.set(1.04, 0.015, 0);
  flamerMesh.add(fBody, fNozzle, fCan, pilotFlame);

  weaponGroup.add(pulseMesh, smartMesh, flamerMesh);

  // Muzzle Flash 3D crossed flare planes
  const muzzleGroup = new THREE.Group();
  const muzzleMat = regMat(
    new THREE.MeshBasicMaterial({
      map: textures.muzzleSprites[0],
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const mPlaneGeo = regGeo(new THREE.PlaneGeometry(1.1, 0.95));
  mPlaneGeo.translate(0.32, 0, 0);
  const mp1 = new THREE.Mesh(mPlaneGeo, muzzleMat);
  const mp2 = new THREE.Mesh(mPlaneGeo, muzzleMat);
  mp2.rotation.x = Math.PI * 0.5;
  muzzleGroup.add(mp1, mp2);
  muzzleGroup.visible = false;
  weaponGroup.add(muzzleGroup);

  const _vA = new THREE.Vector3();
  const _vB = new THREE.Vector3();
  const _up = new THREE.Vector3(0, 1, 0);

  return {
    root,
    lampLens,
    flashlightCone,
    update(state) {
      const m = state.marine;
      const wp = simToWorld3D(m.x, m.y, 0);
      root.position.set(wp.x, 0, wp.z);

      const hurt = m.hurtFlashMs > 0;
      armorMat.emissive.setHex(hurt ? 0xaa2218 : 0x000000);
      armorMat.emissiveIntensity = hurt ? 0.65 : 0;

      // Pelvis & Articulated Legs
      pelvisGroup.rotation.y = -m.legAngle;
      const feet = computeMarineFootOffsets(m);

      const placeLeg = (leg, fx, fz, lift) => {
        const footX = fx * WORLD_SCALE_3D;
        const footZ = fz * WORLD_SCALE_3D;
        const footY = lift * 0.14;
        const hipX = 0;
        const hipY = 0.72;
        const hipZ = leg.sideSign * 0.16;
        const kneeX = (hipX + footX) * 0.5 + 0.08;
        const kneeY = 0.39 + footY * 0.45;
        const kneeZ = (hipZ + footZ) * 0.5;

        orientLimbSegment(leg.thigh, hipX, hipY, hipZ, kneeX, kneeY, kneeZ, _vA, _vB, _up);
        orientLimbSegment(leg.shin, kneeX, kneeY, kneeZ, footX, footY + 0.09, footZ, _vA, _vB, _up);
        leg.knee.position.set(kneeX + 0.03, kneeY, kneeZ);
        leg.footGroup.position.set(footX, footY, footZ);
        leg.footGroup.rotation.z = -lift * 0.24;
      };

      placeLeg(leftLeg, feet.leftX, feet.leftY, feet.leftLift);
      placeLeg(rightLeg, feet.rightX, feet.rightY, feet.rightLift);

      // Upper torso + subtle counter-stride bob & roll
      const strideCos = Math.cos(m.walkPhase) * m.strideBlend;
      const breath = Math.sin(m.breathPhase) * 0.015;
      torsoGroup.position.y = Math.abs(strideCos) * 0.03 + breath;
      torsoGroup.rotation.y = -(m.aimAngle + strideCos * 0.055);

      const wId = state.weaponId;
      packPulse.visible = wId === 'pulse';
      packSmartgun.visible = wId === 'smartgun';
      packFlamer.visible = wId === 'flamer';

      pulseMesh.visible = wId === 'pulse';
      smartMesh.visible = wId === 'smartgun';
      flamerMesh.visible = wId === 'flamer';

      const armPose = computeMarineArmPose(m.recoilOffset || 0, wId);
      weaponGroup.position.x = armPose.gunKickX * WORLD_SCALE_3D;

      const placeArm = (arm, pts) => {
        const sx = pts[0][0] * WORLD_SCALE_3D;
        const sz = pts[0][1] * WORLD_SCALE_3D;
        const sy = 1.04;
        const ex = pts[1][0] * WORLD_SCALE_3D;
        const ez = pts[1][1] * WORLD_SCALE_3D;
        const ey = 0.94;
        const hx = pts[2][0] * WORLD_SCALE_3D;
        const hz = pts[2][1] * WORLD_SCALE_3D;
        const hy = 0.96;
        orientLimbSegment(arm.upper, sx, sy, sz, ex, ey, ez, _vA, _vB, _up);
        orientLimbSegment(arm.fore, ex, ey, ez, hx, hy, hz, _vA, _vB, _up);
        arm.elbow.position.set(ex, ey, ez);
        arm.hand.position.set(hx, hy, hz);
      };
      placeArm(rightArm, armPose.rightArm);
      placeArm(leftArm, armPose.leftArm);

      flashlightCone.visible = state.flashlightOn;
      lampLensMat.emissiveIntensity = state.flashlightOn ? 2.2 : 0.1;

      if (m.muzzleFlashMs > 0 && wId !== 'flamer') {
        muzzleGroup.visible = true;
        muzzleGroup.position.set(wId === 'smartgun' ? 1.18 : 1.0, 0.03, wId === 'smartgun' ? 0.02 : 0);
        const variantIdx = Math.floor((state.timeMs * 0.13) % textures.muzzleSprites.length);
        muzzleMat.map = textures.muzzleSprites[variantIdx];
        const s = 0.8 + (m.muzzleFlashMs / 55) * 0.45;
        muzzleGroup.scale.set(s, s, s);
        muzzleGroup.rotation.x = (state.timeMs * 0.37) % (Math.PI * 2);
      } else {
        muzzleGroup.visible = false;
      }
    },
    dispose() {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
    },
  };
}

export function createXenomorphRig(type, textures, castShadows = true) {
  const arch = XENO_ARCHETYPES[type] || XENO_ARCHETYPES.drone;
  const scale = type === 'praetorian' ? 1.46 : type === 'runner' ? 0.86 : 1.06;

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const geos = [];
  const mats = [];
  const regGeo = (g) => {
    geos.push(g);
    return g;
  };
  const regMat = (m) => {
    mats.push(m);
    return m;
  };

  const chitinColor = type === 'runner' ? 0x1a1514 : type === 'praetorian' ? 0x0e1522 : 0x131d2a;
  const chitinMat = regMat(
    new THREE.MeshPhysicalMaterial({
      color: chitinColor,
      map: textures.chitinMap,
      bumpMap: textures.chitinBump,
      bumpScale: 0.04,
      roughnessMap: textures.chitinRough,
      roughness: 0.24,
      metalness: 0.28,
      clearcoat: 0.92,
      clearcoatRoughness: 0.16,
    })
  );
  const darkMetalMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0x56687a,
      roughness: 0.26,
      metalness: 0.86,
    })
  );

  // Ground contact shadow
  const shadow = new THREE.Mesh(
    regGeo(new THREE.PlaneGeometry(1.75 * scale, 1.35 * scale)),
    regMat(
      new THREE.MeshBasicMaterial({
        map: textures.contactShadowMap,
        transparent: true,
        depthWrite: false,
        opacity: 0.82,
      })
    )
  );
  shadow.rotation.x = -Math.PI * 0.5;
  shadow.position.y = 0.014;
  root.add(shadow);

  // Arched biomechanical thorax + segmented spine abdomen
  const thorax = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.3 * scale, 14, 12)), chitinMat);
  thorax.scale.set(1.6, 0.9, 0.92);
  thorax.position.set(0.02 * scale, 0.56 * scale, 0);
  thorax.castShadow = castShadows;
  bodyGroup.add(thorax);

  const pelvis = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.22 * scale, 12, 10)), chitinMat);
  pelvis.scale.set(1.38, 0.82, 0.78);
  pelvis.position.set(-0.34 * scale, 0.48 * scale, 0);
  pelvis.castShadow = castShadows;
  bodyGroup.add(pelvis);

  // Ribbed spine arches
  const ribGeo = regGeo(new THREE.TorusGeometry(0.25 * scale, 0.036 * scale, 7, 14, Math.PI * 1.15));
  for (let r = 0; r < 5; r++) {
    const rib = new THREE.Mesh(ribGeo, chitinMat);
    rib.rotation.y = Math.PI * 0.5;
    rib.rotation.z = -Math.PI * 0.08;
    rib.position.set((0.2 - r * 0.12) * scale, 0.53 * scale, 0);
    bodyGroup.add(rib);
  }

  // Organic Curved Biomechanical Dorsal Exhaust Tubes (TubeGeometry along CatmullRomCurve3!)
  const pipeCount = type === 'praetorian' ? 6 : type === 'runner' ? 2 : 4;
  for (let p = 0; p < pipeCount; p++) {
    const side = p % 2 === 0 ? -1 : 1;
    const row = Math.floor(p / 2);
    const ox = (0.14 - row * 0.14) * scale;
    const oz = side * (0.12 + row * 0.02) * scale;
    const pipeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(ox, 0.62 * scale, oz),
      new THREE.Vector3(ox - 0.08 * scale, 0.88 * scale, oz * 1.45),
      new THREE.Vector3(ox - 0.24 * scale, 1.02 * scale, oz * 1.75),
    ]);
    const pipe = new THREE.Mesh(
      regGeo(new THREE.TubeGeometry(pipeCurve, 8, (0.042 - row * 0.005) * scale, 7, false)),
      chitinMat
    );
    pipe.castShadow = castShadows;
    bodyGroup.add(pipe);
  }

  // Sculpted Giger Tendon Neck + Elongated Glossy Dome Skull + Flared Royal Praetorian Collar
  const neck = new THREE.Mesh(regGeo(makeTaperedLimbGeo(0.14 * scale, 0.16 * scale, 0.18 * scale, 10)), chitinMat);
  neck.rotation.z = -1.1;
  neck.scale.set(1, 0.34 * scale, 0.9);
  neck.position.set(0.28 * scale, 0.64 * scale, 0);
  bodyGroup.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.set(0.45 * scale, 0.72 * scale, 0);
  const skull = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.19 * scale, 16, 12)), chitinMat);
  skull.scale.set(2.4, 0.82, type === 'praetorian' ? 1.25 : 0.76);
  skull.position.set(-0.06 * scale, 0.04 * scale, 0);
  skull.rotation.z = 0.18;
  skull.castShadow = castShadows;
  headGroup.add(skull);

  if (type === 'praetorian') {
    const crestShape = new THREE.Shape();
    crestShape.moveTo(0.1 * scale, 0);
    crestShape.splineThru([
      new THREE.Vector2(-0.08 * scale, 0.19 * scale),
      new THREE.Vector2(-0.34 * scale, 0.31 * scale),
      new THREE.Vector2(-0.62 * scale, 0.24 * scale),
      new THREE.Vector2(-0.56 * scale, 0.09 * scale),
      new THREE.Vector2(-0.46 * scale, 0),
      new THREE.Vector2(-0.56 * scale, -0.09 * scale),
      new THREE.Vector2(-0.62 * scale, -0.24 * scale),
      new THREE.Vector2(-0.34 * scale, -0.31 * scale),
      new THREE.Vector2(-0.08 * scale, -0.19 * scale),
      new THREE.Vector2(0.1 * scale, 0),
    ]);
    const crownGeo = regGeo(
      new THREE.ExtrudeGeometry(crestShape, {
        depth: 0.05 * scale,
        bevelEnabled: true,
        bevelSize: 0.032 * scale,
        bevelThickness: 0.026 * scale,
        bevelSegments: 3,
        curveSegments: 14,
      })
    );
    crownGeo.translate(0, 0, -0.025 * scale);
    crownGeo.computeVertexNormals();
    crownGeo.rotateX(Math.PI * 0.5);
    const crown = new THREE.Mesh(crownGeo, chitinMat);
    crown.position.set(-0.08 * scale, 0.13 * scale, 0);
    crown.rotation.z = 0.24;
    crown.castShadow = castShadows;
    headGroup.add(crown);
  }

  const jaw = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.105 * scale, 10, 8)), darkMetalMat);
  jaw.scale.set(1.45, 0.45, 0.56);
  jaw.position.set(0.18 * scale, -0.05 * scale, 0);
  headGroup.add(jaw);
  bodyGroup.add(headGroup);

  // Multi-Jointed 2-Bone Articulated Insectoid/Digitigrade Limbs (upper + elbow/knee + forearm/shin + curved talon!)
  const upperBoneGeo = regGeo(makeTaperedLimbGeo(0.052 * scale, 0.042 * scale, 0.032 * scale, 8));
  const lowerBoneGeo = regGeo(makeTaperedLimbGeo(0.034 * scale, 0.026 * scale, 0.016 * scale, 8));
  const talonGeo = regGeo(new THREE.ConeGeometry(0.024 * scale, 0.14 * scale, 6));
  talonGeo.rotateZ(-Math.PI * 0.5);

  const foreArms = [];
  const hindLegs = [];
  for (const side of [-1, 1]) {
    const aUpper = new THREE.Mesh(upperBoneGeo, chitinMat);
    aUpper.castShadow = castShadows;
    const aLower = new THREE.Mesh(lowerBoneGeo, chitinMat);
    aLower.castShadow = castShadows;
    const aClaw = new THREE.Mesh(talonGeo, darkMetalMat);
    bodyGroup.add(aUpper, aLower, aClaw);
    foreArms.push({ upper: aUpper, lower: aLower, claw: aClaw, side });

    const lUpper = new THREE.Mesh(upperBoneGeo, chitinMat);
    lUpper.castShadow = castShadows;
    const lLower = new THREE.Mesh(lowerBoneGeo, chitinMat);
    lLower.castShadow = castShadows;
    bodyGroup.add(lUpper, lLower);
    hindLegs.push({ upper: lUpper, lower: lLower, side });
  }

  // 7-Segment Organic Tapered Whip Tail + Curved Barb
  const tailSegments = [];
  let parentNode = bodyGroup;
  for (let s = 0; s < 7; s++) {
    const pivot = new THREE.Group();
    if (s === 0) {
      pivot.position.set(-0.5 * scale, 0.45 * scale, 0);
    } else {
      pivot.position.set(-0.21 * scale, 0.015 * scale, 0);
    }
    const r = Math.max(0.016, 0.062 - s * 0.0068) * scale;
    const seg = new THREE.Mesh(regGeo(makeCapsuleGeo(r * 0.9, 0.17 * scale, 4, 7)), chitinMat);
    seg.rotation.z = Math.PI * 0.5;
    seg.position.set(-0.11 * scale, 0, 0);
    seg.castShadow = castShadows;
    pivot.add(seg);

    if (s === 6) {
      const barb = new THREE.Mesh(regGeo(new THREE.ConeGeometry(0.05 * scale, 0.24 * scale, 6)), darkMetalMat);
      barb.rotation.z = Math.PI * 0.5;
      barb.position.set(-0.26 * scale, 0, 0);
      pivot.add(barb);
    }

    parentNode.add(pivot);
    tailSegments.push(pivot);
    parentNode = pivot;
  }

  const _vA = new THREE.Vector3();
  const _vB = new THREE.Vector3();
  const _up = new THREE.Vector3(0, 1, 0);

  return {
    root,
    type: arch.type,
    update(xeno) {
      const wp = simToWorld3D(xeno.x, xeno.y, 0);
      root.position.set(wp.x, 0, wp.z);
      root.rotation.y = -xeno.angle;

      const isFlash = xeno.hitFlashMs > 0;
      chitinMat.emissive.setHex(isFlash ? 0x3b781e : 0x050a10);
      chitinMat.emissiveIntensity = isFlash ? 0.52 : 0.22;

      if (xeno.dyingMs > 0) {
        const p = Math.max(0, xeno.dyingMs / 340);
        root.scale.setScalar(0.55 + p * 0.45);
        bodyGroup.rotation.x = (1 - p) * 1.1;
        bodyGroup.position.y = -(1 - p) * 0.25 * scale;
        return;
      }
      root.scale.setScalar(1);
      bodyGroup.rotation.x = 0;

      const bob = Math.sin(xeno.legPhase * 2) * 0.04 * scale;
      bodyGroup.position.y = bob;

      const lunging = xeno.lungeActiveMs > 0 ? 1 : 0;
      const stride = Math.sin(xeno.legPhase);

      // 2-bone articulated mantis forelimbs
      for (const a of foreArms) {
        const sw = stride * 0.14 * a.side + lunging * 0.16;
        const sx = 0.24 * scale;
        const sy = 0.52 * scale;
        const sz = a.side * 0.24 * scale;
        const ex = (0.36 + sw * 0.6) * scale;
        const ey = 0.34 * scale;
        const ez = a.side * 0.44 * scale;
        const fx = (0.58 + sw * 1.2) * scale;
        const fy = (0.14 + lunging * 0.18) * scale;
        const fz = a.side * 0.3 * scale;
        orientLimbSegment(a.upper, sx, sy, sz, ex, ey, ez, _vA, _vB, _up);
        orientLimbSegment(a.lower, ex, ey, ez, fx, fy, fz, _vA, _vB, _up);
        a.claw.position.set(fx + 0.06 * scale, fy, fz);
        a.claw.rotation.y = -a.side * 0.35;
      }

      // 2-bone articulated digitigrade hind legs
      for (const l of hindLegs) {
        const sw = -stride * 0.15 * l.side;
        const hx = -0.3 * scale;
        const hy = 0.44 * scale;
        const hz = l.side * 0.2 * scale;
        const kx = (-0.42 + sw * 0.5) * scale;
        const ky = 0.26 * scale;
        const kz = l.side * 0.42 * scale;
        const fx = (-0.28 + sw * 1.1) * scale;
        const fy = 0.05 * scale;
        const fz = l.side * 0.34 * scale;
        orientLimbSegment(l.upper, hx, hy, hz, kx, ky, kz, _vA, _vB, _up);
        orientLimbSegment(l.lower, kx, ky, kz, fx, fy, fz, _vA, _vB, _up);
      }

      for (let s = 0; s < tailSegments.length; s++) {
        const seg = tailSegments[s];
        seg.rotation.y = Math.sin(xeno.tailPhase - s * 0.58) * (0.2 + s * 0.035);
        seg.rotation.z = Math.cos(xeno.tailPhase * 0.7 - s * 0.4) * 0.06;
      }
    },
    dispose() {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
    },
  };
}

export function buildColonyArena(obstacles, puddles, textures, castShadows = true) {
  const group = new THREE.Group();
  const geos = [];
  const mats = [];
  const beacons = [];
  const regGeo = (g) => {
    geos.push(g);
    return g;
  };
  const regMat = (m) => {
    mats.push(m);
    return m;
  };

  const arenaW = WORLD_WIDTH * WORLD_SCALE_3D;
  const arenaD = WORLD_HEIGHT * WORLD_SCALE_3D;

  // 1. Dark atmospheric industrial sub-deck floor
  const subDeck = new THREE.Mesh(
    regGeo(new THREE.PlaneGeometry(arenaW * 2.6, arenaD * 2.6)),
    regMat(
      new THREE.MeshStandardMaterial({
        color: 0x05080c,
        roughness: 0.92,
        metalness: 0.3,
      })
    )
  );
  subDeck.rotation.x = -Math.PI * 0.5;
  subDeck.position.y = -0.06;
  group.add(subDeck);

  // 2. Main Weathered Colony Steel Deck (zero bright gridlines!)
  const floorMat = regMat(
    new THREE.MeshStandardMaterial({
      map: textures.deckMap,
      bumpMap: textures.deckBump,
      bumpScale: 0.04,
      roughnessMap: textures.deckRough,
      roughness: 0.84,
      metalness: 0.36,
    })
  );
  const floor = new THREE.Mesh(regGeo(new THREE.PlaneGeometry(arenaW, arenaD)), floorMat);
  floor.rotation.x = -Math.PI * 0.5;
  floor.receiveShadow = true;
  group.add(floor);

  // Subtle floor cables snaking across corridors for organic industrial realism
  const cableMat = regMat(new THREE.MeshStandardMaterial({ color: 0x161b20, roughness: 0.78, metalness: 0.15 }));
  const cableSpecs = [
    [
      new THREE.Vector3(-12, 0.04, -14),
      new THREE.Vector3(-7, 0.04, -12.5),
      new THREE.Vector3(-2.5, 0.04, -13.2),
    ],
    [
      new THREE.Vector3(10, 0.04, 10),
      new THREE.Vector3(14, 0.04, 8.2),
      new THREE.Vector3(17.5, 0.04, 9.6),
    ],
  ];
  for (const pts of cableSpecs) {
    const cable = new THREE.Mesh(
      regGeo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.055, 7, false)),
      cableMat
    );
    cable.receiveShadow = true;
    group.add(cable);
  }

  // 3. Shared Obstacle Materials
  const bulkheadMat = regMat(
    new THREE.MeshStandardMaterial({
      map: textures.bulkheadMap,
      bumpMap: textures.bulkheadBump,
      bumpScale: 0.05,
      roughness: 0.62,
      metalness: 0.48,
    })
  );
  const trimSteelMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0x263442,
      roughness: 0.48,
      metalness: 0.62,
    })
  );
  const pipeCopperMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c4734,
      roughness: 0.5,
      metalness: 0.65,
    })
  );
  const crateMat = regMat(
    new THREE.MeshStandardMaterial({
      map: textures.crateMap,
      bumpMap: textures.crateBump,
      bumpScale: 0.05,
      roughness: 0.72,
      metalness: 0.22,
    })
  );
  const hazardMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xc28a20,
      roughness: 0.5,
      metalness: 0.2,
    })
  );

  // Helper for beveled horizontal rectangle obstacle extruded up along +Y
  function makeBeveledBlock(w, h, d, bevel = 0.08) {
    const hw = Math.max(0.1, w * 0.5 - bevel);
    const hd = Math.max(0.1, d * 0.5 - bevel);
    const pts = [
      new THREE.Vector2(-hw, -hd),
      new THREE.Vector2(hw, -hd),
      new THREE.Vector2(hw, hd),
      new THREE.Vector2(-hw, hd),
    ];
    const geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts), {
      depth: Math.max(0.1, h - bevel * 2),
      bevelEnabled: true,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 2,
    });
    geo.rotateX(-Math.PI * 0.5);
    geo.translate(0, bevel, 0);
    geo.computeVertexNormals();
    return geo;
  }

  for (let i = 0; i < obstacles.length; i++) {
    const ob = obstacles[i];
    const w = ob.w * WORLD_SCALE_3D;
    const d = ob.h * WORLD_SCALE_3D;
    const cx = (ob.x + ob.w * 0.5 - WORLD_WIDTH * 0.5) * WORLD_SCALE_3D;
    const cz = (ob.y + ob.h * 0.5 - WORLD_HEIGHT * 0.5) * WORLD_SCALE_3D;

    if (ob.kind === 'crate') {
      const h = 1.25;
      const crateGroup = new THREE.Group();
      crateGroup.position.set(cx, 0, cz);

      // Chamfered beveled cargo body + curved top latch + side pressure cylinder
      const mainGeo = regGeo(makeBeveledBlock(w, h, d, 0.09));
      const mainBox = new THREE.Mesh(mainGeo, crateMat);
      mainBox.castShadow = castShadows;
      mainBox.receiveShadow = true;
      crateGroup.add(mainBox);

      const lidCap = new THREE.Mesh(regGeo(makeBeveledBlock(w * 0.72, 0.14, d * 0.72, 0.04)), trimSteelMat);
      lidCap.position.y = h - 0.04;
      crateGroup.add(lidCap);

      // Cylindrical fuel/cryo drum strapped smoothly on crate top/edge
      const drum = new THREE.Mesh(regGeo(makeCapsuleGeo(0.22, Math.max(0.2, w * 0.35), 5, 10)), pipeCopperMat);
      drum.rotation.z = Math.PI * 0.5;
      drum.position.set(0, h + 0.16, d * 0.22);
      drum.castShadow = castShadows;
      crateGroup.add(drum);

      const tag = new THREE.Mesh(regGeo(makeBeveledBlock(0.54, 0.05, 0.14, 0.015)), hazardMat);
      tag.position.set(-w * 0.22, h + 0.02, -d * 0.32);
      crateGroup.add(tag);

      group.add(crateGroup);
    } else if (ob.kind === 'pillar') {
      const h = 3.05;
      const rad = Math.min(w, d) * 0.52;
      const pGroup = new THREE.Group();
      pGroup.position.set(cx, 0, cz);

      // Heavy Octagonal Chamfered Reactor Pillar + vertical coolant pipes + hazard collar
      const plinth = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(rad * 1.12, rad * 1.18, 0.32, 8)), trimSteelMat);
      plinth.position.y = 0.16;
      plinth.receiveShadow = true;
      pGroup.add(plinth);

      const shaft = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(rad * 0.94, rad * 0.98, h, 8)), bulkheadMat);
      shaft.position.y = h * 0.5;
      shaft.castShadow = castShadows;
      shaft.receiveShadow = true;
      pGroup.add(shaft);

      const collar = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(rad * 1.02, rad * 1.02, 0.12, 8)), hazardMat);
      collar.position.y = h - 0.22;
      pGroup.add(collar);

      const pipeGeo = regGeo(new THREE.CylinderGeometry(0.11, 0.11, h + 0.06, 8));
      for (const ang of [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5]) {
        const px = Math.cos(ang) * rad * 0.94;
        const pz = Math.sin(ang) * rad * 0.94;
        const pipe = new THREE.Mesh(pipeGeo, pipeCopperMat);
        pipe.position.set(px, h * 0.5, pz);
        pGroup.add(pipe);
      }

      group.add(pGroup);
    } else {
      const h = 2.6;
      const bGroup = new THREE.Group();
      bGroup.position.set(cx, 0, cz);

      const wall = new THREE.Mesh(regGeo(makeBeveledBlock(w, h, d, 0.1)), bulkheadMat);
      wall.castShadow = castShadows;
      wall.receiveShadow = true;
      bGroup.add(wall);

      // Horizontal steel conduit pipes along wall flank
      if (w > d * 2) {
        const longPipe = new THREE.Mesh(
          regGeo(new THREE.CylinderGeometry(0.08, 0.08, w - 0.4, 8)),
          pipeCopperMat
        );
        longPipe.rotation.z = Math.PI * 0.5;
        longPipe.position.set(0, 0.65, d * 0.5 + 0.05);
        bGroup.add(longPipe);

        const ribGeo = regGeo(makeBeveledBlock(0.28, h + 0.14, d + 0.22, 0.05));
        for (let rx = -w * 0.5 + 2.6; rx < w * 0.5 - 1.5; rx += 3.6) {
          const rib = new THREE.Mesh(ribGeo, trimSteelMat);
          rib.position.set(rx, 0, 0);
          rib.castShadow = castShadows;
          bGroup.add(rib);
        }
      } else if (d > w * 2) {
        const ribGeo = regGeo(makeBeveledBlock(w + 0.22, h + 0.14, 0.28, 0.05));
        for (let rz = -d * 0.5 + 2.6; rz < d * 0.5 - 1.5; rz += 3.6) {
          const rib = new THREE.Mesh(ribGeo, trimSteelMat);
          rib.position.set(0, 0, rz);
          rib.castShadow = castShadows;
          bGroup.add(rib);
        }
      }

      if (ob.id === 'bulkhead-mid-top' || ob.id === 'bulkhead-mid-bot') {
        const beaconMat = regMat(
          new THREE.MeshStandardMaterial({
            color: 0xff9f2e,
            emissive: 0xff8a1a,
            emissiveIntensity: 2.0,
            roughness: 0.2,
          })
        );
        const beaconMesh = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.14, 0.16, 0.22, 10)), beaconMat);
        beaconMesh.position.set(0, h + 0.18, 0);
        bGroup.add(beaconMesh);

        const beaconLight = new THREE.PointLight(0xff8c24, 2.4, 12, 1.5);
        beaconLight.position.set(cx, h + 0.55, cz);
        group.add(beaconLight);
        beacons.push({ meshMat: beaconMat, light: beaconLight, phaseOffset: i * 1.1 });
      }

      group.add(bGroup);
    }
  }

  // 4. Feathered Soft-Edge Wet Puddles (NO sharp polygons, NO bright white glare!)
  const puddlePlaneGeo = regGeo(new THREE.PlaneGeometry(1, 1));
  puddlePlaneGeo.rotateX(-Math.PI * 0.5);
  const waterMat = regMat(
    new THREE.MeshStandardMaterial({
      map: textures.waterMap,
      bumpMap: textures.waterBump,
      bumpScale: 0.025,
      roughness: 0.32,
      metalness: 0.18,
      envMapIntensity: 0.65,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    })
  );

  for (let i = 0; i < puddles.length; i++) {
    const p = puddles[i];
    const rx = p.rx * WORLD_SCALE_3D * 2.3;
    const ry = p.ry * WORLD_SCALE_3D * 2.3;
    const pMesh = new THREE.Mesh(puddlePlaneGeo, waterMat);
    const wp = simToWorld3D(p.x, p.y, 0.012);
    pMesh.position.set(wp.x, wp.y, wp.z);
    pMesh.scale.set(rx, 1, ry);
    pMesh.rotation.y = -(p.rot || 0) + hash2D(p.x, p.y, 7) * 0.4;
    pMesh.receiveShadow = true;
    group.add(pMesh);
  }

  return {
    group,
    update(timeMs) {
      for (let i = 0; i < beacons.length; i++) {
        const b = beacons[i];
        const pulse = 0.55 + Math.sin(timeMs * 0.004 + b.phaseOffset) * 0.45;
        b.meshMat.emissiveIntensity = 0.8 + pulse * 1.9;
        b.light.intensity = 1.2 + pulse * 2.3;
      }
      textures.waterBump.offset.y = (timeMs * 0.000014) % 1;
    },
    dispose() {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
    },
  };
}
