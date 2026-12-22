"use client";

import { useEnter } from "./Accelerator";

/* The bare ring is one large button. It does what scrolling does, for keyboards, screen readers and a click. */
export function EnterButton() {
  const enter = useEnter();
  return <button type="button" className="enter" onClick={enter} aria-label="Start the accelerator and open the portfolio" />;
}
