"use client";

import { useActions } from "./Accelerator";

/*
 * Where the ring stays while the slides go past it. A press opens the entry
 * whose object is inside. The button beside the words does the same for
 * keyboards and screen readers.
 */
export function Lens() {
  const { openShown } = useActions();
  return (
    <div className="beside" data-beside>
      <div className="beside-view">
        <div className="lens" data-lens onClick={openShown} />
      </div>
    </div>
  );
}
