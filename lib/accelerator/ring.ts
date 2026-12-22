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
 * visitor is. Everything keeps its thickness at any size, except that in the
 * opening the line grows inwards until it fills the circle.
 */
export class Ring {
  readonly group = new Group();
  private readonly line: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly disc = new CircleGeometry(1, 32);
  private readonly marks: Mesh<CircleGeometry, MeshBasicMaterial>[];
  private readonly dot: Mesh<CircleGeometry, MeshBasicMaterial>;

  constructor(tone: Tone) {
    /* A band a little wider than the line, so that its edges can fade: the angle, and its inner or outer side. */
    const points: number[] = [];
    const index: number[] = [];
    for (let i = 0; i <= PIECES; i++) for (const side of [0, 1]) points.push((i / PIECES) * Math.PI * 2, side, 0);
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
        uniforms: {
          uInner: { value: 0 },
          uOuter: { value: 1 },
          uInk: { value: new Color(tone.line) },
          uHot: { value: new Color(tone.strong) },
          uHeat: { value: 0 },
          /* A brighter stretch that runs round with the particles: how strong it is, and where. */
          uSheen: { value: 0 },
          uTurn: { value: 0 },
        },
        vertexShader: `uniform float uInner; uniform float uOuter; varying vec2 vAt;
          void main() { float r = position.y > 0.5 ? uOuter + 1.6 : max(0.0, uInner - 1.6);
            vAt = vec2(cos(position.x), sin(position.x)) * r;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(vAt, 0.0, 1.0); }`,
        fragmentShader: `uniform float uInner; uniform float uOuter; uniform vec3 uInk; uniform vec3 uHot; uniform float uHeat; uniform float uSheen; uniform float uTurn; varying vec2 vAt;
          void main() { float r = length(vAt);
            float behind = fract(uTurn - atan(vAt.y, vAt.x) / ${(Math.PI * 2).toFixed(7)});
            float sheen = uSheen * pow(1.0 - behind, 2.5) * smoothstep(0.0, 0.16, behind);
            gl_FragColor = vec4(mix(uInk, uHot, max(uHeat, sheen)), (1.0 - smoothstep(-0.4, 0.6, r - uOuter)) * (1.0 - smoothstep(-0.4, 0.6, uInner - r)));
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

  /*
   * `place` counts main entries, 0 being the first, at the top. `shown` fades the dot in. `fill` is how much of the
   * circle the line covers and `heat` how bright it is, and `lap` and `sheen` are for the bright stretch that runs round it.
   */
  update(radius: number, place: number, shown: number, fill: number, heat: number, lap: number, sheen: number) {
    const { uInner, uOuter, uHeat, uSheen, uTurn } = this.line.material.uniforms;
    uOuter.value = radius + LINE / 2;
    uInner.value = MathUtils.lerp(radius - LINE / 2, -1, fill);
    uHeat.value = heat;
    uSheen.value = sheen;
    uTurn.value = lap % 1;
    const put = (mesh: Mesh, at: number) => {
      const angle = Math.PI / 2 - (at / MARKS) * Math.PI * 2;
      mesh.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius, 0);
    };
    this.marks.forEach((mark, at) => {
      put(mark, at);
      mark.visible = fill < 0.01;
    });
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
