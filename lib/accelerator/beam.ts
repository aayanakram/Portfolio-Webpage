import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LineSegments,
  Matrix4,
  Mesh,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  Vector3,
} from "three";
import { MeshSurfaceSampler } from "three/examples/jsm/math/MeshSurfaceSampler.js";
import { AMBER, BEAM, VIOLET } from "./materials.ts";
import type { ObjectModel } from "./model.ts";
import { angleAt, headingAt, pointAt, RING } from "./ring.ts";
import type { Tone } from "./tone.ts";

/* Small repeatable random numbers, so every visit draws the same collisions. */
function random(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const glow = ({ blending }: Tone) => ({ side: DoubleSide, transparent: true, depthWrite: false, blending });

/* The two counter-rotating beams: a bright core, and streaks of particles around it. */
export class Beams {
  readonly group = new Group();
  private readonly uniforms;
  private readonly core: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly streaks: Mesh<InstancedBufferGeometry, ShaderMaterial>;

  constructor(count: number, tone: Tone) {
    this.uniforms = {
      uTravel: { value: 0 },
      uStretch: { value: 1 },
      uStrength: { value: 1 },
      uClear: { value: new Vector3() },
      uClearing: { value: 0 },
      uFar: { value: 40 },
      uCold: { value: tone.ink(BEAM) },
      uWarm: { value: tone.ink(AMBER) },
      uCore: { value: tone.ink("#ffffff") },
    };
    const shared = `uniform vec3 uClear; uniform float uClearing; uniform float uFar; uniform float uStrength;
      float clearing(vec3 p) { return 1.0 - uClearing * (1.0 - smoothstep(1.2, 4.2, distance(p, uClear))); }
      float haze(float d) { return 1.0 - smoothstep(uFar * 0.35, uFar, d); }`;
    /* The core is a ribbon that always faces the camera and never gets thinner than about two pixels. */
    const STEPS = 960;
    const ribbon = new BufferGeometry();
    const edges = new Float32Array((STEPS + 1) * 6);
    const faces: number[] = [];
    for (let i = 0; i <= STEPS; i++) {
      const a = (i / STEPS) * Math.PI * 2;
      edges.set([a, -1, 0, a, 1, 0], i * 6);
      if (i < STEPS) faces.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    ribbon.setAttribute("position", new BufferAttribute(edges, 3));
    ribbon.setIndex(faces);
    this.core = new Mesh(
      ribbon,
      new ShaderMaterial({
        ...glow(tone),
        uniforms: this.uniforms,
        vertexShader: `varying vec3 vWorld; varying float vDepth; varying float vAcross;
          void main() {
            vec3 centre = vec3(cos(position.x), 0.0, sin(position.x)) * ${RING.toFixed(1)};
            vec3 along = vec3(-sin(position.x), 0.0, cos(position.x));
            vec3 side = normalize(cross(along, cameraPosition - centre));
            float depth = -(viewMatrix * vec4(centre, 1.0)).z;
            vWorld = centre + side * position.y * max(0.2, depth * 0.0075);
            vAcross = position.y; vDepth = depth;
            gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0); }`,
        fragmentShader: `${shared} uniform vec3 uCold; uniform vec3 uCore; varying vec3 vWorld; varying float vDepth; varying float vAcross;
          void main() {
            float d = abs(vAcross); float halo = pow(1.0 - d, 2.2); float heart = 1.0 - smoothstep(0.08, 0.24, d);
            gl_FragColor = vec4(mix(uCold, uCore, heart), (halo * 0.55 + heart * 0.8) * uStrength * clearing(vWorld) * haze(vDepth) * smoothstep(1.2, 5.0, vDepth));
            #include <colorspace_fragment>
          }`,
      })
    );
    this.core.frustumCulled = false;

    const next = random(41);
    const seeds = new Float32Array(count * 4);
    const kinds = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      const spread = Math.pow(next(), 2.2) * 2.7 + 0.03;
      const around = next() * Math.PI * 2;
      seeds.set([next() * Math.PI * 2, Math.cos(around) * spread, Math.sin(around) * spread, 0.5 + next()], i * 4);
      kinds.set([i % 2 ? 1 : -1, next()], i * 2);
    }
    const plane = new PlaneGeometry(1, 1);
    const geometry = new InstancedBufferGeometry();
    geometry.index = plane.index;
    geometry.setAttribute("position", plane.attributes.position);
    geometry.setAttribute("aSeed", new InstancedBufferAttribute(seeds, 4));
    geometry.setAttribute("aKind", new InstancedBufferAttribute(kinds, 2));
    geometry.instanceCount = count;
    this.streaks = new Mesh(
      geometry,
      new ShaderMaterial({
        ...glow(tone),
        uniforms: this.uniforms,
        vertexShader: `attribute vec4 aSeed; attribute vec2 aKind; uniform float uTravel; uniform float uStretch;
          varying vec3 vWorld; varying float vDepth; varying float vAlong; varying float vAcross; varying float vWarm;
          void main() {
            float a = aSeed.x + aKind.x * uTravel * aSeed.w / ${RING.toFixed(1)};
            vec3 outward = vec3(cos(a), 0.0, sin(a)); vec3 along = vec3(-sin(a), 0.0, cos(a));
            vec3 centre = outward * (${RING.toFixed(1)} + aSeed.y) + vec3(0.0, aSeed.z, 0.0);
            vec3 side = normalize(cross(along, normalize(cameraPosition - centre)));
            vec3 w = centre + along * position.x * uStretch * (0.5 + aSeed.w) + side * position.y * 0.035;
            vWorld = w; vec4 v = viewMatrix * vec4(w, 1.0); vDepth = -v.z;
            vAlong = position.x * 2.0; vAcross = position.y * 2.0; vWarm = step(0.86, aKind.y);
            gl_Position = projectionMatrix * v; }`,
        fragmentShader: `${shared} uniform vec3 uCold; uniform vec3 uWarm;
          varying vec3 vWorld; varying float vDepth; varying float vAlong; varying float vAcross; varying float vWarm;
          void main() { float a = (1.0 - abs(vAlong)) * (1.0 - vAcross * vAcross);
            gl_FragColor = vec4(mix(uCold, uWarm, vWarm), a * 0.85 * uStrength * clearing(vWorld) * haze(vDepth) * smoothstep(0.6, 2.4, vDepth));
            #include <colorspace_fragment>
          }`,
      })
    );
    this.streaks.frustumCulled = false;
    this.group.add(this.core, this.streaks);
  }

  update(travel: number, speed: number, strength: number, clear: Vector3, clearing: number, far: number) {
    this.uniforms.uTravel.value = travel;
    this.uniforms.uStretch.value = 0.7 + Math.min(9, Math.abs(speed) * 0.09);
    this.uniforms.uStrength.value = strength;
    this.uniforms.uClear.value.copy(clear);
    this.uniforms.uClearing.value = clearing;
    this.uniforms.uFar.value = far;
  }

  dispose() {
    for (const mesh of [this.core, this.streaks]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
}

/*
 * One collision. As `form` goes from 0 to 1, tracks curl out of the crossing
 * point as they do in a detector's magnetic field, and then the particles
 * settle onto the surface of the object. Leaving a station runs it the other way,
 * except that the particles fly outward past the camera.
 */
export class Collision {
  readonly group = new Group();
  private readonly uniforms;
  private readonly dust: Points<BufferGeometry, ShaderMaterial>;
  private readonly tracks: LineSegments<BufferGeometry, ShaderMaterial>;
  private readonly flash: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly targets: BufferAttribute;
  private shownFor: ObjectModel | null = null;
  private readonly sampled = new WeakMap<ObjectModel, Float32Array>();

  constructor(count: number, tone: Tone) {
    this.uniforms = {
      uForm: { value: 0 },
      uLeaving: { value: 0 },
      uCentre: { value: new Vector3() },
      uAxis: { value: new Vector3(0, 0, 1) },
      uObject: { value: new Matrix4() },
      uPixels: { value: 1 },
      uA: { value: tone.ink(VIOLET) },
      uB: { value: tone.ink(AMBER) },
      uC: { value: tone.ink(BEAM) },
      uCore: { value: tone.ink("#ffffff") },
      uGlare: { value: tone.glare },
    };
    const next = random(77);
    const ray = () => {
      const z = next() * 2 - 1;
      const a = next() * Math.PI * 2;
      const r = Math.sqrt(1 - z * z);
      return [Math.cos(a) * r, Math.sin(a) * r, z];
    };
    const swirl = `uniform float uForm; uniform float uLeaving; uniform vec3 uCentre; uniform vec3 uAxis;
      vec3 swirl(vec3 dir, float bend, float r) {
        float a = bend * r; vec3 along = uAxis * dot(dir, uAxis); vec3 flat_ = dir - along;
        return (along + flat_ * cos(a) + cross(uAxis, flat_) * sin(a)) * r; }
      vec3 tint(float k, vec3 a, vec3 b, vec3 c) { return k < 0.5 ? a : k < 0.8 ? b : c; }`;

    const rays = new Float32Array(count * 3);
    const seeds = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      rays.set(ray(), i * 3);
      seeds.set([next(), next(), next()], i * 3);
    }
    const dust = new BufferGeometry();
    this.targets = new BufferAttribute(new Float32Array(count * 3), 3);
    dust.setAttribute("position", this.targets);
    dust.setAttribute("aRay", new BufferAttribute(rays, 3));
    dust.setAttribute("aSeed", new BufferAttribute(seeds, 3));
    this.dust = new Points(
      dust,
      new ShaderMaterial({
        ...glow(tone),
        uniforms: this.uniforms,
        vertexShader: `${swirl} attribute vec3 aRay; attribute vec3 aSeed; uniform mat4 uObject; uniform float uPixels;
          uniform vec3 uA; uniform vec3 uB; uniform vec3 uC; varying vec4 vColor;
          void main() {
            float late = aSeed.x * 0.16;
            float out_ = smoothstep(0.02 + late * 0.5, 0.42 + late, uForm);
            float reach = mix(1.0, 3.6, aSeed.y * aSeed.y) * out_ + uLeaving * (1.0 - uForm) * (3.0 + 7.0 * aSeed.y);
            vec3 free = uCentre + swirl(aRay, (aSeed.z - 0.5) * 1.5, reach);
            vec3 home = (uObject * vec4(position, 1.0)).xyz;
            float settle = smoothstep(0.34 + late, 0.8 + late, uForm);
            vec3 w = mix(free, home, settle);
            vec4 v = viewMatrix * vec4(w, 1.0);
            float alpha = smoothstep(0.0, 0.08, uForm) * (1.0 - smoothstep(0.86, 1.0, uForm)) * smoothstep(0.4, 1.4, -v.z);
            vColor = vec4(tint(aSeed.z, uA, uB, uC), alpha * mix(1.0, uForm, uLeaving));
            gl_PointSize = clamp(uPixels * (0.016 + 0.03 * aSeed.y * (1.0 - settle * 0.6)) / -v.z, 1.0, 26.0);
            gl_Position = projectionMatrix * v; }`,
        fragmentShader: `varying vec4 vColor; uniform float uGlare;
          void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = pow(max(1.0 - d, 0.0), 1.6);
            gl_FragColor = vec4(vColor.rgb + pow(a, 4.0) * uGlare, vColor.a * a);
            #include <colorspace_fragment>
          }`,
      })
    );

    const TRACKS = 64;
    const PIECES = 26;
    const along: number[] = [];
    const lines: number[] = [];
    for (let i = 0; i < TRACKS; i++) {
      const direction = ray();
      const bend = (next() - 0.5) * 1.7;
      const length = 1.4 + next() * 3.4;
      const kind = next();
      for (let k = 0; k < PIECES; k++) {
        for (const s of [k / PIECES, (k + 1) / PIECES]) {
          lines.push(...direction);
          along.push(s, bend, length, kind);
        }
      }
    }
    const tracks = new BufferGeometry();
    tracks.setAttribute("position", new BufferAttribute(new Float32Array(lines), 3));
    tracks.setAttribute("aTrack", new BufferAttribute(new Float32Array(along), 4));
    this.tracks = new LineSegments(
      tracks,
      new ShaderMaterial({
        ...glow(tone),
        uniforms: this.uniforms,
        vertexShader: `${swirl} attribute vec4 aTrack; uniform vec3 uA; uniform vec3 uB; uniform vec3 uC; varying vec4 vColor;
          void main() {
            float grow = smoothstep(0.04, 0.4, uForm); float head = aTrack.x;
            vec3 w = uCentre + swirl(position, aTrack.y, aTrack.z * head * grow);
            float alpha = smoothstep(0.02, 0.1, uForm) * (1.0 - smoothstep(0.34, 0.74, uForm)) * (0.25 + 0.75 * head) * (1.0 - uLeaving);
            vColor = vec4(tint(aTrack.w, uA, uB, uC), alpha);
            gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
        fragmentShader: `varying vec4 vColor; void main() { gl_FragColor = vColor;
            #include <colorspace_fragment>
          }`,
      })
    );

    this.flash = new Mesh(
      new PlaneGeometry(1, 1),
      new ShaderMaterial({
        ...glow(tone),
        depthTest: false,
        uniforms: this.uniforms,
        vertexShader: `uniform vec3 uCentre; uniform float uForm; varying vec2 vAt;
          void main() { vAt = position.xy * 2.0; vec4 v = viewMatrix * vec4(uCentre, 1.0); v.xy += position.xy * (1.5 + 9.0 * smoothstep(0.0, 0.3, uForm)); gl_Position = projectionMatrix * v; }`,
        fragmentShader: `uniform float uForm; uniform float uLeaving; uniform vec3 uA; uniform vec3 uCore; varying vec2 vAt;
          void main() { float d = length(vAt); float f = smoothstep(0.0, 0.07, uForm) * (1.0 - smoothstep(0.1, 0.5, uForm)) * (1.0 - uLeaving);
            float halo = pow(max(1.0 - d, 0.0), 3.0); float heart = pow(max(1.0 - d * 2.4, 0.0), 3.0);
            gl_FragColor = vec4(uA * halo + uCore * heart, (halo * 0.8 + heart) * f);
            #include <colorspace_fragment>
          }`,
      })
    );

    for (const item of [this.tracks, this.dust, this.flash]) {
      item.frustumCulled = false;
      this.group.add(item);
    }
    this.group.visible = false;
  }

  /* Points spread over the object's surface, worked out once for each object. */
  private aim(model: ObjectModel) {
    if (this.shownFor === model) return;
    let points = this.sampled.get(model);
    if (!points) {
      const count = this.targets.count;
      points = new Float32Array(count * 3);
      model.inner.updateMatrix();
      const meshes = model.parts.flatMap((part) => part.meshes);
      const sizes = meshes.map((mesh) => mesh.geometry.boundingSphere!.radius ** 2);
      const all = sizes.reduce((sum, size) => sum + size, 0);
      const at = new Vector3();
      let made = 0;
      meshes.forEach((mesh, m) => {
        const until = m === meshes.length - 1 ? count : Math.min(count, made + Math.round((sizes[m] / all) * count));
        if (until <= made) return;
        const sampler = new MeshSurfaceSampler(mesh).build();
        const node = mesh.parent!;
        node.updateMatrix();
        mesh.updateMatrix();
        for (; made < until; made++) {
          sampler.sample(at);
          at.applyMatrix4(mesh.matrix).applyMatrix4(node.matrix).applyMatrix4(model.inner.matrix).toArray(points!, made * 3);
        }
      });
      this.sampled.set(model, points);
    }
    (this.targets.array as Float32Array).set(points);
    this.targets.needsUpdate = true;
    this.shownFor = model;
  }

  update(station: number, model: ObjectModel | null, form: number, leaving: boolean, pixels: number) {
    this.group.visible = form > 0.001 && form < 0.999;
    if (!this.group.visible) return;
    if (model) {
      this.aim(model);
      model.root.updateWorldMatrix(true, false);
      this.uniforms.uObject.value.copy(model.root.matrixWorld);
    }
    const angle = angleAt(station);
    pointAt(angle, this.uniforms.uCentre.value);
    headingAt(angle, this.uniforms.uAxis.value);
    this.uniforms.uForm.value = form;
    this.uniforms.uLeaving.value = leaving ? 1 : 0;
    this.uniforms.uPixels.value = pixels;
  }

  dispose() {
    for (const item of [this.tracks, this.dust, this.flash]) {
      item.geometry.dispose();
      item.material.dispose();
    }
  }
}
