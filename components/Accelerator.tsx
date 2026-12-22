"use client";

import dynamic from "next/dynamic";
import { createContext, Suspense, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { preload } from "react-dom";
import { entries, mainEntries, otherEntries } from "@/data/entries";
import type { Stage } from "@/lib/accelerator/stage";
import { LIGHT, modelUrl } from "@/lib/models";
import { Deck } from "@/lib/slides/deck";
import { layoutStops } from "@/lib/slides/stops";
import { EntryWindow } from "./EntryWindow";

type Actions = {
  /* Opens the window with an entry's 3D object and details. */
  open(id: string): void;
  /* The same for the entry whose object is inside the ring. */
  openShown(): void;
  /* Puts one of the entries in the list inside the ring. */
  pick(id: string): void;
  /* Plays the rest of the opening faster. */
  hurry(): void;
  /* Goes to the next slide. */
  next(): void;
};
const Actions = createContext<Actions>({ open() {}, openShown() {}, pick() {}, hurry() {}, next() {} });
export const useActions = () => useContext(Actions);

/* The code for 3D. It comes with the component that names its files in the page, see Engine.tsx. */
type Code = typeof import("./Engine");
let found: (code: Promise<Code>) => void;
const engine = new Promise<Code>((resolve) => (found = resolve));
const Engine = dynamic(() => {
  const code = import("./Engine");
  found(code);
  return code.catch(() => ({ default: () => null }));
});

const isEntry = (id: string) => entries.some((entry) => entry.id === id);
const slides = () => [...document.querySelectorAll<HTMLElement>("[data-slide]")];
const isCalm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const topOf = (element: Element) => element.getBoundingClientRect().top + window.scrollY;

/* The slide on the screen. */
function slideInView() {
  const off = (slide: HTMLElement) => Math.abs(slide.getBoundingClientRect().top);
  return slides().reduce((best, slide) => (off(slide) < off(best) ? slide : best));
}

/* The slide that the visitor left for Simple view, and how far down it they were, for when they come back. */
let left: { id: string; down: number } | null = null;

/* The words come in without the opening after this many milliseconds, if the 3D picture is not there by then. */
const PATIENCE = 6000;

/* What should stay in one piece when a section takes more than one screen. */
function partsOf(section: HTMLElement) {
  const under = document.querySelector<HTMLElement>(".nav")!.offsetHeight + 8;
  return [...section.querySelectorAll<HTMLElement>("[data-part]")].map((part) => ({ at: topOf(part) - under, end: topOf(part) + part.offsetHeight }));
}

/* The place on the page that shows a section or an entry. */
function placeOf(id: string) {
  if (id === "top") return 0;
  const target = document.getElementById(id);
  if (!target) return null;
  const slide = target.closest<HTMLElement>("[data-slide]");
  if (!slide || slide.offsetHeight <= window.innerHeight + 2) return topOf(slide ?? target);
  return Math.max(topOf(slide), topOf(target) - 120);
}

/*
 * Owns the 3D picture behind the page, the way the page moves, and the window
 * with one entry. The page works without 3D: wherever it is not available, each
 * entry shows a still picture of its object instead.
 */
export function Accelerator({ children }: { children: ReactNode }) {
  const host = useRef<HTMLDivElement>(null);
  const deck = useRef<Deck | null>(null);
  const stage = useRef<Stage | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [plain, setPlain] = useState(false);
  const closing = useRef(false);
  const picked = useRef(otherEntries[0].id);
  /* Whether the opening is still to come or playing. Until it is over, the page stays at its top. */
  const intro = useRef(false);
  /* Counts changes between dark and light mode. Each one needs a new scene. */
  const [scene, setScene] = useState(0);

  useEffect(() => {
    const change = () => setScene((count) => count + 1);
    window.addEventListener("themechange", change);
    return () => window.removeEventListener("themechange", change);
  }, []);

  /* ---- Opening ---- */

  /* The words and the header come in. */
  const show = useCallback(() => {
    document.documentElement.dataset.view = "in";
  }, []);
  /* Whether a gesture has asked for the next slide since then. It gets it as soon as the opening is over. */
  const asked = useRef(false);
  const finish = useCallback(() => {
    intro.current = false;
    show();
    if (asked.current) deck.current?.step(1);
    asked.current = false;
  }, [show]);
  /* Before the picture has loaded there is nothing to play. */
  const hurry = useCallback(() => {
    if (!intro.current) return;
    if (stage.current) stage.current.hurry();
    else finish();
  }, [finish]);

  /* ---- Slides ---- */

  /* As a layout effect it stops before the page is taken away, and not a moment after. */
  useLayoutEffect(() => {
    const root = document.documentElement;
    window.history.scrollRestoration = "manual";
    const made = new Deck({
      calm: isCalm(),
      stops: () => {
        const blocks = slides().map((section) => ({ top: topOf(section), height: section.offsetHeight, parts: partsOf(section) }));
        /* The footer belongs to the last slide. */
        return layoutStops(blocks, window.innerHeight, 96, root.scrollHeight - window.innerHeight);
      },
      taken: (way) => {
        if (!intro.current) return false;
        if (root.dataset.view === "in") asked.current = way > 0;
        hurry();
        return true;
      },
    });
    deck.current = made;

    const stop = new AbortController();
    const sizes = new ResizeObserver(() => made.measure());
    sizes.observe(document.body);

    /* An address such as /#skills starts there, and one that names an entry opens it. */
    const id = window.location.hash.slice(1);
    const place = id ? placeOf(id) : left && (placeOf(left.id) ?? 0) + left.down;
    if (place !== null) made.to(place, true);
    /* The opening is for those who come to the front of the site. */
    intro.current = !id && !left && !isCalm();
    root.dataset.view = intro.current ? "ring" : "in";
    const late = window.setTimeout(() => {
      if (intro.current && !stage.current) finish();
    }, PATIENCE);
    if (isEntry(id)) {
      window.history.replaceState(null, "", window.location.pathname);
      window.history.pushState(null, "", `#${id}`);
      queueMicrotask(() => setViewing(id));
    }

    /* Links to places on the page move like the slides do. */
    const follow = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element).closest?.<HTMLAnchorElement>('a[href^="#"]');
      const target = link && placeOf(link.hash.slice(1));
      if (target === null || target === undefined) return;
      event.preventDefault();
      window.history.pushState(null, "", link!.hash === "#top" ? window.location.pathname : link!.hash);
      made.to(target);
    };
    document.addEventListener("click", follow, { signal: stop.signal });
    window.addEventListener(
      "popstate",
      () => {
        const to = window.location.hash.slice(1);
        closing.current = false;
        setViewing((now) => {
          if (isEntry(to)) return to;
          if (now === null) made.to(placeOf(to || "top") ?? 0);
          return null;
        });
      },
      { signal: stop.signal }
    );

    return () => {
      const slide = slideInView();
      left = intro.current ? null : { id: slide.id, down: window.scrollY - topOf(slide) };
      window.clearTimeout(late);
      stop.abort();
      sizes.disconnect();
      made.dispose();
      deck.current = null;
      root.dataset.view = "ring";
    };
  }, [finish, hurry]);

  /* ---- The 3D picture ---- */

  useEffect(() => {
    let made: Stage | null = null;
    let gone = false;
    const root = document.documentElement;
    void engine
      .then(({ Stage }) => {
        if (gone || !host.current) return;
        const one = (name: string) => document.querySelector<HTMLElement>(`[data-${name}]`)!;
        const modelOf = (id: string) => entries.find((entry) => entry.id === id)!.model;
        const light = window.matchMedia(LIGHT).matches;
        /* The first object is on its way while the stage gets ready, but not before: it would hold up the code. */
        preload(modelUrl(mainEntries[0].model, light), { as: "fetch", crossOrigin: "anonymous" });
        made = new Stage(host.current, {
          intro: intro.current,
          beside: one("beside"),
          lens: one("lens"),
          slides: [
            ...mainEntries.map(({ id, model }) => ({ element: document.getElementById(id)!, models: [model] })),
            { element: document.getElementById("more")!, models: otherEntries.map(({ model }) => model) },
          ],
          picked: () => modelOf(picked.current),
          calm: isCalm(),
          light,
          mode: root.dataset.theme === "light" ? "light" : "dark",
          onReady() {
            root.dataset.stage = "on";
            /* So that the first window opens at once. */
            void import("@/lib/accelerator/showcase").catch(() => {});
          },
          onOpen: show,
          onOpened: finish,
          onLost: (lost) => (root.dataset.stage = lost ? "off" : "on"),
          /* Its slide shows the still picture. */
          onFail: (model) => mainEntries.filter((entry) => entry.model === model).forEach(({ id }) => (document.getElementById(id)!.dataset.still = "")),
        });
        stage.current = made;
        made.pause(document.querySelector("dialog.window[open]") !== null);
      })
      .catch(() => {
        /* No WebGL: the still pictures stay. */
        root.dataset.stage = "off";
        setPlain(true);
        finish();
      });
    return () => {
      gone = true;
      made?.dispose();
      stage.current = null;
      /* Shows neither the scene nor the still pictures until the next scene is ready. */
      root.dataset.stage = "wait";
    };
  }, [scene, show, finish]);

  useEffect(() => stage.current?.pause(viewing !== null), [viewing]);

  /* ---- The window, which is a step in the browser's history, so that Back on a phone closes it ---- */

  const actions = useMemo<Actions>(() => {
    const open = (id: string) => {
      window.history.pushState(null, "", `#${id}`);
      setViewing(id);
    };
    return {
      open,
      openShown() {
        const slide = slideInView().id;
        open(isEntry(slide) ? slide : picked.current);
      },
      pick(id) {
        picked.current = id;
      },
      hurry,
      next: () => deck.current?.step(1),
    };
  }, [hurry]);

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

  /* The page goes to the last entry that was looked at. */
  const closed = useCallback((id: string) => {
    const place = placeOf(id);
    if (place !== null) deck.current?.to(place, true);
    document.getElementById(id)?.querySelector("button")?.focus({ preventScroll: true });
  }, []);

  return (
    <Actions.Provider value={actions}>
      <div ref={host} className="backdrop" aria-hidden="true" />
      {/* Without a boundary of its own, the whole page would wait for this code before it reacts to anything. */}
      <Suspense>
        <Engine />
      </Suspense>
      {children}
      <EntryWindow id={viewing} scene={scene} plain={plain} onClose={close} onClosed={closed} onMove={move} />
    </Actions.Provider>
  );
}
