"use client";

import localFont from "next/font/local";
import { useEffect, useState } from "react";
import type { Profile } from "@/data/focus";
import type { Hours } from "@/lib/focus/hours";
import "@/app/focus.css";

/* The typeface of the panel. It loads with the panel, not with the page. Its licence is beside it. */
const font = localFont({
  src: [
    { path: "../app/fonts/dm-sans.woff2", weight: "400 600", style: "normal" },
    { path: "../app/fonts/dm-sans-italic.woff2", weight: "400 600", style: "italic" },
  ],
  variable: "--font-focus",
  preload: false,
});

const DAY = 86400000;
const WEEKS = 16;
const LEGEND = ["0", "<25m", "<1h30", "<3h", "3h+"];

const hm = (min: number) => (min < 60 ? `${min}m` : `${Math.floor(min / 60)}h ${min % 60}m`);
const spell = (day: string, options: Intl.DateTimeFormatOptions) => new Date(`${day}T00:00Z`).toLocaleDateString("en-CA", { timeZone: "UTC", ...options });
const timeOn = ({ days }: Hours, day: string) => (days[day] ? hm(days[day].min) : "nothing");

/* Every day of the 16 weeks that end with this one. A week is a column with Sunday at the top. */
function daysUntil(today: string) {
  const last = Date.parse(today);
  const first = last - (new Date(last).getUTCDay() + (WEEKS - 1) * 7) * DAY;
  return Array.from({ length: (last - first) / DAY + 1 }, (_, i) => new Date(first + i * DAY).toISOString().slice(0, 10));
}

/* A month is named over the first week that starts in it, but not over the last column, where the name has no room. */
function monthsOf(days: string[]) {
  const names = days.filter((_, i) => i % 7 === 0).map((sunday) => spell(sunday, { month: "short" }));
  return names.map((name, week) => ({ name, column: week + 1 })).filter(({ name }, week) => name !== names[week - 1] && week < WEEKS - 1);
}

/*
 * Focus hours from the Latent app, in its colours. The day totals come from
 * /api/focus when the panel opens. They are approximate, and the panel says so.
 */
export function FocusPanel({ profile, name, close }: { profile: Profile; name: string; close: React.ReactNode }) {
  const [hours, setHours] = useState<Hours | null>(null);
  const [failed, setFailed] = useState(false);
  const [pointed, setPointed] = useState<string | null>(null);

  useEffect(() => {
    let gone = false;
    fetch("/api/focus")
      .then((response) => (response.ok ? response.json() : Promise.reject(response.status)))
      .then((answer: Hours) => !gone && setHours(answer))
      .catch(() => !gone && setFailed(true));
    return () => {
      gone = true;
    };
  }, []);

  const days = hours ? daysUntil(hours.today) : [];
  const shown = pointed ?? hours?.today;

  return (
    <div className={`focus-page ${font.variable}`}>
      <header className="focus-top">
        <span className="focus-name">{name}</span>
        <span className="focus-updated">{hours && (hours.updated ? `updated ${spell(hours.updated, { month: "short", day: "numeric" }).toLowerCase()}` : "no sessions yet")}</span>
        {close}
      </header>

      <div className="focus-box">
        <div className="focus-glow" aria-hidden="true" />
        <section className="focus" aria-labelledby="window-title">
          <h2 id="window-title" className="unseen">
            Focus hours
          </h2>
          <div className="focus-side">
            <div className="focus-who">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={profile.photo} alt="" width={68} height={68} />
              <div>
                <strong>@{profile.handle}</strong>
                <a className="focus-add" href={profile.invite} target="_blank" rel="noopener">
                  Add me!
                </a>
              </div>
            </div>
            <dl className="focus-stats">
              <div className="is-big">
                <dt>Today</dt>
                <dd>{hours ? hm(hours.days[hours.today]?.min ?? 0) : "–"}</dd>
              </div>
              <div className="is-big">
                <dt>Daily average</dt>
                <dd>{hours ? hm(hours.dailyAvgMin) : "–"}</dd>
              </div>
              <div>
                <dt>Longest session</dt>
                <dd>{hours ? hm(hours.longestMin) : "–"}</dd>
              </div>
              <div>
                <dt>All time</dt>
                <dd>{hours ? hm(hours.totalMin) : "–"}</dd>
              </div>
            </dl>
          </div>

          <div className="focus-heat">
            <div className="focus-months" aria-hidden="true">
              {monthsOf(days).map(({ name, column }) => (
                <span key={column} style={{ gridColumn: column }}>
                  {name}
                </span>
              ))}
            </div>
            {/* Entering a box is a hover with a mouse and a tap on a phone. */}
            <div className="focus-cells" aria-hidden="true" onPointerLeave={(event) => event.pointerType === "mouse" && setPointed(null)}>
              {hours &&
                days.map((day) => (
                  <i key={day} className={`l${hours.days[day]?.level ?? 0}${day === hours.today ? " is-today" : ""}`} onPointerEnter={() => setPointed(day)} />
                ))}
            </div>
            <div className="focus-under">
              <span className="focus-day">
                {failed && "Hours did not load. Reload the page to try again."}
                {hours && shown && `${spell(shown, { weekday: "short", month: "short", day: "numeric" })}: ${timeOn(hours, shown)}`}
              </span>
              <ul className="focus-legend" aria-label="Focus per day">
                {LEGEND.map((text, level) => (
                  <li key={text}>
                    <i className={`l${level}`} />
                    {text}
                  </li>
                ))}
              </ul>
            </div>
            {hours && (
              <table className="unseen">
                <caption>Focus time by day</caption>
                <tbody>
                  {Object.keys(hours.days)
                    .sort()
                    .reverse()
                    .map((day) => (
                      <tr key={day}>
                        <th scope="row">{spell(day, { dateStyle: "long" })}</th>
                        <td>{timeOn(hours, day)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </div>
      <p className="focus-cap">
        <b>Latent</b>, focus hours, approximate
      </p>
    </div>
  );
}
