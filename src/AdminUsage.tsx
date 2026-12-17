import { t, uiLanguage } from "./i18n";
import { useEffect, useState } from "react";
import type { AdminUsage } from "../shared/admin-usage";
import { api } from "./api";
import { ErrorMessage, Icon } from "./components";
import "./admin-usage.css";

const series = [
  ["readers", "New readers"],
  ["posts", "Posts"],
  ["reviews", "Reviews"],
  ["readingUpdates", "Reading updates"],
] as const;
const number = (value: number) =>
  value.toLocaleString(uiLanguage() === "bg" ? "bg-BG" : undefined);
const dateLabel = (value: string) =>
  new Date(value + "T00:00:00Z").toLocaleDateString(
    uiLanguage() === "bg" ? "bg-BG" : undefined,
    {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    },
  );

export function AdminUsagePanel({ revision }: { revision: number }) {
  const [days, setDays] = useState<7 | 30>(7);
  const [metric, setMetric] = useState<(typeof series)[number][0]>("readers");
  const [data, setData] = useState<AdminUsage | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    setError("");
    api<AdminUsage>(`/admin/usage?days=${days}`, { signal: controller.signal })
      .then((value) => {
        if (!controller.signal.aborted) setData(value);
      })
      .catch((reason) => {
        if (!controller.signal.aborted) setError(reason.message);
      });
    return () => controller.abort();
  }, [days, revision, retry]);
  const label = series.find((row) => row[0] === metric)![1];
  const max =
    Math.ceil(
      Math.max(1, ...(data?.daily.map((day) => day[metric]) || [])) / 2,
    ) * 2;
  const sum = data?.daily.reduce((total, day) => total + day[metric], 0) || 0;
  const verified =
    data && data.totals.readers
      ? Math.round((data.totals.verifiedReaders / data.totals.readers) * 100)
      : 0;
  return (
    <section className="view-panel admin-usage" aria-labelledby="usage-title">
      <div className="admin-section-heading">
        <div className="usage-heading">
          <Icon name="chart" />
          <div>
            <h2 id="usage-title">{t("Life on Shelves")}</h2>
            <p>{t("Registrations and recorded community activity.")}</p>
          </div>
        </div>
        <div
          className="usage-period"
          role="group"
          aria-label={t("Usage period")}
        >
          {([7, 30] as const).map((value) => (
            <button
              key={value}
              type="button"
              className="outline-btn"
              aria-pressed={days === value}
              onClick={() => setDays(value)}
            >
              {value} {t("days")}
            </button>
          ))}
        </div>
      </div>
      <ErrorMessage message={error} />
      {error ? (
        <button
          className="outline-btn"
          onClick={() => setRetry((value) => value + 1)}
        >
          {t("Retry statistics")}
        </button>
      ) : !data ? (
        <p role="status">{t("Loading app statistics…")}</p>
      ) : (
        <>
          <p className="admin-meta">
            {dateLabel(data.from)} – {dateLabel(data.to)} {t("· UTC · Updated")}{" "}
            {new Date(data.generatedAt).toLocaleTimeString(
              uiLanguage() === "bg" ? "bg-BG" : undefined,
              {
                hour: "2-digit",
                minute: "2-digit",
              },
            )}
          </p>
          <div className="usage-layout">
            <div className="usage-chart-panel">
              <div
                className="usage-metrics"
                role="group"
                aria-label={t("Chart activity")}
              >
                {series.map(([key, title]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={metric === key}
                    onClick={() => setMetric(key)}
                  >
                    {t(title)}
                    <strong>
                      {number(
                        data.daily.reduce((total, day) => total + day[key], 0),
                      )}
                    </strong>
                  </button>
                ))}
              </div>
              <div className="usage-chart-title">
                <h3>
                  {t(label)} {t("per day")}
                </h3>
                <span>
                  {number(sum)} {t("in this period")}
                </span>
              </div>
              <svg
                className="usage-chart"
                viewBox="0 0 640 220"
                role="img"
                aria-label={
                  uiLanguage() === "bg"
                    ? `${t(label)} по дни. Общо ${sum} за ${days} дни. Точните стойности са в таблицата по дни.`
                    : `${t(label)} per day: ${sum} in ${days} days. Exact values are in the daily breakdown.`
                }
              >
                <title>
                  {t(label)} {t("per day,")} {data.from} {t("to")} {data.to}
                  {t(", UTC")}
                </title>
                {[0, 1, 2].map((n) => (
                  <g key={n}>
                    <line
                      x1="38"
                      x2="632"
                      y1={178 - n * 76}
                      y2={178 - n * 76}
                    />
                    <text x="30" y={182 - n * 76} textAnchor="end">
                      {Math.ceil((max * n) / 2)}
                    </text>
                  </g>
                ))}
                {data.daily.map((day, index) => {
                  const width = 584 / days,
                    height = (day[metric] / max) * 152;
                  return (
                    <g key={day.date}>
                      <rect
                        x={42 + index * width}
                        y={178 - height}
                        width={Math.max(3, width - 5)}
                        height={height}
                        rx="3"
                      >
                        <title>
                          {dateLabel(day.date)}: {day[metric]}{" "}
                          {label.toLowerCase()}
                        </title>
                      </rect>
                      {(index === 0 ||
                        index === days - 1 ||
                        index === Math.floor(days / 2)) && (
                        <text
                          x={42 + index * width + width / 2}
                          y="204"
                          textAnchor="middle"
                        >
                          {dateLabel(day.date)}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
              {sum === 0 && (
                <p className="usage-empty">
                  {t("No")} {label.toLowerCase()}{" "}
                  {t("recorded in this period.")}
                </p>
              )}
              <details className="usage-table">
                <summary>{t("Daily breakdown")}</summary>
                <div className="usage-table-scroll">
                  <table>
                    <caption>{t("Daily recorded activity · UTC")}</caption>
                    <thead>
                      <tr>
                        <th scope="col">{t("Date")}</th>
                        {series.map(([key, title]) => (
                          <th key={key} scope="col">
                            {t(title)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {data.daily.map((day) => (
                        <tr key={day.date}>
                          <th scope="row">{day.date}</th>
                          {series.map(([key]) => (
                            <td key={key}>{number(day[key])}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </div>
            <aside
              className="usage-community"
              aria-label={t("Community totals")}
            >
              <Icon name="community" />
              <h3>{t("Your reading community")}</h3>
              <p className="usage-reader-total">
                <strong>{number(data.totals.readers)}</strong> {t("readers")}
              </p>
              <div className="usage-verification">
                <progress
                  aria-label={t("Email-verified readers")}
                  value={data.totals.verifiedReaders}
                  max={Math.max(1, data.totals.readers)}
                />
                <p>
                  {number(data.totals.verifiedReaders)} {t("email verified ·")}{" "}
                  {verified}%
                </p>
              </div>
              <dl>
                <div>
                  <dt>{t("Readers with saved activity")}</dt>
                  <dd>{number(data.period.activeReaders)}</dd>
                </div>
                <div>
                  <dt>{t("Readers with unexpired sessions")}</dt>
                  <dd>{number(data.totals.signedInReaders)}</dd>
                </div>
                <div>
                  <dt>{t("Books in the catalog")}</dt>
                  <dd>{number(data.totals.catalogBooks)}</dd>
                </div>
                <div>
                  <dt>{t("Books in reader libraries")}</dt>
                  <dd>{number(data.totals.libraryEntries)}</dd>
                </div>
              </dl>
            </aside>
          </div>
          <p className="admin-note">
            {t(
              "Saved activity counts distinct readers who posted, commented, or updated a reading record in this period. Reading updates count current records by their latest update, rather than every edit. These figures exclude page views and deleted records; unexpired sessions do not indicate who is online.",
            )}
          </p>
        </>
      )}
    </section>
  );
}
