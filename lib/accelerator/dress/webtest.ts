import { Vector3 } from "three";
import type { ObjectModel } from "../model.ts";
import { AMBER, BEAM, VIOLET } from "../materials.ts";
import type { Dress, Size } from "./index.ts";
import { chance, Extras, lamp, Screen, smooth, X } from "./kit.ts";

type Box = [x: number, y: number, width: number, height: number];
/* What is tested, and where on the drawn website it is. */
const CHECKS: { name: string; at: Box }[] = [
  { name: "Encryption", at: [62, 27, 128, 14] },
  { name: "Access control", at: [306, 53, 52, 15] },
  { name: "Login and sessions", at: [226, 82, 132, 94] },
  { name: "Form inputs", at: [32, 142, 150, 18] },
  { name: "File uploads", at: [32, 196, 100, 100] },
  { name: "AI assistant", at: [262, 226, 96, 70] },
];
const EACH = 2.3;
const REST = 3;
/* The shield's middle, and the way out from its front. */
const SHIELD = new Vector3(232, -118, 130);
const OUT = new Vector3(-Math.sin((16 * Math.PI) / 180), -Math.cos((16 * Math.PI) / 180), 0);
const REQUESTS = 9;

/* A website under test, one check after another, with a shield that lets ordinary requests through and stops the others. */
export function webtest(model: ObjectModel, size: Size): Dress {
  const [monitor] = model.tagged("monitor");
  const screen = new Screen(model, monitor, [597, 336], size === "small" ? 1.2 : 2.6, (mesh) => {
    mesh.rotateOnAxis(X, Math.PI / 2);
    mesh.position.set(0, 0.05, 333);
  });
  const extras = new Extras(model);
  const good = extras.beads(REQUESTS, BEAM);
  const bad = extras.beads(REQUESTS, AMBER);
  const ripple = extras.ring(0.9, 1, AMBER);
  ripple.mesh.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), OUT);
  const keyhole = lamp(model, "keyhole");
  const side = new Vector3(OUT.y, -OUT.x, 0);
  const at = new Vector3();
  let drawn = -1;

  return {
    tick(time, _dt, { explode, reveal, calm }) {
      const shown = extras.fade(reveal, explode);
      screen.fade(reveal);
      let hit = 0;
      for (let i = 0; i < REQUESTS; i++) {
        const life = calm ? i / REQUESTS : time * 0.26 + i / REQUESTS;
        const age = life % 1;
        const which = i + REQUESTS * Math.floor(life);
        const harmful = which % 3 === 0;
        /* The shield is at 0; ordinary requests go on to the screen behind it. */
        const way = harmful ? Math.min(0, age * 1.7 - 1) : age * 1.7 - 1;
        at.copy(SHIELD)
          .addScaledVector(OUT, way < 0 ? -way * 170 : -way * 160)
          .addScaledVector(side, (chance(which) - 0.5) * 70);
        at.z += (chance(which + 0.5) - 0.5) * 80;
        const width = 5 * Math.min(1, age * 8) * (harmful ? 1 - smooth(0.6, 0.72, age) : 1 - smooth(0.88, 1, age));
        good(i, at, harmful ? 0 : width);
        bad(i, at, harmful ? width : 0);
        const struck = harmful ? (age - 0.59) / 0.2 : -1;
        if (struck > 0 && struck < 1) {
          hit = 1 - struck;
          ripple.mesh.position.copy(at).addScaledVector(OUT, 7);
          ripple.mesh.scale.setScalar(6 + struck * 34);
        }
      }
      ripple.material.opacity = calm ? 0 : shown * hit;
      keyhole.forEach((light) => light(1 + hit * 1.6));

      const frame = calm ? 0 : Math.floor(time * (size === "small" ? 12 : 24));
      if (frame === drawn) return;
      drawn = frame;
      screen.draw((c, w, h) => paint(c, w, h, calm ? EACH * 3.6 : time));
    },
  };
}

function paint(c: CanvasRenderingContext2D, w: number, h: number, time: number) {
  const beat = (time % (EACH * CHECKS.length + REST)) / EACH;
  const now = Math.floor(beat);
  const fill = (color: string, [x, y, width, height]: Box, corner = 4) => {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x, y, width, height, corner);
    c.fill();
  };
  const write = (text: string, x: number, y: number, size: number, color = "#e6eaf6", weight = 500) => {
    c.fillStyle = color;
    c.font = `${weight} ${size}px Inter, system-ui, sans-serif`;
    c.fillText(text, x, y);
  };
  c.fillStyle = "#070a15";
  c.fillRect(0, 0, w, h);

  /* The website, drawn as plain blocks. */
  fill("#1a2138", [18, 20, 354, 298], 8);
  fill("#0f1528", [62, 27, 128, 14], 7);
  for (const x of [30, 40, 50]) fill("#46517a", [x - 2.5, 31.5, 5, 5], 3);
  write("https://", 82, 37.4, 8.6, "#aab4d4");
  c.strokeStyle = "#8fa2dc";
  c.lineWidth = 1.4;
  c.beginPath();
  c.arc(72, 32.6, 2.2, Math.PI, 0);
  c.stroke();
  fill("#8fa2dc", [69, 32.6, 6, 5], 1);
  fill("#e4e7ef", [18, 47, 354, 250], 0);
  fill("#e4e7ef", [18, 260, 354, 58], 8);
  fill("#28406f", [32, 56, 26, 9], 2);
  for (const x of [196, 230, 264]) fill("#a5adbf", [x, 58, 24, 5], 2);
  fill("#28406f", [306, 53, 52, 15], 4);
  fill("#dfe4f2", [318, 58, 28, 5], 2);
  fill("#3a4660", [32, 84, 150, 12], 3);
  fill("#3a4660", [32, 101, 108, 12], 3);
  for (const [y, long] of [[121, 168], [130, 140]]) fill("#a5adbf", [32, y, long, 4.6], 2);
  fill("#ffffff", [32, 142, 150, 18], 4);
  fill("#ffffff", [226, 82, 132, 94], 6);
  fill("#3a4660", [238, 92, 54, 7], 2);
  for (const y of [106, 128]) fill("#e3e7f0", [238, y, 108, 16], 3);
  fill("#6b5296", [238, 151, 108, 16], 4);
  fill("#d9d3ea", [276, 156.5, 32, 5], 2);
  for (const x of [32, 146]) {
    fill("#ffffff", [x, 196, 100, 100], 6);
    fill("#cdd4e4", [x + 10, 206, 80, 46], 4);
    fill("#3a4660", [x + 10, 262, 56, 6], 2);
    fill("#a5adbf", [x + 10, 274, 74, 4.6], 2);
  }
  /* The upload arrow and the assistant's conversation. */
  c.strokeStyle = "#5b6c98";
  c.lineWidth = 3;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(82, 240);
  c.lineTo(82, 218);
  c.moveTo(74, 226);
  c.lineTo(82, 218);
  c.lineTo(90, 226);
  c.stroke();
  fill("#ffffff", [262, 226, 96, 70], 6);
  fill("#28406f", [262, 226, 96, 14], 4);
  fill("#dce1ec", [270, 247, 56, 13], 5);
  fill("#cfc6e4", [294, 266, 56, 13], 5);

  /* What the test types or sends now. */
  const typed = Math.floor(smooth(0.1, 0.7, beat - now) * 12);
  if (now === 2) for (let i = 0; i < typed; i++) fill("#28406f", [244 + i * 8, i < 6 ? 112.5 : 134.5, 3.4, 3.4], 2);
  if (now === 3) write("' OR '1'='1".slice(0, typed), 38, 154.4, 9.6, "#6b3a2a", 600);

  /* The scan over the part under test. */
  const check = CHECKS[now];
  if (check) {
    const [x, y, width, height] = check.at;
    const grow = 4 + 8 * (1 - smooth(0, 0.18, beat - now));
    const box: Box = [x - grow, y - grow, width + grow * 2, height + grow * 2];
    c.strokeStyle = VIOLET;
    c.lineWidth = 3;
    c.beginPath();
    c.roundRect(...box, 7);
    c.stroke();
    const line = y + height * (0.5 - 0.5 * Math.cos((beat - now) * Math.PI * 4));
    const glow = c.createLinearGradient(0, line - 9, 0, line + 1);
    glow.addColorStop(0, "rgba(141, 114, 185, 0)");
    glow.addColorStop(1, "rgba(141, 114, 185, 0.6)");
    c.fillStyle = glow;
    c.fillRect(x - 2, Math.max(y - 2, line - 9), width + 4, Math.min(10, line + 1 - y + 2));
  }

  /* The list of checks. */
  write("Security test", 394, 46, 17, "#ffffff", 600);
  CHECKS.forEach(({ name }, i) => {
    const y = 72 + i * 32;
    if (i === now) fill("#1c2340", [388, y - 13, 191, 28], 6);
    const [cx, cy] = [404, y + 1];
    c.lineWidth = 2.2;
    c.beginPath();
    if (i < now) {
      c.fillStyle = BEAM;
      c.arc(cx, cy, 7.4, 0, 7);
      c.fill();
      c.strokeStyle = "#ffffff";
      c.beginPath();
      c.moveTo(cx - 3.2, cy + 0.2);
      c.lineTo(cx - 0.8, cy + 2.7);
      c.lineTo(cx + 3.6, cy - 2.6);
    } else if (i === now) {
      c.strokeStyle = AMBER;
      c.arc(cx, cy, 6.2, time * 5, time * 5 + 4.4);
    } else {
      c.strokeStyle = "#3f4a6e";
      c.arc(cx, cy, 6.2, 0, 7);
    }
    c.stroke();
    write(name, 420, y + 5.2, 12.4, i > now ? "#8e99ba" : "#eef1fa", i === now ? 600 : 500);
  });
  fill("#1c2340", [394, 272, 180, 7], 4);
  fill(AMBER, [394, 272, Math.max(7, 180 * Math.min(1, beat / CHECKS.length)), 7], 4);
  write(now < CHECKS.length ? "Testing" : "All checks run", 394, 298, 11.4, "#aab4d4");
}
