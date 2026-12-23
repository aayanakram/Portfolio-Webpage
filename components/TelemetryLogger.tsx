"use client";

import { useEffect, useRef } from "react";
import { mountLogger } from "@/lib/telemetry/logger";

/* The Python telemetry logger of the EcoCAR entry, running in the browser. The drawing is in lib/telemetry/logger.ts. */
export function TelemetryLogger() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current) return;
    return mountLogger(ref.current);
  }, []);

  return <div ref={ref} className="log-demo" />;
}
