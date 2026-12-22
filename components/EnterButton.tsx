"use client";

import { useActions } from "./Accelerator";

/* The bare ring is one large button. It does what scrolling does, for keyboards, screen readers and a click. */
export function EnterButton() {
  const { enter } = useActions();
  return <button type="button" className="enter" onClick={enter} aria-label="Start the accelerator and open the portfolio" />;
}
