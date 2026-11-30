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
            <button
              type="button"
              className="profile-banner-edit"
              aria-label={bannerSrc ? "Change banner" : "Add banner image"}
              title={bannerSrc ? "Change banner" : "Add banner"}
              disabled={!!busy}
              onClick={() => choose("banner")}
            >
              <Icon name="camera" /> <span>{bannerSrc ? "Change" : "Add"}</span>
            </button>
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
        <ErrorMessage message={error} />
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
    </section>
  );
}
export function ProfileManagement({
  user,
  onSaved,
}: {
  user: User;
  onSaved: () => Promise<void>;
}) {
  return (
    <section
      className="view-panel profile-management"
      aria-labelledby="profile-management-title"
    >
      <span className="section-kicker">YOUR SPACE, YOUR SETTINGS</span>
      <h2 id="profile-management-title">Profile & account</h2>
      <p className="view-intro">
        Personalise your profile and manage your experience on Shelves.
      </p>
      <nav className="profile-management-links" aria-label="Profile management">
        <a href="#safety">
          <strong>
            Muted and blocked readers <span aria-hidden="true">↗</span>
          </strong>
          <span>Review your list and unmute or unblock accounts.</span>
        </a>
        {user.isAdmin ? (
          <a href="#moderation">
            <strong>
              Community reports <span aria-hidden="true">↗</span>
            </strong>
            <span>Review reported content and manage community safety.</span>
          </a>
        ) : null}
        <a href="#settings">
          <strong>
            Account settings <span aria-hidden="true">↗</span>
          </strong>
          <span>Password, active sessions and account controls.</span>
        </a>
      </nav>
      <ProfileImages user={user} onSaved={onSaved} />
    </section>
  );
}
export function ProfileImages({
  user,
  onSaved,
}: {
  user: User;
  onSaved: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  async function change(kind: string, file?: File) {
    if (busy) return;
    setError("");
    setNotice("");
    if (file && imageError(file)) {
      setError(imageError(file));
      return;
    }
    setBusy(kind);
    try {
      if (file) await uploadImage(kind as ImageKind, file);
      else await api(`/me/images/${kind}`, { method: "DELETE" });
      await onSaved();
      setNotice(file ? "Profile image updated." : "Profile image removed.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update your image.");
    } finally {
      setBusy("");
    }
  }
  return (
    <div className="profile-image-editor">
      <h3>Profile picture & banner</h3>
      <p>
        Upload a profile picture and a banner. Images are public and
        centre-cropped. JPEG, PNG or WebP, up to 5 MB.
      </p>
      <div className="profile-upload-grid">
        {(["avatar", "banner"] as const).map((kind) => (
          <div className="profile-upload-card" key={kind}>
            <div className={`profile-upload-preview preview-${kind}`}>
              {user[kind === "avatar" ? "avatarVersion" : "bannerVersion"] ? (
                <img
                  src={profileImage(
                    user.id,
                    kind,
                    user[
                      kind === "avatar" ? "avatarVersion" : "bannerVersion"
                    ]!,
                  )}
                  alt={
                    kind === "avatar"
                      ? "Current profile picture"
                      : "Current banner"
                  }
                />
              ) : (
                <span>
                  {kind === "avatar"
                    ? user.displayName.slice(0, 1).toUpperCase()
                    : "A life between the pages."}
                </span>
              )}
            </div>
            <label>
              {kind === "avatar" ? "Profile picture" : "Profile banner"}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={!!busy}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void change(kind, file);
                  e.target.value = "";
                }}
              />
            </label>
            {user[kind === "avatar" ? "avatarVersion" : "bannerVersion"] ? (
              <button
                className="plain-link"
                disabled={!!busy}
                onClick={() => void change(kind)}
              >
                Remove {kind === "avatar" ? "profile picture" : "banner"}
              </button>
            ) : null}
          </div>
        ))}
      </div>
      {busy ? <p role="status">Updating image…</p> : null}
      <ErrorMessage message={error} />
      {notice ? <p role="status">{notice}</p> : null}
    </div>
  );
}
