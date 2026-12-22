import { InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial } from "three";
import { crowd, lapSpeed } from "./opening.ts";
import { random } from "./random.ts";
import type { Tone } from "./tone.ts";

/* After the collision this share of the particles goes on slowly round the ring. */
const AFTER = 0.01;
const AFTER_SPEED = 0.035;

/*
 * The particles in the beam: small dots, half going each way round. There are
 * more of them, and they go faster, as the energy rises, until each is a streak.
 * Where each one is follows from the laps done so far, so the graphics card
 * works it out by itself.
 */
export class Swarm {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  /* Laps done so far. */
  lap = 0;

  constructor(private readonly count: number, tone: Tone) {
    const next = random(41);
    /* Where on the ring it starts, its place across the beam from -1 to 1, and its own speed. */
    const seeds = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) seeds.set([next(), (next() + next() + next()) / 1.5 - 1, 0.86 + next() * 0.28], i * 3);
    const plane = new PlaneGeometry(1, 1);
    const geometry = new InstancedBufferGeometry();
    geometry.index = plane.index;
    geometry.setAttribute("position", plane.attributes.position);
    geometry.setAttribute("aSeed", new InstancedBufferAttribute(seeds, 3));
    geometry.instanceCount = 0;
    this.mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: tone.blending,
        uniforms: {
          uInk: { value: tone.ink("#ffffff") },
          uLap: { value: 0 },
          uRadius: { value: 1 },
          uWidth: { value: 1 },
          uStreak: { value: 0 },
          uStrength: { value: 1 },
          uShown: { value: 0 },
        },
        /* A quad around a dot of radius r that has been drawn out to a length behind it. */
        vertexShader: `attribute vec3 aSeed; varying vec2 vAt; varying vec3 vLook;
          uniform float uLap; uniform float uRadius; uniform float uWidth; uniform float uStreak; uniform float uStrength; uniform float uShown;
          void main() {
            float way = gl_InstanceID % 2 == 1 ? 1.0 : -1.0;
            float angle = fract(aSeed.x + way * uLap * aSeed.z) * ${(Math.PI * 2).toFixed(7)};
            vec2 out_ = vec2(cos(angle), sin(angle));
            float far = uRadius + (aSeed.y * 0.8 + way * 0.2) * uWidth;
            vec2 spot = out_ * far;
            vec2 ahead = vec2(-out_.y, out_.x) * way;
            vLook = vec3(1.35 + aSeed.z * 0.35, uStreak * aSeed.z * min(1.0, abs(far) / uRadius), uStrength * min(1.0, uShown - float(gl_InstanceID)) * (0.65 + 0.35 * (1.0 - abs(aSeed.y))));
            float r = vLook.x + 1.0;
            vAt = vec2(position.x * (vLook.y + 2.0 * r), position.y * 2.0 * r);
            vec2 w = spot + ahead * (vAt.x - vLook.y * 0.5) + vec2(-ahead.y, ahead.x) * vAt.y;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(w, 20.0, 1.0); }`,
        fragmentShader: `uniform vec3 uInk; varying vec2 vAt; varying vec3 vLook;
          void main() {
            float half_ = vLook.y * 0.5; float d = length(vec2(max(abs(vAt.x) - half_, 0.0), vAt.y));
            float a = 1.0 - smoothstep(vLook.x - 0.6, vLook.x + 0.6, d);
            float head = half_ > 0.5 ? clamp((vAt.x + half_) / (2.0 * half_), 0.0, 1.0) : 1.0;
            gl_FragColor = vec4(uInk, a * vLook.z * mix(1.0, head * head, min(1.0, half_ / 8.0)));
            #include <colorspace_fragment>
          }`,
      })
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
  }

  /*
   * `radius` is that of the beam's middle, and `width` its room to either side of that, in pixels.
   * `after` goes from 0 before the collision to 1 when all is calm again.
   */
  update(radius: number, dt: number, energy: number, after: number, width: number) {
    const hit = after > 0 && after < 1;
    const speed = after > 0 ? AFTER_SPEED : lapSpeed(energy);
    this.lap += speed * dt;
    const share = after > 0 ? (after > 0.8 ? AFTER : 0) : crowd(energy);
    const shown = Math.min(this.count, energy > 0 ? Math.max(3, share * this.count) : 0) * (hit && after <= 0.8 ? 0 : 1);
    this.mesh.geometry.instanceCount = Math.ceil(shown);
    this.mesh.visible = shown > 0;
    const { uLap, uRadius, uWidth, uStreak, uStrength, uShown } = this.mesh.material.uniforms;
    uLap.value = this.lap;
    uRadius.value = radius;
    uWidth.value = width;
    uShown.value = shown;
    uStrength.value = hit ? Math.min(1, Math.max(0, (after - 0.8) * 5)) * 0.8 : after > 0 ? 0.8 : 1;
    /* As far as a dot moves in a thirtieth of a second, which is how a camera would see it. */
    uStreak.value = Math.min(54, Math.max(0, (speed * Math.PI * 2 * radius) / 30 - 3));
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
