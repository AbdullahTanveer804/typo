import gsap from 'gsap';
import * as THREE from 'three';
import type { TypewriterAudioEngine } from '@/lib/audio/typewriterAudio';
import type { DocumentRecord } from '@/lib/storage/types';
import type { ThemeConfig } from '@/lib/themes/themeConfig';
import { ActivePaperRig, type PaperScreenRect } from './active-paper';
import { buildWW2Room, DESK_TOP_Y, type HoverHit, type RoomRig } from './room';

export type CameraMode = 'establishing' | 'desk' | 'typing';
export type { HoverHit } from './room';

export interface SceneCallbacks {
  onHoverHit?: (hit: HoverHit) => void;
  onSelectHit?: (hit: Exclude<HoverHit, null>) => void;
  onPaperRectChange?: (rect: PaperScreenRect | null) => void;
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

interface OrbitState {
  radius: number;
  theta: number;
  phi: number;
}

const CAMERA_PRESETS: Record<
  CameraMode,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  establishing: {
    pos: [0.35, 2.08, 3.05],
    target: [0.05, 1.18, -0.75],
  },
  desk: {
    pos: [0.0, 1.46, 1.18],
    target: [0.0, DESK_TOP_Y + 0.17, -0.14],
  },
  typing: {
    pos: [0.0, 1.32, 0.52],
    target: [0.0, DESK_TOP_Y + 0.34, -0.16],
  },
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function toSpherical(pos: THREE.Vector3, target: THREE.Vector3): OrbitState {
  const offset = new THREE.Vector3().subVectors(pos, target);
  const s = new THREE.Spherical().setFromVector3(offset);
  return {
    radius: s.radius,
    theta: s.theta,
    phi: s.phi,
  };
}

export class SceneManager {
  private readonly container: HTMLElement;
  private readonly callbacks: SceneCallbacks;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly room: RoomRig;
  private readonly activePaper: ActivePaperRig;
  private readonly torchLight: THREE.PointLight;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNDC = new THREE.Vector2(0, 0);
  private readonly torchTargetPos = new THREE.Vector3(0, DESK_TOP_Y + 0.45, 0.3);
  private readonly cameraTarget = new THREE.Vector3(...CAMERA_PRESETS.establishing.target);
  private readonly currentOrbit: OrbitState;
  private readonly desiredOrbit: OrbitState;
  private readonly clockTimer = new THREE.Clock();

  private cameraMode: CameraMode = 'establishing';
  private activeTimeline: gsap.core.Timeline | null = null;
  private rafId: number | null = null;
  private resizeObserver: ResizeObserver;
  private isTransitioning = false;
  private isDragging = false;
  private isTouchDevice = false;
  private reducedMotion = false;
  private lastPointerPos = { x: 0, y: 0 };
  private draggedDistance = 0;
  private hoveredHit: HoverHit = null;
  private lastClockSecond = -1;
  private disposed = false;

  constructor(container: HTMLElement, callbacks: SceneCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);
    const isMobile = width < 768;
    this.isTouchDevice =
      typeof window !== 'undefined' &&
      (window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !isMobile,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2),
    );
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0c0a08);
    this.scene.fog = new THREE.FogExp2(0x100d0a, 0.085);

    const aspect = width / height;
    const baseFov = aspect < 0.78 ? 56 : 46;
    this.camera = new THREE.PerspectiveCamera(baseFov, aspect, 0.05, 25);
    this.camera.position.set(...CAMERA_PRESETS.establishing.pos);
    if (aspect < 0.78) {
      this.camera.position.z += 0.72;
    }
    this.camera.lookAt(this.cameraTarget);

    this.currentOrbit = toSpherical(this.camera.position, this.cameraTarget);
    this.desiredOrbit = { ...this.currentOrbit };

    // Build WWII secret files room & animated active paper (scaled shadow map for mobile GPUs)
    this.room = buildWW2Room({ shadowMapSize: isMobile ? 512 : 1024 });
    this.scene.add(this.room.group);

    this.activePaper = new ActivePaperRig();
    this.scene.add(this.activePaper.group);

    // Handheld warm cursor torch light
    this.torchLight = new THREE.PointLight(0xffd089, 2.2, 3.6, 1.85);
    this.torchLight.position.copy(this.torchTargetPos);
    this.scene.add(this.torchLight);

    // Event listeners
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('wheel', this.handleWheel, { passive: false });
    dom.addEventListener('webglcontextlost', this.handleContextLost);
    dom.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.resizeObserver = new ResizeObserver(this.handleResize);
    this.resizeObserver.observe(this.container);

    this.animate();
  }

  private getSlotWorldTransform(): { pos: THREE.Vector3; quat: THREE.Quaternion } {
    this.room.typewriter.group.updateWorldMatrix(true, true);
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    this.room.typewriter.paperSlotAnchor.getWorldPosition(pos);
    this.room.typewriter.paperSlotAnchor.getWorldQuaternion(quat);
    return { pos, quat };
  }

  private getSlotWorldEuler(): THREE.Euler {
    const { quat } = this.getSlotWorldTransform();
    return new THREE.Euler().setFromQuaternion(quat, 'XYZ');
  }

  private killActiveTimeline(): void {
    if (this.activeTimeline) {
      this.activeTimeline.kill();
      this.activeTimeline = null;
    }
    gsap.killTweensOf(this.camera.position);
    gsap.killTweensOf(this.cameraTarget);
    gsap.killTweensOf(this.activePaper.group.position);
    gsap.killTweensOf(this.activePaper.group.rotation);
    gsap.killTweensOf(this.activePaper.deform);
  }

  private tweenCameraTo(
    tl: gsap.core.Timeline,
    mode: CameraMode,
    duration: number,
    position = 0,
  ): void {
    const preset = CAMERA_PRESETS[mode];
    const scaledDur = this.reducedMotion ? Math.max(0.22, duration * 0.3) : duration;
    const aspect = this.camera.aspect;
    const portraitZBoost = aspect < 0.78 && mode !== 'typing' ? (mode === 'desk' ? 0.42 : 0.72) : 0;
    this.cameraMode = mode;
    tl.to(
      this.cameraTarget,
      {
        x: preset.target[0],
        y: preset.target[1],
        z: preset.target[2],
        duration: scaledDur,
        ease: 'power3.inOut',
      },
      position,
    );
    tl.to(
      this.camera.position,
      {
        x: preset.pos[0],
        y: preset.pos[1],
        z: preset.pos[2] + portraitZBoost,
        duration: scaledDur,
        ease: 'power3.inOut',
        onUpdate: () => {
          this.camera.lookAt(this.cameraTarget);
        },
      },
      position,
    );
  }

  public setReducedMotion(enabled: boolean): void {
    this.reducedMotion = enabled;
    if (enabled) {
      this.room.lampPivot.rotation.set(0, 0, 0);
    }
  }

  private syncOrbitFromCamera(): void {
    const next = toSpherical(this.camera.position, this.cameraTarget);
    Object.assign(this.currentOrbit, next);
    Object.assign(this.desiredOrbit, next);
  }

  public setCameraMode(mode: CameraMode, immediate = false): void {
    if (this.cameraMode === mode && !immediate) return;
    const preset = CAMERA_PRESETS[mode];
    this.cameraMode = mode;

    this.killActiveTimeline();

    if (immediate) {
      this.camera.position.set(...preset.pos);
      this.cameraTarget.set(...preset.target);
      this.camera.lookAt(this.cameraTarget);
      this.syncOrbitFromCamera();
      this.isTransitioning = false;
      return;
    }

    this.isTransitioning = true;
    const tl = gsap.timeline({
      onComplete: () => {
        this.syncOrbitFromCamera();
        this.isTransitioning = false;
        this.activeTimeline = null;
      },
    });
    this.tweenCameraTo(tl, mode, 1.35, 0);
    this.activeTimeline = tl;
  }

  public setDocuments(docs: DocumentRecord[], theme?: ThemeConfig): void {
    this.room.updateFiledDocuments(docs, theme);
  }

  public setTheme(theme: ThemeConfig, immediate = false): void {
    const bg = this.scene.background as THREE.Color;
    const targetBg = new THREE.Color(theme.backgroundHex);
    const fog = this.scene.fog as THREE.FogExp2;
    const targetFog = new THREE.Color(theme.fogHex);
    const targetTorch = new THREE.Color(theme.torchColor);

    if (immediate) {
      bg.copy(targetBg);
      fog.color.copy(targetFog);
      fog.density = theme.fogDensity;
      this.torchLight.color.copy(targetTorch);
      this.torchLight.intensity = theme.torchIntensity;
    } else {
      gsap.to(bg, { r: targetBg.r, g: targetBg.g, b: targetBg.b, duration: 0.95, ease: 'power2.inOut' });
      gsap.to(fog.color, { r: targetFog.r, g: targetFog.g, b: targetFog.b, duration: 0.95, ease: 'power2.inOut' });
      gsap.to(fog, { density: theme.fogDensity, duration: 0.95, ease: 'power2.inOut' });
      gsap.to(this.torchLight.color, { r: targetTorch.r, g: targetTorch.g, b: targetTorch.b, duration: 0.95, ease: 'power2.inOut' });
      gsap.to(this.torchLight, { intensity: theme.torchIntensity, duration: 0.95, ease: 'power2.inOut' });
    }

    this.room.applyTheme(theme, immediate);
  }

  public getPaperScreenRect(): PaperScreenRect | null {
    if (!this.activePaper.group.visible) return null;
    const w = Math.max(this.container.clientWidth, 1);
    const h = Math.max(this.container.clientHeight, 1);
    return this.activePaper.getUprightScreenRect(this.camera, w, h);
  }

  public updateActivePaperTexture(frontCanvas: HTMLCanvasElement): void {
    this.activePaper.setFrontCanvas(frontCanvas);
  }

  /** Continuous 3D shot: Lift blank sheet from left pile -> roll around platen -> typing framing */
  public openNewPaper(
    frontCanvas: HTMLCanvasElement,
    audio?: TypewriterAudioEngine,
  ): Promise<PaperScreenRect> {
    return new Promise((resolve) => {
      this.killActiveTimeline();
      this.isTransitioning = true;
      this.room.setHoverHit(null);
      this.hoveredHit = null;
      this.room.setFiledDocHidden(null);
      this.callbacks.onPaperRectChange?.(null);

      // Reset carriage to left margin before feeding
      gsap.set(this.room.typewriter.carriageGroup.position, { x: 0.04 });
      gsap.set(this.room.typewriter.guideSliderGroup.position, { x: -0.1 });

      const startPos = this.room.getBlankStackTopWorldPos();
      const slot = this.getSlotWorldTransform();
      const slotEuler = this.getSlotWorldEuler();

      this.activePaper.setFrontCanvas(frontCanvas);
      this.activePaper.clearBackCanvas();
      this.activePaper.group.visible = true;
      this.activePaper.group.position.copy(startPos);
      this.activePaper.group.rotation.set(-Math.PI / 2, 0.08, 0);
      this.activePaper.resetDeform({ rollProgress: 0, foldBottom: 0, foldTop: 0, flutter: 0 });

      this.room.setRoomFocusDim(true);
      this.room.typewriter.setTypingModeLights(true);

      audio?.playPaperRustle();

      const tl = gsap.timeline({
        onComplete: () => {
          this.activePaper.resetDeform({ rollProgress: 0, foldBottom: 0, foldTop: 0, flutter: 0 });
          this.syncOrbitFromCamera();
          this.isTransitioning = false;
          this.activeTimeline = null;
          const rect = this.getPaperScreenRect()!;
          this.callbacks.onPaperRectChange?.(rect);
          resolve(rect);
        },
      });

      // Stage 1: Lift & arc behind the platen
      tl.to(
        this.activePaper.group.position,
        {
          x: (startPos.x + slot.pos.x) * 0.48,
          y: DESK_TOP_Y + 0.56,
          z: slot.pos.z - 0.14,
          duration: 0.55,
          ease: 'power2.out',
        },
        0,
      );
      tl.to(
        this.activePaper.group.rotation,
        {
          x: -0.45,
          y: 0,
          z: 0,
          duration: 0.55,
          ease: 'power2.out',
        },
        0,
      );
      tl.to(
        this.activePaper.deform,
        {
          flutter: 0.8,
          duration: 0.3,
          ease: 'sine.out',
          yoyo: true,
          repeat: 1,
          onUpdate: () => this.activePaper.applyDeformation(),
        },
        0,
      );

      // Stage 2: Feed & roll smoothly around platen into upright writing position
      tl.add(() => audio?.playPaperFeed(0.6), 0.48);
      tl.to(
        this.activePaper.group.position,
        {
          x: slot.pos.x,
          y: slot.pos.y,
          z: slot.pos.z,
          duration: 0.65,
          ease: 'power3.inOut',
        },
        0.52,
      );
      tl.to(
        this.activePaper.group.rotation,
        {
          x: slotEuler.x,
          y: slotEuler.y,
          z: slotEuler.z,
          duration: 0.65,
          ease: 'power3.inOut',
        },
        0.52,
      );
      tl.to(
        this.activePaper.deform,
        {
          rollProgress: 1,
          duration: 0.3,
          ease: 'power2.out',
          onUpdate: () => this.activePaper.applyDeformation(),
        },
        0.52,
      );
      tl.to(
        this.activePaper.deform,
        {
          rollProgress: 0,
          duration: 0.35,
          ease: 'power2.inOut',
          onUpdate: () => this.activePaper.applyDeformation(),
        },
        0.82,
      );

      // Rotate platen roller visually during paper feed
      tl.to(
        this.room.typewriter.platenMesh.rotation,
        {
          x: '+=4.2',
          duration: 0.65,
          ease: 'power2.inOut',
        },
        0.52,
      );

      // Simultaneous continuous camera zoom into typing view
      this.tweenCameraTo(tl, 'typing', 1.18, 0.05);
      this.activeTimeline = tl;
    });
  }

  /** Continuous 3D shot: Roll empty sheet out & glide back to left blank stack */
  public closeEmptyPaper(audio?: TypewriterAudioEngine): Promise<void> {
    return new Promise((resolve) => {
      this.killActiveTimeline();
      this.isTransitioning = true;
      this.callbacks.onPaperRectChange?.(null);

      const destPos = this.room.getBlankStackTopWorldPos();
      const slot = this.getSlotWorldTransform();

      this.room.setRoomFocusDim(false);
      this.room.typewriter.setTypingModeLights(false);
      audio?.playPaperFeed(0.42);

      const tl = gsap.timeline({
        onComplete: () => {
          this.activePaper.group.visible = false;
          this.syncOrbitFromCamera();
          this.isTransitioning = false;
          this.activeTimeline = null;
          resolve();
        },
      });

      // Lift slightly out of platen
      tl.to(
        this.activePaper.group.position,
        {
          x: slot.pos.x - 0.06,
          y: DESK_TOP_Y + 0.56,
          z: slot.pos.z + 0.06,
          duration: 0.42,
          ease: 'power2.out',
        },
        0,
      );
      tl.to(
        this.activePaper.deform,
        {
          rollProgress: 0.5,
          duration: 0.24,
          yoyo: true,
          repeat: 1,
          onUpdate: () => this.activePaper.applyDeformation(),
        },
        0,
      );
      tl.to(
        this.room.typewriter.platenMesh.rotation,
        { x: '-=3.2', duration: 0.42, ease: 'power2.out' },
        0,
      );

      // Glide onto left blank pile
      tl.add(() => audio?.playPaperRustle(), 0.36);
      tl.to(
        this.activePaper.group.position,
        {
          x: destPos.x,
          y: destPos.y,
          z: destPos.z,
          duration: 0.58,
          ease: 'power3.inOut',
        },
        0.38,
      );
      tl.to(
        this.activePaper.group.rotation,
        {
          x: -Math.PI / 2,
          y: 0.08,
          z: 0,
          duration: 0.58,
          ease: 'power3.inOut',
        },
        0.38,
      );

      // Smooth camera pull back to desk view
      this.tweenCameraTo(tl, 'desk', 1.0, 0.05);
      this.activeTimeline = tl;
    });
  }

  /** Continuous 3D shot: Roll out -> tri-fold in mid-air showing stamp -> land on right filed pile */
  public foldAndFilePaper(
    frontCanvas: HTMLCanvasElement,
    backFlapCanvas: HTMLCanvasElement,
    audio?: TypewriterAudioEngine,
  ): Promise<void> {
    return new Promise((resolve) => {
      this.killActiveTimeline();
      this.isTransitioning = true;
      this.callbacks.onPaperRectChange?.(null);

      this.activePaper.setFrontCanvas(frontCanvas);
      this.activePaper.setBackCanvas(backFlapCanvas);
      this.activePaper.group.visible = true;

      const destPos = this.room.getFiledDocWorldPos();
      const slot = this.getSlotWorldTransform();

      this.room.setRoomFocusDim(false);
      this.room.typewriter.setTypingModeLights(false);
      audio?.playPaperFeed(0.45);

      const tl = gsap.timeline({
        onComplete: () => {
          this.activePaper.group.visible = false;
          this.activePaper.resetDeform({ rollProgress: 0, foldBottom: 0, foldTop: 0, flutter: 0 });
          this.syncOrbitFromCamera();
          this.isTransitioning = false;
          this.activeTimeline = null;
          resolve();
        },
      });

      // Stage 1: Roll out & float forward to mid-air above desk
      tl.to(
        this.activePaper.group.position,
        {
          x: slot.pos.x + 0.14,
          y: DESK_TOP_Y + 0.58,
          z: slot.pos.z + 0.18,
          duration: 0.48,
          ease: 'power2.out',
        },
        0,
      );
      tl.to(
        this.activePaper.group.rotation,
        {
          x: -0.25,
          y: 0.12,
          z: 0,
          duration: 0.48,
          ease: 'power2.out',
        },
        0,
      );
      tl.to(
        this.room.typewriter.platenMesh.rotation,
        { x: '-=4.0', duration: 0.48, ease: 'power2.out' },
        0,
      );

      // Stage 2: Fold bottom third then top third cleanly into thirds
      tl.add(() => audio?.playPaperFold(), 0.48);
      tl.to(
        this.activePaper.deform,
        {
          foldBottom: 1,
          duration: 0.36,
          ease: 'power2.inOut',
          onUpdate: () => this.activePaper.applyDeformation(),
        },
        0.48,
      );
      tl.add(() => audio?.playPaperFold(), 0.72);
      tl.to(
        this.activePaper.deform,
        {
          foldTop: 1,
          duration: 0.36,
          ease: 'power2.inOut',
          onUpdate: () => this.activePaper.applyDeformation(),
        },
        0.72,
      );

      // Flip mid-air so stamped outside flap faces upward as it lands
      tl.to(
        this.activePaper.group.rotation,
        {
          x: Math.PI / 2,
          y: -0.07,
          z: 0,
          duration: 0.65,
          ease: 'power3.inOut',
        },
        0.88,
      );
      tl.to(
        this.activePaper.group.position,
        {
          x: destPos.x,
          y: destPos.y + 0.015,
          z: destPos.z,
          duration: 0.65,
          ease: 'power3.inOut',
        },
        0.92,
      );
      tl.add(() => audio?.playPaperRustle(), 1.15);

      // Simultaneous smooth orbit back to desk view
      this.tweenCameraTo(tl, 'desk', 1.48, 0.06);
      this.activeTimeline = tl;
    });
  }

  /** Continuous 3D shot: Lift folded doc from right pile -> unfold -> feed into typewriter */
  public reopenFoldedPaper(
    docId: string,
    frontCanvas: HTMLCanvasElement,
    backFlapCanvas: HTMLCanvasElement,
    audio?: TypewriterAudioEngine,
  ): Promise<PaperScreenRect> {
    return new Promise((resolve) => {
      this.killActiveTimeline();
      this.isTransitioning = true;
      this.room.setHoverHit(null);
      this.hoveredHit = null;
      this.callbacks.onPaperRectChange?.(null);

      const startPos = this.room.getFiledDocWorldPos(docId);
      const slot = this.getSlotWorldTransform();
      const slotEuler = this.getSlotWorldEuler();

      this.room.setFiledDocHidden(docId);

      gsap.set(this.room.typewriter.carriageGroup.position, { x: 0.04 });
      gsap.set(this.room.typewriter.guideSliderGroup.position, { x: -0.1 });

      this.activePaper.setFrontCanvas(frontCanvas);
      this.activePaper.setBackCanvas(backFlapCanvas);
      this.activePaper.group.visible = true;
      this.activePaper.group.position.copy(startPos);
      this.activePaper.group.rotation.set(Math.PI / 2, -0.07, 0);
      this.activePaper.resetDeform({ rollProgress: 0, foldBottom: 1, foldTop: 1, flutter: 0 });

      this.room.setRoomFocusDim(true);
      this.room.typewriter.setTypingModeLights(true);

      audio?.playPaperRustle();

      const tl = gsap.timeline({
        onComplete: () => {
          this.activePaper.resetDeform({ rollProgress: 0, foldBottom: 0, foldTop: 0, flutter: 0 });
          this.syncOrbitFromCamera();
          this.isTransitioning = false;
          this.activeTimeline = null;
          const rect = this.getPaperScreenRect()!;
          this.callbacks.onPaperRectChange?.(rect);
          resolve(rect);
        },
      });

      // Stage 1: Lift folded letter to mid-air & turn front toward camera
      tl.to(
        this.activePaper.group.position,
        {
          x: (startPos.x + slot.pos.x) * 0.45,
          y: DESK_TOP_Y + 0.56,
          z: slot.pos.z + 0.16,
          duration: 0.52,
          ease: 'power2.out',
        },
        0,
      );
      tl.to(
        this.activePaper.group.rotation,
        {
          x: -0.22,
          y: 0,
          z: 0,
          duration: 0.55,
          ease: 'power2.inOut',
        },
        0.05,
      );

      // Stage 2: Unfold both creases cleanly
      tl.add(() => audio?.playPaperFold(), 0.36);
      tl.to(
        this.activePaper.deform,
        {
          foldTop: 0,
          duration: 0.34,
          ease: 'power2.inOut',
          onUpdate: () => this.activePaper.applyDeformation(),
        },
        0.36,
      );
      tl.to(
        this.activePaper.deform,
        {
          foldBottom: 0,
          duration: 0.34,
          ease: 'power2.inOut',
          onUpdate: () => this.activePaper.applyDeformation(),
        },
        0.52,
      );

      // Stage 3: Feed and roll smoothly into typewriter
      tl.add(() => audio?.playPaperFeed(0.55), 0.78);
      tl.to(
        this.activePaper.group.position,
        {
          x: slot.pos.x,
          y: slot.pos.y,
          z: slot.pos.z,
          duration: 0.58,
          ease: 'power3.inOut',
        },
        0.78,
      );
      tl.to(
        this.activePaper.group.rotation,
        {
          x: slotEuler.x,
          y: slotEuler.y,
          z: slotEuler.z,
          duration: 0.58,
          ease: 'power3.inOut',
        },
        0.78,
      );
      tl.to(
        this.activePaper.deform,
        {
          rollProgress: 0.7,
          duration: 0.28,
          yoyo: true,
          repeat: 1,
          onUpdate: () => this.activePaper.applyDeformation(),
        },
        0.78,
      );
      tl.to(
        this.room.typewriter.platenMesh.rotation,
        { x: '+=3.8', duration: 0.58, ease: 'power2.inOut' },
        0.78,
      );

      // Simultaneous camera zoom into typing view
      this.tweenCameraTo(tl, 'typing', 1.32, 0.08);
      this.activeTimeline = tl;
    });
  }

  public triggerKeyStrike(seed = 0): void {
    this.room.typewriter.triggerTypebarStrike(seed);
  }

  public setCarriageColumn(normX: number): void {
    this.room.typewriter.setCarriageColumn(normX);
  }

  public triggerCarriageReturn(): void {
    this.room.typewriter.triggerCarriageReturn();
  }

  public rollPlaten(deltaRad: number): void {
    this.room.typewriter.rollPlaten(deltaRad);
  }

  public revealHiddenFiledDoc(): void {
    this.room.setFiledDocHidden(null);
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    const aspect = width / height;
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 0.78 ? 56 : 46;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);

    if (this.cameraMode === 'typing' && !this.isTransitioning) {
      this.callbacks.onPaperRectChange?.(this.getPaperScreenRect());
    }
  };

  private handlePointerDown = (event: PointerEvent): void => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    if (this.cameraMode === 'typing' || this.isTransitioning) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      this.pointerNDC.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerNDC.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      // On touch devices, raycast on touch-down so single taps hit stacks reliably without hover
      if (event.pointerType === 'touch') {
        this.updateRaycastAndTorch();
      }
    }

    this.isDragging = true;
    this.draggedDistance = 0;
    this.lastPointerPos = { x: event.clientX, y: event.clientY };
  };

  private handlePointerMove = (event: PointerEvent): void => {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    this.pointerNDC.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    if (this.isDragging && this.cameraMode !== 'typing' && !this.isTransitioning) {
      const dx = event.clientX - this.lastPointerPos.x;
      const dy = event.clientY - this.lastPointerPos.y;
      this.draggedDistance += Math.hypot(dx, dy);
      this.lastPointerPos = { x: event.clientX, y: event.clientY };

      this.desiredOrbit.theta = clamp(
        this.desiredOrbit.theta - dx * 0.0045,
        -0.95,
        0.95,
      );
      this.desiredOrbit.phi = clamp(
        this.desiredOrbit.phi - dy * 0.0038,
        0.46,
        1.34,
      );
      this.renderer.domElement.style.cursor = 'grabbing';
      return;
    }

    this.updateRaycastAndTorch();
  };

  private handlePointerUp = (): void => {
    if (!this.isDragging) return;
    this.isDragging = false;

    if (this.draggedDistance < 6 && this.hoveredHit) {
      this.callbacks.onSelectHit?.(this.hoveredHit);
    }

    this.renderer.domElement.style.cursor =
      this.cameraMode === 'typing'
        ? 'default'
        : this.hoveredHit
          ? 'pointer'
          : 'grab';
  };

  private handleWheel = (event: WheelEvent): void => {
    if (this.cameraMode === 'typing' || this.isTransitioning) return;
    event.preventDefault();
    this.desiredOrbit.radius = clamp(
      this.desiredOrbit.radius + event.deltaY * 0.0022,
      1.05,
      4.2,
    );
  };

  private handleContextLost = (event: Event): void => {
    event.preventDefault();
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.callbacks.onContextLost?.();
  };

  private handleContextRestored = (): void => {
    this.callbacks.onContextRestored?.();
    if (!this.disposed && this.rafId === null) {
      this.animate();
    }
  };

  private extractHit(obj: THREE.Object3D): HoverHit {
    const kind = obj.userData.interactive as string | undefined;
    if (kind === 'blank-stack') {
      return { kind: 'blank-stack' };
    }
    if (kind === 'filed-doc' && typeof obj.userData.documentId === 'string') {
      return {
        kind: 'filed-doc',
        documentId: obj.userData.documentId,
        fileNumber: (obj.userData.fileNumber as number | undefined) ?? 1,
        title: (obj.userData.title as string | undefined) ?? 'Untitled',
        firstLine: (obj.userData.firstLine as string | undefined) ?? '',
        dateStr: (obj.userData.dateStr as string | undefined) ?? '',
        hasPhotos: Boolean(obj.userData.hasPhotos),
        hasChecklists: Boolean(obj.userData.hasChecklists),
      };
    }
    return null;
  }

  private sameHit(a: HoverHit, b: HoverHit): boolean {
    if (a === b) return true;
    if (!a || !b) return false;
    if (a.kind !== b.kind) return false;
    if (a.kind === 'filed-doc' && b.kind === 'filed-doc') {
      return a.documentId === b.documentId;
    }
    return true;
  }

  private updateRaycastAndTorch(): void {
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);

    if (this.cameraMode !== 'typing' && !this.isTransitioning) {
      const propHits = this.raycaster.intersectObjects(this.room.interactiveRoots, true);
      const nextHit = propHits.length > 0 ? this.extractHit(propHits[0].object) : null;

      if (!this.sameHit(nextHit, this.hoveredHit)) {
        this.hoveredHit = nextHit;
        this.room.setHoverHit(nextHit);
        this.callbacks.onHoverHit?.(nextHit);
      }
      if (!this.isDragging) {
        this.renderer.domElement.style.cursor = nextHit ? 'pointer' : 'grab';
      }
    }

    const roomHits = this.raycaster.intersectObject(this.room.group, true);
    if (roomHits.length > 0) {
      const offset = roomHits[0].point.clone().lerp(this.camera.position, 0.24);
      offset.y = Math.max(offset.y, DESK_TOP_Y + 0.14);
      this.torchTargetPos.copy(offset);
    } else {
      const fallback = new THREE.Vector3();
      this.raycaster.ray.at(2.4, fallback);
      fallback.y = Math.max(fallback.y, DESK_TOP_Y + 0.2);
      this.torchTargetPos.copy(fallback);
    }
  }

  private animate = (): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const elapsed = this.clockTimer.getElapsedTime();

    if (!this.reducedMotion) {
      this.room.lampPivot.rotation.z = Math.sin(elapsed * 0.65) * 0.018;
      this.room.lampPivot.rotation.x = Math.cos(elapsed * 0.48) * 0.01;
      if (this.isTouchDevice && !this.isDragging) {
        // Gentle ambient torch breathing drift on touch devices without mouse hover
        this.torchTargetPos.x = Math.sin(elapsed * 0.55) * 0.36;
        this.torchTargetPos.y = DESK_TOP_Y + 0.44 + Math.cos(elapsed * 0.72) * 0.05;
        this.torchTargetPos.z = 0.25 + Math.cos(elapsed * 0.42) * 0.14;
      }
    }

    const now = new Date();
    const sec = now.getSeconds();
    if (sec !== this.lastClockSecond) {
      this.lastClockSecond = sec;
      this.room.clock.update(now);
    }

    this.torchLight.position.lerp(this.torchTargetPos, this.reducedMotion ? 0.35 : 0.11);

    if (!this.isTransitioning && this.cameraMode !== 'typing') {
      const damp = 0.09;
      this.currentOrbit.radius += (this.desiredOrbit.radius - this.currentOrbit.radius) * damp;
      this.currentOrbit.theta += (this.desiredOrbit.theta - this.currentOrbit.theta) * damp;
      this.currentOrbit.phi += (this.desiredOrbit.phi - this.currentOrbit.phi) * damp;

      const spherical = new THREE.Spherical(
        this.currentOrbit.radius,
        this.currentOrbit.phi,
        this.currentOrbit.theta,
      );
      const offset = new THREE.Vector3().setFromSpherical(spherical);
      this.camera.position.copy(this.cameraTarget).add(offset);

      this.camera.position.x = clamp(this.camera.position.x, -3.1, 3.1);
      this.camera.position.z = clamp(this.camera.position.z, -2.5, 3.1);
      this.camera.position.y = clamp(this.camera.position.y, DESK_TOP_Y + 0.18, 2.85);
      this.camera.lookAt(this.cameraTarget);
    }

    this.renderer.render(this.scene, this.camera);
  };

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    this.killActiveTimeline();
    this.resizeObserver.disconnect();

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('wheel', this.handleWheel);
    dom.removeEventListener('webglcontextlost', this.handleContextLost);
    dom.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.activePaper.dispose();

    const disposedTextures = new Set<THREE.Texture>();
    const disposedMaterials = new Set<THREE.Material>();
    const disposedGeometries = new Set<THREE.BufferGeometry>();

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
        if (obj.geometry && !disposedGeometries.has(obj.geometry)) {
          disposedGeometries.add(obj.geometry);
          obj.geometry.dispose();
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if (!mat || disposedMaterials.has(mat)) continue;
          disposedMaterials.add(mat);
          if (mat instanceof THREE.MeshStandardMaterial) {
            for (const tex of [
              mat.map,
              mat.bumpMap,
              mat.normalMap,
              mat.roughnessMap,
              mat.metalnessMap,
              mat.emissiveMap,
            ]) {
              if (tex && !disposedTextures.has(tex)) {
                disposedTextures.add(tex);
                tex.dispose();
              }
            }
          }
          mat.dispose();
        }
      }
    });

    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
