import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  LineSegments,
  Matrix4,
  Mesh,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
} from "three";
import { MeshSurfaceSampler } from "three/examples/jsm/math/MeshSurfaceSampler.js";
import { AMBER, BEAM, VIOLET } from "./materials.ts";
import type { ObjectModel } from "./model.ts";
import { random } from "./random.ts";
import type { Tone } from "./tone.ts";

const TRACKS = 46;
const PIECES = 24;

/* What all collisions share: directions, seeds and tracks are the same, only their places differ. */
export class BurstKit {
  readonly rays: BufferAttribute;
  readonly seeds: BufferAttribute;
  readonly tracks = new BufferGeometry();
  readonly quad = new PlaneGeometry(1, 1);
  readonly tone: Tone;
  readonly count: number;

  constructor(count: number, tone: Tone) {
    this.count = count;
    this.tone = tone;
    const next = random(77);
    const rays = new Float32Array(count);
    const seeds = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      rays[i] = next() * Math.PI * 2;
      seeds.set([next(), next(), next()], i * 3);
    }
    this.rays = new BufferAttribute(rays, 1);
    this.seeds = new BufferAttribute(seeds, 3);
    const lines: number[] = [];
    const along: number[] = [];
    for (let i = 0; i < TRACKS; i++) {
      const angle = next() * Math.PI * 2;
      const bend = (next() - 0.5) * 3.4;
      const length = 0.35 + next() ** 1.6 * 0.95;
      const kind = next();
      for (let k = 0; k < PIECES; k++) {
        for (const s of [k / PIECES, (k + 1) / PIECES]) {
          lines.push(angle, 0, 0);
          along.push(s, bend, length, kind);
        }
      }
    }
    this.tracks.setAttribute("position", new BufferAttribute(new Float32Array(lines), 3));
    this.tracks.setAttribute("aTrack", new BufferAttribute(new Float32Array(along), 4));
  }

  dispose() {
    this.tracks.dispose();
    this.quad.dispose();
  }
}

/*
 * One collision, seen from above. As `form` goes from 0 to 1, tracks curl out of
 * the crossing point as they do in a detector's magnetic field, and then the
 * particles settle onto the surface of the object that takes shape there.
 */
export class Burst {
  readonly group = new Group();
  private readonly uniforms;
  private readonly dust: Points<BufferGeometry, ShaderMaterial>;
  private readonly tracks: LineSegments<BufferGeometry, ShaderMaterial> | null = null;
  private readonly flash: Mesh<PlaneGeometry, ShaderMaterial> | null = null;
  private readonly targets: BufferAttribute;
  private aimed: ObjectModel | null = null;

  /* A quiet one has only the particles, without tracks and flash. */
  constructor(private readonly kit: BurstKit, quiet: boolean) {
    const { tone, count } = kit;
    this.uniforms = {
      uForm: { value: 0 },
      /* The crossing point and the reach of the burst, in pixels. */
      uCentre: { value: new Vector2() },
      uReach: { value: 1 },
      /* From the object's own space to the small view it is drawn in, and where that view is in the whole one. */
      uHome: { value: new Matrix4() },
      uPort: { value: new Vector4(0, 0, 1, 1) },
      uPixels: { value: 1 },
      uA: { value: tone.ink(VIOLET) },
      uB: { value: tone.ink(AMBER) },
      uC: { value: tone.ink(BEAM) },
      uCore: { value: tone.ink("#ffffff") },
      uGlare: { value: tone.glare },
    };
    const glow = { side: DoubleSide, transparent: true, depthWrite: false, depthTest: false, blending: tone.blending, uniforms: this.uniforms };
    const curl = `uniform float uForm; uniform vec2 uCentre; uniform float uReach;
      vec2 curl(float angle, float bend, float r) { float a = angle + bend * r; return vec2(cos(a), sin(a)) * r; }
      vec3 tint(float k, vec3 a, vec3 b, vec3 c, vec3 d) { return k < 0.45 ? d : k < 0.65 ? a : k < 0.85 ? b : c; }`;

    const dust = new BufferGeometry();
    this.targets = new BufferAttribute(new Float32Array(count * 3), 3);
    dust.setAttribute("position", this.targets);
    dust.setAttribute("aRay", kit.rays);
    dust.setAttribute("aSeed", kit.seeds);
    this.dust = new Points(
      dust,
      new ShaderMaterial({
        ...glow,
        vertexShader: `${curl} attribute float aRay; attribute vec3 aSeed; uniform mat4 uHome; uniform vec4 uPort; uniform float uPixels;
          uniform vec3 uA; uniform vec3 uB; uniform vec3 uC; uniform vec3 uCore; varying vec4 vColor;
          void main() {
            float late = aSeed.x * 0.14;
            float out_ = 1.0 - pow(1.0 - smoothstep(0.0, 0.5 + late, uForm), 2.0);
            vec2 free = uCentre + curl(aRay, (aSeed.z - 0.5) * 2.4, mix(0.12, 1.0, sqrt(aSeed.y)) * out_) * uReach;
            vec4 far = projectionMatrix * modelViewMatrix * vec4(free, 10.0, 1.0);
            vec4 near = uHome * vec4(position, 1.0);
            vec2 home = uPort.xy + near.xy / near.w * uPort.zw;
            float settle = smoothstep(0.32 + late, 0.8 + late, uForm);
            float alpha = smoothstep(0.0, 0.05, uForm) * (1.0 - smoothstep(0.86, 1.0, uForm));
            vColor = vec4(tint(aSeed.z, uA, uB, uC, uCore), alpha * mix(1.0, 0.75, settle));
            gl_PointSize = uPixels * mix(1.6 + 3.2 * aSeed.y * aSeed.x, 1.7, settle);
            gl_Position = vec4(mix(far.xy / far.w, home, settle), 0.0, 1.0); }`,
        fragmentShader: `varying vec4 vColor; uniform float uGlare;
          void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = 1.0 - smoothstep(0.55, 1.0, d);
            gl_FragColor = vec4(vColor.rgb + pow(a, 4.0) * uGlare * 0.4, vColor.a * a);
            #include <colorspace_fragment>
          }`,
      })
    );
    this.add(this.dust);
    if (quiet) return;

    this.tracks = new LineSegments(
      kit.tracks,
      new ShaderMaterial({
        ...glow,
        vertexShader: `${curl} attribute vec4 aTrack; uniform vec3 uA; uniform vec3 uB; uniform vec3 uC; uniform vec3 uCore; varying vec4 vColor;
          void main() {
            float grow = 1.0 - pow(1.0 - smoothstep(0.0, 0.42, uForm), 2.0); float head = aTrack.x;
            vec2 w = uCentre + curl(position.x, aTrack.y, aTrack.z * head * grow) * uReach;
            float alpha = smoothstep(0.0, 0.04, uForm) * (1.0 - smoothstep(0.3, 0.7, uForm)) * (0.2 + 0.7 * head);
            vColor = vec4(tint(aTrack.w, uA, uB, uC, uCore), alpha);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(w, 12.0, 1.0); }`,
        fragmentShader: `varying vec4 vColor; void main() { gl_FragColor = vColor;
            #include <colorspace_fragment>
          }`,
      })
    );
    this.flash = new Mesh(
      kit.quad,
      new ShaderMaterial({
        ...glow,
        vertexShader: `uniform vec2 uCentre; uniform float uReach; uniform float uForm; varying vec2 vAt;
          void main() { vAt = position.xy * 2.0; float wide = uReach * (0.35 + 0.9 * smoothstep(0.0, 0.3, uForm));
            gl_Position = projectionMatrix * modelViewMatrix * vec4(uCentre + position.xy * wide, 14.0, 1.0); }`,
        fragmentShader: `uniform float uForm; uniform vec3 uA; uniform vec3 uCore; varying vec2 vAt;
          void main() { float d = length(vAt); float f = smoothstep(0.0, 0.05, uForm) * (1.0 - smoothstep(0.08, 0.42, uForm));
            float halo = pow(max(1.0 - d, 0.0), 3.0); float heart = pow(max(1.0 - d * 2.6, 0.0), 2.0);
            gl_FragColor = vec4(uA * halo + uCore * heart, (halo * 0.55 + heart) * f);
            #include <colorspace_fragment>
          }`,
      })
    );
    this.add(this.tracks, this.flash);
  }

  private add(...items: (Points | LineSegments | Mesh)[]) {
    for (const item of items) {
      item.frustumCulled = false;
      item.renderOrder = 6;
      this.group.add(item);
    }
    this.group.visible = false;
  }

  /* Points spread over the object's surface. */
  aim(model: ObjectModel) {
    if (this.aimed === model) return;
    this.aimed = model;
    const { count } = this.kit;
    const points = this.targets.array as Float32Array;
    model.inner.updateMatrix();
    const meshes = model.parts.flatMap((part) => part.meshes);
    const sizes = meshes.map((mesh) => mesh.geometry.boundingSphere!.radius ** 2);
    const all = sizes.reduce((sum, part) => sum + part, 0);
    const at = new Vector3();
    let made = 0;
    let share = 0;
    meshes.forEach((mesh, m) => {
      share += sizes[m] / all;
      const until = m === meshes.length - 1 ? count : Math.min(count, Math.round(share * count));
      if (until <= made) return;
      const sampler = new MeshSurfaceSampler(mesh).build();
      const node = mesh.parent!;
      node.updateMatrix();
      mesh.updateMatrix();
      for (; made < until; made++) {
        sampler.sample(at);
        at.applyMatrix4(mesh.matrix).applyMatrix4(node.matrix).applyMatrix4(model.inner.matrix).toArray(points, made * 3);
      }
    });
    this.targets.needsUpdate = true;
  }

  /* `centre` and `reach` in the scene's pixels; `home` and `port` say where the object is drawn. */
  update(form: number, centre: { x: number; y: number }, reach: number, home: Matrix4, port: Vector4, pixels: number) {
    this.group.visible = form > 0.001 && form < 0.999;
    if (!this.group.visible) return;
    const { uniforms } = this;
    uniforms.uForm.value = form;
    uniforms.uCentre.value.set(centre.x, centre.y);
    uniforms.uReach.value = reach;
    uniforms.uHome.value.copy(home);
    uniforms.uPort.value.copy(port);
    uniforms.uPixels.value = pixels;
  }

  dispose() {
    this.dust.geometry.dispose();
    for (const item of [this.dust, this.tracks, this.flash]) item?.material.dispose();
  }
}
