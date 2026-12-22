"use client";

import Image from "next/image";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { flushSync } from "react-dom";
import { entries } from "@/data/entries";
import type { Stage } from "@/lib/accelerator/stage";

const demos = {
  adder: dynamic(() => import("./AdderBoard").then((file) => file.AdderBoard), { ssr: false }),
  radar: dynamic(() => import("./DroneRadar").then((file) => file.DroneRadar), { ssr: false }),
};

type Props = {
  /* Null while 3D is loading, or where it is not available. */
  stage: Stage | null;
  tag: RefObject<HTMLDivElement | null>;
  id: string | null;
  /* Names of the object's parts, once it has loaded. */
  parts: string[] | null;
  failed: boolean;
  onClose(): void;
  onMove(id: string): void;
};

const TURN = 0.26;
const ZOOM = 0.24;

/* "Arm" four times over becomes "Arm, 1 of 4" and so on, so each can be told apart by ear. */
function spoken(labels: string[], index: number) {
  const same = labels.flatMap((label, i) => (label === labels[index] ? [i] : []));
  return same.length > 1 ? `${labels[index]}, ${same.indexOf(index) + 1} of ${same.length}` : labels[index];
}

export function Viewer({ stage, tag, id, parts, failed, onClose, onMove }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const [apart, setApart] = useState(false);
  const [details, setDetails] = useState(false);
  const [live, setLive] = useState(false);
  const first = useRef<string | null>(null);
  const last = useRef<string | null>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const detailsButton = useRef<HTMLButtonElement>(null);
  const modelButton = useRef<HTMLButtonElement>(null);

  const index = entries.findIndex((entry) => entry.id === id);
  const entry = index < 0 ? null : entries[index];
  const Demo = live && entry?.demo ? demos[entry.demo] : null;

  /* Each object starts whole. */
  const [shownId, setShownId] = useState(id);
  if (id !== shownId) {
    setShownId(id);
    setApart(false);
    setLive(false);
    if (!id) setDetails(false);
  }
  /* So does one that comes back after the graphics were lost. */
  const [shownStage, setShownStage] = useState(stage);
  if (stage !== shownStage) {
    setShownStage(stage);
    setApart(false);
  }

  const isOpen = entry !== null;
  useEffect(() => {
    const element = dialog.current;
    if (!isOpen || !element) return;
    element.showModal();
    closeButton.current?.focus();
    return () => {
      element.close();
      const target = last.current !== first.current && last.current && document.getElementById(last.current);
      first.current = null;
      if (!target) return;
      /* The visitor went on to another entry, so bring the page there. */
      window.history.replaceState(null, "", `#${target.id}`);
      window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY, behavior: "instant" });
      target.querySelector("button")?.focus({ preventScroll: true });
    };
  }, [isOpen]);

  const model = entry?.model;
  useEffect(() => {
    if (!stage || !model || !view.current) return;
    void stage.view(model, view.current);
  }, [stage, model]);
  useEffect(() => {
    if (!isOpen) return;
    return () => stage?.leave();
  }, [stage, isOpen]);
  useEffect(() => {
    if (!id) return;
    first.current ??= id;
    last.current = id;
  }, [id]);

  /* Keep the object centred in the space the details leave free. */
  useEffect(() => {
    if (!stage || !isOpen) return;
    const fit = () => {
      const box = details ? panel.current?.getBoundingClientRect() : null;
      const beside = box ? box.width < window.innerWidth * 0.7 : false;
      stage.leaveRoom({ top: 56, right: box && beside ? box.width : 0, bottom: box && !beside ? window.innerHeight - box.top : 84 });
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [stage, isOpen, details, id]);

  /* The button that changes between model and demo goes away when pressed, so the keyboard moves on to the next one. */
  const swap = (demo: boolean) => {
    flushSync(() => setLive(demo));
    (demo ? modelButton : detailsButton).current?.focus();
  };

  const explode = () => {
    if (!parts) return;
    stage?.explode(!apart);
    setApart(!apart);
  };
  const step = (by: number) => onMove(entries[(index + by + entries.length) % entries.length].id);

  const onKey = (event: KeyboardEvent) => {
    if (!stage || live || event.ctrlKey || event.metaKey || event.altKey) return;
    if ((event.target as HTMLElement).closest(".viewer-details")) return;
    const actions: Record<string, () => void> = {
      ArrowLeft: () => stage.nudge({ turn: -TURN }),
      ArrowRight: () => stage.nudge({ turn: TURN }),
      ArrowUp: () => stage.nudge({ tilt: -TURN }),
      ArrowDown: () => stage.nudge({ tilt: TURN }),
      "+": () => stage.nudge({ zoom: -ZOOM }),
      "=": () => stage.nudge({ zoom: -ZOOM }),
      "-": () => stage.nudge({ zoom: ZOOM }),
      e: explode,
      r: () => stage.reset(),
    };
    const action = actions[event.key] ?? actions[event.key.toLowerCase()];
    if (!action) return;
    event.preventDefault();
    action();
  };

  return (
    <dialog
      ref={dialog}
      className="viewer"
      aria-labelledby="viewer-title"
      onKeyDown={onKey}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div ref={view} className="viewer-view" tabIndex={-1} hidden={Demo !== null}>
        {entry && (!stage || failed) && (
          <Image className="viewer-still" src={`/stills/${entry.model}.webp`} alt={entry.object} width={1200} height={1200} unoptimized />
        )}
        {stage && !parts && !failed && <p className="viewer-wait">Loading the model</p>}
        <div ref={tag} className="part-name" aria-hidden="true" hidden />
      </div>

      {entry && (
        <>
          <header className="viewer-head">
            <h2 id="viewer-title">{entry.title}</h2>
            <button type="button" className="round-button" ref={closeButton} onClick={onClose} aria-label="Close">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </header>

          {Demo && (
            <div className="viewer-demo">
              <Demo />
            </div>
          )}

          <div className="viewer-bar" role="toolbar" aria-label="Viewer controls">
            {live ? (
              <button type="button" className="button button-main" ref={modelButton} onClick={() => swap(false)}>
                Back to the 3D model
              </button>
            ) : (
              <>
                {stage && !failed && (
                  <>
                    <button type="button" className="button button-main" onClick={explode} disabled={!parts}>
                      {apart ? "Assemble" : "Explode"}
                    </button>
                    <button type="button" className="button" onClick={() => stage.reset()} disabled={!parts}>
                      Reset view
                    </button>
                  </>
                )}
                <button type="button" className="button" ref={detailsButton} aria-expanded={details} aria-controls="viewer-details" onClick={() => setDetails(!details)}>
                  Details
                </button>
              </>
            )}
            <span className="viewer-steps">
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
            </span>
          </div>

          <aside ref={panel} id="viewer-details" className="viewer-details" aria-label="Details" hidden={!details || live}>
            <p className="entry-note">
              {entry.note}
              <span>{entry.date}</span>
              {entry.place && <span>{entry.place}</span>}
            </p>
            {entry.summary.length > 1 ? (
              <ul>
                {entry.summary.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            ) : (
              <p>{entry.summary[0]}</p>
            )}
            <ul className="tags" aria-label="Tools and topics">
              {entry.tags.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            {(entry.demo || entry.links.length > 0) && (
              <div className="viewer-links">
                {entry.demo && (
                  <button type="button" className="button button-main" onClick={() => swap(true)}>
                    Try it live
                  </button>
                )}
                {entry.links.map((link) => (
                  <a key={link.href} className="button" href={link.href} target="_blank" rel="noreferrer">
                    {link.label}
                  </a>
                ))}
              </div>
            )}
            <p className="viewer-model">Representative model: {entry.object.toLowerCase().replace("arduino", "Arduino").replace("esp32-s3", "ESP32-S3")}.</p>
          </aside>

          {stage && parts && !live && (
            <div className="viewer-parts" role="group" aria-label="Parts of the model">
              {parts.map((label, i) => (
                <button
                  key={i}
                  type="button"
                  onFocus={() => stage.choose(i)}
                  onBlur={() => stage.choose(null)}
                  onClick={() => {
                    stage.choose(i);
                    stage.press(i);
                  }}
                >
                  {spoken(parts, i)}
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </dialog>
  );
}
