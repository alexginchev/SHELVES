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
            aria-label={bannerSrc ? "View banner full screen" : "Add banner"}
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
              {bannerSrc ? "View banner" : "Add banner"}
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
                  aria-label="Remove banner"
                  title="Remove banner"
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
                aria-label={bannerSrc ? "Change banner" : "Add banner image"}
                title={bannerSrc ? "Change banner" : "Add banner"}
                disabled={!!busy}
                onClick={() => choose("banner")}
              >
                <Icon name="camera" />{" "}
                <span>{bannerSrc ? "Change" : "Add"}</span>
              </button>
            </div>
            <input
              ref={bannerInput}
              className="profile-image-file"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              aria-label="Upload new banner"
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
                  ? "View profile picture full screen"
                  : "Add profile picture"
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
                  aria-label="Remove profile picture"
                  title="Remove profile picture"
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
                    ? "Change profile picture"
                    : "Add profile picture image"
                }
                title={
                  avatarSrc ? "Change profile picture" : "Add profile picture"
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
                aria-label="Upload new profile picture"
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
              Shelves team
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
              <b>{followers}</b> followers
            </a>
            <a
              className="plain-link"
              href={`#readers?scope=following&reader=${reader.id}`}
            >
              <b>{following}</b> following
            </a>
          </div>
          {actions}
        </div>
        {busy ? <p role="status">Updating image…</p> : null}
        {!removeKind ? <ErrorMessage message={error} /> : null}
        {notice ? <p role="status">{notice}</p> : null}
      </div>
      {viewer && (viewer === "avatar" ? avatarSrc : bannerSrc) ? (
        <Dialog
          title={viewer === "avatar" ? "Profile picture" : "Profile banner"}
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
              {viewer === "avatar" ? "Profile picture" : "Banner"}
            </span>
          </div>
        </Dialog>
      ) : null}
      {removeKind ? (
        <Dialog
          title={`Remove ${removeKind === "avatar" ? "profile picture" : "banner"}?`}
          onClose={() => {
            setRemoveKind(null);
            setError("");
          }}
        >
          <h2>
            Remove {removeKind === "avatar" ? "profile picture" : "banner"}?
          </h2>
          <p>
            The image will disappear from your profile. You can add another one
            later.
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
              Keep image
            </button>
            <button
              type="button"
              className="outline-btn danger-button"
              disabled={!!busy}
              onClick={() => void remove()}
            >
              <Icon name="trash" /> Remove image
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
        <h2 id="profile-management-title">Community controls</h2>
      </div>
      <p className="view-intro">
        Manage the readers and conversations in your space.
      </p>
      <nav className="profile-management-links" aria-label="Profile management">
        <a href="#safety">
          <Icon name="shield" />
          <strong>
            Muted and blocked readers{" "}
            <span aria-hidden="true">
              <Icon name="arrowUpRight" />
            </span>
          </strong>
          <span>Review your list and unmute or unblock accounts.</span>
        </a>
        {user.isAdmin ? (
          <a href="#admin">
            <Icon name="chart" />
            <strong>
              Admin dashboard{" "}
              <span aria-hidden="true">
                <Icon name="arrowUpRight" />
              </span>
            </strong>
            <span>
              Review reports, support requests, accounts and community content.
            </span>
          </a>
        ) : null}
      </nav>
    </section>
  );
}
