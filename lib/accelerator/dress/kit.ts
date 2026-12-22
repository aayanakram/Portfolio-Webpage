import {
  AdditiveBlending,
  CatmullRomCurve3,
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  TubeGeometry,
  Vector3,
  type ColorRepresentation,
} from "three";
import type { ObjectModel } from "../model.ts";

type Point = [number, number, number];

/* Fades a group of extras in once the object is solid, and out as it comes apart. */
export class Extras {
  readonly group = new Group();
  private readonly materials = new Map<string, MeshPhysicalMaterial | MeshBasicMaterial>();

  constructor(model: ObjectModel) {
    model.inner.add(this.group);
    model.owned.push({ dispose: () => this.dispose() });
  }

  /* A round wire through the given points, in the model's millimetres. */
  wire(points: Point[], width: number, color: ColorRepresentation) {
    const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, "centripetal");
    const mesh = new Mesh(new TubeGeometry(curve, points.length * 8, width / 2, 7), this.paint(color));
    this.group.add(mesh);
    return curve;
  }

  paint(color: ColorRepresentation, roughness = 0.5) {
    const key = `paint ${new Color(color).getHexString()} ${roughness}`;
    let material = this.materials.get(key);
    if (!material) this.materials.set(key, (material = new MeshPhysicalMaterial({ color, roughness, transparent: true })));
    return material;
  }

  /* Light that adds to whatever is behind it. Each call makes its own, so it can flicker alone. */
  glow(color: ColorRepresentation, opacity = 1) {
    const material = new MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: AdditiveBlending, fog: false });
    this.materials.set(`glow ${material.uuid}`, material);
    return material;
  }

  fade(reveal: number, explode: number) {
    const shown = Math.max(0, reveal * 5 - 4) * Math.max(0, 1 - explode * 6);
    this.group.visible = shown > 0.01;
    for (const material of this.materials.values()) if (material instanceof MeshPhysicalMaterial) material.opacity = shown;
    return shown;
  }

  dispose() {
    this.group.traverse((node) => {
      if (node instanceof Mesh) node.geometry.dispose();
    });
    for (const material of this.materials.values()) material.dispose();
  }
}

/* Gives a piece its own copy of its material, so that one light can blink on its own. */
export function lamp(model: ObjectModel, piece: string) {
  return (model.pieces.get(piece) ?? []).map((mesh) => {
    const material = model.materials.own(mesh.userData.material);
    mesh.userData.material = material.name;
    mesh.material = material;
    const full = material.emissiveIntensity;
    return (level: number) => {
      material.emissiveIntensity = full * level;
    };
  });
}
