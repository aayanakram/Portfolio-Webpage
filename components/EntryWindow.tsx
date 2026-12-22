"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import { entries } from "@/data/entries";
import type { Showcase } from "@/lib/accelerator/showcase";
import { LIGHT } from "@/lib/models";
import { unbroken } from "@/lib/text";
import { RepoLink } from "./RepoLink";
import { Still } from "./Still";

const demos = {
  adder: dynamic(() => import("./AdderBoard").then((file) => file.AdderBoard), { ssr: false }),
  radar: dynamic(() => import("./DroneRadar").then((file) => file.DroneRadar), { ssr: false }),
};

type Props = {
  id: string | null;
  /* Changes with the mode, which needs a new picture. */
  scene: number;
  /* 3D is not available in this browser. */
  plain: boolean;
  onClose(): void;
  /* The window has closed on this entry. */
  onClosed(id: string): void;
  onMove(id: string): void;
};

const TURN = 0.26;
const ZOOM = 0.24;

/* "Motor" four times over becomes "Motor, 1 of 4" and so on, so each can be told apart by ear. */
function spoken(labels: string[], index: number) {
  const same = labels.flatMap((label, i) => (label === labels[index] ? [i] : []));
  return same.length > 1 ? `${labels[index]}, ${same.indexOf(index) + 1} of ${same.length}` : labels[index];
}

/* One entry: its object on the left to turn, move and zoom, and everything about it on the right. */
export function EntryWindow({ id, scene, plain, onClose, onClosed, onMove }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const tag = useRef<HTMLDivElement>(null);
  const details = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const demoButton = useRef<HTMLButtonElement>(null);
  const modelButton = useRef<HTMLButtonElement>(null);
  const last = useRef<string | null>(null);
  const [show, setShow] = useState<Showcase | null>(null);
  const [parts, setParts] = useState<{ model: string; labels: string[] } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [lost, setLost] = useState(false);
  /* Whether things move by themselves: as the visitor's device asks, until they have said so here. */
  const [calm, setCalm] = useState(false);
  const [asked, setAsked] = useState<boolean | null>(null);
  const moving = asked ?? !calm;
  const [live, setLive] = useState(false);

  const index = entries.findIndex((entry) => entry.id === id);
  const entry = index < 0 ? null : entries[index];
  const model = entry?.model;
  const isOpen = entry !== null;
  const Demo = live && entry?.demo ? demos[entry.demo] : null;

  /* The picture is made when the window first opens in this mode, and then kept for the next time. One that failed is made anew then. */
  const [made, setMade] = useState<number | null>(null);
  const [shownId, setShownId] = useState(id);
  if (id !== shownId) {
    setShownId(id);
    setLive(false);
    setFailed(null);
    setParts(null);
    if (id === null) {
      setAsked(null);
      if (lost) setMade(null);
    }
  }

  useEffect(() => {
    const element = dialog.current;
    if (!isOpen || !element) return;
    element.showModal();
    closeButton.current?.focus();
    return () => {
      element.close();
      if (last.current) onClosed(last.current);
    };
  }, [isOpen, onClosed]);

  useEffect(() => {
    if (!id) return;
    last.current = id;
    details.current?.scrollTo({ top: 0, behavior: "instant" });
  }, [id]);

  if (isOpen && made !== scene) setMade(scene);
  useEffect(() => {
    if (made === null || plain) return;
    let picture: Showcase | null = null;
    let gone = false;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    void import("@/lib/accelerator/showcase")
      .then(({ Showcase }) => {
        if (gone || !view.current || !tag.current) return;
        picture = new Showcase(view.current, {
          calm,
          light: window.matchMedia(LIGHT).matches,
          mode: document.documentElement.dataset.theme === "light" ? "light" : "dark",
          tag: tag.current,
          onParts: (model, labels) => setParts({ model, labels }),
          onFail: setFailed,
          onLost: setLost,
        });
        setCalm(calm);
        setShow(picture);
      })
      .catch(() => setLost(true));
    return () => {
      gone = true;
      picture?.dispose();
      setShow(null);
      setParts(null);
      setLost(false);
    };
  }, [made, plain]);

  useEffect(() => {
    if (model) void show?.view(model);
    else show?.leave();
  }, [show, model]);

  const labels = parts && parts.model === model ? parts.labels : null;
  const still = plain || lost || failed === model;
  const working = show !== null && labels !== null && !still && !live;

  /* The button that changes between model and demo goes away when pressed, so the keyboard moves on to the other one. */
  const swap = (demo: boolean) => {
    flushSync(() => setLive(demo));
    (demo ? modelButton : demoButton).current?.focus();
  };
  const step = (by: number) => onMove(entries[(index + by + entries.length) % entries.length].id);
  const play = () => {
    show?.play(!moving);
    setAsked(!moving);
  };

  const onKey = (event: KeyboardEvent) => {
    if (!working || event.ctrlKey || event.metaKey || event.altKey) return;
    if ((event.target as HTMLElement).closest(".window-details")) return;
    const actions: Record<string, () => void> = {
      ArrowLeft: () => show.nudge({ turn: -TURN }),
      ArrowRight: () => show.nudge({ turn: TURN }),
      ArrowUp: () => show.nudge({ tilt: -TURN }),
      ArrowDown: () => show.nudge({ tilt: TURN }),
      "+": () => show.nudge({ zoom: -ZOOM }),
      "=": () => show.nudge({ zoom: -ZOOM }),
      "-": () => show.nudge({ zoom: ZOOM }),
      r: () => show.reset(),
    };
    const action = actions[event.key] ?? actions[event.key.toLowerCase()];
    if (!action) return;
    event.preventDefault();
    action();
  };

  return (
    <dialog
      ref={dialog}
      className="window"
      aria-labelledby="window-title"
      onKeyDown={onKey}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className={`window-body${Demo ? " is-live" : ""}`}>
        <div className="window-model" hidden={Demo !== null}>
          <div ref={view} className="window-view">
            {entry && still && <Still className="window-still" model={entry.model} alt={entry.object} />}
            {!still && !labels && <p className="window-wait">Loading the model</p>}
            <div ref={tag} className="part-name" aria-hidden="true" hidden />
          </div>
          {working && (
            <div className="window-bar" role="toolbar" aria-label="Model controls">
              <button type="button" className="round-button" onClick={play} aria-label={moving ? "Pause the movement" : "Play the movement"}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  {moving ? <path d="M9 6v12M15 6v12" /> : <path className="solid" d="M8 5.5v13l10.5-6.5z" />}
                </svg>
              </button>
              <button type="button" className="button" onClick={() => show.reset()}>
                Reset view
              </button>
              {entry?.try && (
                <button type="button" className="button button-main" onClick={() => show.press(0)}>
                  {entry.try}
                </button>
              )}
            </div>
          )}
          {working && (
            <div className="window-parts" role="group" aria-label="Parts of the model">
              {labels.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onFocus={() => show.choose(i)}
                  onBlur={() => show.choose(null)}
                  onClick={() => {
                    show.choose(i);
                    show.press(i);
                  }}
                >
                  {spoken(labels, i)}
                </button>
              ))}
            </div>
          )}
        </div>

        {Demo && (
          <div className="window-demo">
            <Demo />
          </div>
        )}

        {entry && (
          <div className="window-side">
            <div className="window-tools">
              <button type="button" className="round-button" onClick={() => step(-1)} aria-label="Previous entry">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="m14.5 5.5-7 6.5 7 6.5" />
                </svg>
              </button>
              <button type="button" className="round-button" onClick={() => step(1)} aria-label="Next entry">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="m9.5 5.5 7 6.5-7 6.5" />
                </svg>
              </button>
              {live && (
                <button type="button" className="button" ref={modelButton} onClick={() => swap(false)}>
                  Show model
                </button>
              )}
              <button type="button" className="round-button window-close" ref={closeButton} onClick={onClose} aria-label="Close">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
            </div>

            <div ref={details} className="window-details" tabIndex={0} role="region" aria-label="Details" hidden={live}>
              <h2 id="window-title">{unbroken(entry.title)}</h2>
              <div className="facts">
                <div>
                  <p>{entry.sub}</p>
                  <p className="date">{entry.date}</p>
                  {entry.place && <p className="window-place">{entry.place}</p>}
                </div>
                {entry.repo && <RepoLink href={entry.repo} title={entry.title} />}
              </div>
              {entry.summary.length > 1 ? (
                <ul className="window-text">
                  {entry.summary.map((line) => (
                    <li key={line}>{unbroken(line)}</li>
                  ))}
                </ul>
              ) : (
                <p className="window-text">{unbroken(entry.summary[0])}</p>
              )}
              {entry.specs && (
                <dl className="window-specs">
                  {entry.specs.map(([name, value]) => (
                    <div key={name}>
                      <dt>{name}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              )}
              <p className="tags">{entry.tags.join(", ")}</p>
              {(entry.demo || entry.website) && (
                <div className="actions">
                  {entry.demo && (
                    <button type="button" className="button button-main" ref={demoButton} onClick={() => swap(true)}>
                      Try it live
                    </button>
                  )}
                  {entry.website && (
                    <a className="button" href={entry.website} target="_blank" rel="noreferrer">
                      Visit website
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
}
