/*
 * Hyphens that a line cannot break at, so that "4-Bit" and "STM32-Based" stay
 * whole. A word with several, such as "Search-and-Rescue", may break at its
 * last one, or a narrow label would leave the word after it alone on a line.
 */
export const unbroken = (text: string) => text.replace(/-(?=[^\s-]*-)|(?<!-[^\s-]*)-/g, "\u2011");
