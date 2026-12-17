import { useSyncExternalStore } from "react";
import bg from "./bg.json";
import { languageName as englishName } from "../shared/languages";

const key = "shelvesUiLanguage";
const messages: Record<string, string> = bg;
const genreKeys = new Map(
  Object.keys(bg).map((key) => [key.toLowerCase(), key]),
);
const listeners = new Set<() => void>();
type Language = "en" | "bg";
function initialLanguage(): Language {
  const saved = localStorage.getItem(key);
  if (saved === "bg" || saved === "en") return saved;
  return /^bg(-|$)/i.test(navigator.language) ? "bg" : "en";
}
let current = initialLanguage();
document.documentElement.lang = current;
export function uiLanguage() {
  return current;
}
function select(language: Language) {
  current = language;
  document.documentElement.lang = language;
  listeners.forEach((fn) => fn());
}
window.addEventListener("storage", (event) => {
  if (event.key === key || event.key === null) select(initialLanguage());
});
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function useLanguage() {
  return useSyncExternalStore(subscribe, uiLanguage);
}
// Look up interface copy only. Reader content and API values remain unchanged.
export function t(text: string): string {
  if (current === "en") return text;
  if (/^\d+ Google Books results checked/.test(text))
    return (
      "Проверени резултати в Google Books: " +
      parseInt(text) +
      ". Виж намерените издания по-долу."
    );
  const source = text.trim();
  return Object.hasOwn(messages, source)
    ? text.replace(source, () => messages[source])
    : text;
}
const names = new Intl.DisplayNames(["bg"], { type: "language" });
export function languageName(code?: string | null) {
  if (current === "en") return englishName(code);
  if (!code) return "Неизвестен език";
  try {
    return names.of(code) || code;
  } catch {
    return code;
  }
}
export function InterfaceLanguage({ compact = false }: { compact?: boolean }) {
  const language = useLanguage();
  const label = t("App language");
  return (
    <label
      className={
        compact ? "interface-language compact-language" : "interface-language"
      }
      title={label}
    >
      {compact ? (
        <span aria-hidden="true">{language.toUpperCase()} ▾</span>
      ) : (
        <strong>{label}</strong>
      )}
      <select
        aria-label={label}
        value={language}
        onChange={(event) => {
          const next = event.target.value === "bg" ? "bg" : "en";
          localStorage.setItem(key, next);
          select(next);
        }}
      >
        <option lang="en" value="en">
          English
        </option>
        <option lang="bg" value="bg">
          Български
        </option>
      </select>
    </label>
  );
}
// These templates describe why a result was selected. Preserve supplied titles and author names.
export function reasonText(reason = "") {
  if (current === "en") return reason;
  const genres = (genre: string) => genreKeys.get(genre.toLowerCase()) || genre;
  const match = reason.match(/^Enjoyed (\d+) books? in your reading orbit$/);
  if (match)
    return (
      "Харесва " +
      match[1] +
      (match[1] === "1" ? " книга" : " книги") +
      " от орбитата ти"
    );
  return t(reason)
    .replace(
      /^You both rated (\d+) books? highly in public reviews$/,
      "Общи книги с високи публични оценки: $1",
    )
    .replace(/^Reads (\d+) genres? you like$/, "Чете любими твои жанрове: $1")
    .replace(
      /^Your public reviews share (\d+) genres?$/,
      "Общи жанрове в публичните ви рецензии: $1",
    )
    .replace(/^Because you loved /, "Защото харесваш ")
    .replace(/^More like /, "Още като ")
    .replace(/^More from /, "Още от ")
    .replace(/^A story to try after /, "Предложение след ")
    .replace(
      /^(?:Because you chose |Inspired by your interest in |In the world of )(.+?)(?: you love)?$/,
      (_, genre) => "Според интереса ти към " + t(genres(genre)).toLowerCase(),
    )
    .replace(
      /^A (.+) story to explore$/,
      (_, genre) => "Открий още в жанра „" + t(genres(genre)) + "“",
    );
}

export function formatRating(value: number | null) {
  return value === null
    ? ""
    : value.toLocaleString(current === "bg" ? "bg-BG" : "en", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      });
}
