"use client";

import { useState } from "react";
import { interests } from "@/data/outside";
import { useActions } from "./Accelerator";
import { NextButton } from "./NextButton";
import { Still } from "./Still";

/* A hyphen that no line ends on: "co-owner" stays in one piece. */
const UNBROKEN = "-\u2060";

/* Life outside engineering. The interest that is pointed at, pressed or has the keyboard is inside the ring beside the words. On a narrow screen each has its picture beside it. */
export function Outside() {
  const { interest } = useActions();
  const [picked, setPicked] = useState(interests[0]);
  const choose = (one: (typeof interests)[number]) => {
    setPicked(one);
    interest(one.model);
  };
  return (
    <section className="others outside" id="outside" data-slide aria-labelledby="outside-title">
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
              onPointerEnter={(event) => event.pointerType === "mouse" && choose(one)}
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
