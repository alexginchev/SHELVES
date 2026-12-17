import { t, uiLanguage } from "./i18n";
import { credentialCharacterError } from "../shared/credentials";
import { AuthRecovery, Captcha, useAuthConfig } from "./AuthRecovery";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Book, Reading, Shelf, User, Post } from "../shared/types";
import { Avatar, Cover, Dialog, ErrorMessage, Form, Icon } from "./components";
import "./profile-settings.css";
import { BrandMark } from "./SiteIdentity";
import { StarRatingInput } from "./StarRating";
import { api, json } from "./api";
type Done = () => Promise<void>;
function errorText(error: unknown) {
  return error instanceof Error ? error.message : "Please try again.";
}
export function AuthDialog({
  onClose,
  onUser,
}: {
  onClose: () => void;
  onUser: (u: User) => Promise<void>;
}) {
  const { config, error: configError } = useAuthConfig();
  const [captchaToken, setCaptchaToken] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [recovery, setRecovery] = useState<"forgot" | "resend" | null>(null);
  const [verificationNotice, setVerificationNotice] = useState("");
  const [recoveryEmail, setRecoveryEmail] = useState("");
  const [recoverySent, setRecoverySent] = useState(false);
  const [register, setRegister] = useState(false),
    [showPassword, setShowPassword] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [lastEdited, setLastEdited] = useState<"name" | "username">("name");
  const [welcomeUser, setWelcomeUser] = useState<User | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!welcomeUser) return;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const timer = window.setTimeout(
      () => closeRef.current(),
      reduced ? 900 : 2800,
    );
    return () => window.clearTimeout(timer);
  }, [welcomeUser]);
  const greeting = register
    ? lastEdited === "name"
      ? name.trim() || username.trim()
      : username.trim() || name.trim()
    : identifier.trim().split("@")[0];

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setError("");
    const d = new FormData(e.currentTarget);
    const login = String(d.get("identifier") ?? "").trim();
    const account = register
      ? {
          email: d.get("email"),
          username: d.get("username"),
          displayName: d.get("displayName"),
        }
      : login.includes("@")
        ? { email: login }
        : { username: login };
    const characterError =
      credentialCharacterError(
        String("email" in account ? (account.email ?? "") : ""),
      ) ||
      credentialCharacterError(
        String("username" in account ? (account.username ?? "") : ""),
      );
    if (characterError) {
      setError(characterError);
      return;
    }
    setBusy(true);
    try {
      const result = await api<{ user?: User; verificationRequired?: boolean }>(
        `/auth/${register ? "register" : "login"}`,
        json("POST", {
          ...account,
          password: d.get("password"),
          captchaToken,
        }),
      );
      if (result.verificationRequired) {
        setVerificationNotice(
          register
            ? "Your account is saved. Check your email to verify it before signing in."
            : "Please verify your email before signing in.",
        );
        setRecoveryEmail(
          String("email" in account ? (account.email ?? "") : ""),
        );
        setRecoverySent(register);
        setRecovery("resend");
        return;
      }
      if (!result.user) throw new Error("Please try signing in again.");
      await onUser(result.user);
      setWelcomeUser(result.user);
    } catch (error) {
      setError(errorText(error));
    } finally {
      setBusy(false);
      setCaptchaToken("");
      setAttempt((value) => value + 1);
    }
  }
  if (recovery)
    return (
      <AuthRecovery
        mode={recovery}
        onClose={onClose}
        initialNotice={verificationNotice}
        initialEmail={
          recoveryEmail || (identifier.includes("@") ? identifier : "")
        }
        initialSent={recoverySent}
        onSignIn={() => {
          setRecovery(null);
          setRegister(false);
          setVerificationNotice("");
          setRecoveryEmail("");
          setRecoverySent(false);
          setError("");
        }}
      />
    );
  if (welcomeUser)
    return (
      <Dialog
        title={register ? t("Welcome to Shelves") : t("Welcome back")}
        onClose={onClose}
        className="auth-welcome-dialog"
      >
        <div className="auth-welcome">
          <div className="auth-welcome-books" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <div className="auth-welcome-copy" role="status">
            <span className="section-kicker">
              {register ? t("A NEW CHAPTER") : t("BACK BETWEEN THE PAGES")}
            </span>
            <h2>
              {register ? t("Welcome to Shelves,") : t("Welcome back,")}
              <strong>{welcomeUser.displayName}.</strong>
            </h2>
            <p>
              {register
                ? t("Three favorite books are all you need to get started.")
                : t("Your next chapter is waiting.")}
            </p>
          </div>
          {register ? (
            <a className="outline-btn" href="#preferences" onClick={onClose}>
              {t("Choose my favorites")}
            </a>
          ) : null}
          <button
            type="button"
            className="primary-btn"
            autoFocus
            onClick={onClose}
          >
            {t("Continue reading")} <Icon name="arrowUpRight" />
          </button>
        </div>
      </Dialog>
    );
  return (
    <Dialog
      title={register ? t("Join Shelves") : t("Welcome back")}
      onClose={onClose}
      className="auth-dialog"
    >
      <div className="auth-layout">
        <div className="auth-greeting">
          <BrandMark />
          <p className="auth-breathe">
            <span className="auth-breathe-line">
              <span className="auth-breathe-measure" aria-hidden="true">
                {t("Hello,")}
              </span>
              <span className="auth-breathe-ink">{t("Hello,")}</span>
            </span>{" "}
            <strong className="auth-breathe-line">
              <span className="auth-breathe-measure" aria-hidden="true">
                {greeting || t("reader")}
              </span>
              <span className="auth-breathe-ink">
                {greeting || t("reader")}
              </span>
            </strong>
          </p>
        </div>
        <div className="auth-entry">
          <h2>{register ? t("Create your account") : t("Sign in")}</h2>
          <Form
            key={register ? "register" : "login"}
            className="auth-form"
            noValidate
            onSubmit={submit}
          >
            {register ? (
              <>
                <label>
                  {t("Your name")}
                  <input
                    name="displayName"
                    required
                    maxLength={60}
                    autoComplete="name"
                    value={name}
                    onChange={(event) => {
                      setName(event.target.value);
                      setLastEdited("name");
                    }}
                  />
                </label>
                <label>
                  {t("Username")}
                  <input
                    name="username"
                    aria-label={t("Username")}
                    required
                    minLength={3}
                    maxLength={24}
                    pattern="[a-zA-Z0-9_]+"
                    title={t(
                      "Use English letters (A-Z), numbers, and underscores.",
                    )}
                    onInput={(event) =>
                      event.currentTarget.setCustomValidity(
                        credentialCharacterError(event.currentTarget.value),
                      )
                    }
                    autoComplete="username"
                    value={username}
                    onChange={(event) => {
                      setUsername(event.target.value);
                      setLastEdited("username");
                    }}
                  />
                  <small>
                    {t("English letters (A-Z), numbers, and underscores.")}
                  </small>
                </label>
                <label>
                  {t("Email")}
                  <input
                    name="email"
                    type="email"
                    onInput={(event) =>
                      event.currentTarget.setCustomValidity(
                        credentialCharacterError(event.currentTarget.value),
                      )
                    }
                    autoCapitalize="none"
                    spellCheck={false}
                    required
                    maxLength={254}
                    autoComplete="email"
                  />
                </label>
              </>
            ) : (
              <label>
                {t("Email or username")}
                <input
                  name="identifier"
                  onInput={(event) =>
                    event.currentTarget.setCustomValidity(
                      credentialCharacterError(event.currentTarget.value),
                    )
                  }
                  required
                  maxLength={254}
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={identifier}
                  onChange={(event) => setIdentifier(event.target.value)}
                />
              </label>
            )}
            <div className="auth-password">
              <label>
                {t("Password")}
                <input
                  name="password"
                  aria-label={t("Password")}
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={10}
                  maxLength={128}
                  autoComplete={register ? "new-password" : "current-password"}
                />
              </label>
              <button
                type="button"
                className="auth-password-toggle"
                onClick={() => setShowPassword(!showPassword)}
              >
                {showPassword ? t("Hide") : t("Show")}
                <span className="auth-sr-only"> {t("password")}</span>
              </button>
            </div>
            {register ? (
              <p className="auth-field-hint">{t("At least 10 characters.")}</p>
            ) : null}
            <Captcha
              key={`${register}-${attempt}`}
              config={config}
              action={register ? "register" : "login"}
              onToken={setCaptchaToken}
            />
            <ErrorMessage message={error || configError} />
            <button
              className="primary-btn auth-submit"
              disabled={
                busy ||
                !config ||
                !!configError ||
                (config.captchaRequired && !captchaToken)
              }
            >
              <span>
                {busy
                  ? t("Please wait…")
                  : register
                    ? t("Create my account")
                    : t("Sign in")}
              </span>
              {busy ? null : <Icon name="arrowUpRight" />}
            </button>
            {!register ? (
              <button
                className="plain-link"
                type="button"
                disabled={busy}
                onClick={() => setRecovery("forgot")}
              >
                {t("Forgot your password?")}
              </button>
            ) : null}
            <button
              className="plain-link auth-mode-switch"
              type="button"
              disabled={busy}
              onClick={() => {
                setRegister(!register);
                setCaptchaToken("");
                setError("");
                setShowPassword(false);
              }}
            >
              {register
                ? t("Already a reader? Sign in")
                : t("New here? Create an account")}
            </button>
          </Form>
        </div>
      </div>
    </Dialog>
  );
}
export function BookDialog({
  book,
  record,
  shelves,
  user,
  onAuth,
  onClose,
  onSaved,
}: {
  book: Book;
  record?: Reading;
  shelves: Shelf[];
  user: User | null;
  onAuth: () => void;
  onClose: () => void;
  onSaved: Done;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [remove, setRemove] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!user) {
      onAuth();
      return;
    }
    const d = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      await api(
        `/library/${book.id}`,
        json("PUT", {
          status: d.get("status"),
          page: Number(d.get("page")),
          rating: Number(d.get("rating")),
          shareRating: d.has("shareRating"),
          review: d.get("review"),
          shelfIds: d.getAll("shelf"),
        }),
      );
      await onSaved();
      onClose();
    } catch (error) {
      setError(errorText(error));
    } finally {
      setBusy(false);
    }
  }
  async function deleteRecord() {
    setBusy(true);
    setError("");
    try {
      await api(`/library/${book.id}`, { method: "DELETE" });
      await onSaved();
      onClose();
    } catch (error) {
      setError(errorText(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog title={book.title} onClose={onClose}>
      <h2>{book.title}</h2>
      <p>
        {book.author} · {t(book.genre)}
        {book.year ? ` · ${book.year}` : ""}
        {book.pages ? ` · ${book.pages} ${t("pages")}` : ""}
      </p>
      <Form noValidate onSubmit={submit}>
        <label>
          {t("Reading status")}
          <select name="status" defaultValue={record?.status || "Want to read"}>
            {[
              "Want to read",
              "Currently reading",
              "Finished",
              "Did not finish",
            ].map((s) => (
              <option value={s} key={s}>
                {t(s)}
              </option>
            ))}
          </select>
        </label>
        <StarRatingInput initial={record?.rating || 0} disabled={busy} />
        <label className="shelf-check">
          <input
            type="checkbox"
            name="shareRating"
            defaultChecked={record?.shareRating && record.bookId === book.id}
          />
          {t("Include my stars in the public score")}
        </label>
        <p className="local-note">
          {t(
            "Your notes stay private. A published review takes priority so your vote counts once.",
          )}
        </p>
        <label>
          {t("Page reached")}
          <input
            name="page"
            type="number"
            min={0}
            max={book.pages || 50000}
            defaultValue={record?.page || 0}
            required
          />
        </label>
        <label>
          {t("Your private review")}
          <textarea
            className="resize-none"
            name="review"
            maxLength={4000}
            defaultValue={record?.review || ""}
            placeholder={t("What stayed with you?")}
          />
        </label>
        {shelves.map((s) => (
          <label key={s.id} className="shelf-check">
            <input
              type="checkbox"
              name="shelf"
              value={s.id}
              defaultChecked={record?.shelfIds.includes(s.id)}
            />
            {s.name}
          </label>
        ))}
        <p className="local-note">
          {t("Your notes, progress and shelves stay private.")}
        </p>
        <ErrorMessage message={error} />
        <button className="primary-btn" disabled={busy}>
          {busy ? (
            t("Saving…")
          ) : user ? (
            <>
              {t("Save reading update")} <Icon name="arrowUpRight" />
            </>
          ) : (
            <>
              {t("Sign in to save")} <Icon name="arrowUpRight" />
            </>
          )}
        </button>
        {record ? (
          <>
            {remove ? (
              <div className="remove-confirm">
                <p>
                  {t(
                    "Remove this book and its private review from your library?",
                  )}
                </p>
                <button
                  type="button"
                  className="outline-btn"
                  disabled={busy}
                  onClick={deleteRecord}
                >
                  {t("Remove book and notes")}
                </button>
                <button
                  type="button"
                  className="plain-link"
                  onClick={() => setRemove(false)}
                >
                  {t("Keep it")}
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="plain-link"
                onClick={() => setRemove(true)}
              >
                {t("Remove from my library")}
              </button>
            )}
          </>
        ) : null}
      </Form>
    </Dialog>
  );
}
export function SimpleForm({
  kind,
  post,
  onClose,
  onSaved,
}: {
  kind: "shelf" | "post" | "comment" | "delete";
  post?: Post;
  onClose: () => void;
  onSaved: Done;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const title =
    kind === "shelf"
      ? "Make a new shelf"
      : kind === "comment"
        ? "Leave a little note"
        : kind === "delete"
          ? "Delete your post?"
          : "Share a little thought";
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      if (kind === "shelf")
        await api("/shelves", json("POST", { name: d.get("name") }));
      if (kind === "post")
        await api(
          "/posts",
          json("POST", { body: d.get("body"), kind: "thought" }),
        );
      if (kind === "comment")
        await api(
          `/posts/${post!.id}/comments`,
          json("POST", { body: d.get("body") }),
        );
      if (kind === "delete")
        await api(`/posts/${post!.id}`, { method: "DELETE" });
      await onSaved();
      onClose();
    } catch (error) {
      setError(errorText(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog title={t(title)} onClose={onClose}>
      <span className="section-kicker">{t("A LITTLE SHELVES MOMENT")}</span>
      <h2>{t(title)}</h2>
      <Form noValidate onSubmit={submit}>
        {kind === "shelf" ? (
          <label>
            {t("Shelf name")}
            <input
              name="name"
              required
              maxLength={60}
              placeholder={t("Books for rainy days")}
            />
          </label>
        ) : kind === "delete" ? (
          <p>
            {t(
              "This removes the post, its likes, and its conversation for everyone.",
            )}
          </p>
        ) : (
          <>
            <label>
              {t("Your note")}
              <textarea
                className="resize-none"
                name="body"
                required
                maxLength={kind === "comment" ? 500 : 1200}
                placeholder={t(
                  "A sentence, a feeling, a book you cannot stop thinking about…",
                )}
              />
            </label>
            <p className="local-note">
              {t("This")} {kind === "comment" ? t("comment") : t("post")}{" "}
              {t("is public to everyone browsing Shelves.")}
            </p>
          </>
        )}
        <ErrorMessage message={error} />
        <button className="primary-btn" disabled={busy}>
          {busy ? (
            t("Saving…")
          ) : kind === "shelf" ? (
            <>
              {t("Create shelf")} <Icon name="arrowUpRight" />
            </>
          ) : kind === "delete" ? (
            t("Delete post")
          ) : kind === "comment" ? (
            <>
              {t("Add note")} <Icon name="arrowUpRight" />
            </>
          ) : (
            <>
              {t("Share with the community")} <Icon name="arrowUpRight" />
            </>
          )}
        </button>
      </Form>
    </Dialog>
  );
}
export function ProfileForm({
  user,
  onSaved,
  finished = 0,
  books = [],
}: {
  user: User;
  onSaved: (u: User) => Promise<void>;
  finished?: number;
  books?: Book[];
}) {
  const [name, setName] = useState(user.displayName);
  const [bio, setBio] = useState(user.bio);
  const [goal, setGoal] = useState(String(user.goal));
  const goalValue = Math.min(500, Math.max(1, Number(goal) || user.goal));
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [saved, setSaved] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setSaved(false);
    const d = new FormData(e.currentTarget);
    try {
      const result = await api<{ user: User }>(
        "/me",
        json("PATCH", {
          displayName: d.get("displayName"),
          bio: d.get("bio"),
          goal: Number(d.get("goal")),
        }),
      );
      await onSaved(result.user);
      setSaved(true);
    } catch (error) {
      setError(errorText(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Form noValidate className="profile-form profile-editor" onSubmit={submit}>
      <div className="profile-editor-preview">
        <div
          className="profile-editor-banner"
          style={
            user.bannerVersion
              ? {
                  backgroundImage: `url(/api/readers/${user.id}/images/banner?v=${user.bannerVersion})`,
                }
              : undefined
          }
        />
        <div className="profile-editor-person">
          <Avatar
            name={name || user.displayName}
            src={
              user.avatarVersion
                ? `/api/readers/${user.id}/images/avatar?v=${user.avatarVersion}`
                : undefined
            }
          />
          <div>
            <h3>{name || user.displayName}</h3>
            <span>@{user.username}</span>
          </div>
          <a className="outline-btn" href="#profile">
            {t("View profile")} <Icon name="arrowUpRight" />
          </a>
        </div>
        <p>{bio || t("Tell readers a little about yourself.")}</p>
      </div>
      <div className="profile-editor-grid">
        <div className="profile-editor-fields">
          <label>
            {t("Your name")}
            <input
              name="displayName"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
              maxLength={60}
            />
          </label>
          <label>
            {t("A little about you")}
            <textarea
              className="resize-none"
              name="bio"
              value={bio}
              onChange={(event) => setBio(event.target.value)}
              maxLength={300}
            />
          </label>
        </div>
        <section
          className="profile-goal-editor"
          aria-labelledby="profile-goal-title"
        >
          <div className="settings-section-heading">
            <Icon name="target" />
            <h3 id="profile-goal-title">{t("Your next chapter")}</h3>
          </div>
          <div className="profile-goal-jackets" aria-hidden="true">
            {books.length ? (
              books
                .slice(0, 3)
                .map((book) => <Cover key={book.id} book={book} />)
            ) : (
              <Icon name="shelves" />
            )}
          </div>
          <p className="profile-goal-count">
            <strong>
              {finished.toLocaleString(
                uiLanguage() === "bg" ? "bg-BG" : undefined,
              )}
            </strong>
            <span>
              {t("of")} {goalValue} {t("books finished this year")}
            </span>
          </p>
          <progress
            aria-label={t("Annual reading goal preview")}
            value={Math.min(finished, goalValue)}
            max={goalValue}
          />
          <label>
            {t("Reading goal for")} {new Date().getFullYear()}
            <input
              name="goal"
              type="number"
              min={1}
              max={500}
              value={goal}
              onChange={(event) => setGoal(event.target.value)}
              required
            />
          </label>
          <div
            className="profile-goal-presets"
            aria-label={t("Suggested annual goals")}
          >
            {[12, 24, 52].map((value) => (
              <button
                key={value}
                type="button"
                className="outline-btn"
                aria-pressed={Number(goal) === value}
                onClick={() => setGoal(String(value))}
              >
                {value} {t("books")}
              </button>
            ))}
          </div>
          <p className="profile-goal-note">
            {t(
              "A goal that fits your pace. Changes are saved with your profile.",
            )}
          </p>
        </section>
      </div>
      <ErrorMessage message={error} />
      {saved ? (
        <p role="status">{t("Your profile and goal are saved.")}</p>
      ) : null}
      <button className="primary-btn profile-save" disabled={busy}>
        {busy ? (
          t("Saving…")
        ) : (
          <>
            {t("Save profile")} <Icon name="arrowUpRight" />
          </>
        )}
      </button>
    </Form>
  );
}
export function ShelfDialog({
  shelf,
  deleting,
  onClose,
  onSaved,
}: {
  shelf: Shelf;
  deleting: boolean;
  onClose: () => void;
  onSaved: Done;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await api(
        `/shelves/${shelf.id}`,
        deleting
          ? { method: "DELETE" }
          : json("PATCH", { name: new FormData(e.currentTarget).get("name") }),
      );
      await onSaved();
      onClose();
    } catch (error) {
      setError(errorText(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      title={deleting ? t("Delete shelf") : t("Rename shelf")}
      onClose={onClose}
    >
      <span className="section-kicker">{t("YOUR PERSONAL LIBRARY")}</span>
      <h2>
        {deleting ? t("Delete this shelf?") : t("Give your shelf a new name.")}
      </h2>
      <Form noValidate onSubmit={submit}>
        {deleting ? (
          <p>
            {t("Delete “")}
            {shelf.name}
            {t("”? Its")} {shelf.count}{" "}
            {shelf.count === 1 ? t("book stays") : t("books stay")}{" "}
            {t(
              "in your library, with all your reading progress and private notes. Only this shelf and its memberships will be removed.",
            )}
          </p>
        ) : (
          <label>
            {t("Shelf name")}
            <input
              name="name"
              required
              maxLength={60}
              defaultValue={shelf.name}
            />
          </label>
        )}
        <ErrorMessage message={error} />
        <div className="shelf-actions">
          <button
            type="button"
            className="outline-btn"
            autoFocus={deleting}
            onClick={onClose}
            disabled={busy}
          >
            {t("Cancel")}
          </button>
          <button
            className={deleting ? "outline-btn danger-button" : "primary-btn"}
            disabled={busy}
          >
            {busy
              ? t("Saving…")
              : deleting
                ? t("Delete shelf")
                : t("Save shelf name")}
          </button>
        </div>
      </Form>
    </Dialog>
  );
}
