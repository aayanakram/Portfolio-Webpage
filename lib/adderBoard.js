/*
 * Interactive bench build of the 4-bit ripple-carry adder.
 *
 * What is on the bench:
 *   - a breadboard with two 4-way DIP switches (one for A, one for B) and a
 *     10k pull-down network, two 74LS86 (XOR), two 74LS08 (AND), one 74LS32 (OR) and a
 *     two-digit 7-segment display;
 *   - an Arduino Uno beside it, which powers the board, reads C4 S3 S2 S1 S0
 *     and drives the display.
 * Signals flow right to left: switches, bits 0-1, bits 2-3, carries, display.
 *
 * Wires are routed automatically as straight runs: each net leaves its holes
 * at right angles, runs along its own track beside the chips and crosses the
 * board's centre channel only in the gaps between parts. Tracks are ordered so
 * that wires cross each other as little as possible.
 *
 * Plain JavaScript with no dependencies so the same code runs inside the
 * Next.js site (components/AdderBoard.tsx) and the standalone preview.
 * mountAdderBoard(element) draws everything and returns a cleanup function.
 */

const P = 10; // hole pitch in SVG units
const ROW = { tm: 12, tp: 22, a: 44, b: 54, c: 64, d: 74, e: 84, f: 104, g: 114, h: 124, i: 134, j: 144, bp: 166, bm: 176 };
const CHANNEL = 94;
const BOARD_H = 190;
const TRACK = 3.2; // spacing between parallel wires

/* Where things sit. The Uno is drawn to the same scale as the breadboard. */
const UNO = { x: 35, y: 36, w: 270, h: 210 };
const BOARD = { x: 350, y: 46, cols: 65 };
const colX = (c) => BOARD.x + (c - 1) * P;
const rowY = (r) => BOARD.y + ROW[r];

/*
 * Two 4-way DIP switches, one for A and one for B, with a free column between
 * them. Left to right, so each switch reads as a binary number.
 */
const INPUTS = ["A3", "A2", "A1", "A0", "B3", "B2", "B1", "B0"];
const DIP_COL = 53;
const DIPS = [
  { name: "A", col: DIP_COL },
  { name: "B", col: DIP_COL + 5 },
];
const dipCol = (k) => DIPS[k >> 2].col + (k & 3);
/* One 10-pin pull-down network runs under both switches; its last pin is the common one. */
const SIP_END = dipCol(7) + 1;

/*
 * Each gate is [input, input, output]; null is an unused gate. Bit 0 is a half
 * adder, bits 1 to 3 are full adders. The XOR and AND chip of each pair of bits
 * sit next to each other so the A and B wires stay short, and the gates fed by
 * the switches use the pins on the switch side of the board.
 */
const CHIPS = [
  { id: "U1", part: "74LS86", kind: "XOR", col: 44, gates: [["A0", "B0", "S0"], ["A1", "B1", "P1"], ["P1", "C1", "S1"], null] },
  { id: "U2", part: "74LS08", kind: "AND", col: 36, gates: [["A0", "B0", "C1"], ["A1", "B1", "G1"], ["P1", "C1", "T1"], null] },
  { id: "U3", part: "74LS86", kind: "XOR", col: 28, gates: [["A2", "B2", "P2"], ["A3", "B3", "P3"], ["P3", "C3", "S3"], ["P2", "C2", "S2"]] },
  { id: "U4", part: "74LS08", kind: "AND", col: 20, gates: [["A2", "B2", "G2"], ["A3", "B3", "G3"], ["P3", "C3", "T3"], ["P2", "C2", "T2"]] },
  { id: "U5", part: "74LS32", kind: "OR", col: 12, gates: [["G3", "T3", "C4"], null, ["T1", "G1", "C2"], ["T2", "G2", "C3"]] },
];
const GATES = CHIPS.flatMap((chip) => chip.gates.map((gate, slot) => gate && { chip, slot, gate })).filter(Boolean);
/* Pin numbers of a quad 2-input gate package: [in, in, out] for gates 1 to 4. */
const GATE_PINS = [[1, 2, 3], [4, 5, 6], [9, 10, 8], [12, 13, 11]];

/* Uno header sockets, as offsets from the board's top-left corner (USB on the left). */
const UNO_TOP = { SCL: 74, SDA: 84, AREF: 94, GND: 104, 13: 114, 12: 124, 11: 134, 10: 144, 9: 154, 8: 164, 7: 176, 6: 186, 5: 196, 4: 206, 3: 216, 2: 226, 1: 236, 0: 246 };
const UNO_BOTTOM = { NC: 110, IOREF: 120, RESET: 130, "3V3": 140, "5V": 150, GND: 160, GND2: 170, VIN: 180, A0: 200, A1: 210, A2: 220, A3: 230, A4: 240, A5: 250 };
const unoPin = (name) =>
  name in UNO_BOTTOM ? { region: "UB", x: UNO.x + UNO_BOTTOM[name], y: UNO.y + UNO.h - 10 } : { region: "UT", x: UNO.x + UNO_TOP[name], y: UNO.y + 10 };

/*
 * The Uno reads the five adder outputs. "riser" is the column where the wire
 * leaves the breadboard (found by trying every option and keeping the layout
 * with the fewest crossings).
 */
const READS = [
  { net: "S2", pin: 7, riser: 31 },
  { net: "S3", pin: 8, riser: 34 },
  { net: "S0", pin: 9, riser: 46 },
  { net: "S1", pin: 10, riser: 50 },
  { net: "C4", pin: "A1", riser: 14 },
];

/* Two-digit common-cathode 7-segment display, pins in columns 3 to 7. */
const SEG_COL = 3;
const SEG_TOP = ["DIG1", "a", "f", "DIG2", "b"];
const SEG_BOTTOM = ["e", "d", "c", "g", "dp"];
/* Uno pin to display pin: digital pins feed the top row, analog pins (used as outputs) the bottom row. */
const DRIVES = [
  { pin: 2, seg: "DIG1" },
  { pin: 3, seg: "a" },
  { pin: 4, seg: "f" },
  { pin: 5, seg: "DIG2" },
  { pin: 6, seg: "b" },
  { pin: "A5", seg: "e" },
  { pin: "A4", seg: "d" },
  { pin: "A3", seg: "c" },
  { pin: "A2", seg: "g" },
];

const NET_COLOR = (net) => {
  if (net.startsWith("seg:")) return net.includes("DIG") ? "#8a929c" : "#ecebe6"; // grey digit lines, white segment lines
  if (net[0] === "A") return "#d89465"; // orange: A
  if (net[0] === "B") return "#5684c9"; // blue: B
  if (net[0] === "P") return "#846bb5"; // purple: A xor B
  if (net[0] === "G" || net[0] === "T") return "#529890"; // teal: carry terms
  if (net[0] === "C") return "#d1ac65"; // yellow: carries
  return "#599668"; // green: sum bits
};

const NET_LABEL = (net) => {
  if (net.startsWith("seg:")) {
    const [, pin, seg] = net.split(":");
    return `Arduino ${/^\d/.test(pin) ? "D" : ""}${pin} to display ${seg.startsWith("DIG") ? `digit ${seg[3]}` : `segment ${seg}`}`;
  }
  const bit = net.slice(1);
  switch (net[0]) {
    case "A": return `A bit ${bit}`;
    case "B": return `B bit ${bit}`;
    case "P": return `A${bit} XOR B${bit}`;
    case "G": return `A${bit} AND B${bit} (generate)`;
    case "T": return `P${bit} AND C${bit} (propagate)`;
    case "C": return net === "C4" ? "Carry out (sum bit 4)" : `Carry into bit ${bit}`;
    default: return `Sum bit ${bit}`;
  }
};

const SEGMENTS = { 0: "abcdef", 1: "bc", 2: "abdeg", 3: "abcdg", 4: "bcfg", 5: "acdfg", 6: "acdefg", 7: "abc", 8: "abcdefg", 9: "abcdfg" };

/* Evaluates every gate and records how many gate delays each net is from the switches. */
function evaluate(bits) {
  const value = { ...bits };
  const depth = {};
  INPUTS.forEach((net) => (depth[net] = 0));
  let pending = GATES.map(({ chip, gate: [p, q, out] }) => ({ kind: chip.kind, inputs: [p, q], out }));
  while (pending.length) {
    pending = pending.filter((gate) => {
      if (!gate.inputs.every((net) => net in value)) return true;
      const [p, q] = gate.inputs.map((net) => value[net]);
      value[gate.out] = gate.kind === "XOR" ? p ^ q : gate.kind === "AND" ? p & q : p | q;
      depth[gate.out] = Math.max(depth[gate.inputs[0]], depth[gate.inputs[1]]) + 1;
      return false;
    });
  }
  return { value, depth };
}

const chipPin = (chip, pin) => (pin <= 7 ? { col: chip.col + pin - 1, side: "B" } : { col: chip.col + 14 - pin, side: "T" });

/* ------------------------------------------------------------------ */
/* Netlist                                                             */
/* ------------------------------------------------------------------ */

function buildNets(risers = {}, lanes = LANES) {
  const nets = {};
  const net = (name) => (nets[name] ||= { name, eps: [] });
  INPUTS.forEach((name, k) => net(name).eps.push({ col: dipCol(k), side: "B", rows: "hij" }));
  GATES.forEach(({ chip, slot, gate }) =>
    gate.forEach((name, k) => {
      const { col, side } = chipPin(chip, GATE_PINS[slot][k]);
      net(name).eps.push({ col, side, rows: side === "T" ? "dcba" : "ghij" });
    })
  );
  READS.forEach(({ net: name, pin, riser }) => {
    const n = net(name);
    n.eps.push(unoPin(pin));
    n.up = colX(risers[name] ?? riser);
  });
  const all = channelLanes();
  Object.entries(lanes).forEach(([name, index]) => (net(name).logicLane = all[index]));
  DRIVES.forEach(({ pin, seg }) => {
    const n = net(`seg:${pin}:${seg}`);
    const top = SEG_TOP.indexOf(seg);
    n.eps.push(unoPin(pin));
    n.eps.push(top >= 0 ? { col: SEG_COL + top, side: "T", rows: "a" } : { col: SEG_COL + SEG_BOTTOM.indexOf(seg), side: "B", rows: "j" });
    n.up = colX(top >= 0 ? SEG_COL + top : SEG_COL + SEG_BOTTOM.indexOf(seg));
    n.fixed = true;
  });
  /* The Uno powers the board: ground to the lower rail, 5 V to the rail next to it. */
  for (const [name, pin, col, rail] of [["GND", "GND", 63, "bm"], ["5V", "5V", 65, "bp"]]) {
    const n = net(name);
    n.eps.push(unoPin(pin));
    n.eps.push({ region: "RB", x: colX(col), y: rowY(rail) });
    n.up = colX(col);
    n.fixed = true;
    n.power = name === "5V" ? "vcc" : "gnd";
  }
  return Object.values(nets);
}

/* Short power jumpers on the breadboard: [col, fromRow, toRow, kind]. */
function powerJumpers() {
  const list = [];
  for (let k = 0; k < 8; k++) list.push([dipCol(k), "a", "tp", "vcc"]);
  list.push([SIP_END, "h", "bm", "gnd"]); // common pin of the pull-down network
  CHIPS.forEach((chip) => {
    list.push([chip.col, "a", "tp", "vcc"]);
    list.push([chip.col + 6, "j", "bm", "gnd"]);
  });
  list.push([64, "bp", "tp", "vcc"]); // 5 V up to the top rail
  return list;
}

/* ------------------------------------------------------------------ */
/* Router                                                              */
/* ------------------------------------------------------------------ */

/*
 * Regions a wire can run in, top to bottom. "base" is the track nearest the
 * holes and "dir" the direction further tracks stack in: wires above a row of
 * holes stack upwards (-1), wires below stack downwards (+1).
 */
const REGIONS = {
  UT: { base: UNO.y - 7, dir: -1 }, // above the Uno's digital header and the board
  LT: { base: BOARD.y + 70.4, dir: -1 }, // top half of the breadboard
  LB: { base: BOARD.y + 117.6, dir: 1 }, // bottom half
  RB: { base: BOARD.y + ROW.bm, dir: 1 }, // the bottom power rails
  UB: { base: UNO.y + UNO.h + 7, dir: 1 }, // below the Uno's power and analog header
};
const REGION_ORDER = Object.keys(REGIONS);

/* Which channel lane (index into channelLanes) each net uses; found by the same search as the risers. */
const LANES = { S0: 16, P1: 15, C1: 13, G1: 12, P2: 8, P3: 9, G2: 2, T3: 4 };

/* Places where a wire may cross the centre channel: the gaps between parts. */
function channelLanes() {
  const lanes = [colX(7) + 31, colX(7) + 35.5, colX(7) + 40];
  for (const gap of [19, 27, 35, 43]) for (const d of [-3.2, 0, 3.2]) lanes.push(colX(gap) + d);
  for (const c of [50.85, 51.3, 51.75, 52.2]) lanes.push(colX(c));
  return lanes;
}

export function routeAdder(risers, pinnedLanes) {
  const nets = buildNets(risers, pinnedLanes);
  const used = new Set();
  const usedHoles = []; // { region, x, y }
  const key = (col, row) => `${col}${row}`;
  const markHole = (col, row) => {
    used.add(key(col, row));
    if (row.length === 1) usedHoles.push({ region: "abcde".includes(row) ? "LT" : "LB", x: colX(col), y: rowY(row) });
  };

  /* Parts and power take their holes first. */
  for (const [col, from] of powerJumpers()) markHole(col, from);
  for (let col = DIP_COL; col <= SIP_END; col++) markHole(col, "g"); // pull-down network, right under the switches

  /* Each wire end on a breadboard gets the free hole nearest its part. */
  nets.forEach((n) =>
    n.eps.forEach((ep) => {
      if (ep.region) return; // a socket on the Uno, or a power rail
      const row = [...ep.rows].find((r) => !used.has(key(ep.col, r)));
      if (!row) throw new Error(`No free hole for ${n.name} at ${ep.col}`);
      markHole(ep.col, row);
      ep.x = colX(ep.col);
      ep.y = rowY(row);
      ep.region = "L" + ep.side;
    })
  );

  /* Channel lanes on the logic board, shared out to the nets that need one. */
  const lanes = channelLanes();
  const freeLanes = new Set(lanes);
  nets.forEach((n) => freeLanes.delete(n.logicLane));
  const has = (n, region) => n.eps.some((e) => e.region === region);
  const spanOf = (pts) => (pts.length ? [Math.min(...pts), Math.max(...pts)] : null);
  const gapTo = (x, span) => (span ? Math.max(0, span[0] - x, x - span[1]) : 0);
  const laneJobs = nets
    .filter((n) => !n.logicLane && has(n, "LB") && (has(n, "LT") || has(n, "UT")) && !(has(n, "UB") && !has(n, "LT")))
    .map((n) => ({
      n,
      bottom: spanOf(n.eps.filter((e) => e.region === "LB").map((e) => e.x)),
      top: spanOf([...n.eps.filter((e) => e.region === "LT").map((e) => e.x), ...(has(n, "UT") ? [n.up] : [])]),
    }));
  const laneCost = (job, x) => gapTo(x, job.bottom) + gapTo(x, job.top);
  const bestCost = (job) => Math.min(...lanes.map((x) => laneCost(job, x)));
  laneJobs.sort((p, q) => bestCost(p) - bestCost(q));
  laneJobs.forEach((job) => {
    let best = null;
    freeLanes.forEach((x) => {
      if (best === null || laneCost(job, x) < laneCost(job, best)) best = x;
    });
    freeLanes.delete(best);
    job.n.logicLane = best;
  });

  /* Each net becomes a set of regions joined by vertical runs. */
  const trunks = [];
  nets.forEach((n) => {
    const present = new Set(n.eps.map((e) => e.region));
    if (present.has("UT") && present.has("LB")) present.add("LT"); // such a wire leaves over the board's top edge
    const regions = REGION_ORDER.filter((r) => present.has(r)).map((r) => ({ id: r, net: n, legs: n.eps.filter((e) => e.region === r), verts: [] }));
    n.regions = regions;
    n.verts = [];
    for (let k = 0; k + 1 < regions.length; k++) {
      const upper = regions[k];
      const lower = regions[k + 1];
      const x = upper.id === "LT" && lower.id === "LB" ? n.logicLane : n.up;
      n.verts.push({ x, upper, lower });
      /* Inward means towards the holes this region's wires plug into. */
      upper.verts.push({ x, inward: REGIONS[upper.id].dir === -1 });
      lower.verts.push({ x, inward: REGIONS[lower.id].dir === 1 });
    }
    regions.forEach((r) => {
      const xs = [...r.legs.map((e) => e.x), ...r.verts.map((v) => v.x)];
      r.x1 = Math.min(...xs);
      r.x2 = Math.max(...xs);
      /* A single wire end straight below or above its vertical run needs no trunk. */
      r.direct = r.legs.length === 1 && r.verts.length === 1 && r.legs[0].x === r.verts[0].x;
      if (r.direct) r.y = r.legs[0].y;
      else trunks.push(r);
    });
  });

  /* Order the trunks of each region from the holes outwards, fewest crossings first. */
  for (const id of REGION_ORDER) {
    const { base, dir } = REGIONS[id];
    const list = trunks.filter((t) => t.id === id);
    const overlap = (p, q) => p.x1 <= q.x2 && q.x1 <= p.x2;
    const inside = (x, t) => x > t.x1 - 0.5 && x < t.x2 + 0.5;
    const inward = (t) => [...t.legs.map((e) => e.x), ...t.verts.filter((v) => v.inward).map((v) => v.x)];
    const outward = (t) => t.verts.filter((v) => !v.inward).map((v) => v.x);
    /* Crossings when p runs closer to the holes than q. */
    const cost = (p, q) => (overlap(p, q) ? outward(p).filter((x) => inside(x, q)).length + inward(q).filter((x) => inside(x, p)).length : 0);
    const total = (order) => {
      let sum = 0;
      for (let i = 0; i < order.length; i++) for (let j = i + 1; j < order.length; j++) sum += cost(order[i], order[j]);
      return sum;
    };
    const score = (t) => list.reduce((s, o) => s + cost(t, o) - cost(o, t), 0);
    let order = [...list].sort((p, q) => score(p) - score(q) || p.x2 - p.x1 - (q.x2 - q.x1));
    /* Improve by moving single trunks while that removes crossings. */
    for (let pass = 0, better = true; better && pass < 40; pass++) {
      better = false;
      for (let i = 0; i < order.length; i++) {
        for (let j = 0; j < order.length; j++) {
          if (i === j) continue;
          const next = [...order];
          const [t] = next.splice(i, 1);
          next.splice(j, 0, t);
          if (total(next) < total(order)) {
            order = next;
            better = true;
          }
        }
      }
    }

    const placed = [];
    order.forEach((t) => {
      const holes = usedHoles.filter((h) => h.region === id && h.x >= t.x1 - 3 && h.x <= t.x2 + 3);
      /* Stay clear of this wire's own holes, and outside every trunk it was ordered after. */
      let limit = -Infinity;
      t.legs.forEach((e) => (limit = Math.max(limit, (e.y - base) * dir + 3.6)));
      placed.filter((o) => overlap(o, t)).forEach((o) => (limit = Math.max(limit, (o.y - base) * dir + 0.1)));
      /* A wire should not run over a part plugged into the same column further out. */
      let cap = Infinity;
      t.legs.forEach((e) =>
        usedHoles.forEach((h) => {
          if (h.region === id && h.x === e.x && (h.y - e.y) * dir > 0) cap = Math.min(cap, (h.y - base) * dir - 3.6);
        })
      );
      for (const strict of [true, false]) {
        for (let k = 0; k < 40 && t.y === undefined; k++) {
          const y = base + dir * k * TRACK;
          if (k * TRACK < limit || (strict && k * TRACK > cap)) continue;
          if (holes.some((h) => Math.abs(h.y - y) < 3.6)) continue;
          if (placed.some((o) => Math.abs(o.y - y) < 0.1 && o.x1 - 4 <= t.x2 && t.x1 <= o.x2 + 4)) continue;
          t.y = y;
        }
      }
      placed.push(t);
    });
  }

  const length = nets.reduce((sum, n) => sum + wireSegments(n).reduce((s, [x1, y1, x2, y2]) => s + Math.abs(x2 - x1) + Math.abs(y2 - y1), 0), 0);
  return { nets, crossings: countCrossings(nets), length };
}

/* Every wire as straight pieces: [x1, y1, x2, y2]. */
function wireSegments(n) {
  const segs = [];
  n.regions.forEach((r) => {
    if (r.direct) return;
    segs.push([r.x1, r.y, r.x2, r.y]);
    r.legs.forEach((e) => segs.push([e.x, e.y, e.x, r.y]));
  });
  n.verts.forEach((v) => segs.push([v.x, v.upper.y, v.x, v.lower.y]));
  return segs;
}

/* How many times wires of different nets cross, power jumpers included. */
function countCrossings(nets) {
  const all = nets.map(wireSegments);
  powerJumpers().forEach(([col, from, to]) => all.push([[colX(col), rowY(from), colX(col), rowY(to)]]));
  let count = 0;
  for (let i = 0; i < all.length; i++) {
    for (let j = 0; j < all.length; j++) {
      if (i === j) continue;
      for (const [hx1, hy, hx2, hy2] of all[i]) {
        if (hy !== hy2) continue;
        for (const [vx, vy1, vx2, vy2] of all[j]) {
          if (vx !== vx2) continue;
          if (vx > Math.min(hx1, hx2) + 0.5 && vx < Math.max(hx1, hx2) - 0.5 && hy > Math.min(vy1, vy2) + 0.5 && hy < Math.max(vy1, vy2) - 0.5) count++;
        }
      }
    }
  }
  return count;
}

/* ------------------------------------------------------------------ */
/* Drawing                                                             */
/* ------------------------------------------------------------------ */

const f1 = (n) => Math.round(n * 10) / 10;

function boardSvg() {
  const oy = BOARD.y;
  const x1 = colX(1) - 13;
  const x2 = colX(BOARD.cols) + 13;
  let holes = "";
  const sq = (x, y) => `M${f1(x - 1.4)} ${f1(y - 1.4)}h2.8v2.8h-2.8z`;
  for (let c = 1; c <= BOARD.cols; c++) for (const r of Object.keys(ROW)) holes += sq(colX(c), rowY(r));
  let labels = "";
  for (let c = 1; c <= BOARD.cols; c++) {
    if (c === 1 || c % 5 === 0) labels += `<text x="${colX(c)}" y="${oy + 35.5}">${c}</text><text x="${colX(c)}" y="${oy + 157}">${c}</text>`;
  }
  for (const r of "abcdefghij") labels += `<text x="${x1 + 4.5}" y="${rowY(r) + 1.6}">${r}</text><text x="${x2 - 4.5}" y="${rowY(r) + 1.6}">${r}</text>`;
  const rail = (y, cls) => `<line class="rail-${cls}" x1="${colX(1) - 4}" x2="${colX(BOARD.cols) + 4}" y1="${oy + y}" y2="${oy + y}"/>`;
  return (
    `<g class="bb-board">` +
    `<rect class="bb-shadow" x="${x1 + 1.5}" y="${oy + 4.5}" width="${x2 - x1}" height="${BOARD_H - 4}" rx="6"/>` +
    `<rect class="bb" x="${x1}" y="${oy + 2}" width="${x2 - x1}" height="${BOARD_H - 4}" rx="6"/>` +
    `<rect class="bb-channel" x="${x1 + 2}" y="${oy + CHANNEL - 4}" width="${x2 - x1 - 4}" height="8"/>` +
    `<path class="bb-groove" d="M${x1 + 2} ${oy + 29.5}H${x2 - 2}M${x1 + 2} ${oy + 160.5}H${x2 - 2}"/>` +
    rail(ROW.tm - 5.5, "minus") + rail(ROW.tp + 5, "plus") + rail(ROW.bp - 5, "plus") + rail(ROW.bm + 5.5, "minus") +
    `<path class="bb-holes" d="${holes}"/>` +
    `<g class="bb-silk">${labels}` +
    `<text class="bb-minus" x="${x1 + 4.5}" y="${rowY("tm") + 1.8}">−</text><text class="bb-plus" x="${x1 + 4.5}" y="${rowY("tp") + 1.8}">+</text>` +
    `<text class="bb-plus" x="${x1 + 4.5}" y="${rowY("bp") + 1.8}">+</text><text class="bb-minus" x="${x1 + 4.5}" y="${rowY("bm") + 1.8}">−</text></g>` +
    `</g>`
  );
}

const pinLegs = (oy, c1, c2, yTop, yBottom) => {
  let d = "";
  for (let c = c1; c <= c2; c++) {
    const x = colX(c) - 1.5;
    d += `M${x} ${oy + yTop - 2.5}h3v5h-3zM${x} ${oy + yBottom - 2.5}h3v5h-3z`;
  }
  return `<path class="chip-legs" d="${d}"/>`;
};

function chipSvg(chip) {
  const oy = BOARD.y;
  const x1 = colX(chip.col) - 4.6;
  const x2 = colX(chip.col + 6) + 4.6;
  const y1 = oy + ROW.e + 2.5;
  const y2 = oy + ROW.f - 2.5;
  return (
    `<g class="chip"><title>${chip.id} · ${chip.part} quad 2-input ${chip.kind}</title>` +
    pinLegs(oy, chip.col, chip.col + 6, ROW.e, ROW.f) +
    `<rect class="part-shadow" x="${x1 + 1}" y="${y1 + 1.6}" width="${x2 - x1}" height="${y2 - y1}" rx="1.6"/>` +
    `<rect class="chip-body" x="${x1}" y="${y1}" width="${x2 - x1}" height="${y2 - y1}" rx="1.6"/>` +
    `<rect class="chip-top" x="${x1 + 1}" y="${y1 + 1}" width="${x2 - x1 - 2}" height="2.2" rx="1"/>` +
    `<path class="chip-notch" d="M${x1} ${oy + CHANNEL - 3.2}a3.2 3.2 0 0 1 0 6.4z"/>` +
    `<circle class="chip-dot" cx="${x1 + 3.6}" cy="${y2 - 3.2}" r="1.1"/>` +
    `<text class="chip-label" x="${(x1 + x2) / 2 + 2}" y="${oy + CHANNEL + 2}">${chip.part}</text></g>`
  );
}

/* Slightly larger than life, so the switches are easy to hit: the body overhangs its pins. */
function dipSvg() {
  const oy = BOARD.y;
  const y1 = oy + ROW.e - 4.5;
  const h = ROW.f - ROW.e + 9;
  let s = "";
  DIPS.forEach((dip, d) => {
    const x1 = colX(dip.col) - 5.6;
    const x2 = colX(dip.col + 3) + 5.6;
    s += `<g class="dip"><title>4-way DIP switch for ${dip.name}</title>`;
    s += `<rect class="part-shadow" x="${x1 + 1}" y="${y1 + 1.8}" width="${f1(x2 - x1)}" height="${h}" rx="1.8"/>`;
    s += `<rect class="dip-body" x="${x1}" y="${y1}" width="${f1(x2 - x1)}" height="${h}" rx="1.8"/>`;
    s += `<rect class="dip-top" x="${x1 + 1}" y="${y1 + 1}" width="${f1(x2 - x1 - 2)}" height="1.6" rx=".8"/>`;
    s += `<text class="dip-on" x="${x1 + 2}" y="${y1 + 5.1}">ON</text>`;
    for (let i = 0; i < 4; i++) {
      const net = INPUTS[d * 4 + i];
      const x = colX(dip.col + i);
      s +=
        `<g class="dip-sw" data-bit="${net}" tabindex="0" role="switch" aria-checked="false" aria-label="${NET_LABEL(net)}"><title>${NET_LABEL(net)}: click to flip</title>` +
        `<rect class="dip-hit" x="${x - 5}" y="${oy + ROW.d}" width="10" height="${ROW.g - ROW.d}"/>` +
        `<rect class="dip-slot" x="${x - 3.6}" y="${y1 + 6.6}" width="7.2" height="15.4" rx="1.2"/>` +
        `<rect class="dip-knob" x="${x - 2.9}" y="${y1 + 7.3}" width="5.8" height="6.6" rx="1"/>` +
        `<text class="dip-num" x="${x}" y="${y1 + 26.6}">${i + 1}</text></g>`;
    }
    s += `</g>`;
  });
  return s;
}

function sipSvg() {
  const oy = BOARD.y;
  const x1 = colX(DIP_COL) - 4;
  const x2 = colX(SIP_END) + 4;
  return (
    `<g class="sip"><title>10k pull-down resistor network</title>` +
    `<rect class="part-shadow" x="${x1 + 0.8}" y="${oy + ROW.g - 2.4}" width="${x2 - x1}" height="7" rx="1.8"/>` +
    `<rect class="sip-body" x="${x1}" y="${oy + ROW.g - 3.5}" width="${x2 - x1}" height="7" rx="1.8"/>` +
    `<circle class="sip-dot" cx="${x2 - 3}" cy="${oy + ROW.g}" r="1"/>` +
    `<text x="${(x1 + x2) / 2}" y="${oy + ROW.g + 1.6}">10A103G</text></g>`
  );
}

function unoSvg() {
  const { x, y, w, h } = UNO;
  const outline = `M${x + 3} ${y}H${x + w - 16}l6 6V${y + 48}l10 10V${y + h - 22}l-10 10V${y + h - 3}a3 3 0 0 1 -3 3H${x + 3}a3 3 0 0 1 -3 -3V${y + 3}a3 3 0 0 1 3 -3z`;
  const header = (pins, yy) => {
    const xs = Object.values(pins).sort((p, q) => p - q);
    let s = "";
    let start = 0;
    for (let k = 1; k <= xs.length; k++) {
      if (k === xs.length || xs[k] - xs[k - 1] > 10.5) {
        s += `<rect class="uno-header" x="${x + xs[start] - 5}" y="${yy - 5}" width="${xs[k - 1] - xs[start] + 10}" height="10" rx="1"/>`;
        start = k;
      }
    }
    xs.forEach((px) => (s += `<rect class="uno-socket" x="${x + px - 2.3}" y="${yy - 2.3}" width="4.6" height="4.6" rx=".6"/>`));
    return s;
  };
  let silk = "";
  Object.entries(UNO_TOP).forEach(([name, px]) => (silk += `<text x="${x + px}" y="${y + 20.5}">${/^\d+$/.test(name) ? name : name}</text>`));
  Object.entries(UNO_BOTTOM).forEach(([name, px]) => (silk += `<text x="${x + px}" y="${y + h - 17.6}">${name === "GND2" ? "GND" : name === "RESET" ? "RST" : name === "IOREF" ? "IOR" : name === "NC" ? "" : name}</text>`));
  const mx = x + 108; // ATmega328P, DIP-28
  const my = y + h - 68;
  let mcuLegs = "";
  for (let k = 0; k < 14; k++) mcuLegs += `M${mx + 5 + k * 10 - 1.5} ${my - 3}h3v4h-3zM${mx + 5 + k * 10 - 1.5} ${my + 29}h3v4h-3z`;
  const icsp = [0, 1, 2].map((r) => [0, 1].map((c) => `<rect class="uno-pin" x="${x + w - 30 + c * 10 - 1.6}" y="${y + 88 + r * 10 - 1.6}" width="3.2" height="3.2" rx=".4"/>`).join("")).join("");
  return (
    `<g class="uno"><title>Arduino Uno: powers the board, reads C4 S3 S2 S1 S0 and drives the display</title>` +
    `<path class="usb-cable-under" d="M${x - 30} ${y + 60}H-60"/><path class="usb-cable" d="M${x - 30} ${y + 60}H-60"/>` +
    `<rect class="usb-boot" x="${x - 52}" y="${y + 45}" width="34" height="30" rx="4"/>` +
    `<path class="uno-shadow" d="${outline}" transform="translate(2 3)"/>` +
    `<path class="uno-pcb" d="${outline}"/>` +
    `<path class="uno-trace" d="M${x + 60} ${y + 100}h30l12 12v20M${x + 120} ${y + 60}v40l-10 10M${x + 150} ${y + 36}v70M${x + 200} ${y + 36}v52l-14 14v20M${x + 222} ${y + 120}v14M${x + 62} ${y + 150}h34"/>` +
    /* USB-B socket and barrel jack */
    `<rect class="part-shadow" x="${x - 23}" y="${y + 39}" width="62" height="46" rx="2"/>` +
    `<rect class="uno-usb" x="${x - 25}" y="${y + 36}" width="62" height="46" rx="2"/>` +
    `<rect class="uno-usb-top" x="${x - 21}" y="${y + 40}" width="54" height="38" rx="1.5"/>` +
    `<rect class="part-shadow" x="${x - 6}" y="${y + h - 51}" width="54" height="36" rx="2"/>` +
    `<rect class="uno-jack" x="${x - 8}" y="${y + h - 54}" width="54" height="36" rx="2"/>` +
    `<rect class="uno-jack-top" x="${x - 8}" y="${y + h - 48}" width="34" height="24" rx="1"/>` +
    /* Small parts */
    `<rect class="uno-reset" x="${x + 12}" y="${y + 8}" width="16" height="16" rx="2"/><circle class="uno-reset-cap" cx="${x + 20}" cy="${y + 16}" r="4.2"/>` +
    `<rect class="uno-ic" x="${x + 66}" y="${y + 56}" width="18" height="18" rx="1" transform="rotate(45 ${x + 75} ${y + 65})"/>` +
    `<rect class="uno-xtal" x="${x + 52}" y="${y + 96}" width="26" height="9" rx="4.5"/>` +
    `<rect class="uno-ic" x="${x + 54}" y="${y + 118}" width="18" height="12" rx="1"/>` +
    `<circle class="uno-cap" cx="${x + 62}" cy="${y + h - 34}" r="8"/><circle class="uno-cap-top" cx="${x + 62}" cy="${y + h - 34}" r="5.6"/>` +
    `<circle class="uno-cap" cx="${x + 82}" cy="${y + h - 34}" r="8"/><circle class="uno-cap-top" cx="${x + 82}" cy="${y + h - 34}" r="5.6"/>` +
    `<rect class="uno-header" x="${x + w - 36}" y="${y + 82}" width="22" height="32" rx="1"/>${icsp}` +
    /* Microcontroller in its socket */
    `<path class="chip-legs" d="${mcuLegs}"/>` +
    `<rect class="part-shadow" x="${mx + 1}" y="${my + 2}" width="140" height="30" rx="2"/>` +
    `<rect class="chip-body" x="${mx}" y="${my}" width="140" height="30" rx="2"/>` +
    `<rect class="chip-top" x="${mx + 1.5}" y="${my + 1.5}" width="137" height="2.6" rx="1"/>` +
    `<path class="chip-notch" d="M${mx} ${my + 11}a4 4 0 0 1 0 8z"/>` +
    `<text class="uno-mcu-label" x="${mx + 72}" y="${my + 17.2}">ATMEGA328P-PU</text>` +
    /* Headers and labels */
    header(UNO_TOP, y + 10) + header(UNO_BOTTOM, y + h - 10) +
    `<g class="uno-silk">${silk}` +
    `<text class="uno-silk-group" x="${x + 185}" y="${y + 27}">DIGITAL (PWM~)</text>` +
    `<text class="uno-silk-group" x="${x + 145}" y="${y + h - 24.5}">POWER</text><text class="uno-silk-group" x="${x + 225}" y="${y + h - 24.5}">ANALOG IN</text></g>` +
    `<text class="uno-name" x="${x + 172}" y="${y + 86}">UNO</text><text class="uno-brand" x="${x + 172}" y="${y + 98}">ARDUINO</text>` +
    `<rect class="uno-led uno-led-on" x="${x + w - 44}" y="${y + 52}" width="5" height="3" rx=".6"/><text class="uno-led-text" x="${x + w - 50}" y="${y + 55}">ON</text>` +
    `<rect class="uno-led uno-led-l" x="${x + 112}" y="${y + 40}" width="5" height="3" rx=".6"/><text class="uno-led-text" x="${x + 108}" y="${y + 43}">L</text>` +
    `<rect class="uno-led" x="${x + 112}" y="${y + 47}" width="5" height="3" rx=".6"/><text class="uno-led-text" x="${x + 108}" y="${y + 50}">TX</text>` +
    `<rect class="uno-led" x="${x + 112}" y="${y + 54}" width="5" height="3" rx=".6"/><text class="uno-led-text" x="${x + 108}" y="${y + 57}">RX</text>` +
    `</g>`
  );
}

function sevenSegSvg() {
  const oy = BOARD.y;
  const x1 = colX(SEG_COL) - 27;
  const x2 = colX(SEG_COL + 4) + 27;
  const y1 = oy + ROW.b - 4;
  const y2 = oy + ROW.i + 4;
  const digit = (ox, oyy, which) => {
    const w = 27, h = 54, t = 5.2, half = h / 2;
    const r = {
      a: [ox + 4, oyy, w - 8, t], b: [ox + w - t, oyy + 3, t, half - 4.5], c: [ox + w - t, oyy + half + 1.5, t, half - 4.5],
      d: [ox + 4, oyy + h - t, w - 8, t], e: [ox, oyy + half + 1.5, t, half - 4.5], f: [ox, oyy + 3, t, half - 4.5], g: [ox + 4, oyy + half - t / 2, w - 8, t],
    };
    return Object.entries(r)
      .map(([name, [x, y, sw, sh]]) => `<rect class="seg" data-digit="${which}" data-seg="${name}" x="${f1(x)}" y="${f1(y)}" width="${f1(sw)}" height="${f1(sh)}" rx="${t / 2}" transform="skewX(-7)" transform-origin="${ox + w / 2} ${oyy + h / 2}"/>`)
      .join("") + `<circle class="seg seg-dp" cx="${ox + w + 4}" cy="${oyy + h - 2.4}" r="2.4"/>`;
  };
  let pins = "";
  for (let k = 0; k < 5; k++) for (const y of [ROW.c, ROW.h]) pins += `M${colX(SEG_COL + k) - 1.4} ${oy + y - 2.5}h2.8v5h-2.8z`;
  return (
    `<g class="sevenseg"><title>Two-digit 7-segment display, driven by the Arduino</title>` +
    `<path class="chip-legs" d="${pins}"/>` +
    `<rect class="part-shadow" x="${x1 + 1.5}" y="${y1 + 2.5}" width="${x2 - x1}" height="${y2 - y1}" rx="2.5"/>` +
    `<rect class="sevenseg-body" x="${x1}" y="${y1}" width="${x2 - x1}" height="${y2 - y1}" rx="2.5"/>` +
    `<rect class="sevenseg-face" x="${x1 + 4}" y="${y1 + 4}" width="${x2 - x1 - 8}" height="${y2 - y1 - 8}" rx="1.5"/>` +
    digit(x1 + 14, oy + CHANNEL - 27, "tens") +
    digit(x1 + 54, oy + CHANNEL - 27, "ones") +
    `</g>`
  );
}

function powerSvg() {
  let s = "";
  for (const [col, from, to, kind] of powerJumpers()) {
    const x = colX(col);
    const d = `M${x} ${rowY(from)}V${rowY(to)}`;
    s +=
      `<g class="w pw-${kind}"><title>${kind === "vcc" ? "+5 V" : "Ground"}</title><path class="w-under" d="${d}"/><path class="w-line" d="${d}"/><path class="w-shine" d="${d}"/>` +
      `<circle class="w-end" cx="${x}" cy="${rowY(from)}" r="1.6"/><circle class="w-end" cx="${x}" cy="${rowY(to)}" r="1.6"/></g>`;
  }
  return s;
}

function wiresSvg(nets) {
  let s = "";
  nets.forEach((n) => {
    const d = wireSegments(n).map(([x1, y1, x2, y2]) => `M${f1(x1)} ${f1(y1)}L${f1(x2)} ${f1(y2)}`).join("");
    const ends = n.eps.map((e) => `<circle class="w-end" cx="${e.x}" cy="${e.y}" r="1.6"/>`).join("");
    const cls = n.power ? ` pw-${n.power}` : n.fixed ? " w-fixed" : "";
    s +=
      `<g class="w${cls}" data-net="${n.name}"><title>${n.power ? (n.power === "vcc" ? "+5 V from the Arduino" : "Ground") : NET_LABEL(n.name)}</title>` +
      `<path class="w-under" d="${d}"/><path class="w-line" d="${d}"${n.power ? "" : ` stroke="${NET_COLOR(n.name)}"`}/>` +
      `<path class="w-shine" d="${d}"/>${ends}</g>`;
  });
  return s;
}

/* A and B brackets printed on the breadboard above the switches. */
function silkSvg() {
  const y = rowY("b") + 3;
  let s = `<g class="silk-top">`;
  DIPS.forEach((dip, d) => {
    const x1 = colX(dip.col) - 3;
    const x2 = colX(dip.col + 3) + 3;
    s += `<path d="M${x1} ${y}v-2.6h${x2 - x1}v2.6"/><text x="${(x1 + x2) / 2}" y="${y - 5}">${dip.name}</text>`;
    for (let i = 0; i < 4; i++) s += `<text class="silk-bit" x="${colX(dip.col + i)}" y="${y + 5.2}">${INPUTS[d * 4 + i][1]}</text>`;
  });
  return s + `</g>`;
}

function buildSvg() {
  const { nets } = routeAdder();
  const height = UNO.y + UNO.h + 7 + 8 * TRACK + 5;
  return (
    `<svg class="adder-board" viewBox="-22 0 ${colX(BOARD.cols) + 42} ${f1(height)}" role="group" aria-label="A 4-bit ripple-carry adder on a breadboard, built from 74LS86, 74LS08 and 74LS32 chips, wired to an Arduino Uno that shows the sum on a 7-segment display">` +
    boardSvg() +
    powerSvg() +
    CHIPS.map(chipSvg).join("") + dipSvg() + silkSvg() + sipSvg() + unoSvg() + sevenSegSvg() +
    wiresSvg(nets) +
    `</svg>`
  );
}

/* ------------------------------------------------------------------ */
/* Behaviour                                                           */
/* ------------------------------------------------------------------ */

const pad = (n, width) => n.toString(2).padStart(width, "0");

export function mountAdderBoard(root, initial = { a: 5, b: 3 }) {
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const bits = {};
  for (let k = 0; k < 4; k++) {
    bits[`A${k}`] = (initial.a >> k) & 1;
    bits[`B${k}`] = (initial.b >> k) & 1;
  }

  /* Large copies of the two DIP switches for phones, where the ones on the board are tiny. */
  const bigDip =
    `<div class="adder-dip" aria-hidden="true">` +
    DIPS.map(
      (dip, d) =>
        `<div class="adder-dip-block"><span class="adder-dip-on">ON</span>` +
        INPUTS.slice(d * 4, d * 4 + 4).map((net) => `<button type="button" class="adder-dip-sw" data-bit="${net}" tabindex="-1"><span class="adder-dip-slot"><span class="adder-dip-knob"></span></span><span class="adder-dip-label">${net}</span></button>`).join("") +
        `</div>`
    ).join("") +
    `</div>`;

  root.innerHTML =
    `<p class="adder-hint"><span class="adder-hint-icon" aria-hidden="true"><i></i><i></i><i></i></span><span><strong>Flip the DIP switches</strong> to set A and B. The gates add them and the Arduino shows the sum.<span class="adder-hint-swipe"> Swipe the board to look around.</span></span></p>` +
    `<div class="adder-board-frame">${buildSvg()}</div>` +
    bigDip +
    `<p class="adder-result" aria-live="polite"></p>`;

  const svg = root.querySelector("svg");
  const timers = [];
  /* On a phone the bench scrolls sideways: start with the display in view. */
  const frame = root.querySelector(".adder-board-frame");
  const showDisplay = () => {
    if (frame.scrollWidth > frame.clientWidth + 1) frame.scrollLeft = (frame.scrollWidth * (colX(SEG_COL + 2) + 22)) / (colX(BOARD.cols) + 42) - frame.clientWidth * 0.34;
  };
  const firstFrame = requestAnimationFrame(showDisplay);
  const word = (name) => [0, 1, 2, 3].reduce((sum, k) => sum + (bits[`${name}${k}`] << k), 0);

  const paintInputs = () => {
    INPUTS.forEach((net) => {
      const on = bits[net] === 1;
      root.querySelectorAll(`[data-bit="${net}"]`).forEach((el) => {
        el.classList.toggle("is-on", on);
        if (el.getAttribute("role") === "switch") el.setAttribute("aria-checked", String(on));
      });
    });
  };

  const showDigit = (which, digit) => {
    const lit = digit === null ? "" : SEGMENTS[digit];
    svg.querySelectorAll(`[data-digit="${which}"]`).forEach((el) => el.classList.toggle("is-on", lit.includes(el.dataset.seg)));
  };

  const update = (animate) => {
    timers.splice(0).forEach(clearTimeout);
    paintInputs();
    const { value, depth } = evaluate(bits);
    const a = word("A");
    const b = word("B");
    const sum = a + b;
    const step = animate && !still ? 80 : 0;
    const maxDepth = Math.max(...Object.values(depth));
    const led = svg.querySelector(".uno-led-l");

    const apply = (level) => {
      Object.keys(value).forEach((net) => {
        if (depth[net] !== level) return;
        svg.querySelectorAll(`[data-net="${net}"]`).forEach((el) => el.classList.toggle("is-high", value[net] === 1));
      });
    };
    /* The Arduino samples the five output lines and refreshes the display. */
    const show = () => {
      showDigit("tens", sum >= 10 ? Math.floor(sum / 10) : null);
      showDigit("ones", sum % 10);
      root.querySelector(".adder-result").innerHTML =
        `<span class="adder-result-sum">${a} + ${b} = <strong>${sum}</strong></span>` +
        `<span class="adder-result-bits">${pad(a, 4)} + ${pad(b, 4)} = ${pad(sum, 5)}</span>`;
      if (step) {
        led.classList.add("is-on");
        timers.push(setTimeout(() => led.classList.remove("is-on"), 160));
      }
    };
    for (let level = 0; level <= maxDepth; level++) {
      if (step) timers.push(setTimeout(() => apply(level), level * step));
      else apply(level);
    }
    if (step) timers.push(setTimeout(show, maxDepth * step + 120));
    else show();
  };

  const flip = (target) => {
    bits[target.dataset.bit] ^= 1;
    update(true);
  };
  const onClick = (event) => {
    const target = event.target.closest("[data-bit]");
    if (target && root.contains(target)) flip(target);
  };
  const onKey = (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const target = event.target.closest("[role=switch][data-bit]");
    if (!target || !root.contains(target)) return;
    event.preventDefault();
    flip(target);
  };
  root.addEventListener("click", onClick);
  root.addEventListener("keydown", onKey);
  update(false);

  return () => {
    cancelAnimationFrame(firstFrame);
    timers.splice(0).forEach(clearTimeout);
    root.removeEventListener("click", onClick);
    root.removeEventListener("keydown", onKey);
    root.innerHTML = "";
  };
}
