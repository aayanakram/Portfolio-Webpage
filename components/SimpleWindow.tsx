"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { simpleEarlier, simpleEntries } from "@/data/entries";
import { EntryDetails } from "./EntryDetails";

const address = () => window.location.hash.slice(1);
const subscribe = (change: () => void) => {
  window.addEventListener("hashchange", change);
  return () => window.removeEventListener("hashchange", change);
};

/*
 * The window of Simple view: the text of one entry and nothing else. The
 * address says which one is open (/simple#id), so the rows are ordinary links
 * and Back closes the window. Nothing here may import the 3D code or the demos.
 */
export function SimpleWindow() {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useSyncExternalStore(subscribe, address, () => "");
  const entry = [...simpleEntries, ...simpleEarlier].find((one) => one.id === id);
  const isOpen = entry !== undefined;

  /* Whether the page without the window is one step back. It is not when the visitor came straight to an entry's address. */
  const under = useRef(false);
  useEffect(() => subscribe(() => (under.current = address() !== "")), []);
  const close = () => {
    if (under.current) return window.history.back();
    window.history.replaceState(null, "", window.location.pathname);
    window.dispatchEvent(new Event("hashchange"));
  };

  useEffect(() => {
    const element = dialog.current;
    if (!isOpen || !element) return;
    element.showModal();
    return () => element.close();
  }, [isOpen]);

  return (
    <dialog
      ref={dialog}
      className="window window-plain"
      aria-labelledby="window-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      {entry && (
        <div className="window-details">
          <button type="button" className="round-button window-close" onClick={close} aria-label="Close">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
          <EntryDetails entry={entry} />
        </div>
      )}
    </dialog>
  );
}
