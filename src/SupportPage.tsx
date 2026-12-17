import { t, uiLanguage } from "./i18n";
import { useState, type FormEvent } from "react";
import type { User } from "../shared/types";
import { supportTopics } from "../shared/support";
import { api, json } from "./api";
import { Captcha, useAuthConfig } from "./AuthRecovery";
import { ErrorMessage, Form, Icon } from "./components";
import "./support.css";

export function SupportPage({ user }: { user: User | null }) {
  const { config, error: configError } = useAuthConfig();
  const [captchaToken, setCaptchaToken] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reference, setReference] = useState("");
  const [length, setLength] = useState(0);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    setBusy(true);
    setError("");
    try {
      const result = await api<{ reference: string }>(
        "/support",
        json("POST", {
          ...Object.fromEntries(new FormData(form)),
          captchaToken,
        }),
      );
      setReference(result.reference);
      form.reset();
      setLength(0);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      setCaptchaToken("");
      setAttempt((n) => n + 1);
    }
  }
  return (
    <article
      className="view-panel support-page"
      aria-labelledby="support-title"
    >
      <a className="plain-link support-back" href="#home">
        {t("Back to Home")}
      </a>
      <div className="support-layout">
        <div className="support-intro">
          <h2 id="support-title">
            {t("Let’s turn")} <br />
            {t("the page.")}
          </h2>
          <p>
            {t(
              "Stuck on something? Tell us what happened. We’ll help you find your way back to the books.",
            )}
          </p>
          <div className="support-guides">
            <h3>{t("A good place to start")}</h3>
            <details>
              <summary>{t("Can’t sign in?")}</summary>
              <p>
                {t(
                  "Use “Forgot your password?” in the sign-in form. If your email still needs verification, you can request a new verification link there too. Check your spam folder before sending another request.",
                )}
              </p>
            </details>
            <details>
              <summary>{t("A book needs a correction?")}</summary>
              <p>
                {t(
                  "Include the title, author, and ISBN or a link to the book page. Tell us which cover or detail looks wrong so we can identify the right edition.",
                )}
              </p>
            </details>
            <details>
              <summary>{t("Something feels wrong in the community?")}</summary>
              <p>
                {t(
                  "Use Report on the post, comment, or reader profile. You can also mute or block a reader. For an account access problem, use this form.",
                )}
              </p>
            </details>
          </div>
          <p className="support-privacy">
            {t(
              "Your message goes privately to Shelves administrators. Include only the details needed to help. Keep passwords, payment details, and verification codes out of your message.",
            )}
          </p>
        </div>
        <section
          className="support-form-panel"
          aria-labelledby="support-form-title"
        >
          {reference ? (
            <div
              className="support-success"
              role="status"
              tabIndex={-1}
              ref={(node) => {
                node?.focus();
              }}
            >
              <Icon name="check" />
              <h3 id="support-form-title">
                {t("Your request is on our shelf.")}
              </h3>
              <p>
                {t(
                  "It’s saved in our support inbox. Keep your reference number for any follow-up.",
                )}
              </p>
              <p className="support-reference">{reference}</p>
              <p>
                {t(
                  "We’ll use the email you provided if we need to follow up. A confirmation email is not sent automatically.",
                )}
              </p>
              <button
                className="outline-btn"
                type="button"
                onClick={() => setReference("")}
              >
                {t("Send another message")}
              </button>
            </div>
          ) : (
            <>
              <h3 id="support-form-title">{t("Write to Shelves")}</h3>
              <p>{t("You don’t need an account to ask for help.")}</p>
              <Form onSubmit={submit} className="support-form">
                <fieldset disabled={busy}>
                  <div className="support-field-pair">
                    <label>
                      {t("Your name")}
                      <input
                        name="name"
                        autoComplete="name"
                        required
                        maxLength={60}
                        defaultValue={user?.displayName || ""}
                      />
                    </label>
                    <label>
                      {t("Email for a reply")}
                      <input
                        name="email"
                        type="email"
                        autoComplete="email"
                        required
                        maxLength={254}
                      />
                    </label>
                  </div>
                  <label>
                    <span id="support-topic-label">
                      {t("What can we help with?")}
                    </span>
                    <select
                      name="topic"
                      defaultValue="account"
                      aria-labelledby="support-topic-label"
                    >
                      {Object.entries(supportTopics).map(([key, title]) => (
                        <option key={key} value={key}>
                          {t(title)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {t("Tell us a little more")}
                    <textarea
                      name="message"
                      required
                      minLength={20}
                      maxLength={4000}
                      rows={7}
                      aria-describedby="support-message-hint"
                      onChange={(e) => setLength(e.target.value.length)}
                    />
                  </label>
                  <div
                    id="support-message-hint"
                    className="support-message-hint"
                  >
                    <span>
                      {t("What happened, and what were you trying to do?")}
                    </span>
                    <span>
                      {length.toLocaleString(
                        uiLanguage() === "bg" ? "bg-BG" : undefined,
                      )}{" "}
                      / 4,000
                    </span>
                  </div>
                  <label>
                    <span>
                      {t("Book or page link")}{" "}
                      <span className="support-optional">
                        {t("(optional)")}
                      </span>
                    </span>
                    <input
                      name="context"
                      type="text"
                      maxLength={500}
                      placeholder={t("A book link, title, or ISBN")}
                    />
                  </label>
                  <div className="support-honeypot" aria-hidden="true">
                    <label>
                      {t("Leave this field empty")}
                      <input name="website" tabIndex={-1} autoComplete="off" />
                    </label>
                  </div>
                  <Captcha
                    key={attempt}
                    config={config}
                    action="support"
                    onToken={setCaptchaToken}
                  />
                  <ErrorMessage message={configError || error} />
                  <button
                    className="primary-btn support-submit"
                    type="submit"
                    disabled={
                      busy ||
                      !config ||
                      !!configError ||
                      (!!config.captchaRequired && !captchaToken)
                    }
                  >
                    {busy
                      ? t("Saving your request…")
                      : t("Send support request")}
                    <Icon name="arrow" />
                  </button>
                  <p className="support-form-note">
                    {t(
                      "Your contact details and message are stored for support review.",
                    )}{" "}
                    <a href="#terms">{t("Terms of use")}</a>
                  </p>
                </fieldset>
              </Form>
            </>
          )}
        </section>
      </div>
    </article>
  );
}
