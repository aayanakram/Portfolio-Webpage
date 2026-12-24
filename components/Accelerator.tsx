"use client";

import dynamic from "next/dynamic";
import { createContext, Suspense, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { preload } from "react-dom";
import { entries, mainEntries, otherEntries } from "@/data/entries";
import { interests } from "@/data/outside";
import type { Stage } from "@/lib/accelerator/stage";
import { LIGHT, modelUrl, PHONE } from "@/lib/models";
import { cutOf } from "@/lib/slides/cut";
import { Deck } from "@/lib/slides/deck";
import { ringBox } from "@/lib/slides/held";
import { layoutStops } from "@/lib/slides/stops";
import { EntryWindow } from "./EntryWindow";

type Actions = {
  /* Opens the window with an entry's 3D object and details. */
  open(id: string): void;
  /* The same for the entry whose object is inside the ring. */
  openShown(): void;
  /* Puts one of the entries in the list inside the ring. */
  pick(id: string): void;
  /* Puts the object of an interest inside the ring, on the slide about them. */
  interest(model: string): void;
  /* Plays the rest of the opening faster. */
  hurry(): void;
  /* Goes to the next slide. */
  next(): void;
};
const Actions = createContext<Actions>({ open() {}, openShown() {}, pick() {}, interest() {}, hurry() {}, next() {} });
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
/* What the window shows: an entry, or its live demo. */
export type Shown = { id: string; live: boolean };
const addressOf = ({ id, live }: Shown) => `#${id}${live ? "/live" : ""}`;
function shownAt(address: string): Shown | null {
  const [id, part] = address.slice(1).split("/");
  const entry = entries.find((one) => one.id === id);
  return entry ? { id, live: part === "live" && entry.demo !== undefined } : null;
}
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

/* Keeps the words of the slides off the ring. The style is in globals.css. */
function cutWords() {
  const lens = document.querySelector("[data-lens]")!;
  const ring = ringBox(lens.closest("[data-beside]")!, lens.parentElement!, lens);
  for (const words of document.querySelectorAll<HTMLElement>("[data-words]")) {
    const cut = cutOf(words.getBoundingClientRect(), ring);
    words.toggleAttribute("data-cut", cut !== null);
    if (cut !== null) words.style.setProperty("--cut", `${cut}px`);
  }
}

/* The place on the page that shows a section or an entry. */
function placeOf(id: string) {
  if (id === "top") return 0;
  const target = document.getElementById(id);
  if (!target) return null;
  if (target instanceof HTMLDetailsElement) target.open = true;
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
  const [viewing, setViewing] = useState<Shown | null>(null);
  const [plain, setPlain] = useState(false);
  const closing = useRef(false);
  const picked = useRef(otherEntries[0].id);
  const liked = useRef(interests[0].model);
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
    /* The page comes with this row open. On a phone it starts closed. */
    if (window.matchMedia(PHONE).matches) (document.getElementById("skills") as HTMLDetailsElement).open = false;
    const made = new Deck({
      calm: isCalm(),
      stops: () => {
        const blocks = slides().map((section) => ({ top: topOf(section), height: section.offsetHeight, parts: partsOf(section) }));
        /* The footer belongs to the last slide. */
        return layoutStops(blocks, window.innerHeight, 96, root.scrollHeight - window.innerHeight);
      },
      moved: cutWords,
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
    const shown = shownAt(window.location.hash);
    const id = shown?.id ?? window.location.hash.slice(1);
    const place = id ? placeOf(id) : left && (placeOf(left.id) ?? 0) + left.down;
    if (place !== null) made.to(place, true);
    /* The script in app/layout.tsx has asked for the opening, or it was left before its end. */
    intro.current = root.dataset.view === "ring" && !id && !left && !isCalm();
    root.dataset.view = intro.current ? "ring" : "in";
    const late = window.setTimeout(() => {
      if (intro.current && !stage.current) finish();
    }, PATIENCE);
    if (shown) {
      window.history.replaceState(null, "", window.location.pathname);
      window.history.pushState(null, "", addressOf(shown));
      queueMicrotask(() => setViewing(shown));
    }

    /* Links to places on the page move like the slides do. One to a live demo opens it. */
    const follow = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element).closest?.<HTMLAnchorElement>('a[href^="#"]');
      const demo = link && shownAt(link.hash);
      if (demo?.live) {
        event.preventDefault();
        window.history.pushState(null, "", link!.hash);
        return setViewing(demo);
      }
      const target = link && placeOf(link.hash.slice(1));
      if (target === null || target === undefined) return;
      event.preventDefault();
      window.history.pushState(null, "", link!.hash === "#top" ? window.location.pathname : link!.hash);
      made.to(target);
    };
    document.addEventListener("click", follow, { signal: stop.signal });
    /* A row on the screen that drops down past its end comes into view with what it holds. One that is open from the start does not call the page to it. */
    const reveal = ({ target }: Event) => {
      if (!(target instanceof HTMLDetailsElement) || !target.open) return;
      const { top, bottom } = target.getBoundingClientRect();
      if (top >= window.innerHeight || bottom <= window.innerHeight) return;
      made.measure();
      made.to(placeOf(target.id) ?? window.scrollY);
    };
    document.addEventListener("toggle", reveal, { capture: true, signal: stop.signal });
    window.addEventListener(
      "popstate",
      () => {
        const to = shownAt(window.location.hash);
        closing.current = false;
        setViewing((now) => {
          if (now === null && !to) made.to(placeOf(window.location.hash.slice(1) || "top") ?? 0);
          return to;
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
            { element: document.getElementById("more")!, models: otherEntries.map(({ model }) => model), picked: () => modelOf(picked.current) },
            { element: document.getElementById("outside")!, models: interests.map(({ model }) => model), picked: () => liked.current },
          ],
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
      const shown = { id, live: false };
      window.history.pushState(null, "", addressOf(shown));
      setViewing(shown);
    };
    return {
      open,
      openShown() {
        const slide = slideInView().id;
        /* An interest has no window. */
        if (slide === "outside") return;
        open(isEntry(slide) ? slide : picked.current);
      },
      pick(id) {
        picked.current = id;
      },
      interest(model) {
        liked.current = model;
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

  const move = useCallback((shown: Shown) => {
    window.history.replaceState(null, "", addressOf(shown));
    setViewing(shown);
  }, []);

  /* The page goes to the last entry that was looked at. */
  const closed = useCallback((id: string) => {
    const place = placeOf(id);
    if (place !== null) deck.current?.to(place, true);
    /* The browser has put the keyboard back on what opened the window, unless that was on another slide. */
    const slide = document.getElementById(id);
    if (!slide?.contains(document.activeElement)) slide?.querySelector("button")?.focus({ preventScroll: true });
  }, []);

  return (
    <Actions.Provider value={actions}>
      <div ref={host} className="backdrop" aria-hidden="true" />
      {/* Without a boundary of its own, the whole page would wait for this code before it reacts to anything. */}
      <Suspense>
        <Engine />
      </Suspense>
      {children}
      <EntryWindow shown={viewing} scene={scene} plain={plain} onClose={close} onClosed={closed} onMove={move} />
    </Actions.Provider>
  );
}
