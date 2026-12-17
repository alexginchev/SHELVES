import { formatRating, t } from "./i18n";
import type { BookSummary } from "../shared/types";
import { useId, useState, type CSSProperties } from "react";
import "./star-rating.css";

// Adapted from Jon Kantner's Animated Star Rating (MIT).
// https://codepen.io/jkantner/pen/BarvVNa
// Licence: public/credits/animated-star-rating/LICENSE.txt
const points =
  "0,15 4.41,6.07 14.27,4.64 7.13,-2.32 8.82,-12.14 0,-7.5 -8.82,-12.14 -7.13,-2.32 -14.27,4.64 -4.41,6.07";
const descriptions = [
  "No rating",
  "Bad read",
  "Okay",
  "Good",
  "Great",
  "Instant classic",
];
const normalise = (value: number) =>
  Number.isFinite(value) ? Math.min(5, Math.max(0, Math.round(value))) : 0;

function StarArtwork({ effects = false }: { effects?: boolean }) {
  return (
    <svg
      className="shelves-rating__star"
      width="32"
      height="32"
      viewBox="0 0 32 32"
      aria-hidden="true"
      focusable="false"
    >
      {effects && (
        <g transform="translate(16,16)">
          <circle
            className="shelves-rating__ring"
            fill="none"
            strokeWidth="16"
            r="8"
          />
        </g>
      )}
      <g strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <g transform="translate(16,16) rotate(180)">
          <polygon
            className="shelves-rating__stroke"
            points={points}
            fill="none"
          />
          <polygon className="shelves-rating__fill" points={points} />
        </g>
        {effects && (
          <g transform="translate(16,16)">
            {[0, 72, 144, 216, 288].map((angle) => (
              <polyline
                key={angle}
                className="shelves-rating__line"
                transform={`rotate(${angle})`}
                points="0 4,0 16"
              />
            ))}
          </g>
        )}
      </g>
    </svg>
  );
}

export function RatingStars({
  rating,
  className = "",
}: {
  rating: number;
  className?: string;
}) {
  const value = Number.isFinite(rating)
    ? Math.max(0, Math.min(5, Number(rating.toFixed(1))))
    : 0;
  return (
    <span
      className={`rating-stars ${className}`}
      role="img"
      aria-label={`${value} ${t("out of 5 stars")}`}
    >
      {Array.from({ length: 5 }, (_, index) => (
        <span className={index + 1 <= value ? "is-filled" : ""} key={index}>
          <StarArtwork />
          {index < value && index + 1 > value ? (
            <span
              className="partial-star is-filled"
              style={{ width: (value - index) * 100 + "%" }}
            >
              <StarArtwork />
            </span>
          ) : null}
        </span>
      ))}
    </span>
  );
}

export function PublicScore({ score }: { score?: BookSummary }) {
  if (!score?.ratingCount || score.averageRating === null) return null;
  return (
    <span className="public-score">
      <RatingStars rating={score.averageRating} />
      <b>{formatRating(score.averageRating)}</b>
      <span>({score.ratingCount})</span>
    </span>
  );
}
export function StarRatingInput({
  initial = 0,
  label = "Your rating",
  allowNone = true,
  disabled = false,
  onChange,
  error = "",
}: {
  initial?: number;
  label?: string;
  allowNone?: boolean;
  disabled?: boolean;
  onChange?: (rating: number) => void;
  error?: string;
}) {
  const [rating, setRating] = useState(() => normalise(initial));
  const [preview, setPreview] = useState<number | null>(null);
  const [burst, setBurst] = useState({
    version: 0,
    from: 0,
    stars: [] as number[],
  });
  const id = useId();
  function choose(value: number) {
    setBurst((old) => ({
      version: old.version + 1,
      from: rating,
      stars:
        value > rating
          ? Array.from(
              { length: value - rating },
              (_, index) => rating + index + 1,
            )
          : [],
    }));
    setRating(value);
    onChange?.(value);
  }
  const shown = preview ?? rating;
  return (
    <fieldset
      className="star-rating-input animated-rating"
      disabled={disabled}
      aria-describedby={`${id}-caption${error ? ` ${id}-error` : ""}`}
      aria-invalid={error ? true : undefined}
    >
      <legend>{t(label)}</legend>
      <div
        className="star-rating-options animated-rating__stars"
        onPointerLeave={() => setPreview(null)}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget))
            setPreview(null);
        }}
      >
        {[1, 2, 3, 4, 5].map((number) => (
          <label
            key={number}
            htmlFor={`${id}-${number}`}
            className={`animated-rating__label ${number <= rating ? "is-filled" : ""} ${number <= (preview ?? 0) ? "is-previewed" : ""} ${burst.stars.includes(number) ? "is-animating" : ""}`}
            style={
              {
                "--star-delay": `${Math.max(0, number - burst.from - 1) * 0.05}s`,
              } as CSSProperties
            }
            title={`${number} ${t(number === 1 ? "star" : "stars")}`}
            onPointerEnter={(event) => {
              if (!disabled && event.pointerType !== "touch")
                setPreview(number);
            }}
            onAnimationEnd={(event) => {
              if (event.animationName === "shelvesStarFill")
                setBurst((old) =>
                  old.version === burst.version
                    ? {
                        ...old,
                        stars: old.stars.filter((star) => star !== number),
                      }
                    : old,
                );
            }}
          >
            <input
              id={`${id}-${number}`}
              type="radio"
              name="rating"
              value={number}
              checked={rating === number}
              onChange={() => choose(number)}
              onFocus={() => setPreview(number)}
              aria-label={`${number} ${t(number === 1 ? "star" : "stars")}`}
            />
            <StarArtwork
              key={burst.stars.includes(number) ? burst.version : "still"}
              effects
            />
          </label>
        ))}
      </div>
      <p className="animated-rating__caption" id={`${id}-caption`}>
        {shown ? (
          <>
            <strong>{shown} / 5</strong>
            <span>{t(descriptions[shown])}</span>
          </>
        ) : (
          t("Choose your rating")
        )}
      </p>
      {error && (
        <p id={`${id}-error`} role="alert" className="form-error">
          {t(error)}
        </p>
      )}
      {allowNone && (
        <label className="animated-rating__none" htmlFor={`${id}-none`}>
          <input
            id={`${id}-none`}
            type="radio"
            name="rating"
            value="0"
            checked={rating === 0}
            onChange={() => {
              choose(0);
              setPreview(null);
            }}
          />
          {t("No rating")}
        </label>
      )}
    </fieldset>
  );
}
