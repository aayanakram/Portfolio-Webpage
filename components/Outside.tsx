"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { interests } from "@/data/outside";
import { halfwayDown } from "@/lib/slides/half";
import { useActions } from "./Accelerator";
import { NextButton } from "./NextButton";
import { Still } from "./Still";

/* A hyphen that no line ends on: "co-owner" stays in one piece. */
const UNBROKEN = "-\u2060";

/* Life outside engineering. The ring beside the words holds the first interest while the mouse is in the upper half of the page and the second while it is in the lower half, or the one that is pressed or has the keyboard. On a narrow screen each has its picture beside it. */
export function Outside() {
  const { interest } = useActions();
  const [picked, setPicked] = useState(interests[0]);
  const slide = useRef<HTMLElement>(null);
  const choose = useCallback(
    (one: (typeof interests)[number]) => {
      setPicked(one);
      interest(one.model);
    },
    [interest]
  );
  /* On the whole window, because the header lies over the slide, and so that the mouse has chosen before the slide comes. */
  useEffect(() => {
    const [upper, lower] = interests;
    const follow = ({ pointerType, clientY }: PointerEvent) => {
      if (pointerType !== "mouse" || !slide.current) return;
      const second = document.getElementById(lower.id)!.getBoundingClientRect();
      choose(clientY < halfwayDown(slide.current.getBoundingClientRect(), second, window.innerHeight) ? upper : lower);
    };
    window.addEventListener("pointermove", follow, { passive: true });
    return () => window.removeEventListener("pointermove", follow);
  }, [choose]);
  return (
    <section ref={slide} className="others outside" id="outside" data-slide aria-labelledby="outside-title">
      <Still key={picked.model} model={picked.model} alt="" />
      <div className="others-list">
        <h2 id="outside-title">Outside engineering</h2>
        <ul className="interests">
          {interests.map((one) => (
            <li
              key={one.id}
              id={one.id}
              className={one === picked ? "is-picked" : undefined}
              data-part
            >
              <Still model={one.model} alt={one.object} className="outside-still" />
              <h3>
                <button type="button" onClick={() => choose(one)} onFocus={() => choose(one)} aria-pressed={one === picked}>
                  {one.title}
                </button>
              </h3>
              <ul className="points">
                {one.points.map((point) => (
                  <li key={point}>{point.replaceAll("-", UNBROKEN)}</li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </div>
      <NextButton />
    </section>
  );
}
