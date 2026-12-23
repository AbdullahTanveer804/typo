import gsap from 'gsap';
import * as THREE from 'three';
import type { DocumentRecord } from '@/lib/storage/types';
import { formatArchivalDate, inspectDocumentFeatures } from '@/lib/documents/schema';
import { renderFoldedFlapCanvas } from '@/lib/documents/paper-canvas';
import { resolveTheme, type ThemeConfig, type ThemeId } from '@/lib/themes/themeConfig';
import { buildAnalogClock, type WallClockRig } from './clock';
import {
  buildBotanicalProps,
  buildCyberProps,
  buildDaylightProps,
  buildMahoganyProps,
} from './theme-props';
import {
  createClassifiedFolderTexture,
  createCorkboardMapTexture,
  createPaperTexture,
  createPlasterWallTexture,
  createWoodTexture,
  createWornMetalTexture,
} from './textures';
import { buildTypewriter, type TypewriterRig } from './typewriter';

export const DESK_TOP_Y = 0.78;

export type HoverHit =
  | { kind: 'blank-stack' }
  | {
      kind: 'filed-doc';
      documentId: string;
      fileNumber: number;
      title: string;
      firstLine: string;
      dateStr: string;
      hasPhotos: boolean;
      hasChecklists: boolean;
    }
  | null;

export interface RoomRig {
  group: THREE.Group;
  typewriter: TypewriterRig;
  clock: WallClockRig;
  lampPivot: THREE.Group;
  blankStackGroup: THREE.Group;
  filedStackGroup: THREE.Group;
  updateFiledDocuments: (docs: DocumentRecord[], theme?: ThemeConfig) => void;
  setHoverHit: (hit: HoverHit) => void;
  getBlankStackTopWorldPos: () => THREE.Vector3;
  getFiledDocWorldPos: (docId?: string) => THREE.Vector3;
  setFiledDocHidden: (docId: string | null) => void;
  setRoomFocusDim: (dimmed: boolean) => void;
  applyTheme: (theme: ThemeConfig, immediate?: boolean) => void;
  interactiveRoots: THREE.Object3D[];
}

interface TaggedDocMeta {
  documentId: string;
  fileNumber: number;
  title: string;
  firstLine: string;
  dateStr: string;
  hasPhotos: boolean;
  hasChecklists: boolean;
}

function tagInteractive(
  obj: THREE.Object3D,
  id: 'blank-stack' | 'filed-doc',
  meta?: TaggedDocMeta,
) {
  obj.userData.interactive = id;
  if (meta) {
    Object.assign(obj.userData, meta);
  }
  obj.traverse((child) => {
    child.userData.interactive = id;
    if (meta) {
      Object.assign(child.userData, meta);
    }
  });
}

function buildFilingCabinet(
  oliveMat: THREE.MeshStandardMaterial,
  brassMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const cab = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.38, 0.62), oliveMat);
  body.position.y = 0.69;
  body.castShadow = true;
  body.receiveShadow = true;
  cab.add(body);

  const drawerMat = new THREE.MeshStandardMaterial({
    color: 0x3b4232,
    metalness: 0.45,
    roughness: 0.56,
  });

  for (let i = 0; i < 4; i++) {
    const dy = 0.21 + i * 0.32;
    const face = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.27, 0.02), drawerMat);
    face.position.set(0, dy, 0.312);
    face.castShadow = true;
    cab.add(face);

    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.02, 0.026), brassMat);
    handle.position.set(0, dy - 0.015, 0.332);
    cab.add(handle);

    const labelFrame = new THREE.Mesh(
      new THREE.BoxGeometry(0.085, 0.044, 0.008),
      brassMat,
    );
    labelFrame.position.set(0, dy + 0.06, 0.324);
    cab.add(labelFrame);

    const labelCard = new THREE.Mesh(
      new THREE.PlaneGeometry(0.068, 0.028),
      new THREE.MeshStandardMaterial({ color: 0xdfd0ad, roughness: 0.9 }),
    );
    labelCard.position.set(0, dy + 0.06, 0.33);
    cab.add(labelCard);
  }

  return cab;
}

function buildRotaryPhone(): THREE.Group {
  const phone = new THREE.Group();
  phone.name = 'rotary-phone';

  const bakeliteMat = new THREE.MeshStandardMaterial({
    color: 0x171514,
    metalness: 0.16,
    roughness: 0.32,
  });
  const dialMat = new THREE.MeshStandardMaterial({
    color: 0xd9cbb0,
    roughness: 0.55,
    metalness: 0.05,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xb18a3f,
    metalness: 0.78,
    roughness: 0.3,
  });

  // Base trapezoid-like stepped housing
  const lower = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.052, 0.175), bakeliteMat);
  lower.position.y = 0.026;
  lower.castShadow = true;
  lower.receiveShadow = true;
  phone.add(lower);

  const upper = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.058, 0.13), bakeliteMat);
  upper.position.set(0, 0.072, -0.015);
  upper.castShadow = true;
  phone.add(upper);

  // Rotary dial plate
  const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.01, 24), dialMat);
  dial.position.set(0, 0.074, 0.052);
  dial.rotation.x = 0.78;
  phone.add(dial);

  const dialCenter = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.018, 0.014, 16),
    brassMat,
  );
  dialCenter.position.set(0, 0.076, 0.055);
  dialCenter.rotation.x = 0.78;
  phone.add(dialCenter);

  // Finger stop
  const stop = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.018, 0.018), brassMat);
  stop.position.set(0.036, 0.068, 0.072);
  phone.add(stop);

  // Cradle prongs
  for (const sx of [-0.046, 0.046]) {
    const prong = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.038, 0.02), bakeliteMat);
    prong.position.set(sx, 0.115, -0.018);
    phone.add(prong);
  }

  // Handset bar + ear/mouth cups
  const handle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.014, 0.2, 12),
    bakeliteMat,
  );
  handle.rotation.z = Math.PI / 2;
  handle.position.set(0, 0.132, -0.015);
  handle.castShadow = true;
  phone.add(handle);

  for (const dir of [-1, 1]) {
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.024, 0.032, 16),
      bakeliteMat,
    );
    cup.position.set(dir * 0.1, 0.122, -0.015);
    cup.castShadow = true;
    phone.add(cup);
  }

  return phone;
}

function buildChippedMug(): THREE.Group {
  const mug = new THREE.Group();
  mug.name = 'chipped-mug';

  const ceramicMat = new THREE.MeshStandardMaterial({
    color: 0xd0c6b2,
    roughness: 0.45,
    metalness: 0.02,
  });
  const coffeeMat = new THREE.MeshStandardMaterial({
    color: 0x24160e,
    roughness: 0.18,
    metalness: 0.05,
  });

  // Outer mug wall (slightly open feel with dark interior)
  const wall = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.038, 0.095, 20),
    ceramicMat,
  );
  wall.position.y = 0.0475;
  wall.castShadow = true;
  wall.receiveShadow = true;
  mug.add(wall);

  // Subtle rim chip accent
  const chip = new THREE.Mesh(
    new THREE.BoxGeometry(0.012, 0.008, 0.008),
    new THREE.MeshStandardMaterial({ color: 0x5c5144, roughness: 0.9 }),
  );
  chip.position.set(0.036, 0.093, 0.016);
  mug.add(chip);

  // Coffee surface
  const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.037, 18), coffeeMat);
  coffee.rotation.x = -Math.PI / 2;
  coffee.position.y = 0.088;
  mug.add(coffee);

  // Handle
  const handle = new THREE.Mesh(
    new THREE.TorusGeometry(0.026, 0.006, 8, 16, Math.PI * 1.15),
    ceramicMat,
  );
  handle.position.set(0.04, 0.048, 0);
  handle.rotation.z = -Math.PI * 0.58;
  handle.castShadow = true;
  mug.add(handle);

  return mug;
}

export interface RoomBuildOptions {
  shadowMapSize?: number;
}

export function buildWW2Room(options: RoomBuildOptions = {}): RoomRig {
  const shadowMapSize = options.shadowMapSize ?? 1024;
  const group = new THREE.Group();
  group.name = 'wwii-room';

  // --- Textures & shared materials ---
  const floorWood = createWoodTexture({
    base: '#312116',
    grainDark: '#1c120b',
    grainLight: '#473120',
    planks: 8,
    repeatX: 4,
    repeatY: 4,
    seed: 12,
  });
  const deskWood = createWoodTexture({
    base: '#4e3320',
    grainDark: '#26170d',
    grainLight: '#6b472d',
    planks: 5,
    repeatX: 1,
    repeatY: 1,
    seed: 29,
  });
  const plaster = createPlasterWallTexture(101);
  const oliveTex = createWornMetalTexture('#454c3b', 88);

  const wallMat = new THREE.MeshStandardMaterial({
    map: plaster.map,
    bumpMap: plaster.bumpMap,
    bumpScale: 0.012,
    roughness: 0.92,
    metalness: 0.02,
  });

  const wainscotMat = new THREE.MeshStandardMaterial({
    color: 0x362418,
    roughness: 0.78,
    metalness: 0.05,
  });

  const oliveMat = new THREE.MeshStandardMaterial({
    map: oliveTex.map,
    bumpMap: oliveTex.bumpMap,
    bumpScale: 0.006,
    metalness: 0.48,
    roughness: 0.55,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xb8903a,
    metalness: 0.85,
    roughness: 0.3,
  });

  // --- Room shell (7.2m wide x 3.2m tall x 6.4m deep) ---
  const roomW = 7.2;
  const roomH = 3.2;
  const roomD = 6.4;

  const floorMat = new THREE.MeshStandardMaterial({
    map: floorWood.map,
    bumpMap: floorWood.bumpMap,
    bumpScale: 0.01,
    roughness: 0.82,
    metalness: 0.04,
  });
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(roomW, roomD),
    floorMat,
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  const ceilingMat = new THREE.MeshStandardMaterial({ color: 0x1c1c18, roughness: 0.95 });
  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(roomW, roomD),
    ceilingMat,
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = roomH;
  group.add(ceiling);

  // Walls
  const wallSpecs: Array<{
    w: number;
    pos: [number, number, number];
    rotY: number;
  }> = [
    { w: roomW, pos: [0, roomH / 2, -roomD / 2], rotY: 0 }, // back
    { w: roomW, pos: [0, roomH / 2, roomD / 2], rotY: Math.PI }, // front
    { w: roomD, pos: [-roomW / 2, roomH / 2, 0], rotY: Math.PI / 2 }, // left
    { w: roomD, pos: [roomW / 2, roomH / 2, 0], rotY: -Math.PI / 2 }, // right
  ];

  for (const spec of wallSpecs) {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(spec.w, roomH), wallMat);
    wall.position.set(...spec.pos);
    wall.rotation.y = spec.rotY;
    wall.receiveShadow = true;
    group.add(wall);

    // Lower wainscoting band
    const wainscot = new THREE.Mesh(
      new THREE.PlaneGeometry(spec.w, 0.98),
      wainscotMat,
    );
    wainscot.position.set(spec.pos[0], 0.49, spec.pos[2]);
    wainscot.rotation.y = spec.rotY;
    wainscot.translateZ(0.012);
    wainscot.receiveShadow = true;
    group.add(wainscot);

    // Chair rail moulding
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(spec.w, 0.05, 0.04),
      wainscotMat,
    );
    rail.position.set(spec.pos[0], 0.99, spec.pos[2]);
    rail.rotation.y = spec.rotY;
    rail.translateZ(0.02);
    group.add(rail);
  }

  // --- Central worn wooden table ---
  const deskGroup = new THREE.Group();
  deskGroup.name = 'main-desk';
  group.add(deskGroup);

  const deskW = 1.92;
  const deskD = 0.98;
  const topThickness = 0.06;

  const deskTopMat = new THREE.MeshStandardMaterial({
    map: deskWood.map,
    bumpMap: deskWood.bumpMap,
    bumpScale: 0.009,
    roughness: 0.68,
    metalness: 0.05,
  });

  const deskTop = new THREE.Mesh(
    new THREE.BoxGeometry(deskW, topThickness, deskD),
    deskTopMat,
  );
  deskTop.position.set(0, DESK_TOP_Y - topThickness / 2, 0);
  deskTop.castShadow = true;
  deskTop.receiveShadow = true;
  deskGroup.add(deskTop);

  // Apron skirt under desktop
  const apron = new THREE.Mesh(
    new THREE.BoxGeometry(deskW - 0.16, 0.11, deskD - 0.16),
    wainscotMat,
  );
  apron.position.set(0, DESK_TOP_Y - topThickness - 0.055, 0);
  apron.castShadow = true;
  apron.receiveShadow = true;
  deskGroup.add(apron);

  // Brass drawer pulls on front apron
  for (const dx of [-0.54, 0, 0.54]) {
    const pull = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.018, 0.025),
      brassMat,
    );
    pull.position.set(dx, DESK_TOP_Y - topThickness - 0.055, deskD / 2 - 0.068);
    deskGroup.add(pull);
  }

  // 4 sturdy tapered legs
  const legGeo = new THREE.BoxGeometry(0.085, DESK_TOP_Y - topThickness, 0.085);
  const legOffsets: [number, number][] = [
    [-deskW / 2 + 0.1, -deskD / 2 + 0.1],
    [deskW / 2 - 0.1, -deskD / 2 + 0.1],
    [-deskW / 2 + 0.1, deskD / 2 - 0.1],
    [deskW / 2 - 0.1, deskD / 2 - 0.1],
  ];
  for (const [lx, lz] of legOffsets) {
    const leg = new THREE.Mesh(legGeo, wainscotMat);
    leg.position.set(lx, (DESK_TOP_Y - topThickness) / 2, lz);
    leg.castShadow = true;
    leg.receiveShadow = true;
    deskGroup.add(leg);
  }

  // Dark green felt/leather desk blotter pad
  const blotterMat = new THREE.MeshStandardMaterial({
    color: 0x263327,
    roughness: 0.94,
    metalness: 0.02,
  });
  const blotter = new THREE.Mesh(
    new THREE.BoxGeometry(0.84, 0.005, 0.56),
    blotterMat,
  );
  blotter.position.set(0, DESK_TOP_Y + 0.0025, 0.04);
  blotter.receiveShadow = true;
  deskGroup.add(blotter);

  // --- Vintage typewriter centered on the blotter ---
  const typewriter = buildTypewriter();
  typewriter.group.position.set(0, DESK_TOP_Y + 0.005, 0.02);
  group.add(typewriter.group);

  // --- Left: Flat stack of blank archival sheets (interactive) ---
  const blankStackGroup = new THREE.Group();
  blankStackGroup.name = 'blank-paper-stack';
  blankStackGroup.position.set(-0.62, DESK_TOP_Y, 0.12);
  blankStackGroup.rotation.y = 0.08;
  group.add(blankStackGroup);

  const blankTex = createPaperTexture('blank', 301);
  const blankSheetMat = new THREE.MeshStandardMaterial({
    map: blankTex,
    roughness: 0.9,
    metalness: 0.0,
    emissive: new THREE.Color(0xdcb466),
    emissiveIntensity: 0,
  });

  const sheetCount = 12;
  for (let i = 0; i < sheetCount; i++) {
    const sheet = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.0035, 0.32),
      blankSheetMat,
    );
    sheet.position.set(
      Math.sin(i * 1.7) * 0.004,
      0.002 + i * 0.0038,
      Math.cos(i * 2.1) * 0.004,
    );
    sheet.rotation.y = ((i % 3) - 1) * 0.022;
    sheet.castShadow = i === sheetCount - 1;
    sheet.receiveShadow = true;
    blankStackGroup.add(sheet);
  }
  const blankHitbox = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.14, 0.44),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
  );
  blankHitbox.position.y = 0.06;
  blankStackGroup.add(blankHitbox);
  tagInteractive(blankStackGroup, 'blank-stack');

  // --- Right: Filed dossiers tray + dynamic paper stack ---
  const filedStackGroup = new THREE.Group();
  filedStackGroup.name = 'filed-paper-stack';
  filedStackGroup.position.set(0.62, DESK_TOP_Y, 0.11);
  filedStackGroup.rotation.y = -0.07;
  group.add(filedStackGroup);

  const trayMat = new THREE.MeshStandardMaterial({
    color: 0x3b2a1c,
    roughness: 0.72,
    metalness: 0.08,
  });
  const trayBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.012, 0.36),
    trayMat,
  );
  trayBase.position.y = 0.006;
  trayBase.receiveShadow = true;
  trayBase.castShadow = true;
  filedStackGroup.add(trayBase);

  // Brass rim rails on the tray
  for (const dir of [-1, 1]) {
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(0.012, 0.042, 0.36),
      trayMat,
    );
    rail.position.set(dir * 0.154, 0.025, 0);
    rail.castShadow = true;
    filedStackGroup.add(rail);
  }
  const backLip = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.042, 0.012),
    trayMat,
  );
  backLip.position.set(0, 0.025, -0.174);
  filedStackGroup.add(backLip);

  const dynamicFilesContainer = new THREE.Group();
  filedStackGroup.add(dynamicFilesContainer);

  const foldedDocMeshes = new Map<string, THREE.Mesh>();
  const foldedDocTextures = new Map<string, THREE.CanvasTexture>();
  let hoveredDocId: string | null = null;

  const disposeDynamicFiles = () => {
    while (dynamicFilesContainer.children.length > 0) {
      const child = dynamicFilesContainer.children.pop()!;
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        const mat = child.material;
        if (mat instanceof THREE.MeshStandardMaterial) {
          mat.map?.dispose();
          mat.dispose();
        }
      }
    }
    foldedDocMeshes.clear();
    foldedDocTextures.clear();
    hoveredDocId = null;
  };

  const updateFiledDocuments = (docs: DocumentRecord[], theme?: ThemeConfig) => {
    disposeDynamicFiles();

    const activeTheme = theme ?? currentTheme;
    // Sort oldest at bottom -> newest on top
    const ordered = [...docs].sort((a, b) => a.file_number - b.file_number);
    const slice = ordered.slice(-18);

    if (slice.length === 0) {
      const emptyCard = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.002, 0.14),
        new THREE.MeshStandardMaterial({
          color: 0x2a2117,
          roughness: 0.95,
          transparent: true,
          opacity: 0.55,
        }),
      );
      emptyCard.position.y = 0.013;
      dynamicFilesContainer.add(emptyCard);
      return;
    }

    slice.forEach((doc, i) => {
      const dateStr = formatArchivalDate(doc.updated_at || doc.created_at);
      const firstLine = doc.first_line || doc.title || 'Untitled dispatch';
      const features = inspectDocumentFeatures(doc.content_json);
      const flapCanvas = renderFoldedFlapCanvas(
        {
          fileNumber: doc.file_number,
          dateStr,
          firstLine,
        },
        activeTheme,
      );
      const flapTex = new THREE.CanvasTexture(flapCanvas);
      flapTex.colorSpace = THREE.SRGBColorSpace;
      flapTex.anisotropy = 4;
      flapTex.needsUpdate = true;
      foldedDocTextures.set(doc.id, flapTex);

      const mat = new THREE.MeshStandardMaterial({
        map: flapTex,
        roughness: 0.84,
        metalness: 0.02,
        emissive: new THREE.Color(activeTheme.hudAccent),
        emissiveIntensity: 0,
      });

      const isTop = i === slice.length - 1;
      const baseY = 0.018 + i * 0.0135;
      const folder = new THREE.Mesh(
        new THREE.BoxGeometry(0.265, 0.0115, 0.145),
        mat,
      );
      folder.position.set(
        Math.sin(i * 2.3) * 0.009,
        baseY,
        Math.cos(i * 1.9) * 0.008,
      );
      folder.rotation.y = ((i % 5) - 2) * 0.032;
      folder.castShadow = isTop;
      folder.receiveShadow = true;
      folder.userData.baseY = baseY;

      tagInteractive(folder, 'filed-doc', {
        documentId: doc.id,
        fileNumber: doc.file_number,
        title: doc.title,
        firstLine,
        dateStr,
        hasPhotos: features.hasPhotos,
        hasChecklists: features.hasChecklists,
      });

      foldedDocMeshes.set(doc.id, folder);
      dynamicFilesContainer.add(folder);
    });
  };

  let currentTheme: ThemeConfig = resolveTheme('wwii');
  let isDimmed = false;

  // --- Shared Chair (always present) ---
  const chairGroup = new THREE.Group();
  chairGroup.position.set(0, 0, 0.86);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.045, 0.46), wainscotMat);
  seat.position.y = 0.46;
  seat.castShadow = true;
  seat.receiveShadow = true;
  chairGroup.add(seat);

  const backRest = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.36, 0.036), wainscotMat);
  backRest.position.set(0, 0.72, 0.22);
  backRest.castShadow = true;
  chairGroup.add(backRest);

  for (const [cx, cz] of [
    [-0.19, -0.18],
    [0.19, -0.18],
    [-0.19, 0.18],
    [0.19, 0.18],
  ]) {
    const cLeg = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.46, 0.045), wainscotMat);
    cLeg.position.set(cx, 0.23, cz);
    cLeg.castShadow = true;
    chairGroup.add(cLeg);
  }
  group.add(chairGroup);

  // Functional analog wall clock (continuous across all themes)
  const clock = buildAnalogClock();
  clock.group.position.set(1.18, 1.98, -roomD / 2 + 0.055);
  group.add(clock.group);

  // --- WWII Theme Props Group ---
  const wwiiProps = new THREE.Group();
  wwiiProps.name = 'theme-props-wwii';
  group.add(wwiiProps);

  const phone = buildRotaryPhone();
  phone.position.set(-0.68, DESK_TOP_Y, -0.25);
  phone.rotation.y = 0.42;
  wwiiProps.add(phone);

  const mug = buildChippedMug();
  mug.position.set(0.68, DESK_TOP_Y, -0.24);
  mug.rotation.y = -0.8;
  wwiiProps.add(mug);

  const secretFolderTex = createClassifiedFolderTexture('TOP SECRET', 14);
  const deskFolder = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.009, 0.21),
    new THREE.MeshStandardMaterial({
      map: secretFolderTex,
      roughness: 0.85,
      metalness: 0.02,
    }),
  );
  deskFolder.position.set(0.32, DESK_TOP_Y + 0.0045, -0.32);
  deskFolder.rotation.y = -0.32;
  deskFolder.castShadow = true;
  deskFolder.receiveShadow = true;
  wwiiProps.add(deskFolder);

  const corkGroup = new THREE.Group();
  corkGroup.position.set(-0.55, 1.82, -roomD / 2 + 0.035);
  wwiiProps.add(corkGroup);

  const corkFrame = new THREE.Mesh(new THREE.BoxGeometry(1.96, 1.24, 0.05), wainscotMat);
  corkFrame.castShadow = true;
  corkGroup.add(corkFrame);

  const corkTex = createCorkboardMapTexture();
  const corkSurface = new THREE.Mesh(
    new THREE.PlaneGeometry(1.84, 1.12),
    new THREE.MeshStandardMaterial({ map: corkTex, roughness: 0.9, metalness: 0.02 }),
  );
  corkSurface.position.z = 0.028;
  corkSurface.receiveShadow = true;
  corkGroup.add(corkSurface);

  const pinPositions = [
    new THREE.Vector3(-0.42, 0.12, 0.038),
    new THREE.Vector3(-0.08, 0.24, 0.038),
    new THREE.Vector3(0.42, 0.28, 0.038),
    new THREE.Vector3(0.45, -0.05, 0.038),
    new THREE.Vector3(-0.2, -0.18, 0.038),
  ];
  const pinMat = new THREE.MeshStandardMaterial({ color: 0xb92b27, roughness: 0.35, metalness: 0.15 });
  const pinGeo = new THREE.SphereGeometry(0.017, 10, 10);
  for (const pp of pinPositions) {
    const pin = new THREE.Mesh(pinGeo, pinMat);
    pin.position.copy(pp);
    corkGroup.add(pin);
  }
  const stringGeo = new THREE.BufferGeometry().setFromPoints([
    pinPositions[0], pinPositions[1],
    pinPositions[1], pinPositions[2],
    pinPositions[1], pinPositions[3],
    pinPositions[0], pinPositions[4],
    pinPositions[4], pinPositions[3],
  ]);
  corkGroup.add(new THREE.LineSegments(stringGeo, new THREE.LineBasicMaterial({ color: 0xb82e2a })));

  const cabLeft1 = buildFilingCabinet(oliveMat, brassMat);
  cabLeft1.position.set(-2.45, 0, -2.55);
  wwiiProps.add(cabLeft1);

  const cabLeft2 = buildFilingCabinet(oliveMat, brassMat);
  cabLeft2.position.set(-1.82, 0, -2.55);
  wwiiProps.add(cabLeft2);

  const cabFolder = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.04, 0.24),
    new THREE.MeshStandardMaterial({ map: createClassifiedFolderTexture('RESTRICTED', 7), roughness: 0.85 }),
  );
  cabFolder.position.set(-2.42, 1.4, -2.52);
  cabFolder.rotation.y = 0.22;
  cabFolder.castShadow = true;
  wwiiProps.add(cabFolder);

  const cabRight1 = buildFilingCabinet(oliveMat, brassMat);
  cabRight1.position.set(2.45, 0, -2.35);
  cabRight1.rotation.y = -0.18;
  wwiiProps.add(cabRight1);

  const cabSide = buildFilingCabinet(oliveMat, brassMat);
  cabSide.position.set(-3.18, 0, -0.35);
  cabSide.rotation.y = Math.PI / 2;
  wwiiProps.add(cabSide);

  // --- Additional 4 Theme Prop Groups ---
  const botanicalProps = buildBotanicalProps(DESK_TOP_Y, roomD);
  const cyberProps = buildCyberProps(DESK_TOP_Y, roomD);
  const mahoganyProps = buildMahoganyProps(DESK_TOP_Y, roomD);
  const daylightProps = buildDaylightProps(DESK_TOP_Y, roomD);

  const themePropGroups: Record<ThemeId, THREE.Group> = {
    wwii: wwiiProps,
    botanical: botanicalProps,
    cyber: cyberProps,
    mahogany: mahoganyProps,
    daylight: daylightProps,
  };

  for (const [id, pg] of Object.entries(themePropGroups) as Array<[ThemeId, THREE.Group]>) {
    pg.visible = id === 'wwii';
    if (id !== 'wwii') group.add(pg);
  }

  updateFiledDocuments([]);

  // --- Hanging shaded overhead lamp (sways gently) ---
  const lampPivot = new THREE.Group();
  lampPivot.name = 'hanging-lamp';
  lampPivot.position.set(0, roomH, 0.02);
  group.add(lampPivot);

  const cordLen = 1.04;
  const cord = new THREE.Mesh(
    new THREE.CylinderGeometry(0.008, 0.008, cordLen, 8),
    new THREE.MeshStandardMaterial({ color: 0x161412, roughness: 0.8 }),
  );
  cord.position.y = -cordLen / 2;
  lampPivot.add(cord);

  const shadeMat = new THREE.MeshStandardMaterial({
    color: 0x263829, // Vintage industrial green enamel
    metalness: 0.55,
    roughness: 0.35,
    side: THREE.DoubleSide,
  });
  const shade = new THREE.Mesh(
    new THREE.ConeGeometry(0.29, 0.17, 28, 1, true),
    shadeMat,
  );
  shade.position.y = -cordLen - 0.05;
  shade.castShadow = true;
  lampPivot.add(shade);

  const shadeCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.065, 0.065, 16),
    brassMat,
  );
  shadeCap.position.y = -cordLen + 0.02;
  lampPivot.add(shadeCap);

  // Glowing tungsten bulb
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff0c8,
    emissive: new THREE.Color(0xffb85c),
    emissiveIntensity: 2.6,
    roughness: 0.2,
  });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.048, 16, 16), bulbMat);
  bulb.position.y = -cordLen - 0.09;
  lampPivot.add(bulb);

  // Primary overhead warm SpotLight casting soft shadows
  const spotLight = new THREE.SpotLight(0xffcb80, 14, 10, Math.PI * 0.36, 0.58, 1.35);
  spotLight.position.set(0, -cordLen - 0.09, 0);
  spotLight.castShadow = true;
  spotLight.shadow.mapSize.set(shadowMapSize, shadowMapSize);
  spotLight.shadow.bias = -0.0004;
  spotLight.shadow.normalBias = 0.02;
  spotLight.shadow.radius = 2.5;
  spotLight.target.position.set(0, -roomH + DESK_TOP_Y, 0);
  lampPivot.add(spotLight, spotLight.target);

  // Warm ambient bounce under the lamp so dark room props stay legible
  const lampBounce = new THREE.PointLight(0xffb968, 2.2, 6.2, 1.6);
  lampBounce.position.set(0, -cordLen - 0.22, 0.15);
  lampPivot.add(lampBounce);

  // Soft back-wall fill to keep the corkboard & analog clock crisply readable
  const wallFill = new THREE.PointLight(0xd9b37c, 2.8, 7.5, 1.6);
  wallFill.position.set(0.35, 2.25, -1.65);
  group.add(wallFill);

  // Dual theme rim lights (used for Cyber Neon, Botanical, Mahogany, Daylight)
  const rimLeftLight = new THREE.PointLight(0xc89b3c, 0, 6.5, 1.6);
  rimLeftLight.position.set(-2.1, 1.85, -0.8);
  group.add(rimLeftLight);

  const rimRightLight = new THREE.PointLight(0x6f7e4d, 0, 6.5, 1.6);
  rimRightLight.position.set(2.1, 1.85, -0.8);
  group.add(rimRightLight);

  // Subtle hemisphere room ambient
  const hemi = new THREE.HemisphereLight(0x6e6a5e, 0x1d1610, 0.42);
  group.add(hemi);

  // Hover highlight controller
  const setHoverHit = (hit: HoverHit) => {
    const isBlank = hit?.kind === 'blank-stack';
    blankSheetMat.emissiveIntensity = isBlank ? 0.28 : 0;
    blankStackGroup.position.y = DESK_TOP_Y + (isBlank ? 0.012 : 0);

    const nextDocId = hit?.kind === 'filed-doc' ? hit.documentId : null;
    if (hoveredDocId && hoveredDocId !== nextDocId) {
      const prev = foldedDocMeshes.get(hoveredDocId);
      if (prev) {
        const mat = prev.material as THREE.MeshStandardMaterial;
        mat.emissiveIntensity = 0;
        const baseY = (prev.userData.baseY as number | undefined) ?? prev.position.y;
        prev.position.y = baseY;
      }
    }
    if (nextDocId) {
      const target = foldedDocMeshes.get(nextDocId);
      if (target) {
        const mat = target.material as THREE.MeshStandardMaterial;
        mat.emissiveIntensity = 0.32;
        const baseY = (target.userData.baseY as number | undefined) ?? target.position.y;
        target.position.y = baseY + 0.016;
      }
    }
    hoveredDocId = nextDocId;
  };

  const getBlankStackTopWorldPos = (): THREE.Vector3 => {
    const pos = new THREE.Vector3(0, 0.052, 0);
    blankStackGroup.localToWorld(pos);
    return pos;
  };

  const getFiledDocWorldPos = (docId?: string): THREE.Vector3 => {
    if (docId) {
      const mesh = foldedDocMeshes.get(docId);
      if (mesh) {
        const wp = new THREE.Vector3();
        mesh.getWorldPosition(wp);
        return wp;
      }
    }
    const topY = 0.024 + Math.min(foldedDocMeshes.size, 18) * 0.0135;
    const wp = new THREE.Vector3(0, topY, 0);
    filedStackGroup.localToWorld(wp);
    return wp;
  };

  const setFiledDocHidden = (docId: string | null) => {
    for (const [id, mesh] of foldedDocMeshes.entries()) {
      mesh.visible = id !== docId;
    }
  };

  const setRoomFocusDim = (dimmed: boolean) => {
    isDimmed = dimmed;
    gsap.to(spotLight, {
      intensity: dimmed ? currentTheme.spotDimIntensity : currentTheme.spotIntensity,
      duration: 0.9,
      ease: 'power2.inOut',
    });
    gsap.to(lampBounce, {
      intensity: dimmed ? currentTheme.bounceDimIntensity : currentTheme.bounceIntensity,
      duration: 0.9,
      ease: 'power2.inOut',
    });
    gsap.to(wallFill, {
      intensity: dimmed ? currentTheme.wallFillDimIntensity : currentTheme.wallFillIntensity,
      duration: 0.9,
      ease: 'power2.inOut',
    });
    gsap.to(hemi, {
      intensity: dimmed ? currentTheme.hemiDimIntensity : currentTheme.hemiIntensity,
      duration: 0.9,
      ease: 'power2.inOut',
    });
  };

  const tweenColor = (target: THREE.Color, hex: number, duration: number) => {
    const next = new THREE.Color(hex);
    if (duration <= 0) {
      target.copy(next);
      return;
    }
    gsap.to(target, { r: next.r, g: next.g, b: next.b, duration, ease: 'power2.inOut' });
  };

  const applyTheme = (theme: ThemeConfig, immediate = false) => {
    const prevId = currentTheme.id;
    currentTheme = theme;
    const dur = immediate ? 0 : 0.95;

    // Materials
    tweenColor(wallMat.color, theme.wallColorHex, dur);
    tweenColor(wainscotMat.color, theme.wainscotColorHex, dur);
    tweenColor(ceilingMat.color, theme.ceilingColorHex, dur);
    tweenColor(floorMat.color, theme.floorColorHex, dur);
    tweenColor(deskTopMat.color, theme.deskTopColorHex, dur);
    tweenColor(blotterMat.color, theme.blotterColorHex, dur);
    tweenColor(shadeMat.color, theme.shadeColorHex, dur);
    tweenColor(bulbMat.emissive, theme.bulbEmissiveHex, dur);

    // Light colors & intensities
    tweenColor(spotLight.color, theme.spotColor, dur);
    tweenColor(lampBounce.color, theme.bounceColor, dur);
    tweenColor(wallFill.color, theme.wallFillColor, dur);
    tweenColor(hemi.color, theme.hemiSkyColor, dur);
    tweenColor(hemi.groundColor, theme.hemiGroundColor, dur);
    tweenColor(rimLeftLight.color, theme.rimLeftColor, dur);
    tweenColor(rimRightLight.color, theme.rimRightColor, dur);

    const targets = {
      spot: isDimmed ? theme.spotDimIntensity : theme.spotIntensity,
      bounce: isDimmed ? theme.bounceDimIntensity : theme.bounceIntensity,
      wall: isDimmed ? theme.wallFillDimIntensity : theme.wallFillIntensity,
      hemi: isDimmed ? theme.hemiDimIntensity : theme.hemiIntensity,
      rimL: isDimmed ? theme.rimLeftIntensity * 0.4 : theme.rimLeftIntensity,
      rimR: isDimmed ? theme.rimRightIntensity * 0.4 : theme.rimRightIntensity,
    };

    if (immediate) {
      spotLight.intensity = targets.spot;
      lampBounce.intensity = targets.bounce;
      wallFill.intensity = targets.wall;
      hemi.intensity = targets.hemi;
      rimLeftLight.intensity = targets.rimL;
      rimRightLight.intensity = targets.rimR;
    } else {
      gsap.to(spotLight, { intensity: targets.spot, duration: dur, ease: 'power2.inOut' });
      gsap.to(lampBounce, { intensity: targets.bounce, duration: dur, ease: 'power2.inOut' });
      gsap.to(wallFill, { intensity: targets.wall, duration: dur, ease: 'power2.inOut' });
      gsap.to(hemi, { intensity: targets.hemi, duration: dur, ease: 'power2.inOut' });
      gsap.to(rimLeftLight, { intensity: targets.rimL, duration: dur, ease: 'power2.inOut' });
      gsap.to(rimRightLight, { intensity: targets.rimR, duration: dur, ease: 'power2.inOut' });
    }

    typewriter.setGuideTorchTheme(theme.guideTorchColor, theme.guideTorchIntensity);

    // Swap theme-specific accent prop groups smoothly
    if (prevId !== theme.id || immediate) {
      for (const [id, pg] of Object.entries(themePropGroups) as Array<[ThemeId, THREE.Group]>) {
        gsap.killTweensOf(pg.scale);
        if (id === theme.id) {
          pg.visible = true;
          if (immediate) {
            pg.scale.set(1, 1, 1);
          } else {
            pg.scale.set(0.92, 0.92, 0.92);
            gsap.to(pg.scale, { x: 1, y: 1, z: 1, duration: 0.65, ease: 'back.out(1.2)' });
          }
        } else {
          pg.visible = false;
          pg.scale.set(1, 1, 1);
        }
      }
    }
  };

  return {
    group,
    typewriter,
    clock,
    lampPivot,
    blankStackGroup,
    filedStackGroup,
    updateFiledDocuments,
    setHoverHit,
    getBlankStackTopWorldPos,
    getFiledDocWorldPos,
    setFiledDocHidden,
    setRoomFocusDim,
    applyTheme,
    interactiveRoots: [blankStackGroup, dynamicFilesContainer],
  };
}
