export type Experience = {
  role: string;
  organisation: string;
  organisationUrl?: string;
  date: string;
  location: string;
  bullets?: string[];
  description?: string;
  tags: string[];
};

export const experiences: Experience[] = [
  {
    "role": "CAVs Developer",
    "organisation": "McMaster EcoCAR",
    "organisationUrl": "https://www.macecocar.ca/",
    "date": "October 2026 – Present",
    "location": "Hamilton, Ontario, Canada",
    "bullets": [
      "Part of the Connected and Automated Vehicles (CAVs) team, working on a Chevrolet Blazer EV SS.",
      "Built a Python telemetry logger for the car's HMI that records vehicle data and plots it live, so the team can keep an eye on signals during testing.",
      "Wrote the CAN decoder behind it, set up so adding a new signal takes a single config entry.",
      "Developing braking, acceleration, steering, and cornering baseline tests to validate controls after the vehicle conversion.",
      "Evaluating MATLAB/Simulink–ROS 2 integration for closed-loop autonomy testing."
    ],
    "tags": [
      "Python",
      "ROS 2",
      "CAN",
      "Simulink"
    ]
  },
  {
    "role": "Embedded Perception Developer",
    "organisation": "IEEE McMaster",
    "organisationUrl": "https://mac-ieee.github.io/",
    "date": "October 2026 – Present",
    "location": "Hamilton, Ontario, Canada",
    "bullets": [
      "On the Perception & Autonomy sub-team of the McMaster IEEE Bionic Arm, a prosthetic arm with a camera in its palm.",
      "The sub-team works on detecting everyday objects, such as a mug, a bottle or a phone, from that camera in real time.",
      "It turns each detection into a 3D position, size and orientation relative to the hand, with calibrated cameras and depth sensing.",
      "It chooses grasps in simulation and blends them with the user's muscle signals (EMG), so that the person stays in control."
    ],
    "tags": [
      "Python",
      "PyTorch",
      "YOLO",
      "OpenCV",
      "ROS 2"
    ]
  },
  {
    "role": "Student Researcher - UAV Tracking",
    "organisation": "ETF Lab · Faculty of Engineering, McMaster University",
    "organisationUrl": "https://www.eng.mcmaster.ca/",
    "date": "May – October 2026",
    "location": "Hamilton, Ontario, Canada",
    "description": "Research in the Estimation, Tracking, & Fusion Lab on radar-based UAV tracking, state estimation, and machine learning for motion classification.",
    "tags": [
      "MATLAB",
      "Radar",
      "Kalman Filtering"
    ]
  },
  {
    "role": "Embedded Systems Developer",
    "organisation": "Kaizen Radical",
    "organisationUrl": "https://kaizenradical.com/?lang=en",
    "date": "July – September 2026",
    "location": "Quebec, Canada",
    "description": "Firmware and system architecture for the Industrial IoT Visual Management System, a set of modular IoT-connected visual management stations.",
    "tags": [
      "ESP32-S3",
      "C++",
      "Firmware"
    ]
  },
  {
    "role": "Embedded Computer Vision Intern",
    "organisation": "Stealth Startup (NDA)",
    "date": "April – July 2026",
    "location": "Arlington, Virginia, USA (Remote)",
    "description": "Embedded computer vision for mobile object-detection platforms and edge AI deployment.",
    "tags": [
      "NVIDIA Jetson",
      "YOLO",
      "PyTorch"
    ]
  },
  {
    "role": "Cybersecurity & Research Intern",
    "organisation": "IT Rapid Support Inc.",
    "organisationUrl": "https://itrapidsupport.com/",
    "date": "September – November 2026",
    "location": "Vaughan, Ontario, Canada (Remote)",
    "tags": [
      "Cybersecurity",
      "AI Security",
      "IT Systems"
    ],
    "description": "Cybersecurity research, AI security testing, and technical analysis of IT systems and services."
  },
  {
    "role": "Automation & Sustainability Research Intern",
    "organisation": "NGF Europe",
    "organisationUrl": "https://www.ngfeurope.com/",
    "date": "August 2024",
    "location": "Liverpool, United Kingdom",
    "tags": [
      "Automation",
      "Sustainability"
    ],
    "description": "Researched automation and robotics at NGF Europe to reduce manufacturing emissions and improve sustainability."
  },
  {
    "role": "Accelerator Physics Intern",
    "organisation": "STFC @ Daresbury Labs",
    "organisationUrl": "https://www.ukri.org/councils/stfc/",
    "date": "July – August 2024",
    "location": "Warrington, United Kingdom",
    "tags": [
      "Accelerator Physics",
      "Opera2D"
    ],
    "description": "Ultra-high-vacuum systems for the LHC, accelerator maintenance, and electromagnetic simulation."
  },
  {
    "role": "Systems Engineering Intern",
    "organisation": "Arm",
    "organisationUrl": "https://www.arm.com/",
    "date": "May 2024",
    "location": "Manchester, United Kingdom",
    "tags": [
      "ARM Cortex-M4",
      "Embedded C"
    ],
    "bullets": [
      "Embedded systems, telemetry, RF communication, and collision-warning concepts for satellite systems.",
      "Built the pyramid-shaped satellite, with a small door on one face that a button on the second satellite opened from a distance.",
      "Linked two micro:bits by radio and read the signal strength between them to warn when one satellite came too close to the other."
    ]
  },
  {
    "role": "Simulation Engineering Intern",
    "organisation": "Siemens",
    "organisationUrl": "https://www.siemens.com/en-gb/",
    "date": "February 2024",
    "location": "Manchester, United Kingdom",
    "tags": [
      "Digital Twins",
      "Siemens Simcenter"
    ],
    "description": "Electromechanical simulations and digital-twin concepts using Siemens Simcenter."
  }
];
