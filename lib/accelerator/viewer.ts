import { PerspectiveCamera, Raycaster, Scene, Vector2, Vector3, type Group, type WebGLRenderer } from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { Dress } from "./dress/index.ts";
import { clearance, ease, farthest, fitDistance, NEAREST } from "./explode.ts";
import type { ObjectModel, Part } from "./model.ts";

const FOV = 26;
const START = { turn: 0.62, tilt: 1.16 };
const EXPLODE_SECONDS = 1.15;
/* Movement in pixels up to which a press still counts as a tap. */
const TAP = 6;

export type Insets = { top: number; right: number; bottom: number };

/*
 * The full-screen view of one object: turn, move and zoom within limits, pull
 * apart, and name the part under the pointer.
 */
export class Viewer {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(FOV, 1, 0.01, 60);
  private readonly controls: OrbitControls;
  private model: ObjectModel | null = null;
  private dress: Dress | null = null;
  private wantApart = 0;
  private reveal = 1;
  private touched = false;
  private width = 1;
  private height = 1;
  private readonly inset: Insets = { top: 0, right: 0, bottom: 0 };
  private wantInset: Insets = { top: 0, right: 0, bottom: 0 };
  private homing = false;
  private readonly push = { turn: 0, tilt: 0, zoom: 0 };
  private readonly pointer = { at: new Vector2(), over: false, down: null as Vector2 | null };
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
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enabled = false;
    Object.assign(this.controls, {
      enableDamping: !calm,
      dampingFactor: 0.09,
      rotateSpeed: 0.85,
      zoomSpeed: 0.8,
      minPolarAngle: 0.02,
      maxPolarAngle: Math.PI - 0.02,
      autoRotateSpeed: 1.1,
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
      const worked = hit !== null && this.dress?.press?.(hit.part, hit.mesh);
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

  private place(event: PointerEvent) {
    const box = this.canvas.getBoundingClientRect();
    this.pointer.at.set(event.clientX - box.left, event.clientY - box.top);
  }

  /* The visitor has taken over, so stop turning by itself and drop any glide. */
  private touch() {
    this.touched = true;
    if (this.homing) this.stopPush();
  }

  open(model: ObjectModel, dress: Dress, lights: Group, appear: boolean) {
    this.close();
    this.model = model;
    this.dress = dress;
    this.wantApart = 0;
    this.reveal = appear && !this.calm ? 0 : 1;
    model.setExplode(0);
    model.setReveal(this.reveal || 0.002);
    model.root.position.set(0, 0, 0);
    model.root.rotation.set(0, 0, 0);
    model.root.scale.setScalar(1);
    this.scene.add(model.root, lights);
    lights.position.set(0, 0, 0);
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
    if (!model) return;
    model.setExplode(0);
    model.root.removeFromParent();
  }

  explode(apart: boolean) {
    this.wantApart = apart ? 1 : 0;
    this.chosen = null;
  }

  /* Glides back to the starting view. */
  reset() {
    this.touch();
    if (this.calm) return this.home();
    this.stopGlide();
    const offset = this.camera.position.clone().sub(this.controls.target);
    const turn = START.turn - Math.atan2(offset.x, offset.z);
    this.push.turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    this.push.tilt = START.tilt - Math.acos(offset.y / offset.length());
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

  /* Room taken by panels, so that the object is centred in what is left. */
  leaveRoom(inset: Insets) {
    this.wantInset = inset;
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
    const width = Math.max(120, this.width - this.inset.right);
    const height = Math.max(120, this.height - this.inset.bottom - this.inset.top);
    const fov = (Math.atan(Math.tan((FOV * Math.PI) / 360) * (height / this.height)) * 360) / Math.PI;
    return fitDistance(this.size().toArray(), START.tilt, fov, width / height);
  }

  /* Jumps to the starting view. */
  private home() {
    this.stopPush();
    this.stopGlide();
    Object.assign(this.inset, this.wantInset);
    this.controls.target.set(0, 0, 0);
    this.camera.position.setFromSphericalCoords(this.fit(), START.tilt, START.turn);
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

  tick(time: number, dt: number, lights: Group) {
    const { model, camera, controls } = this;
    for (const side of ["top", "right", "bottom"] as const) {
      const gap = this.wantInset[side] - this.inset[side];
      this.inset[side] = this.calm || Math.abs(gap) < 0.5 ? this.wantInset[side] : this.inset[side] + gap * Math.min(1, dt * 9);
    }
    if (model) {
      const before = this.fit();
      const step = this.calm ? 1 : dt / EXPLODE_SECONDS;
      const amount = model.amount + Math.max(-step, Math.min(step, this.wantApart - model.amount));
      if (amount !== model.amount) {
        model.setExplode(amount);
        this.reframe(before);
      }
      if (this.reveal < 1) {
        this.reveal = Math.min(1, this.reveal + dt / 0.8);
        model.setReveal(this.reveal);
      }
      this.dress?.tick(time, dt, { explode: ease(model.amount), reveal: this.reveal, calm: this.calm });
    }
    this.steer(dt);

    camera.aspect = this.width / this.height;
    camera.setViewOffset(this.width, this.height, this.inset.right / 2, (this.inset.bottom - this.inset.top) / 2, this.width, this.height);
    const distance = camera.position.distanceTo(controls.target);
    camera.near = Math.max(0.004, Math.min(0.1, distance * 0.05));
    camera.updateProjectionMatrix();

    const facing = controls.getAzimuthalAngle();
    lights.rotation.y = facing;
    this.scene.environmentRotation.y = facing;
    this.point();
  }

  private steer(dt: number) {
    const { camera, controls, push } = this;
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
    const max = farthest(fit);
    /* Apart, there is room between the parts, so the camera may come further in. */
    const solid = 1 - 0.7 * ease(this.model?.amount ?? 0);
    const half = (this.model?.half ?? offset).toArray().map((h) => h * solid);
    const inside = clearance(controls.target.toArray(), offset.clone().normalize().toArray(), half);
    controls.minDistance = Math.min(max * 0.5, inside + NEAREST);
    controls.maxDistance = max;
    controls.autoRotate = !this.touched && !this.calm;
    controls.update(dt);

    /* The view can be moved off the object, but never lose it; zoomed right out, it returns to the middle. */
    const out = Math.min(1, Math.max(0, (camera.position.distanceTo(controls.target) - fit) / (max - fit)));
    const reach = this.size().length() * (1.1 - 0.95 * out);
    const strayed = controls.target.length();
    if (strayed > reach) {
      const back = controls.target.clone().multiplyScalar(reach / strayed - 1);
      controls.target.add(back);
      camera.position.add(back);
    }
  }

  /* Works a part that does something, such as a switch, from the keyboard. */
  press(index: number) {
    const part = this.model?.parts[index];
    if (part) this.dress?.press?.(part, null);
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

  private point() {
    const { pointer } = this;
    if (!pointer.over || pointer.down) this.hovered = null;
    else this.hovered = this.atPointer()?.part ?? null;
    this.name(this.chosen ?? this.hovered);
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
