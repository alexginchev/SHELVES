import { ReadingWeek } from "./ReadingWeek";
import "./next-chapter.css";
import { AuthRecovery, readAuthLink } from "./AuthRecovery";
import { HeaderSearch } from "./HeaderSearch";
import {
  BrandMark,
  BrandLoading,
  SiteFooter,
  SiteInformation,
} from "./SiteIdentity";
import { LanguageSelect } from "./LanguageSelect";
import { usePagedFeed, FeedMore } from "./PagedFeed";
import { SafetySettings } from "./SocialSafety";
import { ProfileIdentity, ProfileManagement } from "./ProfileIdentity";
import { CurrentlyReading } from "./CurrentlyReading";
import { FeaturedShelf, type Theme } from "./FeaturedShelf";
import { ReaderName } from "./ShelvesBadge";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentType,
} from "react";
import type {
  Book,
  User,
  Reading,
  Shelf,
  Post,
  Recommendation,
  Reader,
  Stats,
  ReadingStatus,
} from "../shared/types";
import { api, json } from "./api";
import {
  Avatar,
  BookCard,
  Cover,
  ErrorMessage,
  Icon,
  PostCard,
} from "./components";
import {
  AuthDialog,
  BookDialog,
  ProfileForm,
  SimpleForm,
  ShelfDialog,
} from "./forms";
import { BookLanguageSettings } from "./BookLanguageSettings";
import { automaticBookLanguage } from "./book-language";
import { CookieConsent } from "./CookieConsent";
import { readCookieChoice } from "./cookie-choice";
import { ExploreShelf, LibraryShelves, LibraryShelf } from "./LibraryShelves";
import { HomeFeedDiscovery } from "./HomeFeedDiscovery";
import { MonthlyEditions } from "./MonthlyEditions";
import { workIdentity } from "../shared/book-identity";
import { RatingStars } from "./StarRating";

function route<Props extends object>(
  load: () => Promise<ComponentType<Props>>,
) {
  const View = lazy(async () => ({ default: await load() }));
  return function Route(props: Props) {
    return (
      <Suspense fallback={<p role="status">Opening this page…</p>}>
        <View {...props} />
      </Suspense>
    );
  };
}
const AboutPage = route(() => import("./AboutPage").then((m) => m.AboutPage));
const SupportPage = route(() =>
  import("./SupportPage").then((m) => m.SupportPage),
);
const AdminDashboard = route(() =>
  import("./AdminDashboard").then((m) => m.AdminDashboard),
);
const AuthorPage = route(() =>
  import("./AuthorPage").then((m) => m.AuthorPage),
);
const BookPage = route(() => import("./BookPage").then((m) => m.BookPage));
const ReaderPage = route(() =>
  import("./ReaderPage").then((m) => m.ReaderPage),
);
const Notifications = route(() =>
  import("./Notifications").then((m) => m.Notifications),
);
const PostPage = route(() => import("./Notifications").then((m) => m.PostPage));
const Lists = route(() => import("./Lists").then((m) => m.Lists));
const AccountSettings = route(() =>
  import("./AccountSettings").then((m) => m.AccountSettings),
);
const ReadingPreferences = route(() =>
  import("./ReadingPreferences").then((m) => m.ReadingPreferences),
);
const Catalog = route(() => import("./Catalog").then((m) => m.Catalog));
const ReaderDirectory = route(() =>
  import("./ReaderDirectory").then((m) => m.ReaderDirectory),
);
const views = {
  admin: "Admin dashboard",
  "admin-content": "Community content",
  "admin-history": "Decision history",
  about: "About Shelves",
  support: "Support",
  "support-inbox": "Support inbox",
  terms: "Terms of use",
  cookies: "Cookies",
  home: "The reading shelf",
  discover: "Find your next favorite",
  shelves: "Your personal library",
  community: "Better stories, together",
  journal: "Notes worth keeping",
  profile: "Your reading life",
  book: "Between the pages",
  reader: "A reader's corner",
  notifications: "Your notifications",
  post: "From the reading room",
  lists: "Collections worth sharing",
  list: "A collection of stories",
  settings: "Account settings",
  safety: "Your reading circle controls",
  moderation: "Community reports",
  "moderation-accounts": "Account moderation",
  preferences: "Your reading orbit",
  author: "Authors",
  catalog: "Browse the catalogue",
  readers: "Find your reading people",
};
type View = keyof typeof views;
const nav: [View, string, string][] = [
  ["home", "Home", "home"],
  ["discover", "Discover", "search"],
  ["shelves", "My shelves", "shelves"],
  ["community", "Reading circle", "community"],
  ["journal", "Reading journal", "journal"],
  ["lists", "Book lists", "shelves"],
];
const statuses: ReadingStatus[] = [
  "Currently reading",
  "Want to read",
  "Finished",
  "Did not finish",
];
const readBookId = () =>
  /^book\/([a-zA-Z0-9_-]{1,80})$/.exec(
    location.hash.slice(1).split("?")[0],
  )?.[1] || null;
const readReaderId = () =>
  /^reader\/([a-zA-Z0-9_-]{1,80})$/.exec(location.hash.slice(1))?.[1] || null;
const readPostId = () =>
  /^post\/([a-zA-Z0-9_-]{1,80})$/.exec(location.hash.slice(1))?.[1] || null;
const readListId = () =>
  /^list\/([a-zA-Z0-9_-]{1,80})$/.exec(location.hash.slice(1))?.[1] || null;
const readShelf = () =>
  location.hash.startsWith("#shelves?")
    ? new URLSearchParams(location.hash.split("?")[1]).get("shelf") || ""
    : "";
const readView = (): View =>
  readListId()
    ? "list"
    : readBookId()
      ? "book"
      : readReaderId()
        ? "reader"
        : readPostId()
          ? "post"
          : Object.hasOwn(views, location.hash.slice(1).split("?")[0])
            ? (location.hash.slice(1).split("?")[0] as View)
            : "home";
type Snapshot = {
  user: User | null;
  bookLanguagePreference: string;
  books: Book[];
  recommendations: Recommendation[];
  recommendationSource: "groq" | "shelves";
  recommendationStatus:
    "off" | "ready" | "refreshing" | "stale" | "unavailable";
  posts: Post[];
  readers: Reader[];
  library: Reading[];
  shelves: Shelf[];
  stats: Stats | null;
  unreadNotifications: number;
  preferencesCompleted: boolean;
  favoriteBookCount: number;
};
const empty: Snapshot = {
  user: null,
  bookLanguagePreference: "",
  books: [],
  recommendations: [],
  recommendationSource: "shelves",
  recommendationStatus: "off",
  posts: [],
  readers: [],
  library: [],
  shelves: [],
  stats: null,
  unreadNotifications: 0,
  preferencesCompleted: false,
  favoriteBookCount: 0,
};
export function App() {
  const [authLink, setAuthLink] = useState(readAuthLink);
  useEffect(() => {
    const updateAuthLink = () => {
      const link = readAuthLink();
      if (link) setAuthLink(link);
    };
    window.addEventListener("hashchange", updateAuthLink);
    return () => window.removeEventListener("hashchange", updateAuthLink);
  }, []);
  const [data, setData] = useState<Snapshot>(empty),
    [bookId, setBookId] = useState<string | null>(readBookId),
    [readerId, setReaderId] = useState<string | null>(readReaderId),
    [postId, setPostId] = useState<string | null>(readPostId),
    [listId, setListId] = useState<string | null>(readListId),
    [revision, setRevision] = useState(0),
    [view, setView] = useState<View>(readView),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [auth, setAuth] = useState(false),
    [book, setBook] = useState<Book | null>(null),
    [shelf, setShelf] = useState(readShelf),
    [shelfAction, setShelfAction] = useState<{
      shelf: Shelf;
      deleting: boolean;
    } | null>(null),
    [libraryQuery, setLibraryQuery] = useState(""),
    [librarySort, setLibrarySort] = useState("recent"),
    [composer, setComposer] = useState<{
      kind: "post" | "shelf" | "comment" | "delete";
      post?: Post;
    } | null>(null),
    [busy, setBusy] = useState(false),
    [filter, setFilter] = useState("all"),
    [showBackToTop, setShowBackToTop] = useState(false);
  const [searchLanguage, setSearchLanguage] = useState("");
  const [query, setQuery] = useState(""),
    [search, setSearch] = useState<{
      items: Book[];
      source: string;
      warning: string | null;
    } | null>(null),
    [searching, setSearching] = useState(false),
    [searchError, setSearchError] = useState(""),
    [searchRetry, setSearchRetry] = useState(0),
    [searchComposing, setSearchComposing] = useState(false);
  const generation = useRef(0);
  const [theme, setTheme] = useState<Theme>(() =>
    document.documentElement.dataset.theme === "light" ? "light" : "dark",
  );
  useEffect(() => {
    const update = () => setShowBackToTop(window.scrollY > 480);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("theme", theme);
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", theme === "light" ? "#ffffff" : "#121212");
  }, [theme]);
  useEffect(() => {
    const userId = data.user?.id;
    if (!userId) return;
    const controller = new AbortController();
    let pending = false;
    const update = async () => {
      if (document.hidden || pending) return;
      pending = true;
      try {
        const result = await api<{ unread: number }>("/notifications/unread", {
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(15000),
          ]),
        });
        if (!controller.signal.aborted)
          setData((current) =>
            current.user?.id === userId
              ? { ...current, unreadNotifications: result.unread }
              : current,
          );
      } catch {
        /* Keep the last confirmed count; the inbox provides explicit retry. */
      } finally {
        pending = false;
      }
    };
    const timer = setInterval(() => void update(), 30000);
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      controller.abort();
      clearInterval(timer);
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, [data.user?.id]);
  const refresh = useCallback(async () => {
    const version = ++generation.current;
    try {
      const preferred =
        localStorage.getItem("bookLanguage") ||
        (readCookieChoice() === "region" ? automaticBookLanguage() : "en");
      const snapshot = await api<Snapshot>(
        `/snapshot?view=shell&language=${encodeURIComponent(preferred)}`,
      );
      if (version === generation.current) {
        setData(snapshot);
        setError("");
        setRevision((value) => value + 1);
      }
    } catch (e) {
      if (version === generation.current)
        setError(e instanceof Error ? e.message : "Could not load Shelves.");
    } finally {
      if (version === generation.current) setLoading(false);
    }
  }, []);
  useEffect(() => {
    if (!data.user || data.recommendationStatus !== "refreshing") return;
    let checks = 0;
    const timer = window.setInterval(() => {
      if (!document.hidden && checks++ < 10) void refresh();
      if (checks >= 10) window.clearInterval(timer);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [data.user?.id, data.recommendationStatus, refresh]);
  useEffect(() => {
    const update = () => {
      void refresh();
    };
    window.addEventListener("shelves-safety-changed", update);
    return () => window.removeEventListener("shelves-safety-changed", update);
  }, [refresh]);
  useEffect(() => {
    void refresh();
    return () => {
      generation.current++;
    };
  }, [refresh]);
  useEffect(() => {
    const update = () => void refresh();
    window.addEventListener("shelves-cookie-choice", update);
    return () => window.removeEventListener("shelves-cookie-choice", update);
  }, [refresh]);
  useEffect(() => {
    const update = () => {
      setView(readView());
      setBookId(readBookId());
      setReaderId(readReaderId());
      setPostId(readPostId());
      setListId(readListId());
      setShelf(readShelf());
    };
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 4000);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    setSearchError("");
    setSearch(null);
    if (view !== "discover" || query.trim().length < 2 || searchComposing) {
      setSearching(false);
      return;
    }
    const controller = new AbortController();
    setSearching(true);
    const timer = setTimeout(() => {
      api<{ items: Book[]; source: string; warning: string | null }>(
        `/books/search?q=${encodeURIComponent(query.trim())}&language=${encodeURIComponent(searchLanguage)}`,
        {
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(15000),
          ]),
        },
      )
        .then((result) => {
          if (!controller.signal.aborted) setSearch(result);
        })
        .catch((e) => {
          if (!controller.signal.aborted)
            setSearchError(e instanceof Error ? e.message : "Search failed.");
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearching(false);
        });
    }, 400);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, view, searchLanguage, searchRetry, searchComposing]);
  useEffect(() => {
    document.title = `${views[view]} · Shelves`;
  }, [view]);
  function navigate(next: View, selectedShelf = "") {
    setView(next);
    setShelf(next === "shelves" ? selectedShelf : "");
    location.hash =
      next === "shelves" && selectedShelf
        ? `shelves?shelf=${encodeURIComponent(selectedShelf)}`
        : next;
    setFilter("all");
  }
  function openBookPage(selected: Book) {
    setBookId(selected.id);
    setView("book");
    location.hash = `book/${selected.id}`;
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  function requireUser() {
    if (!data.user) {
      setAuth(true);
      return false;
    }
    return true;
  }
  async function mutate(action: () => Promise<unknown>, message: string) {
    if (!requireUser() || busy) return;
    setBusy(true);
    try {
      await action();
      await refresh();
      setNotice(message);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }
  const recentPicks = useRef<string[]>([]);
  useEffect(() => {
    recentPicks.current = [];
  }, [data.user?.id, data.bookLanguagePreference]);
  async function refreshPicks() {
    if (!data.user || busy) return;
    const owner = data.user.id;
    const ids = data.recommendations.slice(0, 4).map((b) => b.id);
    const skip = [...new Set([...recentPicks.current, ...ids])].slice(-32);
    setBusy(true);
    try {
      const language =
        data.bookLanguagePreference ||
        localStorage.getItem("bookLanguage") ||
        (readCookieChoice() === "region" ? automaticBookLanguage() : "en");
      const { items } = await api<{ items: Recommendation[] }>(
        "/recommendations/refresh",
        json("POST", { language, skip }),
      );
      if (items.length) {
        recentPicks.current = skip;
        setData((prev) =>
          prev.user?.id === owner
            ? {
                ...prev,
                recommendations: items,
                recommendationSource: "shelves",
              }
            : prev,
        );
        setNotice("Fresh picks from your reading preferences.");
      } else {
        recentPicks.current = [];
        setNotice(
          "You’ve seen the available matches. Your current picks are still here.",
        );
      }
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Could not refresh picks.");
    } finally {
      setBusy(false);
    }
  }
  const ratePick = (book: Book, signal: "more" | "less") =>
    void mutate(
      () =>
        api(`/recommendations/${book.id}/feedback`, json("PUT", { signal })),
      signal === "more"
        ? `We'll look for more stories like ${book.title}.`
        : `We'll show fewer stories like ${book.title}.`,
    );
  const saved = async () => {
    await refresh();
    setNotice("Saved to your Shelves account.");
  };
  async function signOut() {
    setBusy(true);
    try {
      await api("/auth/logout", { method: "POST" });
      await refresh();
      setShelf("");
      setNotice("You have signed out.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not sign out.");
    } finally {
      setBusy(false);
    }
  }
  const spotlight =
    data.books.find((b) => b.id === "seed-garden") || data.books[0];
  const username = data.user?.displayName || "Reader";
  const filteredLibrary = data.library
    .filter(
      (r) =>
        (!shelf || r.status === shelf || r.shelfIds.includes(shelf)) &&
        `${r.book.title} ${r.book.author}`
          .toLowerCase()
          .includes(libraryQuery.trim().toLowerCase()),
    )
    .sort((a, b) =>
      librarySort === "title"
        ? a.book.title.localeCompare(b.book.title)
        : librarySort === "author"
          ? a.book.author.localeCompare(b.book.author)
          : librarySort === "rating"
            ? b.rating - a.rating
            : 0,
    );
  const selectedShelf = data.shelves.find((s) => s.id === shelf);
  const goal = data.stats?.goal || 30,
    finished = data.stats?.finished || 0,
    pct = Math.min(100, Math.round((finished / goal) * 100));
  const feedPage = usePagedFeed(
    view === "home" && filter === "all" ? "for-you" : filter,
    revision,
    view === "home" || view === "community",
    undefined,
    data.user?.id,
  );
  const visiblePosts = feedPage.items;
  const shelfTitle =
    data.shelves.find((s) => s.id === shelf)?.name || shelf || "All books";
  const startPost = () => {
    if (requireUser()) setComposer({ kind: "post" });
  };
  return (
    <>
      <div className="app-shell">
        <aside className="sidebar">
          <a className="brand" href="#home" aria-label="Shelves home">
            <BrandMark />
          </a>
          <div className="sidebar-body">
            <nav className="main-nav" aria-label="Main navigation">
              {nav.map(([key, label, icon]) => (
                <button
                  key={key}
                  className={`nav-item ${view === key ? "active" : ""}`}
                  onClick={() => {
                    setShelf("");
                    navigate(key);
                  }}
                  aria-current={view === key ? "page" : undefined}
                >
                  <span className="nav-icon">
                    <Icon name={icon} />
                  </span>
                  {label}
                </button>
              ))}
            </nav>
            <details
              className="shelf-shortcuts"
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) {
                  event.currentTarget.open = false;
                }
              }}
            >
              <summary>Quick shelves</summary>
              <nav className="shelf-nav" aria-label="Book shelves">
                {statuses.map((status, i) => (
                  <button
                    className="shelf-link"
                    key={status}
                    onClick={(event) => {
                      event.currentTarget
                        .closest("details")
                        ?.removeAttribute("open");
                      navigate("shelves", status);
                    }}
                  >
                    <i
                      className={`shelf-dot ${i === 0 ? "sage" : i === 1 ? "coral" : "blue"}`}
                    />
                    <span className="shelf-name">{status}</span>
                    <span className="shelf-count">
                      {data.library.filter((r) => r.status === status).length}
                    </span>
                  </button>
                ))}
                {data.shelves.map((s) => (
                  <button
                    key={s.id}
                    className="shelf-link"
                    onClick={(event) => {
                      event.currentTarget
                        .closest("details")
                        ?.removeAttribute("open");
                      navigate("shelves", s.id);
                    }}
                  >
                    <i className="shelf-dot blue" />
                    <span className="shelf-name">{s.name}</span>
                    <span className="shelf-count">{s.count}</span>
                  </button>
                ))}
              </nav>
            </details>
            <button
              className="plus-btn shelf-create"
              aria-label="Create shelf"
              title="Create shelf"
              onClick={() => {
                if (requireUser()) setComposer({ kind: "shelf" });
              }}
            >
              <Icon name="plus" />
            </button>
          </div>
          <button
            className="profile-mini"
            aria-label={data.user ? "Open your profile" : "Join Shelves"}
            onClick={() => (data.user ? navigate("profile") : setAuth(true))}
          >
            <Avatar
              name={username}
              src={
                data.user?.avatarVersion
                  ? `/api/readers/${data.user.id}/images/avatar?v=${data.user.avatarVersion}`
                  : undefined
              }
            />
            <span className="profile-mini-text">
              <strong>{data.user ? username : "Make yourself at home"}</strong>
              <small>
                {data.user
                  ? `@${data.user.username}`
                  : "Sign in or join Shelves"}
              </small>
            </span>
          </button>
        </aside>
        <main
          className={`main-content ${view === "home" ? "home-canvas" : ""}`}
        >
          <header className="topbar">
            <a className="mobile-brand" href="#home" aria-label="Shelves home">
              <BrandMark />
            </a>
            <div className="breadcrumbs">
              <h1>{views[view]}</h1>
            </div>
            <div className="top-actions">
              <HeaderSearch />
              <button
                className="theme-switch"
                type="button"
                aria-label={
                  theme === "dark"
                    ? "Switch to light mode"
                    : "Switch to dark mode"
                }
                title={
                  theme === "dark"
                    ? "Switch to light mode"
                    : "Switch to dark mode"
                }
                onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              >
                <Icon name={theme === "dark" ? "sun" : "moon"} />
              </button>
              {data.user ? (
                <NotificationBell
                  key={data.user.id}
                  unread={data.unreadNotifications}
                  revision={revision}
                  onChanged={refresh}
                />
              ) : null}
              {data.user ? (
                <button
                  className="avatar avatar-you top-avatar"
                  onClick={() => navigate("profile")}
                  aria-label="Open profile"
                >
                  <Avatar
                    name={username}
                    src={
                      data.user.avatarVersion
                        ? `/api/readers/${data.user.id}/images/avatar?v=${data.user.avatarVersion}`
                        : undefined
                    }
                  />
                </button>
              ) : (
                <button
                  className="outline-btn sign-in-button"
                  onClick={() => setAuth(true)}
                >
                  Sign in
                </button>
              )}
            </div>
          </header>
          <details className="mobile-secondary">
            <summary>
              <Icon name="shelves" />
              <span>More to explore</span>
              <Icon name="chevron" />
            </summary>
            <nav
              aria-label="More navigation"
              onClick={(event) =>
                event.currentTarget.closest("details")?.removeAttribute("open")
              }
            >
              <a href="#community">
                <Icon name="community" />
                Reading circle
              </a>
              <a href="#journal">
                <Icon name="journal" />
                Reading journal
              </a>
              <a href="#lists">
                <Icon name="shelves" />
                Book lists
              </a>
            </nav>
          </details>
          {error ? (
            <div className="load-error" role="alert">
              <span>{error}</span>
              <button className="outline-btn" onClick={() => void refresh()}>
                Retry
              </button>
            </div>
          ) : null}
          {view === "home" &&
          !loading &&
          (!error || data.recommendations.length > 0) ? (
            <>
              {data.user && data.recommendationStatus !== "off" ? (
                <div className="recommendation-provenance" role="status">
                  <Icon name="sparkles" />
                  <span>
                    {data.recommendationStatus === "refreshing"
                      ? data.recommendationSource === "groq"
                        ? "Updating your verified book picks…"
                        : "Finding new books. Showing Shelves picks while we check them."
                      : data.recommendationStatus === "stale"
                        ? "Showing your last verified picks while new ones are unavailable."
                        : data.recommendationStatus === "unavailable"
                          ? "New book picks are unavailable. Showing Shelves picks for now."
                          : "Book picks shaped by your reading orbit."}
                  </span>
                  {data.recommendationStatus === "unavailable" ? (
                    <a href="#preferences">Try again in Reading Orbit</a>
                  ) : null}
                </div>
              ) : null}
              <FeaturedShelf
                onRefresh={data.user ? refreshPicks : undefined}
                busy={busy}
                recommendations={data.recommendations}
                theme={theme}
                onTheme={setTheme}
                onOpen={openBookPage}
              />
            </>
          ) : null}
          <div
            className={`content-grid ${view === "home" ? "social-home" : ""} ${["about", "support", "support-inbox", "terms", "cookies", "admin", "moderation", "moderation-accounts", "admin-content", "admin-history"].includes(view) ? "information-grid" : ""} ${view === "author" || view === "shelves" || view === "discover" || view === "profile" || view === "reader" || ["lists", "list", "community", "readers", "journal"].includes(view) ? "collection-layout" : ""}`}
          >
            <section className="feed-column" aria-busy={loading} key={view}>
              {view === "about" && <AboutPage />}
              {view === "support" && <SupportPage user={data.user} />}
              {!loading &&
                [
                  "admin",
                  "moderation",
                  "moderation-accounts",
                  "support-inbox",
                  "admin-content",
                  "admin-history",
                ].includes(view) && (
                  <AdminDashboard
                    user={data.user}
                    view={view}
                    onAuth={() => setAuth(true)}
                  />
                )}
              {(view === "terms" || view === "cookies") && (
                <SiteInformation page={view} />
              )}
              {loading ? (
                <section className="view-panel loading-panel" role="status">
                  <span className="section-kicker">
                    OPENING YOUR READING NOOK
                  </span>
                  <BrandLoading label="Opening Shelves…" />
                </section>
              ) : null}
              {!loading && view === "book" && bookId ? (
                <BookPage
                  key={bookId}
                  id={bookId}
                  user={data.user}
                  record={data.library.find((r) => r.bookId === bookId)}
                  library={data.library}
                  revision={revision}
                  onRead={setBook}
                  onAuth={() => setAuth(true)}
                  onChanged={saved}
                />
              ) : null}
              {!loading && (view === "lists" || view === "list") ? (
                <Lists
                  key={listId || "lists"}
                  id={listId}
                  user={data.user}
                  onAuth={() => setAuth(true)}
                  onBook={openBookPage}
                />
              ) : null}
              {!loading && view === "safety" ? (
                <SafetySettings user={data.user} />
              ) : null}
              {!loading && view === "settings" ? (
                <div className="settings-workspace">
                  <div className="settings-main">
                    {data.user ? (
                      <section className="view-panel settings-profile">
                        <div className="settings-section-heading">
                          <Icon name="profile" />
                          <h2>Profile & reading goal</h2>
                        </div>
                        <ProfileForm
                          user={data.user}
                          onSaved={saved}
                          finished={data.stats?.finished || 0}
                          books={data.library
                            .slice(0, 3)
                            .map((row) => row.book)}
                        />
                      </section>
                    ) : null}
                    <AccountSettings
                      user={data.user}
                      onAuth={() => setAuth(true)}
                      onEnded={async () => {
                        generation.current++;
                        setData(empty);
                        setShelf("");
                        await refresh();
                      }}
                    />
                    {data.user ? (
                      <button
                        className="plain-link settings-sign-out"
                        disabled={busy}
                        onClick={() => void signOut()}
                      >
                        Sign out
                      </button>
                    ) : null}
                  </div>
                  <aside className="settings-aside">
                    <BookLanguageSettings
                      value={
                        data.user
                          ? data.bookLanguagePreference
                          : localStorage.getItem("bookLanguage") || ""
                      }
                      signedIn={!!data.user}
                      onSaved={refresh}
                    />
                    {data.user ? <ProfileManagement user={data.user} /> : null}
                  </aside>
                </div>
              ) : null}
              {!loading && view === "preferences" ? (
                <ReadingPreferences
                  key={data.user?.id}
                  picks={data.recommendations}
                  user={data.user}
                  onAuth={() => setAuth(true)}
                  onSaved={refresh}
                  starters={data.books
                    .filter((book) => book.id.startsWith("seed-"))
                    .slice(0, 12)}
                />
              ) : null}
              {!loading && view === "notifications" ? (
                data.user ? (
                  <Notifications
                    key={data.user.id}
                    revision={revision}
                    onChanged={refresh}
                  />
                ) : (
                  <section className="view-panel empty-state">
                    <h2>Your circle is waiting.</h2>
                    <p>Sign in to see your private notifications.</p>
                    <button
                      className="primary-btn"
                      onClick={() => setAuth(true)}
                    >
                      Sign in to see notifications
                    </button>
                  </section>
                )
              ) : null}
              {!loading && view === "post" && postId ? (
                <PostPage
                  key={postId}
                  id={postId}
                  user={data.user}
                  revision={revision}
                  onLike={(p) =>
                    void mutate(
                      () =>
                        api(`/posts/${p.id}/like`, {
                          method: p.liked ? "DELETE" : "PUT",
                        }),
                      p.liked
                        ? "Appreciation removed."
                        : "Appreciation shared.",
                    )
                  }
                  onComment={(p) => {
                    if (requireUser())
                      setComposer({ kind: "comment", post: p });
                  }}
                  onDelete={(p) => setComposer({ kind: "delete", post: p })}
                />
              ) : null}
              {!loading && view === "reader" && readerId ? (
                <ReaderPage
                  key={readerId}
                  id={readerId}
                  user={data.user}
                  onImageSaved={refresh}
                  revision={revision}
                  busy={busy}
                  onFollow={(following) =>
                    void mutate(
                      () =>
                        api(`/readers/${readerId}/follow`, {
                          method: following ? "DELETE" : "PUT",
                        }),
                      following
                        ? "Reader unfollowed."
                        : "Added to your reading circle.",
                    )
                  }
                  onLike={(p) =>
                    void mutate(
                      () =>
                        api(`/posts/${p.id}/like`, {
                          method: p.liked ? "DELETE" : "PUT",
                        }),
                      p.liked
                        ? "Appreciation removed."
                        : "A little appreciation shared.",
                    )
                  }
                  onComment={(p) => {
                    if (requireUser())
                      setComposer({ kind: "comment", post: p });
                  }}
                  onDelete={(p) => setComposer({ kind: "delete", post: p })}
                />
              ) : null}
              {!loading && view === "home" ? (
                <>
                  <MonthlyEditions onBook={openBookPage} />
                  {data.user &&
                  data.favoriteBookCount < 3 &&
                  !data.preferencesCompleted ? (
                    <a className="taste-invite" href="#preferences">
                      <span className="taste-invite-covers" aria-hidden="true">
                        {data.books
                          .filter((book) => book.id.startsWith("seed-"))
                          .slice(0, 3)
                          .map((book) => (
                            <Cover key={book.id} book={book} />
                          ))}
                      </span>
                      <span className="taste-invite-copy">
                        <strong>Start with three books you love.</strong>
                        <span>Find your next read and readers who get it.</span>
                      </span>
                      <span className="taste-invite-arrow">
                        <Icon name="arrow" />
                      </span>
                    </a>
                  ) : null}
                  {data.user ? (
                    <details className="home-reading-strip">
                      <summary>
                        <Icon name="shelves" />
                        <span>On your nightstand</span>
                        <b>
                          {
                            data.library.filter(
                              (r) => r.status === "Currently reading",
                            ).length
                          }
                        </b>
                        <Icon name="chevron" />
                      </summary>
                      <CurrentlyReading
                        records={data.library}
                        onSaved={saved}
                      />
                    </details>
                  ) : null}
                  {data.user &&
                  data.favoriteBookCount === 3 &&
                  (data.recommendations.length > 0 ||
                    data.readers.some(
                      (reader) =>
                        reader.reason &&
                        reader.reason !== "Explore their reading corner",
                    )) ? (
                    <section
                      className="home-orbit"
                      aria-label="Your reading orbit"
                    >
                      <div className="home-orbit-heading">
                        <div>
                          <span className="section-kicker">
                            SHAPED BY YOUR THREE BOOKS
                          </span>
                          <h2>In your orbit</h2>
                        </div>
                        <a
                          href="#preferences"
                          aria-label="Edit your reading orbit"
                          title="Edit your reading orbit"
                        >
                          <Icon name="journal" />
                        </a>
                      </div>
                      <div className="home-orbit-grid">
                        {data.recommendations[0] ? (
                          <a
                            className="home-orbit-book"
                            href={`#book/${data.recommendations[0].id}`}
                          >
                            <Cover book={data.recommendations[0]} />
                            <span>
                              <small>YOUR NEXT READ</small>
                              <strong>{data.recommendations[0].title}</strong>
                              <em>{data.recommendations[0].reason}</em>
                            </span>
                            <Icon name="arrowUpRight" />
                          </a>
                        ) : null}
                        {data.readers
                          .filter(
                            (reader) =>
                              reader.reason &&
                              reader.reason !== "Explore their reading corner",
                          )
                          .slice(0, 2)
                          .map((reader) => (
                            <a
                              className="home-orbit-reader"
                              href={`#reader/${reader.id}`}
                              key={reader.id}
                            >
                              <Avatar
                                name={reader.displayName}
                                src={
                                  reader.avatarVersion
                                    ? `/api/readers/${reader.id}/images/avatar?v=${reader.avatarVersion}`
                                    : undefined
                                }
                              />
                              <span>
                                <strong>
                                  <ReaderName
                                    name={reader.displayName}
                                    verified={reader.isAdmin}
                                  />
                                </strong>
                                <small>{reader.reason}</small>
                              </span>
                              <Icon name="arrowUpRight" />
                            </a>
                          ))}
                      </div>
                    </section>
                  ) : null}
                  <section className="compose-card">
                    <div className="compose-top">
                      <Avatar
                        name={username}
                        src={
                          data.user?.avatarVersion
                            ? `/api/readers/${data.user.id}/images/avatar?v=${data.user.avatarVersion}`
                            : undefined
                        }
                      />
                      <button
                        className="compose-placeholder"
                        onClick={startPost}
                      >
                        What is on your mind
                        {data.user ? `, ${username.split(" ")[0]}` : ""}?
                      </button>
                    </div>
                    <button
                      className="home-icon-button compose-send"
                      onClick={startPost}
                      aria-label="Create post"
                      title="Create post"
                    >
                      <Icon name="journal" />
                    </button>
                  </section>
                  <div className="home-feed-toolbar">
                    <div className="feed-filters" aria-label="Feed selection">
                      {[
                        ["all", "For you", "sparkles"],
                        ["following", "Following", "community"],
                        ["latest", "Latest", "clock"],
                        ["reviews", "Reviews", "star"],
                      ].map(([key, label, icon]) => (
                        <button
                          key={key}
                          className={`filter-btn ${filter === key ? "active" : ""}`}
                          onClick={() => setFilter(key)}
                          aria-pressed={filter === key}
                        >
                          <Icon name={icon} />
                          <span>{label}</span>
                        </button>
                      ))}
                    </div>
                    <button
                      className="home-icon-button"
                      aria-label="Refresh feed"
                      title="Refresh feed"
                      disabled={feedPage.busy}
                      onClick={() => setRevision((v) => v + 1)}
                    >
                      <Icon name="refresh" />
                    </button>
                  </div>
                  <details className="feed-explanation">
                    <summary>
                      <Icon name="info" />
                      <span>How your feed works</span>
                    </summary>
                    <p>
                      For you balances recent conversations, people you follow,
                      and books or genres you picked here or reviewed publicly.
                      Your chosen books stay private. Notes and reading progress
                      are never used. Latest shows posts in date order.
                    </p>
                  </details>
                  <div className="feed-list">
                    {visiblePosts.map((p) => (
                      <PostCard
                        compact
                        key={p.id}
                        post={p}
                        user={data.user}
                        onLike={(p) =>
                          void mutate(
                            () =>
                              api(`/posts/${p.id}/like`, {
                                method: p.liked ? "DELETE" : "PUT",
                              }),
                            p.liked
                              ? "Appreciation removed."
                              : "A little appreciation shared.",
                          )
                        }
                        onComment={(p) => {
                          if (requireUser())
                            setComposer({ kind: "comment", post: p });
                        }}
                        onDelete={(p) =>
                          setComposer({ kind: "delete", post: p })
                        }
                      />
                    ))}
                    <FeedMore feed={feedPage} />
                    {filter === "all" ? (
                      <HomeFeedDiscovery
                        recommendations={data.recommendations}
                        readers={data.readers}
                        savedIds={data.library.map((record) => record.bookId)}
                        genre={data.recommendations[0]?.genre || "Fiction"}
                        onBook={openBookPage}
                        onFeedback={ratePick}
                        feedbackBusy={busy}
                        onPost={startPost}
                      />
                    ) : null}
                    {!visiblePosts.length &&
                    !feedPage.busy &&
                    !feedPage.error &&
                    filter !== "all" ? (
                      <section className="view-panel empty-state">
                        <h2>
                          {filter === "following"
                            ? data.stats?.following
                              ? "Your reading circle is quiet."
                              : "Build your reading circle."
                            : "The next story could be yours."}
                        </h2>
                        <p>
                          {filter === "following"
                            ? data.stats?.following
                              ? "New public reviews, posts and shared reading progress from your circle will appear here."
                              : "Follow other readers to see their public reviews, posts and shared reading progress here."
                            : "Share a thought about what you are reading, or find your next book."}
                        </p>
                        <button
                          className="primary-btn"
                          onClick={() =>
                            filter === "following"
                              ? navigate("readers")
                              : startPost()
                          }
                        >
                          {filter === "following" ? (
                            <>
                              Find readers <Icon name="arrowUpRight" />
                            </>
                          ) : (
                            <>
                              Share a thought <Icon name="arrowUpRight" />
                            </>
                          )}
                        </button>
                      </section>
                    ) : null}
                  </div>
                </>
              ) : null}
              {!loading && view === "readers" ? (
                <ReaderDirectory
                  user={data.user}
                  onAuth={() => setAuth(true)}
                  onChanged={refresh}
                />
              ) : null}
              {!loading && view === "author" ? (
                <AuthorPage onBook={openBookPage} />
              ) : null}
              {!loading && view === "catalog" ? (
                <Catalog onBook={openBookPage} />
              ) : null}
              {!loading && view === "discover" ? (
                <section className="view-panel discover-page">
                  <div className="collection-heading">
                    <div>
                      <h2>
                        {query.trim().length >= 2
                          ? "Search results"
                          : "Recommended for you"}
                      </h2>
                    </div>
                    <a className="plain-link" href="#catalog">
                      Browse catalogue <Icon name="arrowUpRight" />
                    </a>
                  </div>
                  <div className="discovery-toolbar">
                    <label className="discover-search">
                      Book title or author
                      <input
                        type="search"
                        value={query}
                        maxLength={120}
                        onChange={(e) => setQuery(e.target.value)}
                        onCompositionStart={() => setSearchComposing(true)}
                        onCompositionEnd={() => setSearchComposing(false)}
                        placeholder="Try Ursula K. Le Guin"
                      />
                      {query ? (
                        <button
                          type="button"
                          className="plain-link"
                          onClick={(e) => {
                            setQuery("");
                            e.currentTarget.parentElement
                              ?.querySelector("input")
                              ?.focus();
                          }}
                        >
                          Clear search
                        </button>
                      ) : null}
                    </label>
                    <div className="library-tools">
                      <LanguageSelect
                        value={searchLanguage}
                        onChange={setSearchLanguage}
                        label="Search language"
                      />
                    </div>
                  </div>
                  {searching ? (
                    <BrandLoading label="Looking through the catalogue…" />
                  ) : null}
                  <ErrorMessage message={searchError} />
                  {searchError ? (
                    <button
                      className="outline-btn"
                      onClick={() => setSearchRetry((n) => n + 1)}
                    >
                      Retry search
                    </button>
                  ) : null}
                  {search?.warning ? (
                    <p className="catalog-warning" role="status">
                      {search.warning}
                    </p>
                  ) : null}
                  {search ? (
                    <p className="search-source">
                      {search.items.length} results · {search.source}
                    </p>
                  ) : null}
                  <div className="book-grid collection-books">
                    {(query.trim().length >= 2
                      ? search?.items || []
                      : data.recommendations
                    ).map((b) => (
                      <BookCard
                        key={b.id}
                        book={b}
                        reason={"reason" in b ? String(b.reason) : undefined}
                        onOpen={openBookPage}
                        onFeedback={
                          query.trim().length < 2 ? ratePick : undefined
                        }
                        feedbackBusy={busy}
                      />
                    ))}
                  </div>
                  {query.trim().length < 2 ? (
                    <ExploreShelf
                      genre={data.recommendations[0]?.genre || "Fiction"}
                      savedIds={[
                        ...data.library.map((record) => record.bookId),
                        ...data.recommendations.map((book) => book.id),
                      ]}
                      fallback={[]}
                      onBook={openBookPage}
                    />
                  ) : null}
                  {!searching &&
                  !searchError &&
                  query.trim().length >= 2 &&
                  !search?.items.length ? (
                    <div className="empty-state">
                      <p>No matches. Try another title or author.</p>
                    </div>
                  ) : null}
                </section>
              ) : null}
              {!loading && view === "shelves" ? (
                <section className="view-panel library-page">
                  <div className="collection-heading library-heading">
                    <h2>{shelfTitle}</h2>
                    {data.user ? (
                      <button
                        className="outline-btn library-create"
                        onClick={() => setComposer({ kind: "shelf" })}
                      >
                        <Icon name="plus" />
                        New shelf
                      </button>
                    ) : null}
                  </div>
                  {data.user ? (
                    <>
                      <div className="library-tabs">
                        <div
                          className="library-status-filters"
                          role="group"
                          aria-label="Reading status"
                        >
                          <button
                            className="library-status-filter"
                            aria-pressed={!shelf}
                            onClick={() => navigate("shelves")}
                          >
                            All books
                          </button>
                          {statuses.map((status) => (
                            <button
                              key={status}
                              className="library-status-filter"
                              aria-pressed={shelf === status}
                              onClick={() => navigate("shelves", status)}
                            >
                              {status}
                            </button>
                          ))}
                        </div>
                        {data.shelves.length > 0 ? (
                          <div
                            className="library-custom-filters"
                            role="group"
                            aria-label="Custom shelves"
                          >
                            {data.shelves.map((customShelf) => (
                              <button
                                className="library-custom-filter"
                                aria-pressed={shelf === customShelf.id}
                                key={customShelf.id}
                                onClick={() =>
                                  navigate("shelves", customShelf.id)
                                }
                              >
                                <Icon name="shelves" />
                                <span>{customShelf.name}</span>
                              </button>
                            ))}
                          </div>
                        ) : null}
                      </div>
                      {selectedShelf ? (
                        <div className="shelf-actions">
                          <button
                            className="plain-link"
                            onClick={() =>
                              setShelfAction({
                                shelf: selectedShelf,
                                deleting: false,
                              })
                            }
                          >
                            Rename shelf
                          </button>
                          <button
                            className="plain-link danger-button"
                            onClick={() =>
                              setShelfAction({
                                shelf: selectedShelf,
                                deleting: true,
                              })
                            }
                          >
                            Delete shelf
                          </button>
                        </div>
                      ) : null}
                      <div className="library-toolbar">
                        <div className="library-search-field">
                          <label>
                            Search my library
                            <input
                              type="search"
                              value={libraryQuery}
                              maxLength={120}
                              onChange={(e) => setLibraryQuery(e.target.value)}
                              placeholder="Title or author"
                            />
                          </label>
                          {libraryQuery ? (
                            <button
                              className="plain-link"
                              onClick={(e) => {
                                setLibraryQuery("");
                                e.currentTarget.parentElement
                                  ?.querySelector("input")
                                  ?.focus();
                              }}
                            >
                              Clear library search
                            </button>
                          ) : null}
                        </div>
                        <label>
                          Sort books
                          <select
                            value={librarySort}
                            onChange={(e) => setLibrarySort(e.target.value)}
                          >
                            <option value="recent">Recently updated</option>
                            <option value="title">Title A–Z</option>
                            <option value="author">Author A–Z</option>
                            <option value="rating">Highest rated</option>
                          </select>
                        </label>
                      </div>
                      <p className="search-source">
                        {filteredLibrary.length}{" "}
                        {filteredLibrary.length === 1 ? "book" : "books"}
                      </p>
                      <LibraryShelves
                        records={filteredLibrary}
                        selected={shelf}
                        customName={selectedShelf?.name}
                        onBook={openBookPage}
                        onStatus={(status) => navigate("shelves", status)}
                      />
                      {!filteredLibrary.length ? (
                        <div className="empty-state">
                          <p>
                            {libraryQuery
                              ? "No books match this search. Try another title or author."
                              : "No books here yet. Find one that calls to you."}
                          </p>
                          <button
                            className="primary-btn"
                            onClick={() => navigate("discover")}
                          >
                            Discover books <Icon name="arrowUpRight" />
                          </button>
                        </div>
                      ) : null}
                      {!shelf && !libraryQuery ? (
                        <ExploreShelf
                          genre={data.recommendations[0]?.genre || "Fiction"}
                          savedIds={data.library.map((record) => record.bookId)}
                          fallback={data.recommendations.slice(0, 8)}
                          onBook={openBookPage}
                        />
                      ) : null}
                    </>
                  ) : (
                    <div className="empty-state library-guest">
                      <p>A shelf of your own begins with an account.</p>
                      <button
                        className="primary-btn"
                        onClick={() => setAuth(true)}
                      >
                        Join Shelves <Icon name="arrowUpRight" />
                      </button>
                    </div>
                  )}
                </section>
              ) : null}
              {!loading && view === "community" ? (
                <section className="view-panel community-garden">
                  <div className="community-intro">
                    <div className="visual-page-heading">
                      <span className="page-emblem" aria-hidden="true">
                        <Icon name="community" />
                      </span>
                      <div>
                        <h2>Your reading circle</h2>
                      </div>
                    </div>
                    <div className="community-intro-actions">
                      <details className="feed-explanation">
                        <summary>How matches work</summary>
                        <p>
                          Reader matches use public four- and five-star reviews.
                        </p>
                      </details>
                      <div className="account-actions">
                        {data.user ? (
                          <a
                            className="visual-icon-action"
                            aria-label="Readers you follow"
                            title="Readers you follow"
                            href={`#readers?scope=following&reader=${data.user.id}`}
                          >
                            <Icon name="community" />
                          </a>
                        ) : null}
                        <a
                          className="outline-btn"
                          href="#readers"
                          aria-label="Search readers and explore connections"
                          title="Search readers"
                        >
                          <Icon name="search" />
                          Search readers
                        </a>
                      </div>
                    </div>
                  </div>
                  <div className="community-directory-heading">
                    <h3>Readers to know</h3>
                    <a
                      href="#lists"
                      className="visual-icon-action"
                      aria-label="Explore community book lists"
                      title="Explore community book lists"
                    >
                      <Icon name="shelves" />
                    </a>
                  </div>
                  <div className="community-profile-grid">
                    {data.readers.map((r) => (
                      <article className="community-profile-card" key={r.id}>
                        <div className="community-profile-banner">
                          {r.bannerVersion ? (
                            <img
                              src={`/api/readers/${r.id}/images/banner?v=${r.bannerVersion}`}
                              alt=""
                              loading="lazy"
                            />
                          ) : null}
                        </div>
                        <div className="community-profile-content">
                          <Avatar
                            name={r.displayName}
                            src={
                              r.avatarVersion
                                ? `/api/readers/${r.id}/images/avatar?v=${r.avatarVersion}`
                                : undefined
                            }
                          />
                          <div className="person-info">
                            <a className="reader-link" href={`#reader/${r.id}`}>
                              <strong>
                                <ReaderName
                                  name={r.displayName}
                                  verified={r.isAdmin}
                                />
                              </strong>
                            </a>
                            <small>@{r.username}</small>
                            {r.bio ? <p>{r.bio}</p> : null}
                            {r.reason &&
                            r.reason !== "Explore their reading corner" ? (
                              <small className="reader-match">{r.reason}</small>
                            ) : null}
                          </div>
                          <div className="community-profile-actions">
                            <a
                              href={`#reader/${r.id}`}
                              aria-label={`View ${r.displayName}'s profile`}
                              title={`View ${r.displayName}'s profile`}
                            >
                              <Icon name="arrowUpRight" />
                            </a>
                            <button
                              className={`follow-btn ${r.following ? "following" : ""}`}
                              disabled={busy}
                              onClick={() =>
                                void mutate(
                                  () =>
                                    api(`/readers/${r.id}/follow`, {
                                      method: r.following ? "DELETE" : "PUT",
                                    }),
                                  r.following
                                    ? "Reader unfollowed."
                                    : "Added to your reading circle.",
                                )
                              }
                            >
                              {r.following ? "Following" : "Follow"}
                            </button>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                  {!data.readers.length ? (
                    <div className="empty-state">
                      <p>
                        Your community is just beginning. Invite another reader
                        to create an account on this Shelves instance.
                      </p>
                    </div>
                  ) : null}
                </section>
              ) : null}
              {!loading && view === "journal" ? (
                <section className="view-panel journal-page">
                  <div className="visual-page-heading">
                    <span className="page-emblem" aria-hidden="true">
                      <Icon name="journal" />
                    </span>
                    <div>
                      <h2>Reading journal</h2>
                      <p className="view-intro icon-label">
                        <Icon name="lock" />
                        Private notes, just for you.
                      </p>
                    </div>
                    <a
                      href="#shelves"
                      className="visual-icon-action"
                      aria-label="Visit my shelves"
                      title="Visit my shelves"
                    >
                      <Icon name="shelves" />
                    </a>
                  </div>
                  {data.user ? (
                    <ReadingWeek
                      key={data.user.id}
                      revision={revision}
                      library={data.library}
                    />
                  ) : null}
                  {data.library
                    .filter((r) => r.review)
                    .map((r) => (
                      <article className="journal-entry" key={r.bookId}>
                        <Cover book={r.book} small />
                        <div className="journal-date">
                          {r.rating ? (
                            <RatingStars rating={r.rating} />
                          ) : (
                            "A NOTE"
                          )}
                        </div>
                        <div>
                          <button
                            className="plain-link journal-title"
                            onClick={() => openBookPage(r.book)}
                          >
                            {r.book.title}
                          </button>
                          <p className="preserve-lines">{r.review}</p>
                        </div>
                      </article>
                    ))}
                  {!data.library.some((r) => r.review) ? (
                    <div className="visual-empty">
                      <img
                        src="/art/reading-garden.svg"
                        alt=""
                        width="180"
                        height="140"
                      />
                      <p>
                        Open a book and leave a private review to begin your
                        journal.
                      </p>
                      <button
                        className="primary-btn"
                        onClick={() => navigate("shelves")}
                      >
                        <Icon name="shelves" /> Visit my shelves{" "}
                        <Icon name="arrowUpRight" />
                      </button>
                    </div>
                  ) : null}
                </section>
              ) : null}
              {!loading && view === "profile" ? (
                data.user ? (
                  <div className="profile-page">
                    <ProfileIdentity
                      reader={data.user}
                      followers={data.stats?.followers || 0}
                      following={data.stats?.following || 0}
                      onImageSaved={refresh}
                      actions={
                        <a
                          className="profile-settings-link"
                          href="#settings"
                          aria-label="Open profile settings"
                          title="Profile settings"
                        >
                          <Icon name="settings" />
                        </a>
                      }
                    />
                    <div className="profile-workspace">
                      <section
                        className="profile-public-shelves"
                        aria-label="My shelves"
                      >
                        <div className="library-shelf-heading">
                          <h2>My shelves</h2>
                          <a href="#shelves" className="plain-link">
                            See library <Icon name="arrowUpRight" />
                          </a>
                        </div>
                        {data.library.length ? (
                          <LibraryShelf
                            title="Books on my shelves"
                            records={data.library.slice(0, 8)}
                            onBook={openBookPage}
                          />
                        ) : (
                          <a className="profile-empty-shelf" href="#discover">
                            Find a book for your shelf <Icon name="arrow" />
                          </a>
                        )}
                      </section>
                      <div className="profile-post-heading">
                        <button className="primary-btn" onClick={startPost}>
                          <Icon name="plus" /> Write a post
                        </button>
                      </div>
                      <ReaderPage
                        key={data.user.id}
                        wallOnly
                        id={data.user.id}
                        user={data.user}
                        revision={revision}
                        busy={busy}
                        onFollow={() => {}}
                        onLike={(p) =>
                          void mutate(
                            () =>
                              api(`/posts/${p.id}/like`, {
                                method: p.liked ? "DELETE" : "PUT",
                              }),
                            "Appreciation updated.",
                          )
                        }
                        onComment={(p) =>
                          setComposer({ kind: "comment", post: p })
                        }
                        onDelete={(p) =>
                          setComposer({ kind: "delete", post: p })
                        }
                      />
                    </div>
                  </div>
                ) : (
                  <section className="view-panel empty-state">
                    <h2>Your reading life belongs here.</h2>
                    <p>
                      Create an account to keep your library and goal together.
                    </p>
                    <button
                      className="primary-btn"
                      onClick={() => setAuth(true)}
                    >
                      Join Shelves <Icon name="arrowUpRight" />
                    </button>
                  </section>
                )
              ) : null}
            </section>
            <aside className="right-rail">
              {spotlight && view !== "home" ? (
                <section className="rail-card book-pick-card">
                  <span className="section-kicker">A LITTLE INSPIRATION</span>
                  <h3>Today's book nook</h3>
                  <div className="pick-book">
                    <Cover book={spotlight} small />
                    <div className="pick-info">
                      <span className="tag tag-sage">{spotlight.genre}</span>
                      <h4>
                        <a
                          className="book-open"
                          href={`#book/${spotlight.id}`}
                          aria-label={`Read about ${spotlight.title}`}
                        >
                          {spotlight.title}
                        </a>
                      </h4>
                      <p>{spotlight.author}</p>
                    </div>
                  </div>
                </section>
              ) : null}
              {view !== "home" ? (
                <section className="rail-card goal-card">
                  <div className="rail-heading">
                    <div>
                      <span className="section-kicker">
                        YOUR {new Date().getFullYear()} JOURNEY
                      </span>
                      <h3>Pages in progress</h3>
                    </div>
                    <button
                      className="plain-arrow"
                      aria-label="Edit reading goal"
                      onClick={() =>
                        data.user ? navigate("profile") : setAuth(true)
                      }
                    >
                      <Icon name="arrowUpRight" />
                    </button>
                  </div>
                  <div className="goal-number">
                    <strong>{finished}</strong>
                    <span>of {goal} books</span>
                    <b className="goal-percent">{pct}%</b>
                  </div>
                  <div className="goal-track">
                    <span style={{ width: `${pct}%` }} />
                  </div>
                  <div className="goal-caption">
                    <span>{Math.max(0, goal - finished)} books to go</span>
                    <span>One page at a time.</span>
                  </div>
                  {!data.user ? (
                    <button
                      className="plain-link"
                      onClick={() => setAuth(true)}
                    >
                      Set your own goal <Icon name="arrowUpRight" />
                    </button>
                  ) : null}
                </section>
              ) : null}
              <section className="rail-card people-card">
                {view !== "home" ? (
                  <span className="section-kicker">GOOD COMPANY</span>
                ) : null}
                <h3>Readers to know</h3>
                {data.readers.slice(0, 3).map((r) => (
                  <div className="person-row" key={r.id}>
                    <Avatar
                      name={r.displayName}
                      src={
                        r.avatarVersion
                          ? `/api/readers/${r.id}/images/avatar?v=${r.avatarVersion}`
                          : undefined
                      }
                    />
                    <div className="person-info">
                      <a className="reader-link" href={`#reader/${r.id}`}>
                        <strong>
                          <ReaderName
                            name={r.displayName}
                            verified={r.isAdmin}
                          />
                        </strong>
                      </a>
                      <small>@{r.username}</small>
                      {r.reason &&
                      r.reason !== "Explore their reading corner" ? (
                        <small className="reader-match">{r.reason}</small>
                      ) : null}
                    </div>
                    <button
                      className={`follow-btn ${r.following ? "following" : ""}`}
                      disabled={busy}
                      onClick={() =>
                        void mutate(
                          () =>
                            api(`/readers/${r.id}/follow`, {
                              method: r.following ? "DELETE" : "PUT",
                            }),
                          r.following
                            ? "Reader unfollowed."
                            : "Added to your circle.",
                        )
                      }
                    >
                      {r.following ? "Following" : "Follow"}
                    </button>
                  </div>
                ))}
                {!data.readers.length ? (
                  <p className="rail-empty">
                    Good stories find good company. Your community is just
                    beginning.
                  </p>
                ) : null}
                <button
                  className="outline-btn full-width"
                  onClick={() => navigate("community")}
                >
                  {view === "home" ? (
                    <>
                      <Icon name="community" /> Find readers
                    </>
                  ) : (
                    <>
                      Explore your reading circle <Icon name="arrowUpRight" />
                    </>
                  )}
                </button>
              </section>
              {!loading && view === "home" ? (
                <MonthlyEditions variant="rail" onBook={openBookPage} />
              ) : null}
            </aside>
          </div>
          <SiteFooter />
        </main>
      </div>
      <button
        className={`back-to-top ${showBackToTop ? "is-visible" : ""}`}
        type="button"
        aria-label="Back to top"
        aria-hidden={!showBackToTop}
        title="Back to top"
        tabIndex={showBackToTop ? 0 : -1}
        onClick={() =>
          window.scrollTo({
            top: 0,
            behavior: window.matchMedia("(prefers-reduced-motion: reduce)")
              .matches
              ? "instant"
              : "smooth",
          })
        }
      >
        <Icon name="arrowUp" />
      </button>
      <nav className="mobile-nav" aria-label="Mobile navigation">
        {(
          [
            ["home", "Home", "home"],
            ["discover", "Discover", "search"],
            ["post", "Post", "plus"],
            ["shelves", "Shelves", "shelves"],
            ["profile", "You", "profile"],
          ] as const
        ).map(([key, label, icon]) => (
          <button
            key={key}
            className={`${view === key ? "active" : ""} ${key === "post" ? "mobile-compose" : ""}`}
            onClick={() => {
              if (key === "post") startPost();
              else {
                setShelf("");
                navigate(key);
              }
            }}
          >
            <Icon name={icon} />
            <small>{label}</small>
          </button>
        ))}
      </nav>
      {authLink ? (
        <AuthRecovery
          key={authLink.token}
          mode={authLink.mode}
          token={authLink.token}
          onClose={() => setAuthLink(null)}
          onSignIn={() => {
            setAuthLink(null);
            setAuth(true);
          }}
        />
      ) : null}
      {auth && !authLink ? (
        <AuthDialog
          onClose={() => setAuth(false)}
          onUser={async () => {
            await refresh();
          }}
        />
      ) : null}
      {book ? (
        <BookDialog
          key={`${book.id}-${data.user?.id || "guest"}`}
          book={book}
          record={data.library.find(
            (r) => workIdentity(r.book) === workIdentity(book),
          )}
          shelves={data.shelves}
          user={data.user}
          onAuth={() => setAuth(true)}
          onClose={() => setBook(null)}
          onSaved={saved}
        />
      ) : null}
      {composer ? (
        <SimpleForm
          kind={composer.kind}
          post={composer.post}
          onClose={() => setComposer(null)}
          onSaved={saved}
        />
      ) : null}
      {shelfAction ? (
        <ShelfDialog
          shelf={shelfAction.shelf}
          deleting={shelfAction.deleting}
          onClose={() => setShelfAction(null)}
          onSaved={async () => {
            await saved();
            if (shelfAction.deleting) navigate("shelves");
          }}
        />
      ) : null}
      <div
        className={`toast ${notice ? "show" : ""}`}
        role="status"
        aria-live="polite"
      >
        {notice}
      </div>
      {view !== "cookies" ? <CookieConsent /> : null}
    </>
  );
}

function NotificationBell({
  unread,
  revision,
  onChanged,
}: {
  unread: number;
  revision: number;
  onChanged: () => Promise<void>;
}) {
  const trigger = useRef<HTMLButtonElement>(null),
    panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  function close() {
    panel.current?.hidePopover();
  }
  function position() {
    if (!trigger.current || !panel.current) return;
    const rect = trigger.current.getBoundingClientRect();
    const width = document.documentElement.clientWidth;
    const right = Math.max(12, Math.min(width - rect.right, width - 392));
    panel.current.style.right = right + "px";
    const top = Math.max(8, rect.bottom + 10);
    panel.current.style.top = top + "px";
    panel.current.style.maxHeight = `min(570px, 100dvh - ${top + 12}px)`;
  }
  useEffect(() => {
    if (!open) return;
    window.addEventListener("resize", position);
    window.addEventListener("hashchange", close);
    window.addEventListener("scroll", close);
    return () => {
      window.removeEventListener("resize", position);
      window.removeEventListener("hashchange", close);
      window.removeEventListener("scroll", close);
    };
  }, [open]);
  return (
    <>
      <button
        className="notification-bell"
        ref={trigger}
        popoverTarget="notification-preview"
        aria-expanded={open}
        aria-controls="notification-preview"
        aria-label={`Notifications, ${unread} unread`}
      >
        <Icon name="bell" />
        {unread > 0 ? (
          <span className="notification-count">
            {unread > 99 ? "99+" : unread}
          </span>
        ) : null}
      </button>
      <div
        id="notification-preview"
        className="notification-preview"
        ref={panel}
        popover="auto"
        role="region"
        aria-label="Recent notifications"
        onBeforeToggle={(e) => {
          if (e.newState === "open") position();
        }}
        onToggle={(e) => setOpen(e.newState === "open")}
      >
        <div className="preview-heading">
          <h2>Notifications</h2>
          <button
            aria-label="Close notifications"
            popoverTarget="notification-preview"
            popoverTargetAction="hide"
          >
            <Icon name="close" />
          </button>
        </div>
        {open ? (
          <Notifications
            revision={revision}
            onChanged={onChanged}
            closePreview={close}
          />
        ) : null}
        <a className="preview-all" href="#notifications" onClick={close}>
          All notifications <span aria-hidden="true">→</span>
        </a>
      </div>
    </>
  );
}
