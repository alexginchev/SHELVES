import { t } from "./i18n";
import { Icon } from "./components";
import { useEffect, useRef, useState } from "react";
import type { Book } from "../shared/types";
import { api } from "./api";
import { ErrorMessage } from "./components";
import { Catalog } from "./Catalog";
type AuthorProfile = {
  name: string;
  bio: string | null;
  birthDate: string | null;
  topWork: string | null;
  workCount: number | null;
  photoUrl: string | null;
  sourceUrl: string;
};

export function AuthorPage({ onBook }: { onBook: (book: Book) => void }) {
  const request = useRef<AbortController | null>(null);
  const [params, setParams] = useState(location.hash.split("?")[1] || "");
  const [revision, setRevision] = useState(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [nextIndex, setNextIndex] = useState(0),
    [hasMore, setHasMore] = useState(true),
    [profile, setProfile] = useState<AuthorProfile | null>(null);
  useEffect(() => {
    const update = () => {
      request.current?.abort();
      setBusy(false);
      setParams(location.hash.split("?")[1] || "");
      setError("");
      setNotice("");
    };
    window.addEventListener("hashchange", update);
    return () => {
      request.current?.abort();
      window.removeEventListener("hashchange", update);
    };
  }, []);
  const query = new URLSearchParams(params),
    name = query.get("name") || "",
    language = query.get("language") || "",
    title = query.get("q") || "";
  async function fetchPage(startIndex: number, controller: AbortController) {
    setBusy(true);
    setError("");
    try {
      const clean = (value: string) =>
        value.replace(/["\\]/g, " ").slice(0, 80);
      const q = `inauthor:"${clean(name)}"${title ? ` intitle:"${clean(title)}"` : ""}`;
      const result = await api<{
        items: Book[];
        warning: string | null;
        hasMore: boolean;
      }>(
        `/books/search?q=${encodeURIComponent(q)}&language=${encodeURIComponent(language)}&details=1&startIndex=${startIndex}`,
        {
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(15000),
          ]),
        },
      );
      if (controller.signal.aborted) return;
      setNotice(
        result.warning ||
          `${result.items.length} Google Books results checked. Matching editions appear below.`,
      );
      if (!result.warning) {
        setNextIndex(startIndex + 10);
        setHasMore(result.hasMore);
      }
      setRevision((r) => r + 1);
    } catch (e) {
      if (!controller.signal.aborted)
        setError(e instanceof Error ? e.message : "Could not load books.");
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  useEffect(() => {
    request.current?.abort();
    setNextIndex(0);
    setHasMore(true);
    setNotice("");
    if (!name) return;
    const controller = new AbortController();
    request.current = controller;
    void fetchPage(0, controller);
    return () => controller.abort();
  }, [name, language, title]);
  useEffect(() => {
    setProfile(null);
    if (!name) return;
    const controller = new AbortController();
    void api<{ profile: AuthorProfile | null }>(
      `/authors/profile?name=${encodeURIComponent(name)}`,
      {
        signal: AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(12000),
        ]),
      },
    )
      .then((result) => {
        if (!controller.signal.aborted) setProfile(result.profile);
      })
      .catch(() => {
        // The book catalogue remains available without third-party biography data.
      });
    return () => controller.abort();
  }, [name]);
  return (
    <>
      <section className="author-page author-profile">
        <div className="author-monogram" aria-hidden="true">
          {profile?.photoUrl ? (
            <img src={profile.photoUrl} alt="" />
          ) : (
            name
              .split(/\s+/)
              .filter(Boolean)
              .map((part) => part[0])
              .filter((_, i, all) => i === 0 || i === all.length - 1)
              .join("")
          )}
        </div>
        <div className="author-profile-copy">
          <span className="section-kicker">{t("AUTHOR")}</span>
          <h2>{name || t("Choose an author from a book page.")}</h2>
          {profile?.bio ? <p className="author-bio">{profile.bio}</p> : null}
          {profile?.topWork ? (
            <p className="author-top-work">
              {t("Known for")} {profile.topWork}
            </p>
          ) : null}
          {profile ? (
            <a
              className="plain-link"
              href={profile.sourceUrl}
              target="_blank"
              rel="noreferrer"
            >
              {t("Author information from Open Library")}{" "}
              <Icon name="arrowUpRight" />
            </a>
          ) : (
            <p>{t("Books & editions in Shelves")}</p>
          )}
        </div>
        <div className="author-profile-actions">
          <button
            className="outline-btn"
            disabled={busy || !name || !hasMore}
            onClick={async () => {
              request.current?.abort();
              const controller = new AbortController();
              request.current = controller;
              await fetchPage(nextIndex, controller);
            }}
          >
            {busy
              ? t("Loading books…")
              : hasMore
                ? t("Find more books")
                : t("All results checked")}
          </button>
          <ErrorMessage message={error} />
          {notice ? <p role="status">{t(notice)}</p> : null}
        </div>
      </section>
      {name ? (
        <Catalog key={`${name}-${revision}`} onBook={onBook} author={name} />
      ) : null}
    </>
  );
}
