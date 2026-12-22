import { InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial, DynamicDrawUsage } from "three";
import { crowd, lapSpeed } from "./opening.ts";
import { random } from "./random.ts";
import type { Tone } from "./tone.ts";
import type { Track } from "./track.ts";

/* After the collision this share of the particles keeps moving slowly from one entry to the next. */
const AFTER = 0.045;
const AFTER_SPEED = 0.035;

/*
 * The particles in the beam: small dots, half going each way round. There are
 * more of them, and they go faster, as the energy rises, until each is a streak.
 */
export class Swarm {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly seeds: Float32Array;
  private readonly spots: InstancedBufferAttribute;
  private readonly looks: InstancedBufferAttribute;
  private lap = 0;

  constructor(private readonly count: number, tone: Tone) {
    const next = random(41);
    this.seeds = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) this.seeds.set([next(), (next() + next() + next()) / 1.5 - 1, 0.86 + next() * 0.28], i * 3);
    const plane = new PlaneGeometry(1, 1);
    const geometry = new InstancedBufferGeometry();
    geometry.index = plane.index;
    geometry.setAttribute("position", plane.attributes.position);
    this.spots = new InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
    this.looks = new InstancedBufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
    geometry.setAttribute("aSpot", this.spots);
    geometry.setAttribute("aLook", this.looks);
    geometry.instanceCount = 0;
    this.mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: tone.blending,
        uniforms: { uInk: { value: tone.ink("#ffffff") } },
        /* A quad around a dot of radius r that has been drawn out to a length behind it. */
        vertexShader: `attribute vec4 aSpot; attribute vec3 aLook; varying vec2 vAt; varying vec3 vLook;
          void main() {
            float r = aLook.x + 1.0; vLook = aLook;
            vAt = vec2(position.x * (aLook.y + 2.0 * r), position.y * 2.0 * r);
            vec2 w = aSpot.xy + aSpot.zw * (vAt.x - aLook.y * 0.5) + vec2(-aSpot.w, aSpot.z) * vAt.y;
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
   * `width` is the room for the beam in pixels to either side of the middle.
   * `after` goes from 0 before the collision to 1 when all is calm again.
   */
  update(track: Track, dt: number, energy: number, after: number, width: number) {
    const hit = after > 0 && after < 1;
    const speed = after > 0 ? AFTER_SPEED : lapSpeed(energy);
    this.lap += speed * dt;
    const share = after > 0 ? (after > 0.8 ? AFTER : 0) : crowd(energy);
    const strength = hit ? Math.min(1, Math.max(0, (after - 0.8) * 5)) * 0.8 : after > 0 ? 0.8 : 1;
    const shown = Math.min(this.count, energy > 0 ? Math.max(3, share * this.count) : 0) * (hit && after <= 0.8 ? 0 : 1);
    this.mesh.geometry.instanceCount = Math.ceil(shown);
    this.mesh.visible = shown > 0;
    if (!this.mesh.visible) return;

    const pixels = speed * track.length;
    /* As far as a dot moves in a thirtieth of a second, which is how a camera would see it. */
    const streak = Math.min(54, Math.max(0, pixels / 30 - 3));
    const spot = { x: 0, y: 0, hx: 0, hy: 0 };
    for (let i = 0; i < shown; i++) {
      const [phase, lane, pace] = [this.seeds[i * 3], this.seeds[i * 3 + 1], this.seeds[i * 3 + 2]];
      const way = i % 2 ? 1 : -1;
      track.at(phase + way * this.lap * pace, spot);
      const off = (lane * 0.8 + way * 0.2) * width;
      /* Page y runs down, the scene's up. */
      this.spots.setXYZW(i, spot.x - spot.hy * off, -(spot.y + spot.hx * off), spot.hx * way, -spot.hy * way);
      const newest = Math.min(1, shown - i);
      this.looks.setXYZ(i, 1.35 + pace * 0.35, streak * pace, strength * newest * (0.65 + 0.35 * (1 - Math.abs(lane))));
    }
    this.spots.needsUpdate = this.looks.needsUpdate = true;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
