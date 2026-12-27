// Three ships without TypeScript declarations. Keep the local surface limited
// to the primitives we use so this pass only needs the approved runtime package.
declare module 'three' {
  export class Vector3 {
    constructor(x?: number, y?: number, z?: number);
    x: number;
    y: number;
    z: number;
    set(x: number, y: number, z: number): this;
    sub(v: Vector3): this;
    normalize(): this;
    length(): number;
  }
  export class Vector2 {
    constructor(x: number, y: number);
  }
  export class Color {
    constructor(value?: string | number);
    r: number;
    g: number;
    b: number;
    set(value: string | number): this;
    lerp(other: Color, t: number): this;
    multiplyScalar(value: number): this;
    getStyle(): string;
    getHexString(): string;
  }
  export class Object3D {
    position: Vector3;
    scale: Vector3;
    rotation: { x: number; y: number; z: number };
    quaternion: { setFromUnitVectors(a: Vector3, b: Vector3): void };
    visible: boolean;
    matrix: object;
    updateMatrix(): void;
    children: Object3D[];
    add(...children: Object3D[]): void;
    lookAt(x: number, y: number, z: number): void;
  }
  export class Group extends Object3D {}
  export class Scene extends Object3D {
    fog: Fog;
  }
  export class Fog {
    constructor(color: string, near: number, far: number);
    color: Color;
  }
  export class OrthographicCamera extends Object3D {
    constructor(l: number, r: number, t: number, b: number, near: number, far: number);
    left: number;
    right: number;
    top: number;
    bottom: number;
    zoom: number;
    updateProjectionMatrix(): void;
  }
  export class HemisphereLight extends Object3D {
    constructor(sky: string, ground: string, power: number);
    intensity: number;
    color: Color;
    groundColor: Color;
  }
  export class DirectionalLight extends Object3D {
    constructor();
    intensity: number;
    color: Color;
  }
  export class Float32BufferAttribute {
    constructor(values: number[], size: number);
    array: Float32Array;
    needsUpdate: boolean;
  }
  export class BufferGeometry {
    attributes: Record<string, Float32BufferAttribute>;
    index: { array: ArrayLike<number> } | null;
    setAttribute(name: string, attribute: Float32BufferAttribute): this;
    computeVertexNormals(): void;
    applyMatrix4(matrix: object): this;
    dispose(): void;
  }
  export class BoxGeometry extends BufferGeometry {}
  export class IcosahedronGeometry extends BufferGeometry {
    constructor(radius: number, detail?: number);
  }
  export class CylinderGeometry extends BufferGeometry {
    constructor(
      top: number,
      bottom: number,
      height: number,
      segments: number,
      vertical?: number,
      open?: boolean,
    );
  }
  export const DoubleSide: number;
  export class Material {
    transparent: boolean;
    opacity: number;
    dispose(): void;
  }
  export class MeshLambertMaterial extends Material {
    constructor(options?: object);
    color: Color;
  }
  export class MeshBasicMaterial extends Material {
    constructor(options?: object);
    color: Color;
  }
  export class Mesh extends Object3D {
    constructor(geometry: BufferGeometry, material: Material);
    geometry: BufferGeometry;
    material: Material;
  }
  export class PointsMaterial extends Material {
    constructor(options: object);
    color: Color;
    size: number;
  }
  export class Points extends Object3D {
    constructor(geometry: BufferGeometry, material: PointsMaterial);
    geometry: BufferGeometry;
    material: PointsMaterial;
    frustumCulled: boolean;
  }
  export class CanvasTexture {
    constructor(canvas: HTMLCanvasElement);
    colorSpace: string;
    dispose(): void;
  }
  export const SRGBColorSpace: string;
  export class SpriteMaterial extends Material {
    constructor(options: object);
    color: Color;
    map: CanvasTexture | null;
  }
  export class Sprite extends Object3D {
    constructor(material: SpriteMaterial);
    material: SpriteMaterial;
  }
  export class Raycaster {
    setFromCamera(coords: Vector2, camera: OrthographicCamera): void;
    intersectObjects(roots: Object3D[], recursive: boolean): { object: Object3D }[];
  }
  export class WebGLRenderer {
    constructor(options: object);
    setPixelRatio(ratio: number): void;
    setSize(w: number, h: number, style: boolean): void;
    render(scene: Scene, camera: OrthographicCamera): void;
    dispose(): void;
  }
}
