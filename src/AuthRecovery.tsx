import { credentialCharacterError } from "../shared/credentials";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, json } from "./api";
import { Dialog, ErrorMessage, Form } from "./components";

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
  useEffect(() => {
    if (!config?.captchaRequired || !config.siteKey) return;
    let disposed = false,
      widget: string | undefined;
    loadTurnstile()
      .then(() => {
        if (disposed || !node.current || !window.turnstile) return;
        widget = window.turnstile.render(node.current, {
          sitekey: config.siteKey,
          action,
          theme: "auto",
          size: "flexible",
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
  }, [config, action, onToken]);
  if (!config) return <p role="status">Loading security check…</p>;
  if (!config.captchaRequired) return null;
  return (
    <div className="auth-security-check">
      <div ref={node} />
      {failed || !config.siteKey ? (
        <p role="alert">
          Security check unavailable. Close this form and try again.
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
}: {
  mode: AuthRecoveryMode;
  token?: string;
  onClose: () => void;
  onSignIn: () => void;
  initialNotice?: string;
}) {
  const [mode, setMode] = useState(initialMode),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState(initialNotice),
    [done, setDone] = useState(false);
  const { config, error: configError } = useAuthConfig();
  const [captchaToken, setCaptchaToken] = useState(""),
    [attempt, setAttempt] = useState(0);
  const emailRequest = mode === "forgot" || mode === "resend";
  useEffect(() => {
    if (token)
      history.replaceState(
        null,
        "",
        location.pathname + location.search + "#home",
      );
  }, [token]);
  const title =
    mode === "forgot"
      ? "Reset your password"
      : mode === "resend"
        ? "Verify your email"
        : mode === "reset"
          ? "Choose a new password"
          : "Confirm your email";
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
            ? { email: data.get("email"), captchaToken }
            : { token, password: data.get("password") },
        ),
      );
      setMessage(result.message);
      if (!emailRequest) setDone(true);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Please try again.");
    } finally {
      setBusy(false);
      setCaptchaToken("");
      setAttempt((value) => value + 1);
    }
  }
  return (
    <Dialog title={title} onClose={onClose}>
      <h2>{title}</h2>
      {message ? <p role="status">{message}</p> : null}
      {done ? (
        <button className="primary-btn" onClick={onSignIn}>
          Back to sign in
        </button>
      ) : (
        <Form onSubmit={submit}>
          <p>
            {mode === "forgot"
              ? "Enter your account email. We’ll send you a link that expires in 30 minutes."
              : mode === "resend"
                ? "Confirm your email before signing in. Verification links expire in 24 hours."
                : mode === "reset"
                  ? "Use at least 10 characters. Updating your password signs out all devices."
                  : "Confirm this email address to finish setting up your account."}
          </p>
          {emailRequest ? (
            <label>
              Email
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
                autoComplete="email"
                maxLength={254}
                required
              />
            </label>
          ) : null}
          {mode === "reset" ? (
            <>
              <label>
                New password
                <input
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  minLength={10}
                  maxLength={128}
                  required
                />
              </label>
              <label>
                Confirm new password
                <input
                  name="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  minLength={10}
                  maxLength={128}
                  required
                />
              </label>
            </>
          ) : null}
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
          <ErrorMessage message={error || (emailRequest ? configError : "")} />
          <button
            className="primary-btn"
            disabled={
              busy ||
              (emailRequest &&
                (!config ||
                  !!configError ||
                  (config.captchaRequired && !captchaToken)))
            }
          >
            {busy
              ? "Please wait…"
              : emailRequest
                ? "Send email"
                : mode === "reset"
                  ? "Save new password"
                  : "Verify email"}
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
              Request a new link
            </button>
          ) : null}
          <button
            className="plain-link"
            type="button"
            onClick={onSignIn}
            disabled={busy}
          >
            Back to sign in
          </button>
        </Form>
      )}
    </Dialog>
  );
}
