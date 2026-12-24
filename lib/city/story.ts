export type Side = "north" | "south" | "east" | "west";

export type Stop = {
  /* The entry in data/entries.ts that the object belongs to. */
  id: string;
  /* Its 3D object, if not the one that the portfolio shows first. */
  model?: string;
  /* A second object of the entry, in the air over the first. */
  above?: string;
  /* The cell it stands in, from the south west, and the street that it faces. */
  cell: [column: number, row: number];
  side: Side;
  /* Why to drive there, what the button says, and what comes of it. */
  goal: string;
  /* What has to be done there first, if anything. */
  before?: { act: string; done: string };
  act: string;
  done: string;
};

/* The visitor's own car is an entry as well. */
export const CAR = "mcmaster-ecocar";
/* The one entry that has no place in the city. */
export const ABSENT = "stealth-startup";

/* A blackout, and one person missing. Every stop brings back what the next one needs: power, then the network, then the signal, then the rescue. */
export const stops: Stop[] = [
  {
    id: "siemens",
    cell: [1, 0],
    side: "north",
    goal: "Follow the white line to the motor. Nothing runs without it.",
    act: "Start the motor",
    done: "The motor turns, and the first lights are back.",
  },
  {
    id: "ngf-europe",
    cell: [3, 0],
    side: "south",
    goal: "There is enough power now to restart the factory.",
    act: "Restart the factory",
    done: "The factory runs again and gives off only clear steam.",
  },
  {
    id: "stfc-daresbury",
    cell: [5, 1],
    side: "west",
    goal: "The accelerator lab has lost its vacuum.",
    act: "Pump the chamber down",
    done: "The chamber holds. The south has power.",
  },
  {
    id: "discrete-logic-adder",
    cell: [3, 1],
    side: "north",
    goal: "The grid needs something that can add up its load.",
    act: "Add up the load",
    done: "The sum is right, so the grid can take more streets.",
  },
  {
    id: "kaizen-radical",
    cell: [2, 2],
    side: "north",
    goal: "The machines are on, but nobody can see how they are doing.",
    act: "Switch the station on",
    done: "Every machine reports its status again.",
  },
  {
    id: "it-rapid-support",
    cell: [1, 1],
    side: "west",
    goal: "The network is back, and already under attack.",
    act: "Raise the shield",
    done: "The attacks stop at the shield.",
  },
  {
    id: "glxy-news",
    cell: [0, 2],
    side: "west",
    goal: "It is safe to go online again. Bring back the mobile esports news.",
    act: "Put the site online",
    done: "The news is back, and the city is reading.",
  },
  {
    id: "arm",
    model: "remote",
    above: "satellite",
    cell: [0, 4],
    side: "south",
    goal: "One person is still missing. Ask the satellites for a signal.",
    act: "Press the button",
    done: "The door opens, and they hear a signal from the hill in the north.",
  },
  {
    id: "drone-tracking-research",
    cell: [2, 4],
    side: "north",
    goal: "Now the radar, to follow whatever flies out there.",
    act: "Start the radar",
    done: "The sky over the hill is clear, and the radar is tracking.",
  },
  {
    id: "ieee-mcmaster",
    cell: [3, 3],
    side: "north",
    goal: "The rescue drone is in pieces. The humanoid has the hands to put it together.",
    act: "Wake the humanoid",
    done: "Every part is in its place except one.",
  },
  {
    id: "stm32-flight-controller",
    cell: [5, 3],
    side: "west",
    goal: "The drone still needs its flight controller. Fetch it.",
    act: "Pick up the flight controller",
    done: "The flight controller is on the roof of the car.",
  },
  {
    id: "autonomous-uav",
    cell: [4, 4],
    side: "south",
    goal: "Take it to the drone.",
    before: { act: "Fit the flight controller", done: "It is in, and the drone can hold itself level." },
    act: "Launch the drone",
    done: "Found, safe and well.",
  },
];

/* Where the flight controller is picked up. It goes to the last stop, on the car. */
export const PICKUP = stops.findIndex(({ id }) => id === "stm32-flight-controller");
