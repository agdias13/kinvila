import { useState, type FormEvent } from "react";
import type { Book, DayState } from "@kinvila/core";
import { api } from "../api.ts";
import type { Dashboard } from "../useDashboard.ts";
import { PlusIcon, StarIcon } from "./icons.tsx";
import { List } from "./Panel.tsx";
import { OwnerBadge, OwnerPicker } from "./People.tsx";
import { DeleteButton, Empty, inputClass, PillButton, Row, RowText } from "./ui.tsx";

function progressText(book: Book): string {
  if (book.chaptersTotal) return `Chapter ${book.chapterCurrent} of ${book.chaptersTotal}`;
  return book.chapterCurrent === 0 ? "Not started" : `${book.chapterCurrent} chapters read`;
}

function Rate({ book, run }: { book: Book; run: Dashboard["run"] }) {
  return (
    <div className="flex items-center gap-1" role="group" aria-label={`Rate "${book.title}" to finish it`}>
      {[1, 2, 3, 4, 5].map((rating) => (
        <button
          key={rating}
          type="button"
          aria-label={`Finish with ${rating} ${rating === 1 ? "star" : "stars"}`}
          title={`Finish with ${rating} ${rating === 1 ? "star" : "stars"}`}
          onClick={() => run(() => api.finishBook(book.id, rating))}
          className="flex size-11 cursor-pointer items-center justify-center rounded-full text-sand-deep hover:text-gold [&_svg]:stroke-ink"
        >
          <StarIcon size={22} />
        </button>
      ))}
    </div>
  );
}

function AddBook({ run }: { run: Dashboard["run"] }) {
  const [title, setTitle] = useState("");
  const [chapters, setChapters] = useState("");
  const [owner, setOwner] = useState<string | undefined>(undefined);
  const total = Number(chapters);
  const validTotal = chapters === "" || (Number.isInteger(total) && total >= 1);
  const ready = title.trim() !== "" && validTotal;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    const ok = await run(() =>
      api.addBook({ title: title.trim(), ...(chapters === "" ? {} : { chaptersTotal: total }), ...(owner ? { memberId: owner } : {}) }),
    );
    if (ok) {
      setTitle("");
      setChapters("");
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-2 rounded-[14px] border-2 border-ink/40 p-3">
      <input
        aria-label="Book title"
        placeholder="Add a book"
        value={title}
        maxLength={200}
        onChange={(e) => setTitle(e.target.value)}
        className={inputClass}
      />
      <OwnerPicker label="Whose book" value={owner} onChange={setOwner} />
      <div className="flex items-end gap-2">
        <label className="flex min-w-0 flex-1 flex-col text-sm font-extrabold text-ink-soft">
          Chapters (optional)
          <input
            type="number"
            min={1}
            max={2000}
            value={chapters}
            onChange={(e) => setChapters(e.target.value)}
            className={inputClass}
          />
        </label>
        <PillButton type="submit" disabled={!ready}>
          <PlusIcon size={16} />
          Add
        </PillButton>
      </div>
    </form>
  );
}

export function BooksPanel({ state, run }: { state: DayState; run: Dashboard["run"] }) {
  const reading = state.books.filter((b) => !b.finishedOn);
  const finished = state.books.filter((b) => b.finishedOn);
  return (
    <>
      {reading.length === 0 ? <Empty>No book in progress.</Empty> : null}
      <List>
        {reading.map((book) => {
          const allRead = book.chaptersTotal !== undefined && book.chapterCurrent >= book.chaptersTotal;
          return (
            <li key={book.id} className="flex flex-col gap-1 rounded-[14px] border-2 border-ink bg-sand px-3 py-2">
              <div className="flex items-center gap-2">
                <RowText meta={progressText(book)}>{book.title}</RowText>
                <OwnerBadge memberId={book.memberId} />
                {allRead ? null : (
                  <PillButton onClick={() => run(() => api.readChapter(book.id))}>
                    <PlusIcon size={16} />
                    Chapter
                  </PillButton>
                )}
                <DeleteButton label={`Delete "${book.title}"`} onClick={() => run(() => api.deleteBook(book.id))} />
              </div>
              {allRead || book.chaptersTotal === undefined ? (
                <div className="flex flex-wrap items-center gap-x-2">
                  <span className="text-sm font-bold text-ink-soft">Finished? Rate it:</span>
                  <Rate book={book} run={run} />
                </div>
              ) : null}
            </li>
          );
        })}
      </List>
      {finished.length > 0 ? (
        <>
          <h3 className="m-0 text-sm font-extrabold tracking-wide text-ink-soft uppercase">Finished</h3>
          <List>
            {finished.map((book) => (
              <Row key={book.id} done>
                <RowText>{book.title}</RowText>
                <span
                  className="flex shrink-0 text-gold [&_svg]:stroke-ink"
                  aria-label={`${book.rating ?? 0} of 5 stars`}
                  role="img"
                >
                  {Array.from({ length: book.rating ?? 0 }, (_, i) => (
                    <StarIcon key={i} size={14} />
                  ))}
                </span>
                <DeleteButton label={`Delete "${book.title}"`} onClick={() => run(() => api.deleteBook(book.id))} />
              </Row>
            ))}
          </List>
        </>
      ) : null}
      <AddBook run={run} />
    </>
  );
}
