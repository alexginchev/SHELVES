import { t } from "./i18n";
// Keep one SVG instance per page load so its internal animation restarts on reload.
import { CookieChoices } from "./CookieConsent";
// Route changes reuse this URL and do not replay the mark.
const brandMarkUrl = `/branding/shelves.svg?load=${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

export function BrandMark() {
  return (
    <img
      className="shelves-logo"
      src={brandMarkUrl}
      alt={t("Shelves")}
      width="308"
      height="84"
    />
  );
}
export function BrandLoading({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="brand-loading" role="status">
      <img src="/branding/shelves-loading.svg" alt="" width="48" height="48" />
      <span>{t(label)}</span>
    </div>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <a
        className="footer-wordmark"
        href="#home"
        aria-label={t("Shelves home")}
      >
        <BrandMark />
      </a>
      <span>
        © {new Date().getFullYear()} {t("Shelves")}
      </span>
      <nav aria-label={t("Site information")}>
        <a href="#about">{t("About")}</a>
        <a href="#support">{t("Support")}</a>
        <a href="#terms">{t("Terms of use")}</a>
        <a href="#cookies">{t("Cookies")}</a>
      </nav>
    </footer>
  );
}

export function SiteInformation({ page }: { page: "terms" | "cookies" }) {
  return (
    <article className="view-panel site-information">
      <a className="plain-link" href="#home">
        {t("Back to Home")}
      </a>
      <h2>{page === "terms" ? t("Terms of use") : t("Cookies on Shelves")}</h2>
      {page === "terms" ? (
        <>
          <p>
            {t(
              "Shelves is a place to keep track of your reading, discover books and share recommendations. Please use it with care for the people and stories you find here.",
            )}
          </p>
          <h3>{t("Your account")}</h3>
          <p>
            {t(
              "Keep your sign-in details secure. You are responsible for what you publish through your account. Do not impersonate another person or try to access someone else’s account.",
            )}
          </p>
          <h3>{t("What you share")}</h3>
          <p>
            {t(
              "Only post content you have the right to share. Credit other people’s words, avoid posting substantial copyrighted passages, and mark reviews that contain spoilers. Do not publish another person’s private information.",
            )}
          </p>
          <h3>{t("Respect other readers")}</h3>
          <p>
            {t(
              "Disagreement about a book is welcome. Harassment, threats, hateful content, spam and deceptive activity are not. Do not misuse the service or attempt to disrupt its operation.",
            )}
          </p>
          <h3>{t("Public and private spaces")}</h3>
          <p>
            {t(
              "Posts, public reviews and comments are shared with other readers. Your reading notes, private ratings and personal shelves stay private. Book lists are private unless you choose to publish them.",
            )}
          </p>
          <h3>{t("Community moderation")}</h3>
          <p>
            {t(
              "You can report inappropriate content and mute or block readers. Shelves administrators can remove reported content or suspend accounts that misuse the community.",
            )}
          </p>
          <h3>{t("Managing your data")}</h3>
          <p>
            {t(
              "Support requests are shared privately with Shelves administrators. The name, email and details you provide are stored so your request can be reviewed and followed up. Do not include passwords or verification codes.",
            )}
          </p>
          <p>
            {t(
              "You can edit or remove your own posts and reviews, manage your lists, and delete your account in Account settings. Book information comes from external catalogues and may be incomplete or inaccurate.",
            )}
          </p>
        </>
      ) : (
        <>
          <p>
            {t(
              "Shelves uses a sign-in cookie to remember your account. Browser storage remembers your appearance, book language and region choice. None of these are used for advertising.",
            )}
          </p>
          <CookieChoices />
          <h3>{t("The sign-in cookie")}</h3>
          <dl className="cookie-facts">
            <dt>{t("Name")}</dt>
            <dd>{t("shelves_session")}</dd>
            <dt>{t("Purpose")}</dt>
            <dd>
              {t("Keeps you signed in and connects requests to your account.")}
            </dd>
            <dt>{t("Duration")}</dt>
            <dd>
              {t("Up to seven days after sign-in. Signing out clears it.")}
            </dd>
            <dt>{t("Contents")}</dt>
            <dd>
              {t(
                "A random session token. It does not contain your password or reading notes.",
              )}
            </dd>
          </dl>
          <h3>{t("Book language and approximate region")}</h3>
          <p>
            {t(
              "If you choose “Use my region,” Shelves reads your browser’s time zone and language to suggest a default book language. It sends the resulting language code with book recommendation requests. Shelves does not request GPS or precise location. If no suitable books are available in that language, recommendations fall back to English. You can also choose a preferred book language in Settings, which takes priority over the automatic suggestion.",
            )}
          </p>
          <p>
            {t(
              "Your region choice, theme and book language preference are stored in this browser. A signed-in book language preference is also saved to your account so it follows you across devices. You can change the region choice above at any time.",
            )}
          </p>
          <p>{t("Your app language is saved only in this browser.")}</p>
          <h3>{t("Your choices")}</h3>
          <p>
            {t(
              "You can browse public pages without signing in or using your region. You can delete browser storage or block cookies in browser settings. Blocking the sign-in cookie prevents account features from working.",
            )}
          </p>
          <h3>{t("External content")}</h3>
          <p>
            {t(
              "Some book covers and fonts load from external providers. Your browser contacts those providers when it loads their content. Starter-book covers are served directly by Shelves.",
            )}
          </p>
          <h3>{t("Advertising and analytics")}</h3>
          <p>
            {t(
              "This version of Shelves does not set advertising or analytics cookies. If that changes, the cookie information and relevant choices will be updated.",
            )}
          </p>
        </>
      )}
    </article>
  );
}
