import gsap from 'gsap';
import * as THREE from 'three';
import { createNameplateTexture, createWornMetalTexture } from './textures';

export interface TypewriterRig {
  group: THREE.Group;
  carriageGroup: THREE.Group;
  platenMesh: THREE.Mesh;
  typebarBasketGroup: THREE.Group;
  keysGroup: THREE.Group;
  paperSlotAnchor: THREE.Group;
  guideSliderGroup: THREE.Group;
  guideTorchLight: THREE.PointLight;
  triggerTypebarStrike: (seed?: number) => void;
  setCarriageColumn: (normX: number) => void;
  triggerCarriageReturn: () => void;
  rollPlaten: (deltaRad: number) => void;
  setTypingModeLights: (active: boolean) => void;
  setGuideTorchTheme: (colorHex: number, intensity: number) => void;
}

export function buildTypewriter(): TypewriterRig {
  const group = new THREE.Group();
  group.name = 'vintage-typewriter';

  const metalTex = createWornMetalTexture('#1f201e', 55);
  const castIronMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: metalTex.map,
    bumpMap: metalTex.bumpMap,
    bumpScale: 0.004,
    metalness: 0.42,
    roughness: 0.52,
  });

  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x161616,
    metalness: 0.35,
    roughness: 0.62,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xc8c3b8,
    metalness: 0.9,
    roughness: 0.24,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xb98d35,
    metalness: 0.85,
    roughness: 0.32,
  });

  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x171717,
    metalness: 0.05,
    roughness: 0.88,
  });

  const keyFaceMat = new THREE.MeshStandardMaterial({
    color: 0xe6d8b8,
    metalness: 0.05,
    roughness: 0.5,
  });

  // 1. Rubber feet
  const footGeo = new THREE.CylinderGeometry(0.022, 0.026, 0.016, 12);
  const footPositions: [number, number][] = [
    [-0.22, -0.17],
    [0.22, -0.17],
    [-0.22, 0.17],
    [0.22, 0.17],
  ];
  for (const [fx, fz] of footPositions) {
    const foot = new THREE.Mesh(footGeo, rubberMat);
    foot.position.set(fx, 0.008, fz);
    foot.castShadow = true;
    foot.receiveShadow = true;
    group.add(foot);
  }

  // 2. Stepped cast-iron chassis
  const basePlate = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.048, 0.41), castIronMat);
  basePlate.position.set(0, 0.04, 0.01);
  basePlate.castShadow = true;
  basePlate.receiveShadow = true;
  group.add(basePlate);

  const frontDeck = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.21), darkTrimMat);
  frontDeck.position.set(0, 0.072, 0.11);
  frontDeck.rotation.x = 0.2;
  frontDeck.castShadow = true;
  frontDeck.receiveShadow = true;
  group.add(frontDeck);

  const leftCheek = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.155, 0.22), castIronMat);
  leftCheek.position.set(-0.205, 0.135, -0.075);
  leftCheek.castShadow = true;
  leftCheek.receiveShadow = true;
  group.add(leftCheek);

  const rightCheek = leftCheek.clone();
  rightCheek.position.x = 0.205;
  group.add(rightCheek);

  const rearWall = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.16, 0.055), castIronMat);
  rearWall.position.set(0, 0.135, -0.165);
  rearWall.castShadow = true;
  rearWall.receiveShadow = true;
  group.add(rearWall);

  const frontBridge = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.044, 0.055), castIronMat);
  frontBridge.position.set(0, 0.195, -0.005);
  frontBridge.castShadow = true;
  frontBridge.receiveShadow = true;
  group.add(frontBridge);

  const nameplateTex = createNameplateTexture('TYPO · IV');
  const nameplate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.16, 0.03),
    new THREE.MeshStandardMaterial({
      map: nameplateTex,
      metalness: 0.45,
      roughness: 0.35,
    }),
  );
  nameplate.position.set(0, 0.196, 0.024);
  group.add(nameplate);

  // 3. Dual ink ribbon spools inside the upper body
  const spoolGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.016, 20);
  const spoolCapGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.026, 12);
  const ribbonMat = new THREE.MeshStandardMaterial({
    color: 0x1e1818,
    roughness: 0.9,
    metalness: 0.1,
  });

  const spools: THREE.Mesh[] = [];
  for (const sx of [-0.145, 0.145]) {
    const spool = new THREE.Mesh(spoolGeo, ribbonMat);
    spool.position.set(sx, 0.195, -0.065);
    spool.castShadow = true;
    group.add(spool);
    spools.push(spool);

    const spoolRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.042, 0.003, 8, 24),
      chromeMat,
    );
    spoolRim.rotation.x = Math.PI / 2;
    spoolRim.position.set(sx, 0.204, -0.065);
    group.add(spoolRim);

    const cap = new THREE.Mesh(spoolCapGeo, brassMat);
    cap.position.set(sx, 0.2, -0.065);
    group.add(cap);
  }

  const ribbonStrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.29, 0.012, 0.002),
    ribbonMat,
  );
  ribbonStrip.position.set(0, 0.205, -0.092);
  group.add(ribbonStrip);

  // 4. Visible semicircular typebar basket + active animated strike hammer
  const typebarBasketGroup = new THREE.Group();
  typebarBasketGroup.name = 'typebar-basket';
  typebarBasketGroup.position.set(0, 0.115, -0.015);
  group.add(typebarBasketGroup);

  const basketArc = new THREE.Mesh(
    new THREE.TorusGeometry(0.11, 0.009, 8, 24, Math.PI),
    brassMat,
  );
  basketArc.rotation.x = Math.PI * 0.35;
  basketArc.rotation.z = Math.PI;
  typebarBasketGroup.add(basketArc);

  const barCount = 24;
  const barGeo = new THREE.BoxGeometry(0.004, 0.088, 0.003);
  const slugGeo = new THREE.BoxGeometry(0.008, 0.014, 0.008);
  const barsInst = new THREE.InstancedMesh(barGeo, chromeMat, barCount);
  const slugsInst = new THREE.InstancedMesh(slugGeo, darkTrimMat, barCount);
  const dummy = new THREE.Object3D();

  for (let i = 0; i < barCount; i++) {
    const t = i / (barCount - 1);
    const angle = (t - 0.5) * Math.PI * 0.88;
    const radius = 0.095;

    dummy.position.set(
      Math.sin(angle) * radius,
      0.032,
      Math.cos(angle) * radius * 0.45 - 0.02,
    );
    dummy.rotation.set(-0.85, -angle * 0.5, -angle * 0.55);
    dummy.updateMatrix();
    barsInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(
      Math.sin(angle) * (radius * 0.62),
      0.062,
      Math.cos(angle) * (radius * 0.12) - 0.048,
    );
    dummy.updateMatrix();
    slugsInst.setMatrixAt(i, dummy.matrix);
  }
  barsInst.instanceMatrix.needsUpdate = true;
  slugsInst.instanceMatrix.needsUpdate = true;
  typebarBasketGroup.add(barsInst, slugsInst);

  // Active flying strike typebar (snaps up to strike point on every keystroke)
  const strikeBarPivot = new THREE.Group();
  strikeBarPivot.name = 'active-strike-typebar';
  strikeBarPivot.position.set(0, 0.06, -0.025);
  strikeBarPivot.rotation.x = 0.85;
  const strikeArm = new THREE.Mesh(
    new THREE.BoxGeometry(0.006, 0.145, 0.004),
    chromeMat,
  );
  strikeArm.position.y = 0.072;
  const strikeSlug = new THREE.Mesh(
    new THREE.BoxGeometry(0.012, 0.018, 0.01),
    darkTrimMat,
  );
  strikeSlug.position.set(0, 0.145, -0.004);
  strikeBarPivot.add(strikeArm, strikeSlug);
  typebarBasketGroup.add(strikeBarPivot);

  // 5. Movable carriage assembly (no static paper — real ActivePaper feeds here!)
  const carriageGroup = new THREE.Group();
  carriageGroup.name = 'typewriter-carriage';
  carriageGroup.position.set(0, 0.24, -0.145);
  group.add(carriageGroup);

  const carriageRail = new THREE.Mesh(
    new THREE.BoxGeometry(0.58, 0.022, 0.075),
    chromeMat,
  );
  carriageRail.position.set(0, -0.024, 0);
  carriageRail.castShadow = true;
  carriageGroup.add(carriageRail);

  const platenMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.038, 0.038, 0.54, 24),
    rubberMat,
  );
  platenMesh.rotation.z = Math.PI / 2;
  platenMesh.position.set(0, 0.015, 0.01);
  platenMesh.castShadow = true;
  platenMesh.receiveShadow = true;
  carriageGroup.add(platenMesh);

  // Carriage end caps & platen knobs
  const endPlateGeo = new THREE.BoxGeometry(0.016, 0.088, 0.095);
  const knobGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.038, 16);
  for (const dir of [-1, 1]) {
    const endPlate = new THREE.Mesh(endPlateGeo, castIronMat);
    endPlate.position.set(dir * 0.28, 0.015, 0.006);
    endPlate.castShadow = true;
    carriageGroup.add(endPlate);

    const rod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.006, 0.006, 0.05, 10),
      chromeMat,
    );
    rod.rotation.z = Math.PI / 2;
    rod.position.set(dir * 0.305, 0.015, 0.01);
    carriageGroup.add(rod);

    const knob = new THREE.Mesh(knobGeo, darkTrimMat);
    knob.rotation.z = Math.PI / 2;
    knob.position.set(dir * 0.335, 0.015, 0.01);
    knob.castShadow = true;
    carriageGroup.add(knob);
  }

  // Left carriage return lever pivot (kicks inward on Enter)
  const returnLeverPivot = new THREE.Group();
  returnLeverPivot.position.set(-0.26, 0.068, 0.04);
  const returnArm = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.008, 0.01),
    chromeMat,
  );
  returnArm.position.set(0.04, 0, 0.012);
  returnArm.rotation.y = 0.28;
  returnArm.castShadow = true;
  const returnPaddle = new THREE.Mesh(
    new THREE.BoxGeometry(0.042, 0.016, 0.014),
    chromeMat,
  );
  returnPaddle.position.set(0.095, 0, 0.03);
  returnPaddle.rotation.y = -0.35;
  returnLeverPivot.add(returnArm, returnPaddle);
  carriageGroup.add(returnLeverPivot);

  // Paper bail bar + small rubber rollers
  const bailBar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.004, 0.004, 0.48, 8),
    chromeMat,
  );
  bailBar.rotation.z = Math.PI / 2;
  bailBar.position.set(0, 0.046, 0.042);
  carriageGroup.add(bailBar);

  for (const bx of [-0.12, 0.12]) {
    const roller = new THREE.Mesh(
      new THREE.CylinderGeometry(0.009, 0.009, 0.022, 12),
      rubberMat,
    );
    roller.rotation.z = Math.PI / 2;
    roller.position.set(bx, 0.046, 0.042);
    carriageGroup.add(roller);
  }

  // Paper support plate behind the platen slot
  const paperSupport = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.14, 0.006),
    castIronMat,
  );
  paperSupport.position.set(0, 0.095, -0.042);
  paperSupport.rotation.x = -0.22;
  paperSupport.castShadow = true;
  carriageGroup.add(paperSupport);

  // Upright writing anchor for ActivePaper (keeps paper centered above platen)
  const paperSlotAnchor = new THREE.Group();
  paperSlotAnchor.name = 'paper-slot-anchor';
  paperSlotAnchor.position.set(0, 0.225, -0.018);
  paperSlotAnchor.rotation.x = -0.2;
  carriageGroup.add(paperSlotAnchor);

  // Chrome metal guide rod sitting right across the active typing line
  const guideRod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0032, 0.0032, 0.36, 10),
    chromeMat,
  );
  guideRod.rotation.z = Math.PI / 2;
  guideRod.position.set(0, 0.072, 0.028);
  carriageGroup.add(guideRod);

  // Sliding letter guide with attached warm mini torch light
  const guideSliderGroup = new THREE.Group();
  guideSliderGroup.name = 'letter-guide-slider';
  guideSliderGroup.position.set(0, 0.072, 0.032);
  carriageGroup.add(guideSliderGroup);

  const sliderNotch = new THREE.Mesh(
    new THREE.BoxGeometry(0.022, 0.018, 0.01),
    brassMat,
  );
  guideSliderGroup.add(sliderNotch);

  const guideTorchLight = new THREE.PointLight(0xffcf82, 0.0, 1.35, 1.8);
  guideTorchLight.position.set(0, 0.06, 0.12);
  guideSliderGroup.add(guideTorchLight);

  // 6. Bank of vintage round chrome-rimmed keys (InstancedMesh)
  const keysGroup = new THREE.Group();
  keysGroup.name = 'typewriter-keys';
  group.add(keysGroup);

  const rows = [11, 11, 10, 9];
  const totalKeys = rows.reduce((sum, n) => sum + n, 0);

  const rimGeo = new THREE.CylinderGeometry(0.0155, 0.0165, 0.008, 16);
  const faceGeo = new THREE.CylinderGeometry(0.0128, 0.0128, 0.009, 16);
  const stemGeo = new THREE.CylinderGeometry(0.0028, 0.0028, 0.042, 6);

  const rimsInst = new THREE.InstancedMesh(rimGeo, chromeMat, totalKeys);
  const facesInst = new THREE.InstancedMesh(faceGeo, keyFaceMat, totalKeys);
  const stemsInst = new THREE.InstancedMesh(stemGeo, darkTrimMat, totalKeys);
  rimsInst.castShadow = true;
  facesInst.receiveShadow = true;

  let idx = 0;
  for (let r = 0; r < rows.length; r++) {
    const count = rows[r];
    const spacing = 0.0365;
    const rowWidth = (count - 1) * spacing;
    const y = 0.126 - r * 0.015;
    const z = 0.058 + r * 0.036;
    const stagger = r % 2 === 0 ? 0 : 0.008;

    for (let k = 0; k < count; k++) {
      const x = -rowWidth / 2 + k * spacing + stagger;

      dummy.position.set(x, y, z);
      dummy.rotation.set(0.08, 0, 0);
      dummy.updateMatrix();
      rimsInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(x, y + 0.001, z);
      dummy.updateMatrix();
      facesInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(x, y - 0.022, z - 0.002);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      stemsInst.setMatrixAt(idx, dummy.matrix);

      idx++;
    }
  }
  rimsInst.instanceMatrix.needsUpdate = true;
  facesInst.instanceMatrix.needsUpdate = true;
  stemsInst.instanceMatrix.needsUpdate = true;
  keysGroup.add(rimsInst, facesInst, stemsInst);

  const spaceBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.014, 0.028),
    darkTrimMat,
  );
  spaceBar.position.set(0, 0.068, 0.21);
  spaceBar.rotation.x = 0.06;
  spaceBar.castShadow = true;
  keysGroup.add(spaceBar);

  // --- Animation helpers ---
  const triggerTypebarStrike = (seed = 0) => {
    gsap.killTweensOf(strikeBarPivot.rotation);
    const yawSpread = ((Math.sin(seed * 1.37) + 1) * 0.5 - 0.5) * 0.42;
    strikeBarPivot.rotation.set(0.82, yawSpread, 0);

    gsap.to(strikeBarPivot.rotation, {
      x: -0.32,
      y: 0,
      duration: 0.042,
      ease: 'power2.out',
      onComplete: () => {
        gsap.to(strikeBarPivot.rotation, {
          x: 0.85,
          y: 0,
          duration: 0.095,
          ease: 'power2.in',
        });
      },
    });

    // Advance ink ribbon spools subtly
    for (const s of spools) {
      s.rotation.y += 0.045;
    }

    // Subtle tiny platen impact shake
    gsap.fromTo(
      platenMesh.position,
      { z: 0.006 },
      { z: 0.01, duration: 0.06, ease: 'power1.out' },
    );
  };

  const setCarriageColumn = (normX: number) => {
    const clamped = THREE.MathUtils.clamp(normX, 0, 1);
    // Slide carriage slightly left as user types right, and move letter guide right
    const targetCarriageX = (0.5 - clamped) * 0.12;
    const targetGuideX = (clamped - 0.5) * 0.23;

    gsap.to(carriageGroup.position, {
      x: targetCarriageX,
      duration: 0.08,
      ease: 'power2.out',
      overwrite: 'auto',
    });
    gsap.to(guideSliderGroup.position, {
      x: targetGuideX,
      duration: 0.075,
      ease: 'power2.out',
      overwrite: 'auto',
    });
  };

  const triggerCarriageReturn = () => {
    gsap.to(carriageGroup.position, {
      x: 0.06,
      duration: 0.24,
      ease: 'power2.inOut',
      overwrite: 'auto',
    });
    gsap.to(guideSliderGroup.position, {
      x: -0.115,
      duration: 0.24,
      ease: 'power2.inOut',
      overwrite: 'auto',
    });
    gsap.fromTo(
      returnLeverPivot.rotation,
      { y: 0 },
      {
        y: -0.35,
        duration: 0.1,
        ease: 'power2.out',
        yoyo: true,
        repeat: 1,
      },
    );
    platenMesh.rotation.x += 0.42;
  };

  const rollPlaten = (deltaRad: number) => {
    platenMesh.rotation.x += deltaRad;
  };

  let targetGuideIntensity = 1.85;
  let typingLightsActive = false;

  const setTypingModeLights = (active: boolean) => {
    typingLightsActive = active;
    gsap.to(guideTorchLight, {
      intensity: active ? targetGuideIntensity : 0,
      duration: 0.7,
      ease: 'power2.inOut',
    });
  };

  const setGuideTorchTheme = (colorHex: number, intensity: number) => {
    targetGuideIntensity = intensity;
    const c = new THREE.Color(colorHex);
    gsap.to(guideTorchLight.color, {
      r: c.r,
      g: c.g,
      b: c.b,
      duration: 0.85,
      ease: 'power2.inOut',
    });
    if (typingLightsActive) {
      gsap.to(guideTorchLight, {
        intensity,
        duration: 0.85,
        ease: 'power2.inOut',
      });
    }
  };

  return {
    group,
    carriageGroup,
    platenMesh,
    typebarBasketGroup,
    keysGroup,
    paperSlotAnchor,
    guideSliderGroup,
    guideTorchLight,
    triggerTypebarStrike,
    setCarriageColumn,
    triggerCarriageReturn,
    rollPlaten,
    setTypingModeLights,
    setGuideTorchTheme,
  };
}
