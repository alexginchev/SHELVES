import { t } from "./i18n";
import { appVersion, currentRelease, releases } from "../shared/version";
import "./about.css";

export function AboutPage() {
  return (
    <article className="view-panel about-page" aria-labelledby="about-title">
      <a className="plain-link" href="#home">
        {t("Back to Home")}
      </a>
      <header className="about-intro">
        <h2 id="about-title">{t("A place for your reading life.")}</h2>
        <p>
          {t(
            "Shelves brings the books you want to read, the stories you’re reading, and the ones that stay with you into one place.",
          )}
        </p>
        <a className="outline-btn" href="#discover">
          {t("Find your next book")}
        </a>
      </header>

      <div className="about-chapters">
        <section aria-labelledby="about-library">
          <h3 id="about-library">{t("Your books, at your pace.")}</h3>
          <div>
            <p>
              {t(
                "Keep a personal library of books you want to read, are reading, or have finished. Track your progress, arrange custom shelves, and save the thoughts you want to come back to.",
              )}
            </p>
            <a className="plain-link" href="#shelves">
              {t("Explore My Shelves")}
            </a>
          </div>
        </section>
        <section aria-labelledby="about-discovery">
          <h3 id="about-discovery">{t("Follow your curiosity.")}</h3>
          <div>
            <p>
              {t(
                "Browse books and authors, or shape your recommendations with Reading Orbit: three favorites that help Shelves understand your taste. Give feedback on your picks as your reading changes.",
              )}
            </p>
            <a className="plain-link" href="#discover">
              {t("Explore Discover")}
            </a>
          </div>
        </section>
        <section aria-labelledby="about-community">
          <h3 id="about-community">
            {t("Find another reader’s perspective.")}
          </h3>
          <div>
            <p>
              {t(
                "Share a review, join a conversation, and follow readers whose taste speaks to yours. Create book lists to keep for yourself or choose to share with the community.",
              )}
            </p>
            <a className="plain-link" href="#community">
              {t("Meet the community")}
            </a>
          </div>
        </section>
      </div>

      <section className="about-privacy" aria-labelledby="about-privacy-title">
        <h3 id="about-privacy-title">{t("Keep some pages to yourself.")}</h3>
        <p>
          {t(
            "Your personal shelves, reading notes, private ratings, and preferences stay private. Public posts and reviews are shared with other readers; book lists are private unless you publish them.",
          )}
        </p>
        <a className="plain-link" href="#terms">
          {t("Read our terms of use")}
        </a>
      </section>

      <section className="about-version" aria-labelledby="about-version-title">
        <div>
          <h3 id="about-version-title">{t("Growing with every chapter.")}</h3>
          <p>
            {t("Version")} <strong>{appVersion}</strong> · {currentRelease.name}
          </p>
          <p>
            {t(
              "We’re continuing to improve discovery, reading tools, and the everyday details of Shelves.",
            )}
          </p>
        </div>
      </section>
      <section
        className="about-releases"
        aria-labelledby="about-releases-title"
      >
        <h3 id="about-releases-title">{t("What’s new on Shelves")}</h3>
        {releases.map((release) => (
          <details key={release.version} open={release.version === appVersion}>
            <summary>
              <strong>
                {release.version} · {release.name}
              </strong>
              <time dateTime={release.date}>
                {new Date(release.date + "T12:00:00Z").toLocaleDateString(
                  "en-GB",
                  {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                    timeZone: "UTC",
                  },
                )}
              </time>
            </summary>
            <ul>
              {release.changes.map((change) => (
                <li key={change}>{change}</li>
              ))}
            </ul>
          </details>
        ))}
      </section>
    </article>
  );
}
