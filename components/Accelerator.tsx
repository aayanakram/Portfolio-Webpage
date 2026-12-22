"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { entries, opening } from "@/data/entries";
import type { Stage } from "@/lib/accelerator/stage";
import { Viewer } from "./Viewer";

const OpenEntry = createContext<(id: string) => void>(() => {});

/* Opens an entry's 3D object in the full-screen viewer. */
export const useOpenEntry = () => useContext(OpenEntry);

const places = (model: string) => document.querySelectorAll<HTMLElement>(`[data-model="${model}"]`);

const SIZES = { large: 1.18, small: 0.98 };

/*
 * Owns the 3D canvas behind the page and the full-screen viewer. The page works
 * without it: until the canvas has drawn, and wherever 3D is not available, each
 * entry shows a still picture of its object instead.
 */
export function Accelerator({ children }: { children: ReactNode }) {
  const host = useRef<HTMLDivElement>(null);
  const tag = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<Stage | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [parts, setParts] = useState<{ id: string; labels: string[] } | null>(null);
  const [failed, setFailed] = useState<string[]>([]);
  const [lost, setLost] = useState(false);
  const closing = useRef(false);
  /* Counts changes between dark and light mode. Each one needs a new scene. */
  const [scene, setScene] = useState(0);

  useEffect(() => {
    const change = () => setScene((count) => count + 1);
    window.addEventListener("themechange", change);
    return () => window.removeEventListener("themechange", change);
  }, []);

  useEffect(() => {
    let made: Stage | null = null;
    let gone = false;
    const root = document.documentElement;
    const stop = new AbortController();
    const sizes = new ResizeObserver(() => measure());

    const measure = () => {
      if (!made) return;
      const stations = [...document.querySelectorAll<HTMLElement>("[data-station]")];
      const spans = stations.map((station) => {
        const { top, height } = station.getBoundingClientRect();
        return { top: top + window.scrollY, height };
      });
      const pinned = stations[0]?.firstElementChild as HTMLElement | null;
      made.setStations(spans, pinned?.offsetHeight || window.innerHeight);
    };

    void import("@/lib/accelerator/stage")
      .then(({ Stage }) => {
        if (gone || !host.current || !tag.current) return;
        const small = Math.min(window.screen.width, window.screen.height) < 600;
        made = new Stage(host.current, {
          stations: entries.map((entry) => ({ model: entry.model, size: SIZES[entry.size] })),
          opening,
          calm: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
          light: small || window.matchMedia("(pointer: coarse)").matches,
          mode: root.dataset.theme === "light" ? "light" : "dark",
          tag: tag.current,
          onReady: () => (root.dataset.stage = "on"),
          onLost: (gone) => {
            root.dataset.stage = gone ? "off" : "on";
            setLost(gone);
          },
          onParts: (id, labels) => {
            setParts({ id, labels });
            setFailed((list) => list.filter((other) => other !== id));
            for (const place of places(id)) delete place.dataset.still;
          },
          onFail: (id) => {
            setFailed((list) => [...new Set([...list, id])]);
            /* The entry keeps its still picture. */
            for (const place of places(id)) place.dataset.still = "";
          },
        });
        made.setOpenings([...document.querySelectorAll<HTMLElement>("[data-opening]")]);
        measure();
        sizes.observe(document.body);
        window.addEventListener("resize", measure, { signal: stop.signal });
        setStage(made);
      })
      .catch(() => {
        /* No WebGL: the still pictures stay. */
        root.dataset.stage = "off";
      });

    return () => {
      gone = true;
      stop.abort();
      sizes.disconnect();
      made?.dispose();
      /* Shows neither the scene nor the still pictures until the next scene is ready. */
      root.dataset.stage = "wait";
      setStage(null);
      setLost(false);
      setFailed([]);
    };
  }, [scene]);

  /* The viewer is a step in the browser's history, so that Back on a phone closes it. */
  const open = useCallback((id: string) => {
    /* The browser would otherwise put the page back after the viewer has moved it to another entry. */
    window.history.scrollRestoration = "manual";
    window.history.pushState(null, "", `#${id}`);
    setViewing(id);
  }, []);
  useEffect(() => {
    const back = () => {
      closing.current = false;
      setViewing(null);
      window.setTimeout(() => (window.history.scrollRestoration = "auto"), 200);
    };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);

  /* A second press before the first has taken effect must not leave the site. */
  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    window.history.back();
  }, []);

  const move = useCallback((id: string) => {
    window.history.replaceState(null, "", `#${id}`);
    setViewing(id);
  }, []);

  const model = entries.find((entry) => entry.id === viewing)?.model ?? null;

  return (
    <OpenEntry.Provider value={open}>
      <div ref={host} className="backdrop" aria-hidden="true" />
      {children}
      <Viewer
        stage={lost ? null : stage}
        tag={tag}
        id={viewing}
        parts={parts && parts.id === model ? parts.labels : null}
        failed={model !== null && failed.includes(model)}
        onClose={close}
        onMove={move}
      />
    </OpenEntry.Provider>
  );
}
