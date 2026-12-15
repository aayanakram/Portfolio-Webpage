"use client";

import { useEffect, useRef } from "react";
import { mountDroneRadar } from "@/lib/droneRadar";

/* The radar tracking demo for the UAV research project. The simulation lives in lib/droneSim.js and the drawing in lib/droneRadar.js. */
export function DroneRadar() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current) return;
    return mountDroneRadar(ref.current);
  }, []);

  return <div ref={ref} className="drone-demo" />;
}
