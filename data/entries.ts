import { experiences } from "./experience.ts";
import { projects } from "./projects.ts";

export type Entry = {
  /* Also the address of the entry on the page: /#id */
  id: string;
  kind: "project" | "experience";
  title: string;
  /* Shown beside the title: the role for a job, the status for a project. */
  note: string;
  date: string;
  place?: string;
  line: string;
  /* What the 3D object is, for screen readers and the details panel. */
  object: string;
  /* File name of the 3D object in public/models and of its picture in public/stills. */
  model: string;
  size: "large" | "small";
  summary: string[];
  tags: string[];
  links: { label: string; href: string }[];
  /* An interactive demo that opens from the details. */
  demo?: "adder" | "radar";
};

type Shown = Pick<Entry, "line" | "object" | "model"> & Partial<Pick<Entry, "demo">>;

const projectObjects: Record<string, Shown> = {
  "autonomous-uav": {
    line: "A 10-inch autonomous drone with GPS navigation and an NVIDIA Jetson computer. Onboard human detection is in development.",
    object: "Search-and-rescue drone with a camera",
    model: "drone",
  },
  "drone-tracking-research": {
    line: "A MATLAB pipeline that rebuilds drone flight paths from simulated radar detections and sorts seven manoeuvres with 80.6% accuracy.",
    object: "Radar dish following a small drone",
    model: "radar",
    demo: "radar",
  },
  "stm32-flight-controller": {
    line: "A custom STM32F405 flight controller, designed in Altium, assembled and brought up. Its real-time firmware is in development.",
    object: "Flight controller circuit board",
    model: "board",
  },
  "glxy-news": {
    line: "A publishing platform for mobile esports, with newsroom roles and articles that move from Draft to Review to Published.",
    object: "Phone showing the newsroom's article stages",
    model: "phone",
  },
  "discrete-logic-adder": {
    line: "A 4-bit adder built from discrete 74-series logic chips, with an Arduino checking the results in real time.",
    object: "Breadboard adder wired to an Arduino",
    model: "adder",
    demo: "adder",
  },
  "industrial-iot": {
    line: "ESP32-S3 stations that read buttons, rotary encoders and analog inputs, update status lights, and connect to Odoo over Wi-Fi.",
    object: "Desktop station with a knob, buttons and status lights",
    model: "station",
  },
};

const experienceObjects: Record<string, Shown & { id: string }> = {
  "McMaster EcoCAR": {
    id: "mcmaster-ecocar",
    line: "A Python telemetry logger and CAN decoder that record the car's data and plot it live during testing.",
    object: "Electric car with its battery, motors and sensors",
    model: "car",
  },
  "ETF Lab · Faculty of Engineering, McMaster University": {
    id: "etf-lab",
    line: "Research on radar-based UAV tracking, state estimation, and machine learning for motion classification.",
    object: "Small drone with its measured and predicted path",
    model: "tracker",
  },
  "Kaizen Radical": {
    id: "kaizen-radical",
    line: "Firmware and system architecture for modular IoT-connected visual management stations.",
    object: "ESP32-S3 development board",
    model: "esp",
  },
  "Stealth Startup (NDA)": {
    id: "stealth-startup",
    line: "Embedded computer vision for mobile object-detection platforms and edge AI deployment.",
    object: "Generic detection camera",
    model: "camera",
  },
  "IT Rapid Support Inc.": {
    id: "it-rapid-support",
    line: "Cybersecurity research, AI security testing, and technical analysis of IT systems and services.",
    object: "Server rack",
    model: "rack",
  },
  "NGF Europe": {
    id: "ngf-europe",
    line: "Research into automation and robotics to reduce manufacturing emissions.",
    object: "Robotic arm holding a leaf",
    model: "robot",
  },
  "STFC @ Daresbury Labs": {
    id: "stfc-daresbury",
    line: "Ultra-high-vacuum systems for the LHC, accelerator maintenance, and electromagnetic simulation.",
    object: "Miniature accelerator ring",
    model: "accelerator",
  },
  Arm: {
    id: "arm",
    line: "Embedded systems, telemetry, RF communication, and collision-warning concepts for satellite systems.",
    object: "Small satellite",
    model: "satellite",
  },
  Siemens: {
    id: "siemens",
    line: "Electromechanical simulations and digital-twin concepts using Siemens Simcenter.",
    object: "Electric motor beside its wireframe twin",
    model: "motor",
  },
};

export const entries: Entry[] = [
  ...projects.map((project): Entry => ({
    ...projectObjects[project.slug],
    id: project.slug,
    kind: "project",
    title: project.title,
    note: project.status,
    date: project.timeframe,
    size: "large",
    summary: [project.summary],
    tags: project.tags,
    links: [
      ...(project.githubUrl ? [{ label: "View on GitHub", href: project.githubUrl }] : []),
      ...(project.liveUrl ? [{ label: "Visit website", href: project.liveUrl }] : []),
    ],
  })),
  ...experiences.map((job, index): Entry => ({
    ...experienceObjects[job.organisation],
    kind: "experience",
    title: job.organisation,
    note: job.role,
    date: job.date,
    place: job.location,
    size: index < 4 ? "large" : "small",
    summary: job.bullets ?? (job.description ? [job.description] : []),
    tags: job.tags,
    links: job.organisationUrl ? [{ label: "Visit website", href: job.organisationUrl }] : [],
  })),
];

/* The five objects that float at the opening. The first is the largest. */
export const opening = ["autonomous-uav", "stm32-flight-controller", "mcmaster-ecocar", "arm", "glxy-news"].map((id) =>
  entries.findIndex((entry) => entry.id === id)
);
