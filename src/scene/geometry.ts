import * as T from 'three';
import { makeMaterial, paintSurface, type Surface } from './materials';
import { mix } from './stages';

export type XYZ = [number, number, number];
export function randomSequence(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// Batch primitives by what changes together. A whole wing of the hall,
// a stand of grass or a tree skeleton each costs a single draw call.
export class Batch {
  vertices: number[] = [];
  colors: number[] = [];
  triangle(a: XYZ, b: XYZ, c: XYZ, color: T.Color) {
    this.vertices.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) this.colors.push(color.r, color.g, color.b);
  }
  primitive(g: T.BufferGeometry, center: XYZ, size: XYZ, tint: string, turn = 0, axis?: T.Vector3) {
    const transform = new T.Object3D();
    transform.position.set(...center);
    transform.scale.set(...size);
    if (axis) transform.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), axis);
    else transform.rotation.y = turn;
    transform.updateMatrix();
    g.applyMatrix4(transform.matrix);
    const p = g.attributes.position.array,
      order = g.index?.array,
      color = new T.Color(tint);
    for (let i = 0; i < (order?.length ?? p.length / 3); i++) {
      const j = (order?.[i] ?? i) * 3;
      this.vertices.push(p[j], p[j + 1], p[j + 2]);
      this.colors.push(color.r, color.g, color.b);
    }
    g.dispose();
  }
  box(at: XYZ, size: XYZ, tint: string, turn = 0) {
    this.primitive(new T.BoxGeometry(), at, size, tint, turn);
  }
  stone(at: XYZ, size: XYZ, tint: string, turn = 0, detail = 0) {
    this.primitive(new T.IcosahedronGeometry(1, detail), at, size, tint, turn);
  }
  rod(a: XYZ, b: XYZ, r: number, tint: string, top = r * 0.68, open = false, segments = 6) {
    const axis = new T.Vector3(...b).sub(new T.Vector3(...a));
    this.primitive(
      new T.CylinderGeometry(top, r, axis.length(), segments, 1, open),
      [mix(a[0], b[0], 0.5), mix(a[1], b[1], 0.5), mix(a[2], b[2], 0.5)],
      [1, 1, 1],
      tint,
      0,
      axis.normalize(),
    );
  }
  mesh(parent: T.Object3D, lit = true, surface?: Surface) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(this.vertices, 3));
    const colors = new T.Float32BufferAttribute(this.colors, 3);
    if (surface) paintSurface(colors.array, this.vertices, surface);
    geometry.setAttribute('color', colors);
    geometry.computeVertexNormals();
    const material = makeMaterial(lit);
    const mesh = new T.Mesh(geometry, material);
    parent.add(mesh);
    return { mesh, material, geometry };
  }
}
