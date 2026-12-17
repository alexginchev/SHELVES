import type { Book } from "../shared/types";
import { Cover } from "./components";
export function BookStrip({ books }: { books: Book[] }) {
  return (
    <div className="companion-grid">
      {books.slice(0, 4).map((book) => (
        <a href={"#book/" + book.id} key={book.id}>
          <Cover book={book} />
          <strong>{book.title}</strong>
          <small>{book.author}</small>
        </a>
      ))}
    </div>
  );
}
