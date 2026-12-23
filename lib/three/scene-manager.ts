import gsap from 'gsap';
import * as THREE from 'three';
import { buildWW2Room, DESK_TOP_Y, type RoomRig } from './room';

export type CameraMode = 'establishing' | 'desk';
export type InteractivePropId = 'blank-stack' | 'filed-stack';

export interface SceneCallbacks {
  onHoverProp?: (prop: InteractivePropId | null) => void;
  onSelectProp?: (prop: InteractivePropId) => void;
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

interface OrbitState {
  radius: number;
  theta: number; // azimuth around Y
  phi: number; // polar from +Y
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
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function toSpherical(
  pos: THREE.Vector3,
  target: THREE.Vector3,
): OrbitState {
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
  private readonly torchLight: THREE.PointLight;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNDC = new THREE.Vector2(0, 0);
  private readonly torchTargetPos = new THREE.Vector3(0, DESK_TOP_Y + 0.45, 0.3);
  private readonly cameraTarget = new THREE.Vector3(...CAMERA_PRESETS.establishing.target);
  private readonly currentOrbit: OrbitState;
  private readonly desiredOrbit: OrbitState;
  private readonly clockTimer = new THREE.Clock();

  private rafId: number | null = null;
  private resizeObserver: ResizeObserver;
  private isTransitioning = false;
  private isDragging = false;
  private pointerDownPos = { x: 0, y: 0 };
  private lastPointerPos = { x: 0, y: 0 };
  private draggedDistance = 0;
  private hoveredProp: InteractivePropId | null = null;
  private lastClockSecond = -1;
  private disposed = false;

  constructor(container: HTMLElement, callbacks: SceneCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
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

    this.camera = new THREE.PerspectiveCamera(46, width / height, 0.08, 25);
    this.camera.position.set(...CAMERA_PRESETS.establishing.pos);
    this.camera.lookAt(this.cameraTarget);

    this.currentOrbit = toSpherical(this.camera.position, this.cameraTarget);
    this.desiredOrbit = { ...this.currentOrbit };

    // Build WWII secret files room
    this.room = buildWW2Room();
    this.scene.add(this.room.group);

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

    // Start live animation loop immediately
    this.animate();
  }

  public setCameraMode(mode: CameraMode, immediate = false): void {
    const preset = CAMERA_PRESETS[mode];
    const targetPos = new THREE.Vector3(...preset.pos);
    const targetLook = new THREE.Vector3(...preset.target);

    gsap.killTweensOf(this.camera.position);
    gsap.killTweensOf(this.cameraTarget);

    if (immediate) {
      this.camera.position.copy(targetPos);
      this.cameraTarget.copy(targetLook);
      this.camera.lookAt(this.cameraTarget);
      const next = toSpherical(this.camera.position, this.cameraTarget);
      Object.assign(this.currentOrbit, next);
      Object.assign(this.desiredOrbit, next);
      this.isTransitioning = false;
      return;
    }

    this.isTransitioning = true;
    const duration = 1.45;

    gsap.to(this.cameraTarget, {
      x: targetLook.x,
      y: targetLook.y,
      z: targetLook.z,
      duration,
      ease: 'power3.inOut',
    });

    gsap.to(this.camera.position, {
      x: targetPos.x,
      y: targetPos.y,
      z: targetPos.z,
      duration,
      ease: 'power3.inOut',
      onUpdate: () => {
        this.camera.lookAt(this.cameraTarget);
      },
      onComplete: () => {
        const next = toSpherical(this.camera.position, this.cameraTarget);
        Object.assign(this.currentOrbit, next);
        Object.assign(this.desiredOrbit, next);
        this.isTransitioning = false;
      },
    });
  }

  public setDocumentCount(count: number): void {
    this.room.updateFiledStack(count);
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private handlePointerDown = (event: PointerEvent): void => {
    if (event.button !== 0) return;
    this.isDragging = true;
    this.draggedDistance = 0;
    this.pointerDownPos = { x: event.clientX, y: event.clientY };
    this.lastPointerPos = { x: event.clientX, y: event.clientY };
    if (this.isTransitioning) {
      gsap.killTweensOf(this.camera.position);
      gsap.killTweensOf(this.cameraTarget);
      const next = toSpherical(this.camera.position, this.cameraTarget);
      Object.assign(this.currentOrbit, next);
      Object.assign(this.desiredOrbit, next);
      this.isTransitioning = false;
    }
  };

  private handlePointerMove = (event: PointerEvent): void => {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    this.pointerNDC.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    if (this.isDragging) {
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

    if (this.draggedDistance < 6 && this.hoveredProp) {
      this.callbacks.onSelectProp?.(this.hoveredProp);
    }

    this.renderer.domElement.style.cursor = this.hoveredProp ? 'pointer' : 'grab';
  };

  private handleWheel = (event: WheelEvent): void => {
    event.preventDefault();
    if (this.isTransitioning) return;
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

  private updateRaycastAndTorch(): void {
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);

    // Interactive props hover detection
    const propHits = this.raycaster.intersectObjects(this.room.interactiveRoots, true);
    const nextProp =
      propHits.length > 0
        ? ((propHits[0].object.userData.interactive as InteractivePropId | undefined) ??
          null)
        : null;

    if (nextProp !== this.hoveredProp) {
      this.hoveredProp = nextProp;
      this.room.setHoverTarget(nextProp);
      this.callbacks.onHoverProp?.(nextProp);
    }
    if (!this.isDragging) {
      this.renderer.domElement.style.cursor = nextProp ? 'pointer' : 'grab';
    }

    // Cursor torch raycast against room geometry
    const roomHits = this.raycaster.intersectObject(this.room.group, true);
    if (roomHits.length > 0) {
      const hit = roomHits[0];
      const offset = hit.point
        .clone()
        .lerp(this.camera.position, 0.24);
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

    // Gentle overhead lamp sway
    this.room.lampPivot.rotation.z = Math.sin(elapsed * 0.65) * 0.018;
    this.room.lampPivot.rotation.x = Math.cos(elapsed * 0.48) * 0.01;

    // Live analog wall clock synced to local system time
    const now = new Date();
    const sec = now.getSeconds();
    if (sec !== this.lastClockSecond) {
      this.lastClockSecond = sec;
      this.room.clock.update(now);
    }

    // Smooth cursor torch follow
    this.torchLight.position.lerp(this.torchTargetPos, 0.11);

    // Damped clamped orbit updates (when not inside a GSAP camera glide)
    if (!this.isTransitioning) {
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

      // Keep camera cleanly inside room walls & above desktop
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

    gsap.killTweensOf(this.camera.position);
    gsap.killTweensOf(this.cameraTarget);

    this.resizeObserver.disconnect();

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('wheel', this.handleWheel);
    dom.removeEventListener('webglcontextlost', this.handleContextLost);
    dom.removeEventListener('webglcontextrestored', this.handleContextRestored);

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
