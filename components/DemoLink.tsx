import type { MouseEvent, Ref } from "react";
import type { Entry } from "@/data/entries";

/* A link to a live demo that has a name of its own. */
export function DemoLink({ entry, ref, onClick }: { entry: Entry; ref?: Ref<HTMLAnchorElement>; onClick?(event: MouseEvent): void }) {
  return (
    <a className="demo-link" href={`#${entry.id}/live`} ref={ref} onClick={onClick}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 4v16h16M7.5 15l4-5 3.5 3 5-7" />
      </svg>
      <span>{entry.demoName}</span>
    </a>
  );
}
