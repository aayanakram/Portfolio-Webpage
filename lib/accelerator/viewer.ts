import { MathUtils, PerspectiveCamera, Raycaster, Scene, Vector2, Vector3, type Group, type Mesh, type WebGLRenderer } from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { Dress, Shot } from "./dress/index.ts";
import { clearance, comesApart, ease, farthest, fitDistance, NEAREST } from "./explode.ts";
import type { ObjectModel, Part } from "./model.ts";
import { viewOf, type View } from "./views.ts";

const FOV = 26;
const EXPLODE_SECONDS = 1.15;
/* How fast an object turns by itself: 1 is once round in a minute. */
const TURNING = 1.1;
/* Movement in pixels up to which a press still counts as a tap. */
const TAP = 6;

/* Room kept free for the buttons, in pixels, so that the object is centred in what is left. */
const ROOM = { top: 8, bottom: 68 };

/*
 * The view of one object: turn, move and zoom within limits. Some name the part
 * under the pointer, and some come apart and back together by themselves.
 */
export class Viewer {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(FOV, 1, 0.01, 60);
  private readonly controls: OrbitControls;
  private model: ObjectModel | null = null;
  private dress: Dress | null = null;
  private start: View = viewOf("");
  /* Whether anything moves by itself, and for how long it has. */
  private playing: boolean;
  private asked = false;
  private moved = 0;
  /* Seconds for which the object may still move, although paused, because the visitor has just worked one of its parts. */
  private awake = 0;
  private reveal = 1;
  private touched = false;
  /* When the visitor last did something here. */
  private used = -Infinity;
  private width = 1;
  private height = 1;
  private homing = false;
  /* The side to which an object that sways is turning. */
  private heading = 1;
  private readonly push = { turn: 0, tilt: 0, zoom: 0 };
  private readonly pointer = { at: new Vector2(), over: false, moved: false, down: null as Vector2 | null };
  /* Seconds since the part under the pointer was last looked up. */
  private looked = 0;
  private readonly ray = new Raycaster();
  /* A part chosen by tapping it or by moving to it with the keyboard. */
  private chosen: Part | null = null;
  private hovered: Part | null = null;
  private readonly stop = new AbortController();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    /* The element that carries the part's name. */
    private readonly tag: HTMLElement,
    private readonly calm: boolean
  ) {
    this.playing = !calm;
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enabled = false;
    Object.assign(this.controls, {
      enableDamping: !calm,
      dampingFactor: 0.09,
      rotateSpeed: 0.85,
      zoomSpeed: 0.8,
      minPolarAngle: 0.02,
      maxPolarAngle: Math.PI - 0.02,
    });
    const on = <K extends keyof HTMLElementEventMap>(type: K, listener: (event: HTMLElementEventMap[K]) => void) =>
      canvas.addEventListener(type, listener, { signal: this.stop.signal });
    on("pointerdown", (event) => {
      this.touch();
      /* OrbitControls gives a pinch's place from the top of the page, not of the screen, so only a mouse zooms to its pointer. */
      this.controls.zoomToCursor = event.pointerType === "mouse";
      this.pointer.down = event.isPrimary ? new Vector2(event.clientX, event.clientY) : null;
      if (event.pointerType === "mouse") this.pointer.over = false;
    });
    on("pointermove", (event) => {
      this.used = performance.now();
      this.pointer.moved = true;
      if (event.pointerType !== "mouse" || event.buttons) return;
      this.place(event);
      this.pointer.over = true;
      this.chosen = null;
    });
    on("pointerup", (event) => {
      const { down } = this.pointer;
      this.pointer.down = null;
      this.place(event);
      const mouse = event.pointerType === "mouse";
      if (mouse) this.pointer.over = true;
      if (!down || event.button !== 0 || down.distanceTo(new Vector2(event.clientX, event.clientY)) >= TAP) return;
      const hit = this.atPointer();
      const worked = hit !== null && this.work(hit.part, hit.mesh);
      if (mouse) return;
      this.chosen = hit === null || (hit.part === this.chosen && !worked) ? null : hit.part;
    });
    on("pointercancel", () => (this.pointer.down = null));
    on("pointerleave", () => (this.pointer.over = false));
    canvas.addEventListener(
      "wheel",
      () => {
        this.touch();
        this.controls.zoomToCursor = true;
      },
      /* Before the controls handle the same event. */
      { signal: this.stop.signal, passive: true, capture: true }
    );
  }

  private work(part: Part, mesh: Mesh | null) {
    const worked = this.dress?.press?.(part, mesh) ?? false;
    if (worked) this.awake = 1.5;
    return worked;
  }

  private place(event: PointerEvent) {
    const box = this.canvas.getBoundingClientRect();
    this.pointer.at.set(event.clientX - box.left, event.clientY - box.top);
  }

  /* The visitor has taken over, so stop turning by itself and drop any glide. */
  private touch() {
    this.used = performance.now();
    this.touched = true;
    if (this.homing) this.stopPush();
  }

  open(model: ObjectModel, dress: Dress, lights: Group) {
    this.close();
    this.model = model;
    this.dress = dress;
    this.start = viewOf(model.id);
    this.moved = this.awake = 0;
    this.heading = 1;
    this.controls.autoRotateSpeed = TURNING;
    this.reveal = this.calm ? 1 : 0;
    model.setExplode(0);
    model.setReveal(this.reveal || 0.002);
    model.root.position.set(0, 0, 0);
    model.root.rotation.set(0, 0, 0);
    model.root.scale.setScalar(1);
    this.scene.add(model.root, lights);
    lights.position.set(0, 0, 0);
    dress.enter?.();
    this.home();
    this.touched = false;
    this.controls.enabled = true;
  }

  /* Hands the object back, assembled. */
  close() {
    const model = this.model;
    this.name(null);
    this.chosen = this.hovered = null;
    this.model = this.dress = null;
    this.controls.enabled = false;
    this.canvas.style.cursor = "";
    if (!model) return;
    model.setExplode(0);
    model.root.removeFromParent();
  }

  play(on: boolean) {
    this.playing = on;
    this.asked = true;
  }

  /* Back to how it was at first, for the next time that the window opens. */
  rest() {
    this.close();
    this.playing = !this.calm;
    this.asked = this.pointer.over = false;
    this.pointer.down = null;
    this.clock = 0;
  }

  /* The visitor is moving something, or has just done so. */
  get busy() {
    return performance.now() - this.used < 800;
  }

  /* Glides back to the starting view. */
  reset() {
    this.touch();
    /* An object that chooses its own view goes on doing so. */
    if (this.dress?.shot) {
      this.stopGlide();
      this.touched = false;
      return;
    }
    if (this.calm) return this.home();
    this.stopGlide();
    const offset = this.camera.position.clone().sub(this.controls.target);
    const turn = this.start.turn - Math.atan2(offset.x, offset.z);
    this.push.turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    this.push.tilt = this.start.tilt - Math.acos(offset.y / offset.length());
    this.push.zoom = Math.log(this.fit() / offset.length());
    this.homing = true;
  }

  choose(index: number | null) {
    this.chosen = index === null ? null : (this.model?.parts[index] ?? null);
    if (this.chosen) this.pointer.over = false;
  }

  /* Keyboard steps, in radians for turn and tilt and in powers of e for zoom. */
  nudge(step: Partial<{ turn: number; tilt: number; zoom: number }>) {
    this.touch();
    this.push.turn += step.turn ?? 0;
    this.push.tilt += step.tilt ?? 0;
    this.push.zoom += step.zoom ?? 0;
  }

  resize(width: number, height: number) {
    const before = this.fit();
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.reframe(before);
  }

  /* Changes the distance as the fitted distance has changed, so that the framing stays the same. */
  private reframe(before: number) {
    const { position } = this.camera;
    const { target } = this.controls;
    position.sub(target).multiplyScalar(this.fit() / before).add(target);
  }

  /* Half the object's size as it is now, between assembled and pulled apart. */
  private size() {
    const { model } = this;
    return model ? model.half.clone().lerp(model.halfApart, ease(model.amount)) : new Vector3(1, 1, 1);
  }

  /* Distance that frames the object in the part of the canvas that no panel covers. */
  private fit() {
    const height = Math.max(120, this.height - ROOM.bottom - ROOM.top);
    const fov = (Math.atan(Math.tan((FOV * Math.PI) / 360) * (height / this.height)) * 360) / Math.PI;
    return fitDistance(this.size().toArray(), this.start.tilt, fov, this.width / height) * (this.start.away ?? 1);
  }

  /* Jumps to the starting view. */
  private home() {
    this.stopPush();
    this.stopGlide();
    this.controls.target.set(0, 0, 0);
    this.camera.position.setFromSphericalCoords(this.fit(), this.start.tilt, this.start.turn);
    this.controls.minDistance = 0;
    this.controls.maxDistance = Infinity;
    this.controls.update();
  }

  /* Ends any movement that the controls are still smoothing out. */
  private stopGlide() {
    this.controls.enableDamping = false;
    this.controls.update();
    this.controls.enableDamping = !this.calm;
  }

  private stopPush() {
    this.push.turn = this.push.tilt = this.push.zoom = 0;
    this.homing = false;
  }

  /* `time` stands still in the object, as everything else does, while the movement is paused. */
  private clock = 0;

  tick(dt: number, lights: Group) {
    const { model, camera, controls } = this;
    if (model) {
      const step = this.playing ? dt : 0;
      this.moved += step;
      this.clock += step;
      const apart = this.start.apart && comesApart(this.moved) ? 1 : 0;
      const change = step / EXPLODE_SECONDS;
      const amount = model.amount + Math.max(-change, Math.min(change, apart - model.amount));
      if (amount !== model.amount) {
        const before = this.fit();
        model.setExplode(amount);
        this.reframe(before);
      }
      if (this.reveal < 1) {
        this.reveal = Math.min(1, this.reveal + dt / 0.8);
        model.setReveal(this.reveal);
        if (this.reveal === 1) this.dress?.greet?.();
      }
      const live = this.playing || this.awake > 0 ? dt : 0;
      this.awake = Math.max(0, this.awake - dt);
      this.dress?.tick(this.clock, live, { explode: ease(model.amount), reveal: this.reveal, calm: this.calm && !this.asked });
    }
    this.steer(dt);

    camera.aspect = this.width / this.height;
    camera.setViewOffset(this.width, this.height, 0, (ROOM.bottom - ROOM.top) / 2, this.width, this.height);
    const distance = camera.position.distanceTo(controls.target);
    /* As far out as the object allows, or print that lies on a surface flickers. */
    camera.near = this.shot() ? distance * 0.04 : Math.max(0.004, Math.min(0.1, distance * 0.05), camera.position.length() - this.size().length() * 1.6);
    camera.updateProjectionMatrix();

    const facing = controls.getAzimuthalAngle();
    lights.rotation.y = facing;
    this.scene.environmentRotation.y = facing;
    this.point(dt);
  }

  private shot(): Shot | undefined {
    return this.dress?.shot?.(this.calm && !this.asked);
  }

  /* Goes where the object wants to be seen from, until the visitor takes over. */
  private follow(shot: Shot, dt: number) {
    const { camera, controls } = this;
    const share = this.calm ? 1 : 1 - Math.exp(-dt * 6);
    const offset = camera.position.clone().sub(controls.target);
    const [distance, tilt, turn] = [offset.length(), Math.acos(offset.y / offset.length()), Math.atan2(offset.x, offset.z)];
    const away = shot.turn - turn;
    controls.target.lerp(new Vector3(...shot.target), share);
    offset.setFromSphericalCoords(
      MathUtils.lerp(distance, MathUtils.lerp(this.fit(), shot.distance, shot.wide), share),
      MathUtils.lerp(tilt, shot.tilt, share),
      turn + Math.atan2(Math.sin(away), Math.cos(away)) * share
    );
    camera.position.copy(controls.target).add(offset);
    controls.minDistance = 0;
    controls.maxDistance = Infinity;
    controls.autoRotate = false;
    controls.update(dt);
  }

  private steer(dt: number) {
    const { camera, controls, push } = this;
    const shot = this.shot();
    if (shot && !this.touched) return this.follow(shot, dt);
    const ease_ = this.calm ? 1 : Math.min(1, dt * 9);
    const offset = camera.position.clone().sub(controls.target);
    if (push.turn || push.tilt || push.zoom) {
      const share = { turn: push.turn * ease_, tilt: push.tilt * ease_, zoom: push.zoom * ease_ };
      const radius = offset.length() * Math.exp(share.zoom);
      const tilt = Math.min(Math.PI - 0.02, Math.max(0.02, Math.acos(offset.y / offset.length()) + share.tilt));
      offset.setFromSphericalCoords(radius, tilt, Math.atan2(offset.x, offset.z) + share.turn);
      camera.position.copy(controls.target).add(offset);
      for (const key of ["turn", "tilt", "zoom"] as const) push[key] = Math.abs(push[key]) < 1e-3 ? 0 : push[key] - share[key];
    }

    if (this.homing) {
      controls.target.multiplyScalar(1 - ease_);
      camera.position.copy(controls.target).add(offset);
      if (!push.turn && !push.tilt && !push.zoom && controls.target.length() < 1e-3) this.homing = false;
    }

    const fit = this.fit();
    const max = Math.max(farthest(fit), shot ? shot.distance * 1.4 : 0);
    /* Apart, there is room between the parts, so the camera may come further in. */
    const solid = 1 - 0.7 * ease(this.model?.amount ?? 0);
    const half = (this.model?.half ?? offset).toArray().map((h) => h * solid);
    const inside = clearance(controls.target.toArray(), offset.clone().normalize().toArray(), half);
    controls.minDistance = Math.min(max * 0.5, inside + NEAREST);
    controls.maxDistance = max;
    controls.autoRotate = !this.touched && this.playing;
    if (this.start.sway && controls.autoRotate) {
      const aside = controls.getAzimuthalAngle() - this.start.turn;
      if (Math.abs(aside) > this.start.sway) this.heading = Math.sign(aside);
      controls.autoRotateSpeed = MathUtils.lerp(controls.autoRotateSpeed, TURNING * this.heading, Math.min(1, dt));
    }
    controls.update(dt);

    /* The view can be moved off the object, but never lose it; zoomed right out, it returns to the middle. */
    const out = Math.min(1, Math.max(0, (camera.position.distanceTo(controls.target) - fit) / (max - fit)));
    const size = this.size();
    const distance = camera.position.distanceTo(controls.target);
    let reach = size.length() * (1.1 - 0.95 * out);
    /* A scene round the object may be looked at beside it, but not from close by. */
    if (shot) reach += Math.hypot(...shot.target) * MathUtils.smoothstep(distance, fit * 0.7, Math.max(fit, shot.distance));
    const target = controls.target.clone().clampLength(0, reach);
    /* From close by, only what is on the object, or a zoom towards the empty space beside it would end there. */
    const room = size.multiplyScalar(1 + 3 * MathUtils.smoothstep(distance, fit * 0.3, fit * 0.9));
    target.clamp(room.clone().negate(), room);
    camera.position.add(target).sub(controls.target);
    controls.target.copy(target);
  }

  /* Works a part that does something, such as a switch, from the keyboard. */
  press(index: number) {
    const part = this.model?.parts[index];
    if (part) this.work(part, null);
  }

  private atPointer() {
    if (!this.model) return null;
    const { at } = this.pointer;
    this.camera.updateMatrixWorld();
    this.ray.setFromCamera(new Vector2((at.x / this.width) * 2 - 1, 1 - (at.y / this.height) * 2), this.camera);
    this.ray.near = this.camera.near;
    this.model.root.updateMatrixWorld(true);
    return this.model.pick(this.ray);
  }

  /* Under a pointer that rests, only what moves by itself can change. So that is looked up less often. */
  private point(dt: number) {
    const { names, press } = this.start;
    if (!names && !press) return;
    const { pointer } = this;
    this.looked += dt;
    if (!pointer.over || pointer.down) this.hovered = null;
    else if (pointer.moved || this.looked > 0.1) {
      this.hovered = this.atPointer()?.part ?? null;
      pointer.moved = false;
      this.looked = 0;
    }
    if (press) this.canvas.style.cursor = press.includes(this.hovered?.tag ?? "") ? "pointer" : "";
    if (names) this.name(this.chosen ?? this.hovered);
  }

  private name(part: Part | null) {
    const { tag, model } = this;
    model?.highlight(part);
    if (!part || !model) {
      tag.hidden = true;
      return;
    }
    if (tag.textContent !== part.label) tag.textContent = part.label;
    tag.hidden = false;
    let { x, y } = this.pointer.at;
    if (part === this.chosen) {
      const middle = model.middleOf(part).project(this.camera);
      x = ((middle.x + 1) / 2) * this.width;
      y = ((1 - middle.y) / 2) * this.height;
    }
    const { offsetWidth, offsetHeight } = tag;
    x = Math.min(this.width - offsetWidth - 8, Math.max(8, x + 16));
    y = Math.min(this.height - offsetHeight - 8, Math.max(8, y - offsetHeight - 10));
    tag.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }

  render(renderer: WebGLRenderer) {
    renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.stop.abort();
    this.close();
    this.controls.dispose();
  }
}
