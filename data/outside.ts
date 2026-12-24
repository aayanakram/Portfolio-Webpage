export type Interest = {
  id: string;
  title: string;
  points: string[];
  /* What its 3D object is, for screen readers. */
  object: string;
  /* File name of the object in public/models and of its picture in public/stills. */
  model: string;
};

/* What the last slide but one says about life outside engineering. */
export const interests: Interest[] = [
  {
    id: "basketball",
    title: "Basketball",
    points: [
      "Guard/wing. I played for my college in the UK (high-school level).",
      "Also invited to the August selection camp for Canada's U16 FIBA team in 2021, and was cut just before the final 12.",
      "Still play casually and in local leagues.",
    ],
    object: "Basketball",
    model: "basketball",
  },
  {
    id: "esports",
    title: "Esports",
    points: [
      "Played Fortnite Mobile and Call of Duty Mobile professionally.",
      "Also worked with 7+ teams & organisations, from running tournaments to recruiting and managing competitive teams.",
      "Joined GLXY News, worked my way up, and am now a co-owner and advise on operational/business matters.",
    ],
    object: "Phone with a game on its screen",
    model: "mobile",
  },
];
