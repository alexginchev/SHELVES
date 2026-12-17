import { t, languageName } from "./i18n";
import { useEffect, useState } from "react";
import { bookLanguages } from "../shared/languages";
import { api, json } from "./api";
import { automaticLanguageLabel } from "./book-language";
import { Icon } from "./components";

export function BookLanguageSettings({
  value,
  signedIn,
  onSaved,
}: {
  value: string;
  signedIn: boolean;
  onSaved: () => Promise<void>;
}) {
  const [language, setLanguage] = useState(value);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  useEffect(() => setLanguage(value), [value]);
  async function save() {
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      if (signedIn)
        await api("/settings/book-language", json("PUT", { language }));
      localStorage.setItem("bookLanguage", language);
      await onSaved();
      setSaved(true);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not save your language.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="view-panel book-language-settings">
      <h2>{t("Books in your language")}</h2>
      <div className="language-graphic">
        <Icon name="globe" />
        <div>
          <strong>
            {language ? languageName(language) : automaticLanguageLabel()}
          </strong>
          <span>{t("Recommendation language")}</span>
        </div>
      </div>
      <p>
        {t(
          "Choose the language for book recommendations. Automatic uses your browser’s region as a hint. When there are no matching books, Shelves shows English editions.",
        )}
      </p>
      <label htmlFor="preferred-book-language">
        {t("Preferred book language")}
      </label>
      <div className="book-language-controls">
        <select
          id="preferred-book-language"
          value={language}
          onChange={(event) => {
            setLanguage(event.target.value);
            setSaved(false);
          }}
        >
          <option value="">{automaticLanguageLabel()}</option>
          {bookLanguages.map((code) => (
            <option key={code} value={code}>
              {languageName(code)}
            </option>
          ))}
        </select>
        <button
          className="primary-btn"
          type="button"
          disabled={busy || language === value}
          onClick={() => void save()}
        >
          {busy ? t("Saving…") : t("Save language")}
        </button>
      </div>
      {saved ? <p role="status">{t("Book language saved.")}</p> : null}
      {error ? <p role="alert">{t(error)}</p> : null}
    </section>
  );
}
