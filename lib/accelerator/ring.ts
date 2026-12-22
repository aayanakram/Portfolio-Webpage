import { BufferAttribute, BufferGeometry, CircleGeometry, Color, Group, MathUtils, Mesh, MeshBasicMaterial, ShaderMaterial } from "three";
import type { Tone } from "./tone.ts";

/* How thick the line is, in pixels. */
const LINE = 1.2;
const PIECES = 256;
/* One for each main entry. */
const MARKS = 5;

/*
 * The accelerator from straight above, as a drawing: one thin line, a small
 * mark for each main entry, and one bright dot that says where in the page the
 * visitor is. Everything keeps its thickness at any size.
 */
export class Ring {
  readonly group = new Group();
  private readonly line: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly disc = new CircleGeometry(1, 32);
  private readonly marks: Mesh<CircleGeometry, MeshBasicMaterial>[];
  private readonly dot: Mesh<CircleGeometry, MeshBasicMaterial>;

  constructor(tone: Tone) {
    /* A band a little wider than the line, so that its edges can fade: the angle, and one of its two sides. */
    const points: number[] = [];
    const index: number[] = [];
    for (let i = 0; i <= PIECES; i++) for (const side of [-1, 1]) points.push((i / PIECES) * Math.PI * 2, side, 0);
    for (let at = 0; at < PIECES * 2; at += 2) index.push(at, at + 1, at + 2, at + 2, at + 1, at + 3);
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(points), 3));
    geometry.setIndex(index);
    this.line = new Mesh(
      geometry,
      new ShaderMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        uniforms: { uRadius: { value: 1 }, uInk: { value: new Color(tone.line) } },
        vertexShader: `uniform float uRadius; varying float vSide;
          void main() { vSide = position.y * ${(LINE + 1).toFixed(2)};
            float r = uRadius + vSide;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(cos(position.x) * r, sin(position.x) * r, 0.0, 1.0); }`,
        fragmentShader: `uniform vec3 uInk; varying float vSide;
          void main() { gl_FragColor = vec4(uInk, 1.0 - smoothstep(${(LINE / 2 - 0.4).toFixed(2)}, ${(LINE / 2 + 0.6).toFixed(2)}, abs(vSide)));
            #include <colorspace_fragment>
          }`,
      })
    );
    this.line.frustumCulled = false;
    const spot = (color: string, size: number) => {
      const mesh = new Mesh(this.disc, new MeshBasicMaterial({ color, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
      mesh.scale.setScalar(size);
      mesh.renderOrder = 4;
      return mesh;
    };
    this.marks = Array.from({ length: MARKS }, () => spot(tone.line, 2.6));
    this.dot = spot(tone.strong, 5);
    this.dot.renderOrder = 7;
    this.group.add(this.line, ...this.marks, this.dot);
  }

  /* `place` counts main entries, 0 being the first, at the top. `shown` fades the dot in. */
  update(radius: number, place: number, shown: number) {
    this.line.material.uniforms.uRadius.value = radius;
    const put = (mesh: Mesh, at: number) => {
      const angle = Math.PI / 2 - (at / MARKS) * Math.PI * 2;
      mesh.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius, 0);
    };
    this.marks.forEach(put);
    put(this.dot, place);
    this.dot.visible = shown > 0;
    this.dot.material.opacity = MathUtils.clamp(shown, 0, 1);
  }

  dispose() {
    this.line.geometry.dispose();
    this.line.material.dispose();
    this.disc.dispose();
    for (const { material } of [...this.marks, this.dot]) material.dispose();
  }
}
