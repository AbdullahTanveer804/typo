import * as THREE from 'three';

export interface PaperDeformParams {
  /** 0 = flat sheet, 1 = curved gently around platen roller at bottom edge */
  rollProgress: number;
  /** 0 = flat bottom third, 1 = folded up 176° across bottom horizontal crease */
  foldBottom: number;
  /** 0 = flat top third, 1 = folded down 176° across top horizontal crease */
  foldTop: number;
  /** Subtle dynamic curvature during flight */
  flutter: number;
}

export interface PaperScreenRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export const PAPER_WIDTH = 0.295;
export const PAPER_HEIGHT = 0.38;

export class ActivePaperRig {
  public readonly group: THREE.Group;
  private readonly geometry: THREE.PlaneGeometry;
  private readonly basePositions: Float32Array;
  private readonly frontMesh: THREE.Mesh;
  private readonly backMesh: THREE.Mesh;
  private readonly frontMat: THREE.MeshStandardMaterial;
  private readonly backMat: THREE.MeshStandardMaterial;
  private frontTex: THREE.CanvasTexture | null = null;
  private backTex: THREE.CanvasTexture | null = null;

  public readonly deform: PaperDeformParams = {
    rollProgress: 0,
    foldBottom: 0,
    foldTop: 0,
    flutter: 0,
  };

  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'active-paper';
    this.group.visible = false;

    this.geometry = new THREE.PlaneGeometry(PAPER_WIDTH, PAPER_HEIGHT, 12, 48);
    this.basePositions = new Float32Array(
      (this.geometry.attributes.position as THREE.BufferAttribute).array,
    );

    this.frontMat = new THREE.MeshStandardMaterial({
      color: 0xf4ebd3,
      roughness: 0.9,
      metalness: 0.0,
      side: THREE.FrontSide,
    });

    this.backMat = new THREE.MeshStandardMaterial({
      color: 0xd9c598,
      roughness: 0.88,
      metalness: 0.0,
      side: THREE.BackSide,
    });

    this.frontMesh = new THREE.Mesh(this.geometry, this.frontMat);
    this.frontMesh.castShadow = true;
    this.frontMesh.receiveShadow = true;

    this.backMesh = new THREE.Mesh(this.geometry, this.backMat);
    this.backMesh.castShadow = true;
    this.backMesh.receiveShadow = true;

    this.group.add(this.frontMesh, this.backMesh);
  }

  public setFrontCanvas(canvas: HTMLCanvasElement): void {
    const nextTex = new THREE.CanvasTexture(canvas);
    nextTex.colorSpace = THREE.SRGBColorSpace;
    nextTex.anisotropy = 4;
    nextTex.needsUpdate = true;

    if (this.frontTex) this.frontTex.dispose();
    this.frontTex = nextTex;
    this.frontMat.map = nextTex;
    this.frontMat.color.setHex(0xffffff);
    this.frontMat.needsUpdate = true;
  }

  public setBackCanvas(canvas: HTMLCanvasElement): void {
    const nextTex = new THREE.CanvasTexture(canvas);
    nextTex.colorSpace = THREE.SRGBColorSpace;
    nextTex.anisotropy = 4;
    nextTex.needsUpdate = true;

    if (this.backTex) this.backTex.dispose();
    this.backTex = nextTex;
    this.backMat.map = nextTex;
    this.backMat.color.setHex(0xffffff);
    this.backMat.needsUpdate = true;
  }

  public clearBackCanvas(): void {
    if (this.backTex) {
      this.backTex.dispose();
      this.backTex = null;
    }
    this.backMat.map = null;
    this.backMat.color.setHex(0xdfd0aa);
    this.backMat.needsUpdate = true;
  }

  public resetDeform(params?: Partial<PaperDeformParams>): void {
    this.deform.rollProgress = params?.rollProgress ?? 0;
    this.deform.foldBottom = params?.foldBottom ?? 0;
    this.deform.foldTop = params?.foldTop ?? 0;
    this.deform.flutter = params?.flutter ?? 0;
    this.applyDeformation();
  }

  public applyDeformation(): void {
    const posAttr = this.geometry.attributes.position as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const base = this.basePositions;

    const halfH = PAPER_HEIGHT / 2;
    const creaseBottomY = -PAPER_HEIGHT / 6;
    const creaseTopY = PAPER_HEIGHT / 6;
    const platenRadius = 0.042;
    const maxAngle = Math.PI * 0.96; // slightly under 180 deg so layers never z-fight

    const { rollProgress, foldBottom, foldTop, flutter } = this.deform;

    for (let i = 0; i < posAttr.count; i++) {
      const i3 = i * 3;
      const bx = base[i3];
      const by = base[i3 + 1];
      let x = bx;
      let y = by;
      let z = base[i3 + 2];

      // 1. Subtle aerodynamic flutter wave during mid-air flight
      if (flutter !== 0) {
        const vNorm = (by + halfH) / PAPER_HEIGHT;
        z += Math.sin(vNorm * Math.PI * 2) * 0.012 * flutter;
        z += Math.sin((bx / PAPER_WIDTH) * Math.PI) * 0.008 * flutter;
      }

      // 2. Platen wrap curl along bottom quarter of the sheet
      if (rollProgress > 0.0001) {
        const wrapZone = 0.125;
        const distFromBottom = by + halfH;
        if (distFromBottom < wrapZone) {
          const t = (wrapZone - distFromBottom) / wrapZone;
          const arcAngle = t * rollProgress * 1.48;
          const curlY = creaseBottomY - (wrapZone - (creaseBottomY + halfH)) - Math.sin(arcAngle) * platenRadius;
          const curlZ = -(1 - Math.cos(arcAngle)) * platenRadius;
          y = THREE.MathUtils.lerp(y, curlY, Math.min(1, rollProgress));
          z = THREE.MathUtils.lerp(z, z + curlZ, Math.min(1, rollProgress));
        }
      }

      // 3. Bottom horizontal crease fold (rotates forward +Z toward center third)
      if (foldBottom > 0.0001 && by < creaseBottomY) {
        const dy = by - creaseBottomY;
        const dz = z;
        const angle = -foldBottom * maxAngle;
        const cosA = Math.cos(angle);
        const sinA = Math.sin(angle);
        y = creaseBottomY + dy * cosA - dz * sinA;
        z = dy * sinA + dz * cosA + foldBottom * 0.0018;
      }

      // 4. Top horizontal crease fold (rotates forward +Z slightly over the bottom flap)
      if (foldTop > 0.0001 && by > creaseTopY) {
        const dy = by - creaseTopY;
        const dz = z;
        const angle = foldTop * maxAngle;
        const cosA = Math.cos(angle);
        const sinA = Math.sin(angle);
        y = creaseTopY + dy * cosA - dz * sinA;
        z = dy * sinA + dz * cosA + foldTop * 0.0036;
      }

      arr[i3] = x;
      arr[i3 + 1] = y;
      arr[i3 + 2] = z;
    }

    posAttr.needsUpdate = true;
    this.geometry.computeVertexNormals();
  }

  public getUprightScreenRect(
    camera: THREE.PerspectiveCamera,
    viewportW: number,
    viewportH: number,
  ): PaperScreenRect {
    this.group.updateWorldMatrix(true, false);
    const halfW = PAPER_WIDTH / 2;
    const halfH = PAPER_HEIGHT / 2;
    const corners = [
      new THREE.Vector3(-halfW, halfH, 0),
      new THREE.Vector3(halfW, halfH, 0),
      new THREE.Vector3(-halfW, -halfH, 0),
      new THREE.Vector3(halfW, -halfH, 0),
    ];

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (const c of corners) {
      c.applyMatrix4(this.group.matrixWorld).project(camera);
      const sx = (c.x * 0.5 + 0.5) * viewportW;
      const sy = (-c.y * 0.5 + 0.5) * viewportH;
      minX = Math.min(minX, sx);
      maxX = Math.max(maxX, sx);
      minY = Math.min(minY, sy);
      maxY = Math.max(maxY, sy);
    }

    return {
      left: Math.round(minX),
      top: Math.round(minY),
      width: Math.max(240, Math.round(maxX - minX)),
      height: Math.max(300, Math.round(maxY - minY)),
    };
  }

  public dispose(): void {
    this.frontTex?.dispose();
    this.backTex?.dispose();
    this.frontMat.dispose();
    this.backMat.dispose();
    this.geometry.dispose();
  }
}
