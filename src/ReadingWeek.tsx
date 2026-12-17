import { useEffect, useState } from "react";
import type { Reading } from "../shared/types";
import { api } from "./api";
import { Icon } from "./components";
type Summary = {
  week: { day: string; pages: number; finished: number }[];
  streak: number;
  activeDays: number;
};
export function ReadingWeek({
  revision,
  library,
}: {
  revision: number;
  library: Reading[];
}) {
  const [data, setData] = useState<Summary>(),
    [failed, setFailed] = useState(false),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    setFailed(false);
    api<Summary>("/reading-week", { signal: c.signal })
      .then(setData)
      .catch(() => {
        if (!c.signal.aborted) setFailed(true);
      });
    return () => c.abort();
  }, [revision, retry]);
  if (failed)
    return (
      <button className="plain-link" onClick={() => setRetry((r) => r + 1)}>
        Retry weekly summary
      </button>
    );
  if (!data) return <p role="status">Loading your week…</p>;
  const pages = data.week.reduce((n, d) => n + d.pages, 0),
    finished = data.week.reduce((n, d) => n + d.finished, 0);
  const peak = Math.max(1, ...data.week.map((d) => d.pages));
  const total = library.filter((r) => r.status === "Finished").length;
  const achievements: [string, number, number, string][] = [
    ["First finish", total, 1, "books finished"],
    ["Seven reading days", data.activeDays, 7, "days logged"],
    ["A shelf of ten", total, 10, "books finished"],
  ];
  return (
    <section className="reading-week" aria-label="Private weekly summary">
      <div className="week-heading">
        <div>
          <span className="section-kicker">LAST SEVEN DAYS · UTC</span>
          <h3>Your week in books</h3>
        </div>
        <strong>{data.streak}-day streak</strong>
      </div>
      <p>
        {pages} pages logged · {finished} {finished === 1 ? "book" : "books"}{" "}
        finished
      </p>
      <div className="week-plot">
        {data.week.map((d) => (
          <div key={d.day} title={d.day + " · " + d.pages + " pages"}>
            <small>{d.pages}</small>
            <div>
              <i
                style={{
                  height:
                    Math.max(d.finished ? 5 : 0, (d.pages / peak) * 100) + "%",
                }}
              />
            </div>
            <span>
              {new Date(d.day + "T12:00Z").toLocaleDateString("en", {
                weekday: "short",
                timeZone: "UTC",
              })}
            </span>
          </div>
        ))}
      </div>
      <small>
        Log pages or finish a book to keep your streak. Progress starts with
        your first update after this release.
      </small>
      <h4>Achievements</h4>
      <ul>
        {achievements.map(([name, n, target, unit]) => (
          <li key={name} className={n >= target ? "earned" : ""}>
            <Icon name={n >= target ? "check" : "star"} />
            <span>
              {name}
              <small>
                {n >= target
                  ? "Earned"
                  : Math.min(n, target) + " / " + target + " " + unit}
              </small>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
