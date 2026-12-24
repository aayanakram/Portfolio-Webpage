export type Project = {
  slug: string;
  title: string;
  timeframe: string;
  githubUrl?: string;
  liveUrl?: string;
  summary: string;
  tags: string[];
};

export const projects: Project[] = [
  {
    "slug": "autonomous-uav",
    "title": "Autonomous Search-and-Rescue UAV",
    "timeframe": "2026",
    "summary": "Engineering a 6S, 10-inch autonomous UAV integrating ArduPilot flight control, GPS navigation, long-range telemetry, and a companion computer. I am developing an onboard YOLO human-detection pipeline using PyTorch and OpenCV, optimising it with TensorRT, and integrating it over MAVLink to transmit validated detection alerts to the ground station.",
    "tags": [
      "ArduPilot",
      "MAVLink",
      "NVIDIA Jetson",
      "PyTorch"
    ]
  },
  {
    "slug": "drone-tracking-research",
    "title": "UAV Radar Tracking & Classification",
    "timeframe": "2026",
    "summary": "Developed a MATLAB radar-processing pipeline to reconstruct UAV trajectories from simulated detections and benchmark Constant-Velocity and Constant-Acceleration Kalman filters against ground truth. Built a 35-trial, seven-class manoeuvre dataset with 29 radar- and tracker-derived motion features, achieving 80.6% accuracy and 0.81 macro-F1 with a tuned random forest.",
    "tags": [
      "MATLAB",
      "Radar",
      "Kalman Filtering",
      "Machine Learning"
    ],
    "githubUrl": "https://github.com/aayanakram/Drone-Tracking-Research"
  },
  {
    "slug": "stm32-flight-controller",
    "title": "STM32-Based Flight Controller",
    "timeframe": "2026",
    "summary": "Designed a custom STM32F405 flight controller, completing schematic capture and PCB layout in Altium with integrated power regulation, IMU/GPS interfaces, SWD, and motor outputs. I am developing real-time C/C++ firmware using FreeRTOS, interrupts, and DMA for sensor acquisition, attitude estimation, telemetry, failsafes, and closed-loop PID control.",
    "tags": [
      "STM32",
      "Embedded C/C++",
      "FreeRTOS",
      "Altium Designer"
    ]
  },
  {
    "slug": "glxy-news",
    "title": "GLXY News",
    "timeframe": "2026",
    "liveUrl": "https://glxy-news.vercel.app/",
    "summary": "Built a full-stack publishing platform for mobile esports using Next.js, React, Supabase, and PostgreSQL. Implemented role-based newsroom workflows, protected authentication, Draft → Review → Published state management, game-specific content architecture, and row-level security for editorial access control.",
    "tags": [
      "Next.js",
      "Supabase",
      "PostgreSQL"
    ]
  },
  {
    "slug": "discrete-logic-adder",
    "title": "4-Bit Discrete Ripple-Carry Adder",
    "timeframe": "2026",
    "summary": "Built a 4-bit ripple-carry adder from discrete 74-series logic ICs by cascading half- and full-adder bit slices from LSB to MSB. Verified hardware outputs using an Arduino to sample parallel GPIO states and C++ bit manipulation to decode and validate arithmetic results in real time.",
    "tags": [
      "Digital Logic",
      "74-Series ICs",
      "C++"
    ]
  },
  {
    "slug": "industrial-iot",
    "title": "Industrial IoT Visual Management System",
    "githubUrl": "https://github.com/aayanakram/IoT-Visual-Management-System",
    "timeframe": "2026",
    "summary": "Wrote C++ firmware for ESP32-S3 stations with buttons, rotary encoders, analog inputs, and status indicators. Linked them to Odoo over Wi-Fi using MQTT, with handling for connection changes.",
    "tags": [
      "ESP32-S3",
      "C++",
      "Firmware",
      "GPIO"
    ]
  }
];
