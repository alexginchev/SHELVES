import { reasonText, t } from "./i18n";
import { PublicScore } from "./StarRating";
import type { Book, Reader, Recommendation } from "../shared/types";
import { Avatar, Cover, Icon, RecommendationActions } from "./components";
import { ExploreShelf } from "./LibraryShelves";
import { ReaderName } from "./ShelvesBadge";

export function HomeFeedDiscovery({
  recommendations,
  readers,
  savedIds,
  genre,
  onBook,
  onFeedback,
  feedbackBusy,
  onPost,
}: {
  recommendations: Recommendation[];
  readers: Reader[];
  savedIds: string[];
  genre: string;
  onBook: (book: Book) => void;
  onFeedback: (book: Book, signal: "more" | "less") => void;
  feedbackBusy: boolean;
  onPost: () => void;
}) {
  const nextPicks = recommendations.slice(3, 7);
  return (
    <div className="home-discovery" aria-label={t("More to explore")}>
      <div className="home-discovery-heading">
        <div>
          <h2>{t("A little further into the story")}</h2>
          <p>{t("Books and readers to explore between conversations.")}</p>
        </div>
        <button
          type="button"
          className="home-discovery-post"
          onClick={onPost}
          aria-label={t("Share a thought")}
          title={t("Share a thought")}
        >
          <Icon name="journal" /> {t("Share a thought")}
        </button>
      </div>
      {nextPicks.length ? (
        <section
          className="home-discovery-picks"
          aria-label={t("Books picked for you")}
        >
          <div className="home-discovery-section-heading">
            <h3>{t("Picked for your next chapter")}</h3>
            <a href="#discover">
              {t("See all picks")} <Icon name="arrowUpRight" />
            </a>
          </div>
          <div className="home-discovery-book-track">
            {nextPicks.map((book) => (
              <div className="home-discovery-pick" key={book.id}>
                <a
                  href={`#book/${book.id}`}
                  className="home-discovery-book"
                  aria-label={`${t("Open")} ${book.title}`}
                  onClick={(event) => {
                    if (
                      event.button !== 0 ||
                      event.ctrlKey ||
                      event.metaKey ||
                      event.shiftKey ||
                      event.altKey
                    )
                      return;
                    event.preventDefault();
                    onBook(book);
                  }}
                >
                  <Cover book={book} />
                  <span className="home-discovery-book-info">
                    <strong>{book.title}</strong>
                    <small>{book.author}</small>
                    <PublicScore score={book.publicScore} />
                    <em>{reasonText(book.reason)}</em>
                  </span>
                </a>
                <RecommendationActions
                  book={book}
                  onFeedback={onFeedback}
                  disabled={feedbackBusy}
                />
              </div>
            ))}
          </div>
        </section>
      ) : null}
      <ExploreShelf
        title={t("Across the wider catalogue")}
        genre={genre}
        savedIds={[...savedIds, ...nextPicks.map((book) => book.id)]}
        fallback={recommendations.slice(0, 8)}
        onBook={onBook}
      />
      {readers.length ? (
        <section
          className="home-discovery-readers"
          aria-label={t("Readers to meet")}
        >
          <div className="home-discovery-section-heading">
            <h3>{t("Readers to meet")}</h3>
            <a href="#readers">
              {t("Find more readers")} <Icon name="arrowUpRight" />
            </a>
          </div>
          <div className="home-discovery-reader-track">
            {readers.slice(0, 3).map((reader) => (
              <a
                href={`#reader/${reader.id}`}
                key={reader.id}
                className="home-discovery-reader"
              >
                <Avatar
                  name={reader.displayName}
                  src={
                    reader.avatarVersion
                      ? `/api/readers/${reader.id}/images/avatar?v=${reader.avatarVersion}`
                      : undefined
                  }
                />
                <span>
                  <strong>
                    <ReaderName
                      name={reader.displayName}
                      verified={reader.isAdmin}
                    />
                  </strong>
                  <small>@{reader.username}</small>
                  <em>
                    {reasonText(reader.reason) ||
                      reader.bio ||
                      t("Explore their reading corner")}
                  </em>
                </span>
                <Icon name="arrowUpRight" />
              </a>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
