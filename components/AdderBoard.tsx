"use client";

import { useEffect, useRef } from "react";
import { mountAdderBoard } from "@/lib/adderBoard";

/* The breadboard demo for the 4-bit adder. The drawing and logic live in lib/adderBoard.js. */
export function AdderBoard() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current) return;
    return mountAdderBoard(ref.current);
  }, []);

  return <div ref={ref} className="adder-demo" />;
}
