"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { simpleEarlier, simpleEntries } from "@/data/entries";
import { profile } from "@/data/focus";
import { site } from "@/data/site";
import { EntryDetails } from "./EntryDetails";
import { FocusPanel } from "./FocusPanel";

const address = () => window.location.hash.slice(1);
const subscribe = (change: () => void) => {
  window.addEventListener("hashchange", change);
  return () => window.removeEventListener("hashchange", change);
};

/*
 * The window of Simple view: the text of one entry and nothing else, or the
 * focus hours over the whole page. The address says what is open (/simple#id,
 * /simple#focus), so the rows are ordinary links and Back closes the window.
 * Nothing here may import the 3D code or the demos.
 */
export function SimpleWindow() {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useSyncExternalStore(subscribe, address, () => "");
  const entry = [...simpleEntries, ...simpleEarlier].find((one) => one.id === id);
  const focus = id === "focus" ? profile : null;
  const isOpen = Boolean(entry ?? focus);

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

  const cross = (
    <button type="button" className="round-button window-close" onClick={close} aria-label="Close">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6 6l12 12M18 6 6 18" />
      </svg>
    </button>
  );

  return (
    <dialog
      ref={dialog}
      className={focus ? "window-focus" : "window window-plain"}
      aria-labelledby="window-title"
      onClick={(event) => {
        if (!(event.target as Element).closest(".window-details, .focus, button")) close();
      }}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      {entry && (
        <div className="window-details">
          {cross}
          <EntryDetails entry={entry} />
        </div>
      )}
      {focus && <FocusPanel profile={focus} name={site.name} close={cross} />}
    </dialog>
  );
}
