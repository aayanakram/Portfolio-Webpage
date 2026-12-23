"use client";

import { useActions } from "./Accelerator";

/* Turns to the next slide, for a mouse without a wheel. It also shows that there is more to come. */
export function NextButton() {
  const { next } = useActions();
  return (
    <button type="button" className="round-button next" onClick={next} aria-label="Next slide">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="m5.5 9 6.5 6.5L18.5 9" />
      </svg>
    </button>
  );
}
