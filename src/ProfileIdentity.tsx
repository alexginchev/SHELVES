import { t } from "./i18n";
import { ReaderName } from "./ShelvesBadge";
import { useRef, useState, type ReactNode } from "react";
import type { User, Reader } from "../shared/types";
import { api } from "./api";
import { Avatar, Dialog, ErrorMessage, Icon } from "./components";
export const profileImage = (id: string, kind: string, version: string) =>
  `/api/readers/${encodeURIComponent(id)}/images/${kind}?v=${encodeURIComponent(version)}`;
type ImageKind = "avatar" | "banner";
function imageError(file: File) {
  return ["image/jpeg", "image/png", "image/webp"].includes(file.type) &&
    file.size <= 5 * 1024 * 1024
    ? ""
    : "Choose a JPEG, PNG or WebP image up to 5 MB.";
}
async function uploadImage(kind: ImageKind, file: File) {
  const error = imageError(file);
  if (error) throw new Error(error);
  await api(`/me/images/${kind}`, {
    method: "PUT",
    headers: { "Content-Type": file.type },
    body: file,
  });
}
export function ProfileIdentity({
  reader,
  followers,
  following,
  actions,
  onImageSaved,
}: {
  reader: User | Reader;
  followers: number;
  following: number;
  actions?: ReactNode;
  onImageSaved?: () => Promise<void>;
}) {
  const [viewer, setViewer] = useState<ImageKind | null>(null);
  const [removeKind, setRemoveKind] = useState<ImageKind | null>(null);
  const [busy, setBusy] = useState<ImageKind | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const avatarInput = useRef<HTMLInputElement>(null);
  const bannerInput = useRef<HTMLInputElement>(null);
  const avatarSrc = reader.avatarVersion
    ? profileImage(reader.id, "avatar", reader.avatarVersion)
    : null;
  const bannerSrc = reader.bannerVersion
    ? profileImage(reader.id, "banner", reader.bannerVersion)
    : null;
  const choose = (kind: ImageKind) =>
    (kind === "avatar" ? avatarInput : bannerInput).current?.click();
  async function change(kind: ImageKind, file?: File) {
    if (!file || busy || !onImageSaved) return;
    setError("");
    setNotice("");
    setBusy(kind);
    try {
      await uploadImage(kind, file);
      await onImageSaved();
      setNotice(
        kind === "avatar" ? "Profile picture updated." : "Banner updated.",
      );
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not update your image.",
      );
    } finally {
      setBusy(null);
    }
  }
  async function remove() {
    if (!removeKind || busy || !onImageSaved) return;
    const kind = removeKind;
    setError("");
    setBusy(kind);
    try {
      await api(`/me/images/${kind}`, { method: "DELETE" });
      await onImageSaved();
      setViewer(null);
      setRemoveKind(null);
      setNotice(
        kind === "avatar" ? "Profile picture removed." : "Banner removed.",
      );
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not remove your image.",
      );
    } finally {
      setBusy(null);
    }
  }
  return (
    <section className="view-panel profile-identity">
      <div className="profile-banner">
        {bannerSrc || onImageSaved ? (
          <button
            type="button"
            className="profile-image-open profile-banner-open"
            aria-label={
              bannerSrc ? t("View banner full screen") : t("Add banner")
            }
            disabled={!bannerSrc && !!busy}
            onClick={() => (bannerSrc ? setViewer("banner") : choose("banner"))}
          >
            {bannerSrc ? (
              <img src={bannerSrc} alt="" />
            ) : (
              <div className="profile-banner-default" aria-hidden="true" />
            )}
            <span className="profile-banner-hint">
              <Icon name={bannerSrc ? "expand" : "camera"} />
              {bannerSrc ? t("View banner") : t("Add banner")}
            </span>
          </button>
        ) : (
          <div className="profile-banner-default" aria-hidden="true" />
        )}
        {onImageSaved ? (
          <>
            <div className="profile-banner-actions">
              {bannerSrc ? (
                <button
                  type="button"
                  className="profile-banner-remove"
                  aria-label={t("Remove banner")}
                  title={t("Remove banner")}
                  disabled={!!busy}
                  onClick={() => {
                    setError("");
                    setRemoveKind("banner");
                  }}
                >
                  <Icon name="trash" />
                </button>
              ) : null}
              <button
                type="button"
                className="profile-banner-edit"
                aria-label={
                  bannerSrc ? t("Change banner") : t("Add banner image")
                }
                title={bannerSrc ? t("Change banner") : t("Add banner")}
                disabled={!!busy}
                onClick={() => choose("banner")}
              >
                <Icon name="camera" />{" "}
                <span>{bannerSrc ? t("Change") : t("Add")}</span>
              </button>
            </div>
            <input
              ref={bannerInput}
              className="profile-image-file"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              aria-label={t("Upload new banner")}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void change("banner", file);
                event.target.value = "";
              }}
            />
          </>
        ) : null}
      </div>
      <div className="profile-identity-body">
        <div className="profile-portrait">
          {avatarSrc || onImageSaved ? (
            <button
              type="button"
              className="profile-image-open profile-avatar-open"
              aria-label={
                avatarSrc
                  ? t("View profile picture full screen")
                  : t("Add profile picture")
              }
              disabled={!avatarSrc && !!busy}
              onClick={() =>
                avatarSrc ? setViewer("avatar") : choose("avatar")
              }
            >
              <Avatar name={reader.displayName} src={avatarSrc || undefined} />
              <span className="profile-avatar-hint">
                <Icon name={avatarSrc ? "expand" : "camera"} />
              </span>
            </button>
          ) : (
            <Avatar name={reader.displayName} />
          )}
          {onImageSaved ? (
            <>
              {avatarSrc ? (
                <button
                  type="button"
                  className="profile-avatar-remove"
                  aria-label={t("Remove profile picture")}
                  title={t("Remove profile picture")}
                  disabled={!!busy}
                  onClick={() => {
                    setError("");
                    setRemoveKind("avatar");
                  }}
                >
                  <Icon name="trash" />
                </button>
              ) : null}
              <button
                type="button"
                className="profile-avatar-edit"
                aria-label={
                  avatarSrc
                    ? t("Change profile picture")
                    : t("Add profile picture image")
                }
                title={
                  avatarSrc
                    ? t("Change profile picture")
                    : t("Add profile picture")
                }
                disabled={!!busy}
                onClick={() => choose("avatar")}
              >
                <Icon name="camera" />
              </button>
              <input
                ref={avatarInput}
                className="profile-image-file"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                aria-label={t("Upload new profile picture")}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void change("avatar", file);
                  event.target.value = "";
                }}
              />
            </>
          ) : null}
        </div>
        <div className="mb-4 flex flex-col items-start justify-between gap-2 sm:flex-row sm:gap-4">
          <div className="min-w-0 w-full sm:flex-1">
            <h2 className="profile-display-name">
              <ReaderName name={reader.displayName} verified={reader.isAdmin} />
            </h2>
            <p className="profile-handle">@{reader.username}</p>
          </div>
          {reader.isAdmin ? (
            <span className="rounded-full border border-solid border-line bg-paper px-3 py-1 text-xs font-medium text-muted">
              {t("Shelves team")}
            </span>
          ) : null}
        </div>
        {reader.bio ? (
          <p className="preserve-lines mb-6 max-w-2xl text-sm text-muted">
            {reader.bio}
          </p>
        ) : null}
        <div className="profile-bottom-row">
          <div className="profile-stats">
            <a
              className="plain-link"
              href={`#readers?scope=followers&reader=${reader.id}`}
            >
              <b>{followers}</b> {t("followers")}
            </a>
            <a
              className="plain-link"
              href={`#readers?scope=following&reader=${reader.id}`}
            >
              <b>{following}</b> {t("following")}
            </a>
          </div>
          {actions}
        </div>
        {busy ? <p role="status">{t("Updating image…")}</p> : null}
        {!removeKind ? <ErrorMessage message={error} /> : null}
        {notice ? <p role="status">{t(notice)}</p> : null}
      </div>
      {viewer && (viewer === "avatar" ? avatarSrc : bannerSrc) ? (
        <Dialog
          title={
            viewer === "avatar" ? t("Profile picture") : t("Profile banner")
          }
          className="profile-photo-dialog"
          onClose={() => setViewer(null)}
        >
          <img
            src={(viewer === "avatar" ? avatarSrc : bannerSrc)!}
            alt={`${reader.displayName}'s ${viewer === "avatar" ? "profile picture" : "banner"}`}
          />
          <div className="profile-photo-caption">
            <span>
              {reader.displayName} ·{" "}
              {viewer === "avatar" ? t("Profile picture") : t("Banner")}
            </span>
          </div>
        </Dialog>
      ) : null}
      {removeKind ? (
        <Dialog
          title={`${t("Remove")} ${t(removeKind === "avatar" ? "profile picture" : "banner")}?`}
          onClose={() => {
            setRemoveKind(null);
            setError("");
          }}
        >
          <h2>
            {t("Remove")}{" "}
            {removeKind === "avatar" ? t("profile picture") : t("banner")}?
          </h2>
          <p>
            {t(
              "The image will disappear from your profile. You can add another one later.",
            )}
          </p>
          <ErrorMessage message={error} />
          <div className="profile-remove-actions">
            <button
              type="button"
              className="outline-btn"
              disabled={!!busy}
              onClick={() => {
                setRemoveKind(null);
                setError("");
              }}
            >
              {t("Keep image")}
            </button>
            <button
              type="button"
              className="outline-btn danger-button"
              disabled={!!busy}
              onClick={() => void remove()}
            >
              <Icon name="trash" /> {t("Remove image")}
            </button>
          </div>
        </Dialog>
      ) : null}
    </section>
  );
}
export function ProfileManagement({ user }: { user: User }) {
  return (
    <section
      className="view-panel profile-management"
      aria-labelledby="profile-management-title"
    >
      <div className="settings-section-heading">
        <Icon name="community" />
        <h2 id="profile-management-title">{t("Community controls")}</h2>
      </div>
      <p className="view-intro">
        {t("Manage the readers and conversations in your space.")}
      </p>
      <nav
        className="profile-management-links"
        aria-label={t("Profile management")}
      >
        <a href="#safety">
          <Icon name="shield" />
          <strong>
            {t("Muted and blocked readers")}{" "}
            <span aria-hidden="true">
              <Icon name="arrowUpRight" />
            </span>
          </strong>
          <span>{t("Review your list and unmute or unblock accounts.")}</span>
        </a>
        {user.isAdmin ? (
          <a href="#admin">
            <Icon name="chart" />
            <strong>
              {t("Admin dashboard")}{" "}
              <span aria-hidden="true">
                <Icon name="arrowUpRight" />
              </span>
            </strong>
            <span>
              {t(
                "Review reports, support requests, accounts and community content.",
              )}
            </span>
          </a>
        ) : null}
      </nav>
    </section>
  );
}
