import * as THREE from 'three';

function makeCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function buildBotanicalProps(deskTopY: number, roomD: number): THREE.Group {
  const group = new THREE.Group();
  group.name = 'theme-props-botanical';

  // Pressed-flower framed wall print
  const artTex = makeCanvasTexture(512, 360, (ctx, w, h) => {
    ctx.fillStyle = '#f8efe8';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(139, 94, 107, 0.28)';
    ctx.lineWidth = 4;
    ctx.strokeRect(20, 20, w - 40, h - 40);

    // Delicate botanical stem & petals
    ctx.strokeStyle = '#6f8266';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(w * 0.42, h * 0.82);
    ctx.quadraticCurveTo(w * 0.48, h * 0.5, w * 0.54, h * 0.24);
    ctx.stroke();

    const petals = [
      [w * 0.54, h * 0.24, '#d99aa5'],
      [w * 0.48, h * 0.36, '#e5b8b0'],
      [w * 0.58, h * 0.42, '#c98895'],
      [w * 0.44, h * 0.52, '#d8a7b8'],
      [w * 0.56, h * 0.58, '#e3c0b4'],
    ] as const;
    for (const [px, py, col] of petals) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.ellipse(px, py, 24, 14, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(px - 14, py - 10, 18, 11, -0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#7c5661';
    ctx.font = 'italic 20px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('Rosa · Herbarium Study', w / 2, h - 40);
  });

  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(1.72, 1.18, 0.045),
    new THREE.MeshStandardMaterial({ color: 0x9b7e76, roughness: 0.65 }),
  );
  frame.position.set(-0.55, 1.82, -roomD / 2 + 0.035);
  group.add(frame);

  const print = new THREE.Mesh(
    new THREE.PlaneGeometry(1.58, 1.04),
    new THREE.MeshStandardMaterial({ map: artTex, roughness: 0.9 }),
  );
  print.position.set(-0.55, 1.82, -roomD / 2 + 0.062);
  group.add(print);

  // Blush ceramic teacup & saucer on desk left-rear
  const porcelainMat = new THREE.MeshStandardMaterial({
    color: 0xf4dce0,
    roughness: 0.25,
    metalness: 0.05,
  });
  const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.055, 0.014, 24), porcelainMat);
  saucer.position.set(-0.68, deskTopY + 0.007, -0.24);
  saucer.castShadow = true;
  group.add(saucer);

  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.034, 0.062, 20), porcelainMat);
  cup.position.set(-0.68, deskTopY + 0.042, -0.24);
  cup.castShadow = true;
  group.add(cup);

  const tea = new THREE.Mesh(
    new THREE.CircleGeometry(0.042, 18),
    new THREE.MeshStandardMaterial({ color: 0x8f4e32, roughness: 0.2 }),
  );
  tea.rotation.x = -Math.PI / 2;
  tea.position.set(-0.68, deskTopY + 0.068, -0.24);
  group.add(tea);

  // Ribbed cream ceramic vase with botanical stems on desk right-rear
  const vaseMat = new THREE.MeshStandardMaterial({ color: 0xeee4db, roughness: 0.45 });
  const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.058, 0.16, 20), vaseMat);
  vase.position.set(0.68, deskTopY + 0.08, -0.26);
  vase.castShadow = true;
  group.add(vase);

  const stemMat = new THREE.MeshStandardMaterial({ color: 0x6f8764, roughness: 0.7 });
  const bloomColors = [0xe8b2bc, 0xf2cfd4, 0xdca0ae];
  for (let i = 0; i < 3; i++) {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.004, 0.18 + i * 0.03, 6), stemMat);
    stem.position.set(0.68 + (i - 1) * 0.025, deskTopY + 0.22, -0.26 + (i % 2) * 0.018);
    stem.rotation.z = (i - 1) * 0.22;
    group.add(stem);

    const bloom = new THREE.Mesh(
      new THREE.SphereGeometry(0.022, 10, 10),
      new THREE.MeshStandardMaterial({ color: bloomColors[i], roughness: 0.6 }),
    );
    bloom.position.set(0.68 + (i - 1) * 0.048, deskTopY + 0.31 + i * 0.018, -0.26 + (i % 2) * 0.02);
    group.add(bloom);
  }

  // Warm fairy-light orbs along back chair rail
  const fairyMat = new THREE.MeshStandardMaterial({
    color: 0xfff0d4,
    emissive: new THREE.Color(0xffbe88),
    emissiveIntensity: 2.2,
  });
  const orbGeo = new THREE.SphereGeometry(0.02, 8, 8);
  for (let i = 0; i < 11; i++) {
    const x = -2.2 + i * 0.44;
    const orb = new THREE.Mesh(orbGeo, fairyMat);
    orb.position.set(x, 1.06 + Math.sin(i * 0.9) * 0.05, -roomD / 2 + 0.07);
    group.add(orb);
  }

  return group;
}

export function buildCyberProps(deskTopY: number, roomD: number): THREE.Group {
  const group = new THREE.Group();
  group.name = 'theme-props-cyber';

  // Retro synthwave grid wall screen
  const gridTex = makeCanvasTexture(640, 380, (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0f0c29');
    bg.addColorStop(0.55, '#2b124c');
    bg.addColorStop(1, '#121a3a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Neon sun
    const sunGrad = ctx.createLinearGradient(0, h * 0.16, 0, h * 0.56);
    sunGrad.addColorStop(0, '#ffde59');
    sunGrad.addColorStop(1, '#ff3f98');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(w / 2, h * 0.46, 86, 0, Math.PI * 2);
    ctx.fill();

    // Horizon grid lines
    ctx.strokeStyle = 'rgba(51, 225, 237, 0.72)';
    ctx.lineWidth = 2;
    for (let y = h * 0.56; y < h; y += 22) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    for (let i = -8; i <= 8; i++) {
      ctx.beginPath();
      ctx.moveTo(w / 2 + i * 24, h * 0.56);
      ctx.lineTo(w / 2 + i * 110, h);
      ctx.stroke();
    }
  });

  const wallFrame = new THREE.Mesh(
    new THREE.BoxGeometry(1.94, 1.2, 0.04),
    new THREE.MeshStandardMaterial({ color: 0x111528, metalness: 0.65, roughness: 0.3 }),
  );
  wallFrame.position.set(-0.55, 1.82, -roomD / 2 + 0.035);
  group.add(wallFrame);

  const gridPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(1.82, 1.08),
    new THREE.MeshStandardMaterial({
      map: gridTex,
      emissive: new THREE.Color(0x3a1c5e),
      emissiveMap: gridTex,
      emissiveIntensity: 0.85,
      roughness: 0.25,
    }),
  );
  gridPanel.position.set(-0.55, 1.82, -roomD / 2 + 0.06);
  group.add(gridPanel);

  // Cyan & magenta glowing desk neon bars
  const cyanBar = new THREE.Mesh(
    new THREE.BoxGeometry(1.55, 0.022, 0.022),
    new THREE.MeshStandardMaterial({
      color: 0x5ff4ff,
      emissive: new THREE.Color(0x1ce0f5),
      emissiveIntensity: 2.8,
    }),
  );
  cyanBar.position.set(0, deskTopY + 0.015, -0.44);
  group.add(cyanBar);

  const magentaBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.022, 0.022, 0.72),
    new THREE.MeshStandardMaterial({
      color: 0xff6ec4,
      emissive: new THREE.Color(0xff2c9c),
      emissiveIntensity: 2.6,
    }),
  );
  magentaBar.position.set(0.92, deskTopY + 0.015, 0);
  group.add(magentaBar);

  // Stacked retro cassette tapes on desk left-rear
  const cassetteColors = [0x222940, 0x3b1f47, 0x1a3845];
  for (let i = 0; i < 3; i++) {
    const tape = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.018, 0.072),
      new THREE.MeshStandardMaterial({ color: cassetteColors[i], roughness: 0.35, metalness: 0.3 }),
    );
    tape.position.set(-0.66, deskTopY + 0.009 + i * 0.019, -0.25);
    tape.rotation.y = (i - 1) * 0.22;
    tape.castShadow = true;
    group.add(tape);
  }

  // Retro mini arcade cabinet silhouette on right side
  const cabBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 1.48, 0.56),
    new THREE.MeshStandardMaterial({ color: 0x13162b, metalness: 0.4, roughness: 0.45 }),
  );
  cabBody.position.set(2.38, 0.74, -2.35);
  cabBody.rotation.y = -0.25;
  cabBody.castShadow = true;
  group.add(cabBody);

  const cabScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.38, 0.32),
    new THREE.MeshStandardMaterial({
      color: 0x33e1ed,
      emissive: new THREE.Color(0x22c8e8),
      emissiveIntensity: 1.5,
    }),
  );
  cabScreen.position.set(2.31, 1.15, -2.05);
  cabScreen.rotation.y = -0.25;
  group.add(cabScreen);

  return group;
}

export function buildMahoganyProps(deskTopY: number, roomD: number): THREE.Group {
  const group = new THREE.Group();
  group.name = 'theme-props-mahogany';

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc99c44,
    metalness: 0.88,
    roughness: 0.26,
  });
  const emeraldGlassMat = new THREE.MeshStandardMaterial({
    color: 0x1d7548,
    emissive: new THREE.Color(0x165934),
    emissiveIntensity: 0.85,
    metalness: 0.15,
    roughness: 0.22,
  });

  // Classic green-glass banker's lamp on desk back-left
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.088, 0.024, 20), brassMat);
  lampBase.position.set(-0.66, deskTopY + 0.012, -0.26);
  group.add(lampBase);

  const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.28, 12), brassMat);
  lampStem.position.set(-0.66, deskTopY + 0.16, -0.26);
  group.add(lampStem);

  const bankerShade = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.075, 0.2, 16, 1, false, 0, Math.PI), emeraldGlassMat);
  bankerShade.rotation.z = Math.PI / 2;
  bankerShade.rotation.y = 0.4;
  bankerShade.position.set(-0.66, deskTopY + 0.28, -0.24);
  group.add(bankerShade);

  // Brass fountain-pen holder & inkwell on desk back-right
  const penBase = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.022, 0.09), brassMat);
  penBase.position.set(0.66, deskTopY + 0.011, -0.24);
  group.add(penBase);

  const inkwell = new THREE.Mesh(
    new THREE.BoxGeometry(0.052, 0.048, 0.052),
    new THREE.MeshStandardMaterial({ color: 0x161210, roughness: 0.15, metalness: 0.25 }),
  );
  inkwell.position.set(0.69, deskTopY + 0.042, -0.24);
  group.add(inkwell);

  const pen = new THREE.Mesh(
    new THREE.CylinderGeometry(0.005, 0.007, 0.16, 8),
    new THREE.MeshStandardMaterial({ color: 0x2c1610, metalness: 0.4, roughness: 0.3 }),
  );
  pen.position.set(0.625, deskTopY + 0.09, -0.24);
  pen.rotation.z = 0.35;
  group.add(pen);

  // Stacked leather-bound books on back-left cabinet corner
  const bookColors = [0x4a1d18, 0x1d3528, 0x2c241b];
  for (let i = 0; i < 3; i++) {
    const book = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.042, 0.2),
      new THREE.MeshStandardMaterial({ color: bookColors[i], roughness: 0.7 }),
    );
    book.position.set(-2.2, 0.021 + i * 0.044, -2.4);
    book.rotation.y = (i - 1) * 0.14;
    group.add(book);
  }

  // Tall mahogany bookcase behind desk left
  const bookcase = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 2.2, 0.36),
    new THREE.MeshStandardMaterial({ color: 0x3b1c12, roughness: 0.65 }),
  );
  bookcase.position.set(-2.35, 1.1, -roomD / 2 + 0.2);
  bookcase.castShadow = true;
  group.add(bookcase);

  // Classic framed parchment chart
  const chartTex = makeCanvasTexture(512, 340, (ctx, w, h) => {
    ctx.fillStyle = '#e5d4ae';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(72, 46, 22, 0.55)';
    ctx.lineWidth = 6;
    ctx.strokeRect(20, 20, w - 40, h - 40);
    ctx.strokeStyle = 'rgba(72, 46, 22, 0.3)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 100, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#3b2416';
    ctx.font = 'bold 28px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('ATLAS · EDITION IV', w / 2, h / 2 + 10);
  });

  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(1.72, 1.16, 0.05),
    new THREE.MeshStandardMaterial({ color: 0x5c3620, roughness: 0.5 }),
  );
  frame.position.set(-0.55, 1.82, -roomD / 2 + 0.035);
  group.add(frame);

  const chart = new THREE.Mesh(
    new THREE.PlaneGeometry(1.56, 1.0),
    new THREE.MeshStandardMaterial({ map: chartTex, roughness: 0.85 }),
  );
  chart.position.set(-0.55, 1.82, -roomD / 2 + 0.064);
  group.add(chart);

  return group;
}

export function buildDaylightProps(deskTopY: number, roomD: number): THREE.Group {
  const group = new THREE.Group();
  group.name = 'theme-props-daylight';

  // Bright morning window frame on back wall
  const windowFrameMat = new THREE.MeshStandardMaterial({ color: 0xf2efe8, roughness: 0.6 });
  const winFrame = new THREE.Mesh(new THREE.BoxGeometry(1.96, 1.38, 0.06), windowFrameMat);
  winFrame.position.set(-0.55, 1.86, -roomD / 2 + 0.03);
  group.add(winFrame);

  const skyPane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.76, 1.18),
    new THREE.MeshStandardMaterial({
      color: 0xeaf4fc,
      emissive: new THREE.Color(0xddeefa),
      emissiveIntensity: 1.15,
      roughness: 0.1,
    }),
  );
  skyPane.position.set(-0.55, 1.86, -roomD / 2 + 0.064);
  group.add(skyPane);

  // Mullion crossbars
  const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.24, 0.04), windowFrameMat);
  vBar.position.set(-0.55, 1.86, -roomD / 2 + 0.07);
  const hBar = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.05, 0.04), windowFrameMat);
  hBar.position.set(-0.55, 1.86, -roomD / 2 + 0.07);
  group.add(vBar, hBar);

  // Matte white ceramic mug on desk left-rear
  const mug = new THREE.Mesh(
    new THREE.CylinderGeometry(0.044, 0.04, 0.095, 22),
    new THREE.MeshStandardMaterial({ color: 0xf5f4f0, roughness: 0.55 }),
  );
  mug.position.set(-0.66, deskTopY + 0.0475, -0.24);
  mug.castShadow = true;
  group.add(mug);

  // Small terracotta potted succulent on desk right-rear
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.062, 0.048, 0.09, 18),
    new THREE.MeshStandardMaterial({ color: 0xb97150, roughness: 0.85 }),
  );
  pot.position.set(0.68, deskTopY + 0.045, -0.25);
  pot.castShadow = true;
  group.add(pot);

  const soil = new THREE.Mesh(
    new THREE.CircleGeometry(0.058, 16),
    new THREE.MeshStandardMaterial({ color: 0x4b3b2c, roughness: 0.95 }),
  );
  soil.rotation.x = -Math.PI / 2;
  soil.position.set(0.68, deskTopY + 0.088, -0.25);
  group.add(soil);

  const leafMat = new THREE.MeshStandardMaterial({ color: 0x5c856d, roughness: 0.65 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.08, 6), leafMat);
    leaf.position.set(
      0.68 + Math.cos(a) * 0.026,
      deskTopY + 0.115,
      -0.25 + Math.sin(a) * 0.026,
    );
    leaf.rotation.z = -Math.cos(a) * 0.65;
    leaf.rotation.x = Math.sin(a) * 0.65;
    group.add(leaf);
  }

  return group;
}
