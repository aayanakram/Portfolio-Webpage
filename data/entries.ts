import { experiences, type Experience } from "./experience.ts";
import { projects, type Project } from "./projects.ts";

export type Entry = {
  /* Also the address that opens the entry: /#id */
  id: string;
  /* One of the five on the ring. The rest come after them. */
  main: boolean;
  /* Only a name on the last slide, instead of a place in the list. */
  brief?: boolean;
  kind: "project" | "experience";
  /* The role for a job, the name for a project. */
  title: string;
  /* Where the job was, or what the project is. */
  sub: string;
  date: string;
  place?: string;
  /* What the 3D object is, for screen readers and the details. */
  object: string;
  /* File name of the 3D object in public/models and of its picture in public/stills. */
  model: string;
  /* In one sentence, for the simple view. */
  line: string;
  summary: string[];
  specs?: [name: string, value: string][];
  tags: string[];
  /* The source code, linked beside the date. */
  repo?: string;
  website?: string;
  /* An interactive demo that opens in the entry's window. */
  demo?: "adder" | "radar";
  /* What a button under the object says that works one of its parts. */
  try?: string;
};

type Shown = Pick<Entry, "id" | "sub" | "line" | "object" | "model"> & Partial<Entry>;

const project = (slug: string) => projects.find((one) => one.slug === slug) as Project;
const job = (organisation: string) => experiences.find((one) => one.organisation === organisation) as Experience;

function fromProject(shown: Shown): Entry {
  const { title, timeframe, summary, tags, githubUrl, liveUrl } = project(shown.id);
  return { kind: "project", main: false, title, date: timeframe, summary: [summary], tags, repo: githubUrl, website: liveUrl, ...shown };
}

function fromJob(organisation: string, shown: Omit<Shown, "sub"> & { sub?: string }): Entry {
  const { role, date, location, bullets, description, tags, organisationUrl } = job(organisation);
  return { kind: "experience", main: false, title: role, sub: organisation, date, place: location, summary: bullets ?? [description ?? ""], tags, website: organisationUrl, ...shown };
}

const lab = job("ETF Lab · Faculty of Engineering, McMaster University");
const radar = project("drone-tracking-research");
const kaizen = job("Kaizen Radical");
const iot = project("industrial-iot");

const sentences = (text: string) => text.split(/(?<=\.) /);

/* In the order in which the page shows them. */
export const entries: Entry[] = [
  {
    id: "drone-tracking-research",
    kind: "experience",
    line: "A MATLAB pipeline that rebuilds drone flight paths from simulated radar detections and sorts seven manoeuvres with 80.6% accuracy.",
    main: true,
    title: radar.title,
    sub: "ETF Lab, McMaster University",
    date: lab.date,
    place: lab.location,
    object: "Laptop showing tracked drones, with a small radar beside it",
    model: "tracking",
    summary: [lab.description ?? "", ...radar.summary.split(/(?<=ground truth\.) /)],
    tags: radar.tags,
    repo: radar.githubUrl,
    website: lab.organisationUrl,
    demo: "radar",
  },
  fromProject({
    id: "stm32-flight-controller",
    line: "A custom STM32F405 flight controller, designed in Altium, assembled and brought up, with real-time firmware in C and C++.",
    main: true,
    sub: "Custom board and firmware",
    object: "Flight controller circuit board",
    model: "board",
  }),
  fromProject({
    id: "autonomous-uav",
    line: "A 10-inch autonomous search-and-rescue drone with GPS navigation and a companion computer for onboard human detection.",
    main: true,
    sub: "10-inch custom drone",
    object: "10-inch search-and-rescue drone",
    model: "drone",
    specs: [
      ["Frame", "HGLRC MY10, 10-inch carbon fibre"],
      ["Motors", "4 × Hobbywing XRotor 3110 900KV"],
      ["Propellers", "HQProp MR 10×4.5"],
      ["Flight controller", "TBS Lucid H7 with 60A ESC"],
      ["Navigation", "Holybro Micro M10 GPS and compass"],
      ["Battery", "CNHL G+ 6S 5000mAh 70C LiPo"],
      ["Receiver", "BetaFPV SuperX GemX Nano, dual-band ELRS (2.4GHz/915MHz)"],
      ["Power", "XT90-S connector, 1000µF 35V capacitor"],
      ["Companion computer", "Raspberry Pi 5 or Jetson Orin Nano"],
      ["Software", "ArduPilot, YOLOv8n, OpenCV, MAVLink"],
      ["Estimated weight", "1.5–2kg, depending on payload"],
    ],
  }),
  fromJob("McMaster EcoCAR", {
    id: "mcmaster-ecocar",
    line: "A Python telemetry logger and CAN decoder that record the car's data and plot it live during testing.",
    main: true,
    object: "Grey Chevrolet Blazer EV SS",
    model: "car",
  }),
  fromJob("IEEE McMaster", {
    id: "ieee-mcmaster",
    line: "Object detection, 3D localisation and grasp planning for the McMaster IEEE Bionic Arm.",
    main: true,
    object: "Humanoid robot that has recognised the mug in its hand",
    model: "humanoid",
  }),

  fromJob("Kaizen Radical", {
    id: "kaizen-radical",
    line: "Firmware and system architecture for ESP32-S3 visual management stations that read buttons, rotary encoders and analog inputs, update status lights, and connect to Odoo over Wi-Fi.",
    object: "Desktop station with a knob, buttons and status lights",
    model: "station",
    summary: [kaizen.description ?? "", ...sentences(iot.summary)],
    tags: iot.tags,
    repo: iot.githubUrl,
  }),
  fromJob("Stealth Startup (NDA)", {
    id: "stealth-startup",
    line: "Embedded computer vision for mobile object-detection platforms and edge AI deployment.",
    object: "Sealed box of obsidian and black carbon",
    model: "box",
    try: "Open the box",
  }),
  fromProject({
    id: "discrete-logic-adder",
    line: "A 4-bit adder built from discrete 74-series logic chips, with an Arduino checking the results in real time.",
    sub: "Built from 74-series logic chips",
    object: "Breadboard adder wired to an Arduino",
    model: "adder",
    demo: "adder",
  }),

  fromJob("IT Rapid Support Inc.", {
    id: "it-rapid-support",
    brief: true,
    line: "Cybersecurity research, AI security testing, and technical analysis of IT systems and services.",
    object: "Monitor running security checks on a website",
    model: "webtest",
  }),
  fromJob("NGF Europe", {
    id: "ngf-europe",
    brief: true,
    line: "Research into automation and robotics to reduce manufacturing emissions.",
    object: "Low-emission factory that gives off only clear steam",
    model: "factory",
  }),
  fromJob("STFC @ Daresbury Labs", {
    id: "stfc-daresbury",
    brief: true,
    line: "Ultra-high-vacuum systems for the LHC, accelerator maintenance, and electromagnetic simulation.",
    object: "Vacuum chamber cut open to show the beam screen",
    model: "vacuum",
  }),
  fromJob("Arm", {
    id: "arm",
    brief: true,
    line: "Embedded systems, telemetry, RF communication, and collision-warning concepts for satellite systems.",
    object: "Arm processor chip in layers",
    model: "chip",
  }),
  fromJob("Siemens", {
    id: "siemens",
    brief: true,
    line: "Electromechanical simulations and digital-twin concepts using Siemens Simcenter.",
    object: "Electric motor beside its wireframe twin",
    model: "motor",
  }),
  fromProject({
    id: "glxy-news",
    brief: true,
    line: "A publishing platform for mobile esports, with newsroom roles and articles that move from Draft to Review to Published.",
    sub: "Mobile esports publishing platform",
    object: "MacBook Pro showing the GLXY News website",
    model: "macbook",
  }),
];

export const mainEntries = entries.filter((entry) => entry.main);
export const otherEntries = entries.filter((entry) => !entry.main && !entry.brief);
export const briefEntries = entries.filter((entry) => entry.brief);
