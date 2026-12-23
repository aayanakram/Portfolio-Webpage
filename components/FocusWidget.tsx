"use client";

import { useEffect, useState } from "react";
import type { Profile } from "@/data/focus";
import type { Hours } from "@/lib/focus/hours";
import "@/app/focus.css";

const DAY = 86400000;
const WEEKS = 16;

const hm = (min: number) => (min < 60 ? `${min}m` : `${Math.floor(min / 60)}h ${min % 60}m`);
const spell = (day: string, options: Intl.DateTimeFormatOptions) => new Date(`${day}T00:00Z`).toLocaleDateString("en-CA", { timeZone: "UTC", ...options });

/* Every day of the 16 weeks that end with this one. A week is a column with Sunday at the top. */
function daysUntil(today: string) {
  const last = Date.parse(today);
  const first = last - (new Date(last).getUTCDay() + (WEEKS - 1) * 7) * DAY;
  return Array.from({ length: (last - first) / DAY + 1 }, (_, i) => new Date(first + i * DAY).toISOString().slice(0, 10));
}

/*
 * Focus hours from the Latent app, in its colours. The day totals come from
 * /api/focus. They are approximate, and the widget says so. Pointing at a day,
 * or tapping it, shows that day in place of today.
 */
export function FocusWidget({ profile }: { profile: Profile }) {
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

  const shown = pointed ?? hours?.today;
  const timeOn = (day: string | undefined) => (hours && day ? hm(hours.days[day]?.min ?? 0) : "–");

  return (
    <section className="focus" aria-label="Focus hours">
      <div className="focus-in">
        <div className="focus-who">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={profile.photo} alt="" width={44} height={44} />
          <div>
            <p className="focus-name">
              <strong>@{profile.handle}</strong> on Latent
            </p>
            <p className="focus-title">Focus, approximate</p>
            {profile.invite && (
              <a href={profile.invite} target="_blank" rel="noopener" aria-label={`Add me! @${profile.handle} on Latent`}>
                Add me!
              </a>
            )}
          </div>
        </div>
        {failed ? (
          <p className="focus-failed">Hours did not load. Reload the page to try again.</p>
        ) : (
          <dl className="focus-stats">
            <div>
              <dt>{pointed && pointed !== hours?.today ? spell(pointed, { month: "short", day: "numeric" }) : "Today"}</dt>
              <dd>{timeOn(shown)}</dd>
            </div>
            <div className="focus-average">
              <dt>Daily average</dt>
              <dd>{hours ? hm(hours.dailyAvgMin) : "–"}</dd>
            </div>
          </dl>
        )}
        <div className="focus-heat">
          <p>
            Focus, approximate
            {hours?.updated && `, updated ${spell(hours.updated, { month: "short", day: "numeric" })}`}
          </p>
          {/* Entering a box is a hover with a mouse and a tap on a phone. */}
          <div className="focus-cells" aria-hidden="true" onPointerLeave={(event) => event.pointerType === "mouse" && setPointed(null)}>
            {hours &&
              daysUntil(hours.today).map((day) => (
                <i key={day} className={`l${hours.days[day]?.level ?? 0}${day === hours.today ? " is-today" : ""}`} onPointerEnter={() => setPointed(day)} />
              ))}
          </div>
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
                    <td>{timeOn(day)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
