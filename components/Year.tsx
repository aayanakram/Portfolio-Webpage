"use client";

import { useSyncExternalStore } from "react";

const never = () => () => {};
const year = () => new Date().getFullYear();

/* The year of the visit. The page is built once, so the year of the build is only what it starts with. */
export function Year() {
  return useSyncExternalStore(never, year, year);
}
