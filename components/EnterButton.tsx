"use client";

import { useActions } from "./Accelerator";

/* The whole opening is one button. Like a scroll or a key, a press plays the rest of it faster. */
export function EnterButton() {
  const { hurry } = useActions();
  return <button type="button" className="enter" onClick={hurry} aria-label="Skip the opening animation" />;
}
