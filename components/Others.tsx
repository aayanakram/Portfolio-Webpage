import { otherEntries } from "@/data/entries";
import { Port } from "./Port";

/* Everything after the five main entries, along one closed beam line. */
export function Others() {
  return (
    <section className="others" id="more" aria-labelledby="more-title">
      <h2 id="more-title">More projects and experience</h2>
      <div className="others-line">
        <div className="line" data-line />
        {otherEntries.map((entry, i) => (
          <Port key={entry.id} entry={entry} place={i} />
        ))}
      </div>
    </section>
  );
}
