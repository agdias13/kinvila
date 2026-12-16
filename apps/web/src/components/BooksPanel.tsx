import { useState, type FormEvent } from "react";
import type { Book, DayState } from "@kinvila/core";
import { api } from "../api.ts";
import type { Dashboard } from "../useDashboard.ts";
import { PlusIcon, StarIcon } from "./icons.tsx";
import { List } from "./Panel.tsx";
import { OwnerBadge, OwnerPicker, useSingleOwner } from "./People.tsx";
import { DeleteButton, Empty, inputClass, PillButton, Row, RowText } from "./ui.tsx";
import { useT, type Strings } from "../i18n/index.ts";

function progressText(book: Book, t: Strings): string {
  if (book.chaptersTotal) return t.books.chapterOf(book.chapterCurrent, book.chaptersTotal);
  return book.chapterCurrent === 0 ? t.books.notStarted : t.books.chaptersRead(book.chapterCurrent);
}

function Rate({ book, run }: { book: Book; run: Dashboard["run"] }) {
  const t = useT();
  return (
    <div className="flex items-center gap-1" role="group" aria-label={t.books.rateToFinish(book.title)}>
      {[1, 2, 3, 4, 5].map((rating) => (
        <button
          key={rating}
          type="button"
          aria-label={t.books.finishWith(rating)}
          title={t.books.finishWith(rating)}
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
  const t = useT();
  const [title, setTitle] = useState("");
  const [chapters, setChapters] = useState("");
  // A book is read by one person, so it always has an owner.
  const [owner, setOwner] = useSingleOwner();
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
        aria-label={t.books.label}
        placeholder={t.books.placeholder}
        value={title}
        maxLength={200}
        onChange={(e) => setTitle(e.target.value)}
        className={inputClass}
      />
      <OwnerPicker label={t.books.whose} value={owner} onChange={setOwner} everyone={false} />
      <div className="flex items-end gap-2">
        <label className="flex min-w-0 flex-1 flex-col text-sm font-extrabold text-ink-soft">
          {t.books.chapters}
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
          {t.common.add}
        </PillButton>
      </div>
    </form>
  );
}

export function BooksPanel({ state, run }: { state: DayState; run: Dashboard["run"] }) {
  const t = useT();
  const reading = state.books.filter((b) => !b.finishedOn);
  const finished = state.books.filter((b) => b.finishedOn);
  return (
    <>
      {reading.length === 0 ? <Empty>{t.books.empty}</Empty> : null}
      <List>
        {reading.map((book) => {
          const allRead = book.chaptersTotal !== undefined && book.chapterCurrent >= book.chaptersTotal;
          return (
            <li key={book.id} className="flex flex-col gap-1 rounded-[14px] border-2 border-ink bg-sand px-3 py-2">
              <div className="flex items-center gap-2">
                <RowText meta={progressText(book, t)}>{book.title}</RowText>
                <OwnerBadge memberId={book.memberId} />
                {allRead ? null : (
                  <PillButton onClick={() => run(() => api.readChapter(book.id))}>
                    <PlusIcon size={16} />
                    {t.books.chapter}
                  </PillButton>
                )}
                <DeleteButton label={t.common.remove(book.title)} onClick={() => run(() => api.deleteBook(book.id))} />
              </div>
              {allRead || book.chaptersTotal === undefined ? (
                <div className="flex flex-wrap items-center gap-x-2">
                  <span className="text-sm font-bold text-ink-soft">{t.books.finishedAsk}</span>
                  <Rate book={book} run={run} />
                </div>
              ) : null}
            </li>
          );
        })}
      </List>
      {finished.length > 0 ? (
        <>
          <h3 className="m-0 text-sm font-extrabold tracking-wide text-ink-soft uppercase">{t.books.finished}</h3>
          <List>
            {finished.map((book) => (
              <Row key={book.id} done>
                <RowText>{book.title}</RowText>
                <span
                  className="flex shrink-0 text-gold [&_svg]:stroke-ink"
                  aria-label={t.books.rating(book.rating ?? 0)}
                  role="img"
                >
                  {Array.from({ length: book.rating ?? 0 }, (_, i) => (
                    <StarIcon key={i} size={14} />
                  ))}
                </span>
                <DeleteButton label={t.common.remove(book.title)} onClick={() => run(() => api.deleteBook(book.id))} />
              </Row>
            ))}
          </List>
        </>
      ) : null}
      <AddBook run={run} />
    </>
  );
}
