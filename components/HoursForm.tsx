"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { Hours } from "@/lib/focus/hours";
import { hm, spell } from "@/lib/focus/words";
import "@/app/hours.css";

const load = (): Promise<Hours> => fetch("/api/focus", { cache: "no-store" }).then((response) => (response.ok ? response.json() : Promise.reject(response.status)));

/* The fields start with what the site shows for the picked day. The password goes to /api/focus in a header and is kept nowhere but in the browser's own password store. */
export function HoursForm({ handle, first }: { handle: string; first: string | null }) {
  const [hours, setHours] = useState<Hours | null>(null);
  const [day, setDay] = useState("");
  const [time, setTime] = useState({ h: "", m: "" });
  const [state, setState] = useState<{ busy?: boolean; bad?: boolean; text?: string }>({});

  const pick = (next: string, from: Hours | null = hours) => {
    const min = from?.days[next]?.min ?? 0;
    setDay(next);
    setTime({ h: String(Math.floor(min / 60)), m: String(min % 60) });
  };
  useEffect(() => {
    load()
      .then((answer) => {
        setHours(answer);
        pick(answer.today, answer);
      })
      .catch(() => setState({ bad: true, text: "The hours did not load. Reload the page." }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const send = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const key = String(new FormData(event.currentTarget).get("password"));
    const minutes = Number(time.h) * 60 + Number(time.m);
    if (minutes > 1440) return setState({ bad: true, text: "A day has 24 hours." });
    setState({ busy: true });
    try {
      const response = await fetch("/api/focus", { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: JSON.stringify({ day, minutes }) });
      if (response.status === 401) return setState({ bad: true, text: "Wrong password. Nothing was changed." });
      if (response.status === 429) return setState({ bad: true, text: "Too many wrong passwords. Wait ten minutes and try again. Nothing was changed." });
      if (!response.ok) throw new Error();
      setState({ text: `Saved. ${spell(day, { month: "long", day: "numeric" })} is now ${hm(minutes)}.` });
      setHours(await load());
    } catch {
      setState((now) => (now.busy ? { bad: true, text: "Could not save. Try again." } : now));
    }
  };

  return (
    <form className="hours-form" onSubmit={send}>
      <label className="hours-day">
        Day
        <input type="date" required min={first ?? undefined} max={hours?.today} value={day} onChange={(event) => pick(event.target.value)} />
      </label>
      <label>
        Hours
        <input type="number" inputMode="numeric" required min={0} max={24} value={time.h} onChange={(event) => setTime({ ...time, h: event.target.value })} />
      </label>
      <label>
        Minutes
        <input type="number" inputMode="numeric" required min={0} max={59} value={time.m} onChange={(event) => setTime({ ...time, m: event.target.value })} />
      </label>
      {/* So that the browser offers to keep the password. */}
      <input type="text" name="username" autoComplete="username" value={handle} readOnly hidden />
      <label className="hours-key">
        Password
        <input type="password" name="password" autoComplete="current-password" required />
      </label>
      <button type="submit" className="button button-main" disabled={!hours || state.busy}>
        Save
      </button>
      <p role="status" className={state.bad ? "is-bad" : undefined}>
        {state.text}
      </p>
    </form>
  );
}
