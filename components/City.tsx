"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { entries } from "@/data/entries";
import { site } from "@/data/site";
import type { Game, News } from "@/lib/city/game";
import { CAR, stops } from "@/lib/city/story";
import { LIGHT } from "@/lib/models";

const PORTFOLIO = "https://aayan.ca";

/* What the visitor reads about an entry: the name, when it was, and the first two things about it. */
function Blurb({ id, onClose }: { id: string; onClose(): void }) {
  const entry = entries.find((one) => one.id === id)!;
  return (
    <aside className="city-blurb" aria-label={entry.title}>
      <button type="button" className="round-button" onClick={onClose} aria-label="Close">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="m6 6 12 12M18 6 6 18" />
        </svg>
      </button>
      <h2>{entry.title}</h2>
      <p className="city-sub">
        {entry.sub}
        <br />
        {entry.date}
      </p>
      {entry.summary.slice(0, 2).map((text) => (
        <p key={text}>{text}</p>
      ))}
      <a className="button button-main" href={`${PORTFOLIO}/#${id}`} target="_blank" rel="noreferrer">
        Open in portfolio
      </a>
    </aside>
  );
}

/* For a thumb: pushed the way the car should go. */
function Stick({ onMove }: { onMove(turn: number, go: number): void }) {
  const [at, setAt] = useState({ x: 0, y: 0 });
  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const { left, top, width } = event.currentTarget.getBoundingClientRect();
    const half = width / 2;
    const [x, y] = [(event.clientX - left) / half - 1, (event.clientY - top) / half - 1];
    const far = Math.max(1, Math.hypot(x, y));
    setAt({ x: x / far, y: y / far });
    /* The middle is a place to rest. */
    const past = (value: number) => (Math.abs(value) < 0.18 ? 0 : value);
    onMove(past(x / far), past(-y / far) * 1.3);
  };
  const leave = () => {
    setAt({ x: 0, y: 0 });
    onMove(0, 0);
  };
  return (
    <div
      className="city-stick"
      aria-hidden="true"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        move(event);
      }}
      onPointerMove={move}
      onPointerUp={leave}
      onPointerCancel={leave}
    >
      <span style={{ translate: `${at.x * 2.25}rem ${at.y * 2.25}rem` }} />
    </div>
  );
}

export function City() {
  const host = useRef<HTMLDivElement>(null);
  const game = useRef<Game>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  /* Whether the browser cannot draw the city, or a part of it did not arrive. */
  const [why, setWhy] = useState<"view" | "files">("view");
  const [news, setNews] = useState<News>({ phase: "title", next: 0, here: false, gaze: "road", at: null, cargo: "stand", feed: false });
  const [asked, setAsked] = useState<string | null>(null);
  /* The window about a place opens when the car gets there and goes when the car leaves. Closed by hand, it stays closed. */
  const at = useRef<string | null>(null);
  const closed = useRef(new Set<string>());
  /* Nobody needs to be told twice how to read about an object. */
  const [knows, setKnows] = useState(false);
  const [parted, setParted] = useState(false);
  const [touch, setTouch] = useState(false);

  useEffect(() => {
    let gone = false;
    const media = (query: string) => window.matchMedia(query).matches;
    const fail = (reason: "view" | "files") => {
      if (gone) return;
      setWhy(reason);
      setState("failed");
    };
    void import("@/lib/city/game").then(
      ({ Game }) => {
        if (gone || !host.current) return;
        setTouch(media("(pointer: coarse)"));
        try {
          game.current = new Game(host.current, {
            calm: media("(prefers-reduced-motion: reduce)"),
            light: media(LIGHT),
            onNews: (now) => {
              setNews(now);
              const left = at.current;
              if (now.at === left) return;
              at.current = now.at;
              if (now.at && !closed.current.has(now.at)) setAsked(now.at);
              else setAsked((open) => (open === left ? null : open));
            },
            onReady: () => setState("ready"),
            onAsk: (id) => {
              setAsked(id);
              setKnows(true);
            },
            onFail: fail,
          });
        } catch {
          /* The browser gave the game nothing to draw on. */
          return fail("view");
        }
        if (process.env.NODE_ENV === "development") Object.assign(window, { game: game.current });
      },
      /* The game's own code did not arrive. */
      () => fail("files")
    );
    return () => {
      gone = true;
      game.current?.dispose();
      game.current = null;
    };
  }, []);

  const close = () => {
    if (asked) closed.current.add(asked);
    setAsked(null);
  };
  useEffect(() => {
    const press = (event: KeyboardEvent) => event.key === "Escape" && close();
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  });

  const { phase, next, here, gaze, cargo, feed } = news;
  const before = stops[next - 1];
  const stop = stops[next];
  /* Something has to be done here first. */
  const first = stop?.before && cargo !== "drone" ? stop.before : null;
  const done = stop?.before && !first ? stop.before.done : before?.done;

  return (
    <main className="city" data-phase={phase} data-asked={asked !== null || undefined} data-feed={feed || undefined}>
      <div ref={host} className="city-view" />
      {state === "failed" ? (
        <section className="city-title">
          <h1>The city could not load</h1>
          {why === "files" ? (
            <p>A part of the city did not arrive. Check the connection and try again. Everything in the city is also in the portfolio.</p>
          ) : (
            <p>This browser could not draw the 3D view. Everything in the city is also in the portfolio.</p>
          )}
          <div className="actions">
            {why === "files" && (
              <button type="button" className="button button-main" onClick={() => window.location.reload()}>
                Try again
              </button>
            )}
            <a className={why === "files" ? "button" : "button button-main"} href={PORTFOLIO}>
              Open the portfolio
            </a>
          </div>
        </section>
      ) : (
        <>
          {phase === "title" && (
            <section className="city-title">
              <h1>{site.name}’s city</h1>
              <p>A blackout has stopped the city, and one person is missing. Restart everything I have built and worked on, and find them.</p>
              <button type="button" className="button button-main" disabled={state === "loading"} onClick={() => game.current?.begin()}>
                {state === "loading" ? "Loading" : "Drive the EcoCAR"}
              </button>
              {touch ? (
                <p className="city-keys">Steer with the stick. Tap an object to read about it.</p>
              ) : (
                <p className="city-keys">
                  <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> to drive, <kbd>R</kbd> to get back on the road. Move the mouse to look around. Right-click an object to read about it.
                </p>
              )}
            </section>
          )}

          {(phase === "drive" || phase === "flight") && (
            <section className="city-story" aria-live="polite">
              {phase === "flight" ? (
                <p>{here ? before.done : feed ? "This is the drone’s camera. It is looking for the missing person." : "The drone takes off for the hill."}</p>
              ) : (
                <>
                  {done && <p className="city-done">{done}</p>}
                  {!(stop.before && !first) && <p>{stop.goal}</p>}
                  {here && gaze !== "turning" && cargo !== "fitting" && (
                    <button type="button" className="button button-main" onClick={() => game.current?.act()}>
                      {!touch && <kbd>E</kbd>}
                      {gaze === "object" ? (first ?? stop).act : "Look at it"}
                    </button>
                  )}
                  {next > 0 && !knows && !here && <p className="city-keys">{touch ? "Tap" : "Right-click"} any object to read about it.</p>}
                </>
              )}
            </section>
          )}
          {phase === "drive" && (
            <p className="city-count">
              {next} of {stops.length}
            </p>
          )}

          {phase === "end" && !parted && (
            <section className="city-title city-end">
              <h1>The whole city is lit again</h1>
              <p>It took {stops.length + 1} of my projects and jobs, and one careful driver. Thank you.</p>
              <div className="actions">
                <a className="button button-main" href={PORTFOLIO}>
                  Open the portfolio
                </a>
                <a className="button" href={`${PORTFOLIO}/resume.pdf`}>
                  Résumé
                </a>
                <a className="button" href={`mailto:${site.email}`}>
                  Email me
                </a>
                <button type="button" className="button" onClick={() => setParted(true)}>
                  Keep driving
                </button>
              </div>
            </section>
          )}

          {touch && (phase === "drive" || (phase === "end" && parted)) && (
            <Stick
              onMove={(turn, go) => {
                if (game.current) Object.assign(game.current.touch, { turn, go });
              }}
            />
          )}
          {asked && phase !== "title" && <Blurb key={asked} id={asked} onClose={close} />}
          {phase !== "title" && phase !== "flight" && !asked && (
            <button type="button" className="city-car" onClick={() => setAsked(CAR)}>
              About the car
            </button>
          )}
        </>
      )}
    </main>
  );
}
