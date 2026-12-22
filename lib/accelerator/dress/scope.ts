/*
 * The laptop's display: a still air traffic control picture, as on a real
 * controller's screen, with drones in place of airliners. Everything is in
 * millimetres from the top left corner of a display of 326 by 206.
 */
type At = [x: number, y: number];

const GROUND = "#020305";
const GREEN = "#93b98b";
const AMBER = "#d9b17c";
const MAP = "#cfd3d8";
const RING = "#46526f";
const SMEAR = "#6b7d72";

/* The radar, the runways beside it, and the way that the approach to them runs. */
const RADAR: At = [180, 112];
const APPROACH = (-5 * Math.PI) / 180;
const RINGS = [44, 88, 132];
/* Where the sweep stands, and how far its afterglow reaches back. */
const SWEEP = (-52 * Math.PI) / 180;
const GLOW = 0.95;

/* Drones: where they are, the way they fly (in degrees, 0 to the right and 90 down), which way the tag lies, and its two rows: name, then height in metres and speed in metres a second. */
const DRONES: [x: number, y: number, way: number, tag: At, name: string, data: string][] = [
  [63, 57, 24, [-1, -1], "UAV01", "120 15"],
  [156, 38, 128, [1, -1], "UAV08", "055 21"],
  [122, 84, 40, [1, -1], "UAV05", "067 28"],
  [88, 119, 340, [1, -1], "UAV14", "090 26"],
  [38, 160, 282, [1, -1], "UAV02", "111 29"],
  [143, 150, 288, [1, 1], "UAV11", "049 25"],
  [249, 71, 200, [1, -1], "UAV07", "045 22"],
  [231, 131, 187, [1, 1], "UAV16", "022 18"],
  [284, 158, 236, [-1, 1], "UAV03", "038 18"],
];
/* The one that the controller has picked. */
const PICKED = "UAV05";

export function paintScope(c: CanvasRenderingContext2D, w: number, h: number) {
  const line = (...points: At[]) => {
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  };
  const stroke = (color: string, width: number, dash: number[] = []) => {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.setLineDash(dash);
    c.stroke();
    c.setLineDash([]);
  };
  const from = ([x, y]: At, angle: number, far: number): At => [x + Math.cos(angle) * far, y + Math.sin(angle) * far];

  c.fillStyle = GROUND;
  c.fillRect(0, 0, w, h);
  c.lineJoin = "round";
  c.lineCap = "butt";

  /* The sweep's afterglow: a slice that fades away behind its edge. */
  const reach = 260;
  const glow = c.createConicGradient(SWEEP - GLOW, ...RADAR);
  const share = GLOW / (2 * Math.PI);
  glow.addColorStop(0, "rgb(147 185 139 / 0)");
  glow.addColorStop(share * 0.6, "rgb(147 185 139 / 0.07)");
  glow.addColorStop(share, "rgb(147 185 139 / 0.24)");
  glow.addColorStop(Math.min(1, share + 0.0001), "rgb(147 185 139 / 0)");
  c.fillStyle = glow;
  c.fillRect(0, 0, w, h);
  line(RADAR, from(RADAR, SWEEP, reach));
  stroke("rgb(178 206 170 / 0.75)", 0.9);

  /* Range rings, with a mark at every ten degrees on the middle one. */
  for (const radius of RINGS) {
    c.beginPath();
    c.arc(...RADAR, radius, 0, 7);
    stroke(RING, 0.9);
  }
  for (let i = 0; i < 36; i++) {
    const angle = (i * Math.PI) / 18;
    line(from(RADAR, angle, RINGS[1]), from(RADAR, angle, RINGS[1] + (i % 3 ? 2.2 : 4.4)));
    stroke(RING, 0.9);
  }

  /* The map: airways and the edges of sectors. */
  const LONG = [13, 5];
  c.globalAlpha = 0.82;
  for (const path of [
    [[-4, 86], [92, 70], [174, 47], [330, 34]],
    [[-4, 190], [110, 172], [214, 178], [330, 160]],
    [[214, -4], [207, 58], [212, 206]],
    [[-4, 104], [70, 150], [118, 210]],
  ] as At[][]) {
    line(...path);
    stroke(MAP, 0.95, LONG);
  }
  for (const path of [
    [[70, -4], [128, 48], [112, 60]],
    [[246, -4], [222, 32], [196, 54]],
    [[326, 96], [300, 206]],
    [[16, 22], [32, 30], [46, 24]],
    [[216, 184], [234, 200], [264, 194], [278, 206]],
    [[134, 206], [160, 184], [176, 192]],
  ] as At[][]) {
    line(...path);
    stroke(MAP, 0.95);
  }

  /* The approach: two rows of thick dashes to the runways, three short bars. */
  for (const side of [-1, 1]) {
    const start = from(from(RADAR, APPROACH, 10), APPROACH + Math.PI / 2, side * 2.6);
    line(start, from(start, APPROACH, 150));
    stroke(MAP, 2.3, [4.4, 1.9]);
  }
  c.globalAlpha = 1;
  for (const row of [-1, 0, 1]) {
    const start = from(from(RADAR, APPROACH, -7), APPROACH + Math.PI / 2, row * 4);
    line(start, from(start, APPROACH, 12));
    stroke("#ffffff", 1.7);
  }

  /* Beacons with four points, diamonds, heights to stay above, and a circled dot. */
  for (const [x, y] of [[96, 40], [52, 92], [136, 116], [150, 184], [270, 118]] as At[]) {
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const [px, py] = from([x, y], (i * Math.PI) / 4, i % 2 ? 1.9 : 6);
      if (i) c.lineTo(px, py);
      else c.moveTo(px, py);
    }
    c.closePath();
    stroke("#eef0f3", 1);
  }
  for (const [x, y] of [[106, 184], [262, 146], [308, 74], [20, 128]] as At[]) {
    line([x - 2.8, y], [x, y - 2.8], [x + 2.8, y], [x, y + 2.8]);
    c.closePath();
    stroke(MAP, 0.95);
  }
  for (const [x, y] of [[238, 18], [230, 46], [190, 74], [238, 98], [282, 24], [22, 60]] as At[]) {
    line([x - 2.4, y + 3], [x, y - 3], [x + 2.4, y + 3]);
    stroke(MAP, 0.95);
  }
  c.beginPath();
  c.arc(196, 84, 4, 0, 7);
  stroke(MAP, 0.95);
  c.beginPath();
  c.arc(196, 84, 1, 0, 7);
  c.fillStyle = MAP;
  c.fill();

  for (const [x, y, way, tag, name, data] of DRONES) {
    const at: At = [x, y];
    const angle = (way * Math.PI) / 180;
    const color = name === PICKED ? AMBER : GREEN;

    /* Where it was on the last turns of the radar, and the echo itself, lying across the beam. */
    c.fillStyle = SMEAR;
    for (let i = 5; i > 0; i--) {
      c.globalAlpha = 0.75 - i * 0.12;
      c.beginPath();
      c.arc(...from(at, angle, -i * 4.2), 1.35, 0, 7);
      c.fill();
    }
    c.save();
    c.translate(x, y);
    c.rotate(Math.atan2(y - RADAR[1], x - RADAR[0]) + Math.PI / 2);
    c.globalAlpha = 0.85;
    c.beginPath();
    c.ellipse(0, 0, 5.6, 2.3, 0, 0, 7);
    c.fill();
    c.restore();
    c.globalAlpha = 1;

    /* Where it will be shortly. */
    line(from(at, angle, 3), from(at, angle, 15));
    stroke(color, 1.1);
    c.fillStyle = color;
    c.fillRect(x - 2, y - 2, 4, 4);
    c.fillStyle = GROUND;
    c.fillRect(x - 0.8, y - 0.8, 1.6, 1.6);

    if (name === PICKED) {
      for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        line([x + sx * 7.5, y + sy * 3.6], [x + sx * 7.5, y + sy * 7.5], [x + sx * 3.6, y + sy * 7.5]);
        stroke(color, 1.3);
      }
    }

    /* The tag at the end of its line. */
    const gap = name === PICKED ? 9.5 : 3.6;
    const end: At = [x + tag[0] * 14, y + tag[1] * 14];
    line([x + tag[0] * gap, y + tag[1] * gap], end);
    stroke(color, 1);
    c.font = "700 8.6px ui-monospace, Consolas, Menlo, monospace";
    c.textAlign = tag[0] > 0 ? "left" : "right";
    c.textBaseline = "alphabetic";
    const [tx, ty] = [end[0] + tag[0] * 1.6, end[1] + (tag[1] > 0 ? 6 : -4)];
    [name, data].forEach((text, row) => {
      /* The map does not run through the letters. */
      const wide = c.measureText(text).width + 2;
      c.fillStyle = GROUND;
      c.fillRect(tag[0] > 0 ? tx - 1 : tx - wide + 1, ty + row * 8.4 - 7, wide, 8.4);
      c.fillStyle = color;
      c.fillText(text, tx, ty + row * 8.4);
    });
  }
}
