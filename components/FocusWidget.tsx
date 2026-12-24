"use client";

import { useEffect, useState } from "react";
import type { Profile } from "@/data/focus";
import type { Hours } from "@/lib/focus/hours";
import { hm, spell } from "@/lib/focus/words";
import { PHONE } from "@/lib/models";
import "@/app/focus.css";

const DAY = 86400000;
const WEEKS = 16;
/* How often an open page asks whether Latent has been opened or closed, in milliseconds. */
const REFRESH = 20000;
/* The most time for each colour, as Latent words it. */
const LEGEND = ["0", "<25m", "<1h30", "<3h", "3h+"];

/* Every day of the 16 weeks that end with this one. A week is a column with Sunday at the top. */
function daysUntil(today: string) {
  const last = Date.parse(today);
  const first = last - (new Date(last).getUTCDay() + (WEEKS - 1) * 7) * DAY;
  return Array.from({ length: (last - first) / DAY + 1 }, (_, i) => new Date(first + i * DAY).toISOString().slice(0, 10));
}

/* A month is named above the first week that starts in it, unless the next name would run into it. */
function monthsOf(days: string[]) {
  const names = days.filter((_, i) => i % 7 === 0).map((sunday) => spell(sunday, { month: "short" }));
  const starts = names.map((name, week) => ({ name, week })).filter(({ name, week }) => name !== names[week - 1] && week < WEEKS - 1);
  return starts.filter(({ week }, i) => !starts[i + 1] || starts[i + 1].week - week > 2);
}

/*
 * Focus hours from the Latent app, in its colours. The day totals come from
 * /api/focus. The numbers stay as they are. The line under the days is about
 * the one that is pointed at or tapped, or else today. While Latent is open, the widget says so. Phones do not show it (focus.css).
 */
export function FocusWidget({ profile }: { profile: Profile }) {
  const [hours, setHours] = useState<Hours | null>(null);
  const [failed, setFailed] = useState(false);
  const [pointed, setPointed] = useState<string | null>(null);

  useEffect(() => {
    if (window.matchMedia(PHONE).matches) return;
    let gone = false;
    const load = () => {
      if (document.hidden) return;
      fetch("/api/focus", { cache: "no-store" })
        .then((response) => (response.ok ? response.json() : Promise.reject(response.status)))
        .then((answer: Hours) => {
          if (gone) return;
          setHours(answer);
          setFailed(false);
        })
        .catch(() => !gone && setFailed(true));
    };
    load();
    const timer = window.setInterval(load, REFRESH);
    document.addEventListener("visibilitychange", load);
    return () => {
      gone = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
    };
  }, []);

  const days = hours ? daysUntil(hours.today) : [];
  const timeOn = (day: string | undefined) => (hours && day ? hm(hours.days[day]?.min ?? 0) : "–");
  const shown = pointed ?? hours?.today;
  const stats: [label: string, time: string][] = [
    ["Today", timeOn(hours?.today)],
    ["Daily average", hours ? hm(hours.dailyAvgMin) : "–"],
    ["Total time", hours ? hm(hours.totalMin) : "–"],
    ["Longest session", hours ? hm(hours.longestMin) : "–"],
  ];

  return (
    <section className="focus" aria-label="Focus hours">
      <div className="focus-in">
        <div className="focus-who">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={profile.photo} alt="" width={44} height={44} />
          <div>
            <p className="focus-name">
              <strong>@{profile.handle}</strong>
            </p>
            {/* If the last answer did not arrive, nobody knows. */}
            <p className="focus-live" role="status">
              {hours?.live && !failed && (
                <>
                  <i />
                  Working right now
                </>
              )}
            </p>
            <a href={profile.invite} target="_blank" rel="noopener" aria-label={`Add me! @${profile.handle} on Latent`}>
              Add me!
            </a>
          </div>
        </div>
        {failed && !hours ? (
          <p className="focus-failed">Hours did not load.</p>
        ) : (
          <dl className="focus-stats">
            {stats.map(([label, time]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{time}</dd>
              </div>
            ))}
          </dl>
        )}
        <div className="focus-heat">
          <div className="focus-months" aria-hidden="true">
            {monthsOf(days).map(({ name, week }) => (
              <span key={week} style={{ gridColumnStart: week + 1 }}>
                {name}
              </span>
            ))}
          </div>
          {/* Entering a box is a hover with a mouse and a tap on a phone. */}
          <div className="focus-cells" aria-hidden="true" onPointerLeave={(event) => event.pointerType === "mouse" && setPointed(null)}>
            {days.map((day) => (
              <i key={day} className={`l${hours?.days[day]?.level ?? 0}${day === hours?.today ? " is-today" : ""}`} onPointerEnter={() => setPointed(day)} />
            ))}
          </div>
          <p className="focus-day" aria-hidden="true">
            {hours && shown && `${spell(shown, { weekday: "short", month: "short", day: "numeric" })}: ${hours.days[shown] ? timeOn(shown) : "nothing"}`}
          </p>
          <ul className="focus-legend" aria-label="Focus time in a day, by colour">
            {LEGEND.map((most, level) => (
              <li key={most}>
                <i className={`l${level}`} />
                {most}
              </li>
            ))}
          </ul>
        </div>
        {hours && (
          <table className="unseen">
            <caption>Focus time by day, approximate</caption>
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
