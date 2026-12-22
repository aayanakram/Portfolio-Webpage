/*
 * Keeps "4-Bit" and "STM32-Based" on one line by putting an invisible word
 * joiner after the hyphen. (The hyphen that never breaks is missing in the
 * page's font.) A word with several, such as "Search-and-Rescue", may break at
 * its last one, or a narrow label would leave the word after it alone on a line.
 * A short last word, such as "UAV", stays with the one before it.
 */
export const unbroken = (text: string) => text.replace(/-(?=[^\s-]*-)|(?<!-[^\s-]*)-/g, "-\u2060").replace(/ (?=\S{1,3}$)/, "\u00a0");
