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
  /* Another headline in Simple view, for the job whose slide has the name of its project. */
  simpleTitle?: string;
  /* Where the job was, or what the project is. */
  sub: string;
  date: string;
  place?: string;
  summary: string[];
  specs?: [name: string, value: string][];
  tags: string[];
  /* The source code, linked beside the date. */
  repo?: string;
  website?: string;
  /* An interactive demo that opens in the entry's window: one drawn on the page, or another 3D object to work. */
  demo?: "adder" | "radar" | "telemetry" | Worked;
  /* What the demo is called when it is a piece of work of its own. The entry's slide then links to it as well. */
  demoName?: string;
} & Worked;

/* A 3D object in the window. */
export type Worked = {
  /* What it is, for screen readers and the details. */
  object: string;
  /* File name of the 3D object in public/models and of its picture in public/stills. */
  model: string;
  /* What a button under the object says that works one of its parts. */
  try?: string;
};

type Shown = Pick<Entry, "id" | "sub" | "object" | "model"> & Partial<Entry>;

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
    main: true,
    title: radar.title,
    simpleTitle: "Student Researcher",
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
    main: true,
    sub: "Custom board and firmware",
    object: "Flight controller circuit board",
    model: "board",
  }),
  fromProject({
    id: "autonomous-uav",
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
    main: true,
    object: "Grey Chevrolet Blazer EV SS",
    model: "car",
    demo: "telemetry",
    demoName: "Python telemetry logger",
  }),
  fromJob("IEEE McMaster", {
    id: "ieee-mcmaster",
    main: true,
    object: "Bionic forearm and hand with a camera in its palm",
    model: "bionic",
  }),

  fromJob("Kaizen Radical", {
    id: "kaizen-radical",
    object: "Desktop station with a knob, buttons and status lights",
    model: "station",
    summary: [kaizen.description ?? "", ...sentences(iot.summary)],
    tags: iot.tags,
    repo: iot.githubUrl,
  }),
  fromJob("Stealth Startup (NDA)", {
    id: "stealth-startup",
    object: "Smooth cube of black obsidian",
    model: "box",
    try: "Open the cube",
  }),
  fromProject({
    id: "discrete-logic-adder",
    sub: "Built from 74-series logic chips",
    object: "Breadboard adder wired to an Arduino",
    model: "adder",
    demo: "adder",
  }),

  fromJob("IT Rapid Support Inc.", {
    id: "it-rapid-support",
    brief: true,
    object: "Monitor showing a shield that stops attacks",
    model: "webtest",
  }),
  fromJob("NGF Europe", {
    id: "ngf-europe",
    brief: true,
    object: "Low-emission factory that gives off only clear steam",
    model: "factory",
  }),
  fromJob("STFC @ Daresbury Labs", {
    id: "stfc-daresbury",
    brief: true,
    object: "Vacuum chamber cut open to show the beam screen",
    model: "vacuum",
  }),
  fromJob("Arm", {
    id: "arm",
    brief: true,
    object: "A pyramid satellite with a door and a box satellite. Rings of radio around both turn amber when they come too close to each other",
    model: "satellite",
    demo: {
      object: "The pyramid satellite and a separate micro:bit, whose button opens the door of the pyramid by radio. Another micro:bit is behind the door",
      model: "remote",
      try: "Press the button",
    },
  }),
  fromJob("Siemens", {
    id: "siemens",
    brief: true,
    object: "Electric motor beside its wireframe twin",
    model: "motor",
  }),
  fromProject({
    id: "glxy-news",
    brief: true,
    sub: "Mobile esports publishing platform",
    object: "MacBook Pro showing the GLXY News website",
    model: "macbook",
  }),
];

export const mainEntries = entries.filter((entry) => entry.main);
export const otherEntries = entries.filter((entry) => !entry.main && !entry.brief);
export const briefEntries = entries.filter((entry) => entry.brief);

/* Simple view has GLXY News among its projects, and only jobs under "Earlier work". */
const forSimple = entries.map((entry) => ({ ...entry, title: entry.simpleTitle ?? entry.title }));
const isEarlier = ({ brief, kind }: Entry) => brief === true && kind === "experience";
export const simpleEntries = forSimple.filter((entry) => !isEarlier(entry));
export const simpleEarlier = forSimple.filter(isEarlier);

/* For the lists. The window has the whole date. */
export const year = (entry: Entry) => entry.date.match(/\d{4}/g)?.at(-1);
