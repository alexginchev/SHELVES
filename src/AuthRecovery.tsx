import { t } from "./i18n";
import "./auth-recovery.css";
import { credentialCharacterError } from "../shared/credentials";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, json } from "./api";
import { Dialog, ErrorMessage, Form, Icon } from "./components";

export type AuthConfig = { captchaRequired: boolean; siteKey: string };
export function useAuthConfig() {
  const [config, setConfig] = useState<AuthConfig | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    api<AuthConfig>("/auth/config")
      .then((value) => {
        if (active) setConfig(value);
      })
      .catch(() => {
        if (active)
          setError(
            "Cannot load the security check. Close this form and try again.",
          );
      });
    return () => {
      active = false;
    };
  }, []);
  return { config, error };
}
type TurnstileAPI = {
  render: (node: HTMLElement, options: Record<string, unknown>) => string;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: TurnstileAPI;
  }
}
let scriptReady: Promise<void> | undefined;
function loadTurnstile() {
  if (window.turnstile) return Promise.resolve();
  if (!scriptReady)
    scriptReady = new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.src =
        "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        script.remove();
        scriptReady = undefined;
        reject(new Error());
      };
      document.head.append(script);
    });
  return scriptReady;
}
export function Captcha({
  config,
  action,
  onToken,
}: {
  config: AuthConfig | null;
  action: string;
  onToken: (token: string) => void;
}) {
  const node = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const [size, setSize] = useState<"compact" | "flexible" | null>(null);
  useEffect(() => {
    if (!config?.captchaRequired || !node.current) return;
    const host = node.current;
    const measure = () => {
      const width = host.getBoundingClientRect().width;
      if (width > 0) setSize(width < 300 ? "compact" : "flexible");
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    return () => observer.disconnect();
  }, [config?.captchaRequired]);
  useEffect(() => {
    if (!config?.captchaRequired || !config.siteKey || !size) return;
    onToken("");
    setFailed(false);
    let disposed = false,
      widget: string | undefined;
    loadTurnstile()
      .then(() => {
        if (disposed || !node.current || !window.turnstile) return;
        widget = window.turnstile.render(node.current, {
          sitekey: config.siteKey,
          action,
          theme: "auto",
          size,
          callback: (token: string) => onToken(token),
          "expired-callback": () => onToken(""),
          "error-callback": () => {
            onToken("");
            setFailed(true);
          },
        });
      })
      .catch(() => {
        if (!disposed) setFailed(true);
      });
    return () => {
      disposed = true;
      if (widget) window.turnstile?.remove(widget);
    };
  }, [config, action, onToken, size]);
  if (!config) return <p role="status">{t("Loading security check…")}</p>;
  if (!config.captchaRequired) return null;
  return (
    <div className="auth-security-check">
      <div ref={node} className="auth-captcha-host" />
      {failed || !config.siteKey ? (
        <p role="alert">
          {t("Security check unavailable. Close this form and try again.")}
        </p>
      ) : null}
    </div>
  );
}
export type AuthRecoveryMode = "forgot" | "resend" | "verify" | "reset";
export function readAuthLink(): {
  mode: "verify" | "reset";
  token: string;
} | null {
  const match = /^#auth\/(verify|reset)\?token=([a-f0-9]{64})$/.exec(
    location.hash,
  );
  return match
    ? { mode: match[1] as "verify" | "reset", token: match[2] }
    : null;
}
export function AuthRecovery({
  mode: initialMode,
  token = "",
  onClose,
  onSignIn,
  initialNotice = "",
  initialEmail = "",
  initialSent = false,
}: {
  mode: AuthRecoveryMode;
  token?: string;
  onClose: () => void;
  onSignIn: () => void;
  initialNotice?: string;
  initialEmail?: string;
  initialSent?: boolean;
}) {
  const [mode, setMode] = useState(initialMode),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState(initialNotice),
    [done, setDone] = useState(false),
    [sent, setSent] = useState(initialSent),
    [email, setEmail] = useState(initialEmail);
  const heading = useRef<HTMLHeadingElement>(null);
  const { config, error: configError } = useAuthConfig();
  const [captchaToken, setCaptchaToken] = useState(""),
    [attempt, setAttempt] = useState(0),
    [resendAt, setResendAt] = useState(initialSent ? Date.now() + 60000 : 0),
    [remaining, setRemaining] = useState(initialSent ? 60 : 0);
  const emailRequest = mode === "forgot" || mode === "resend";
  useEffect(() => {
    if (token)
      history.replaceState(
        null,
        "",
        location.pathname + location.search + "#home",
      );
  }, [token]);
  useEffect(() => {
    if (sent || done) heading.current?.focus();
  }, [sent, done]);
  useEffect(() => {
    if (!resendAt) return;
    const tick = () =>
      setRemaining(Math.max(0, Math.ceil((resendAt - Date.now()) / 1000)));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [resendAt]);
  const title = done
    ? mode === "verify"
      ? "Email verified."
      : "Password updated."
    : sent
      ? "Check your inbox."
      : mode === "forgot"
        ? "Reset your password"
        : mode === "resend"
          ? "Verify your email"
          : mode === "reset"
            ? "Choose a new password"
            : "Confirm your email";
  const expiry =
    mode === "forgot" || mode === "reset" ? "30 minutes" : "24 hours";
  function editEmail(clear = false) {
    setSent(false);
    setMessage("");
    setError("");
    if (clear) setEmail("");
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    if (
      mode === "reset" &&
      data.get("password") !== data.get("confirmPassword")
    ) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const route =
        mode === "forgot"
          ? "forgot-password"
          : mode === "resend"
            ? "resend-verification"
            : mode === "reset"
              ? "reset-password"
              : "verify-email";
      const result = await api<{ message: string }>(
        `/auth/${route}`,
        json(
          "POST",
          emailRequest
            ? { email, captchaToken }
            : { token, password: data.get("password") },
        ),
      );
      setMessage(result.message);
      if (emailRequest) {
        setSent(true);
        setRemaining(60);
        setResendAt(Date.now() + 60000);
      } else setDone(true);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Please try again.");
    } finally {
      setBusy(false);
      setCaptchaToken("");
      setAttempt((value) => value + 1);
    }
  }
  return (
    <Dialog title={t(title)} onClose={onClose} className="auth-recovery-dialog">
      <header className="auth-recovery-brand">
        <img
          className="auth-recovery-logo auth-recovery-logo-light"
          src="/branding/shelves-static.svg"
          alt={t("Shelves")}
          width="148"
          height="40"
        />
        <img
          className="auth-recovery-logo auth-recovery-logo-dark"
          src="/branding/shelves-static-dark.svg"
          alt={t("Shelves")}
          width="148"
          height="40"
        />
      </header>
      <div
        className="auth-recovery-body"
        data-state={done ? "done" : sent ? "sent" : "form"}
      >
        <div className="auth-recovery-symbol" aria-hidden="true">
          <Icon name={done ? "check" : mode === "reset" ? "lock" : "mail"} />
        </div>
        <h2 ref={heading} tabIndex={-1}>
          {t(title)}
        </h2>
        {sent ? (
          <>
            <p className="auth-recovery-intro" role="status">
              {t(message)}
            </p>
            {email ? (
              <div className="auth-recovery-address">
                <span>{t("Email address")}</span>
                <strong>{email}</strong>
              </div>
            ) : null}
            <p className="auth-recovery-hint">
              <Icon name="clock" /> {t("Links expire after")} {t(expiry)}{" "}
              {t("and work once.")}
            </p>
            <div className="auth-recovery-actions">
              <button
                type="button"
                className="primary-btn auth-recovery-submit"
                onClick={onSignIn}
              >
                <span>{t("Back to sign in")}</span>
                <Icon name="arrow" />
              </button>
              <div className="auth-recovery-secondary">
                <button
                  className="plain-link"
                  type="button"
                  disabled={remaining > 0}
                  onClick={() => editEmail()}
                >
                  {remaining > 0
                    ? `${t("Resend in")} ${remaining}${t("s")}`
                    : t("Send another email")}
                </button>
                <button
                  className="plain-link"
                  type="button"
                  onClick={() => editEmail(true)}
                >
                  {t("Use a different email")}
                </button>
              </div>
            </div>
          </>
        ) : done ? (
          <>
            <p className="auth-recovery-intro" role="status">
              {t(message)}
            </p>
            <button
              className="primary-btn auth-recovery-submit"
              onClick={onSignIn}
            >
              <span>{t("Back to sign in")}</span>
              <Icon name="arrow" />
            </button>
          </>
        ) : (
          <Form className="auth-recovery-form" onSubmit={submit}>
            <p className="auth-recovery-intro">
              {mode === "forgot"
                ? t(
                    "Enter the email you use for Shelves. We’ll send you a secure link to choose a new password.",
                  )
                : mode === "resend"
                  ? t(
                      "One quick confirmation before you settle in. Enter your account email and we’ll send you a fresh verification link.",
                    )
                  : mode === "reset"
                    ? t(
                        "Use at least 10 characters. Your books and notes will stay right where you left them.",
                      )
                    : t(
                        "Confirm this email address to finish setting up your account and start exploring Shelves.",
                      )}
            </p>
            {message ? (
              <p className="auth-recovery-notice" role="status">
                {t(message)}
              </p>
            ) : null}
            {emailRequest ? (
              <label>
                {t("Email address")}
                <input
                  name="email"
                  disabled={busy}
                  aria-label={t("Email")}
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  onInput={(event) =>
                    event.currentTarget.setCustomValidity(
                      credentialCharacterError(event.currentTarget.value),
                    )
                  }
                  autoCapitalize="none"
                  spellCheck={false}
                  autoComplete="email"
                  maxLength={254}
                  required
                  autoFocus
                />
              </label>
            ) : null}
            {mode === "reset" ? (
              <>
                <label>
                  {t("New password")}
                  <input
                    name="password"
                    disabled={busy}
                    onChange={() => setError("")}
                    type="password"
                    autoComplete="new-password"
                    minLength={10}
                    maxLength={128}
                    required
                  />
                </label>
                <label>
                  {t("Confirm new password")}
                  <input
                    name="confirmPassword"
                    disabled={busy}
                    onChange={() => setError("")}
                    type="password"
                    autoComplete="new-password"
                    minLength={10}
                    maxLength={128}
                    required
                  />
                </label>
              </>
            ) : null}
            <p className="auth-recovery-hint">
              <Icon name="clock" />
              {mode === "reset"
                ? t("Updating your password signs out all devices.")
                : `This one-use link expires in ${expiry}.`}
            </p>
            {emailRequest ? (
              <Captcha
                key={`${mode}-${attempt}`}
                config={config}
                action={
                  mode === "forgot" ? "forgot-password" : "resend-verification"
                }
                onToken={setCaptchaToken}
              />
            ) : null}
            <ErrorMessage
              message={error || (emailRequest ? configError : "")}
            />
            <button
              className="primary-btn auth-recovery-submit"
              disabled={
                busy ||
                (emailRequest &&
                  (!config ||
                    !!configError ||
                    (config.captchaRequired && !captchaToken)))
              }
            >
              <span>
                {busy
                  ? t("Please wait…")
                  : mode === "forgot"
                    ? t("Send reset link")
                    : mode === "resend"
                      ? t("Send verification email")
                      : mode === "reset"
                        ? t("Save new password")
                        : t("Verify email")}
              </span>
              <Icon name="arrow" />
            </button>
            {error && !emailRequest ? (
              <button
                className="plain-link"
                type="button"
                onClick={() => {
                  setMode(mode === "reset" ? "forgot" : "resend");
                  setError("");
                }}
              >
                {t("Request a new link")}
              </button>
            ) : null}
            <button
              className="plain-link auth-recovery-back"
              type="button"
              onClick={onSignIn}
              disabled={busy}
            >
              {t("Back to sign in")}
            </button>
          </Form>
        )}
      </div>
      <footer className="auth-recovery-footer">
        <Icon name="shelves" />
        <span>{t("Your reading life, all in one place.")}</span>
      </footer>
    </Dialog>
  );
}
