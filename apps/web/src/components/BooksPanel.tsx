import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Book, DayState } from "@kinvila/core";
import { api } from "../api.ts";
import type { Dashboard } from "../useDashboard.ts";
import { PlusIcon, StarIcon } from "./icons.tsx";
import { List } from "./Panel.tsx";
import { OwnerBadge, OwnerPicker, showsFor, useSingleOwner } from "./People.tsx";
import { AddMore, EditBox, EditButton, Empty, inputClass, PillButton, useOneAtATime, Row, RowText } from "./ui.tsx";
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

/** A book opened for changes: title, author and chapters (never fewer than are read); or removing it. */
function EditBook({ book, run, onClose }: { book: Book; run: Dashboard["run"]; onClose: () => void }) {
  const t = useT();
  const [title, setTitle] = useState(book.title);
  const [author, setAuthor] = useState(book.author ?? "");
  const [chapters, setChapters] = useState(book.chaptersTotal ? String(book.chaptersTotal) : "");
  const fewest = Math.max(1, book.chapterCurrent);
  const total = Number(chapters);
  const canSave = title.trim() !== "" && (chapters === "" || (Number.isInteger(total) && total >= fewest && total <= 2000));
  return (
    <EditBox
      canSave={canSave}
      onClose={onClose}
      onSave={() =>
        run(() => api.editBook(book.id, { title: title.trim(), author: author.trim() || null, chaptersTotal: chapters === "" ? null : total }))
      }
      onDelete={() => run(() => api.deleteBook(book.id))}
    >
      <input aria-label={t.books.label} value={title} maxLength={200} autoFocus onChange={(e) => setTitle(e.target.value)} className={inputClass} />
      <label className="flex flex-col text-sm font-extrabold text-ink-soft">
        {t.books.author}
        <input value={author} maxLength={200} onChange={(e) => setAuthor(e.target.value)} className={inputClass} />
      </label>
      {book.finishedOn ? null : (
        <label className="flex flex-col text-sm font-extrabold text-ink-soft">
          {t.books.chapters}
          <input type="number" min={fewest} max={2000} value={chapters} onChange={(e) => setChapters(e.target.value)} className={inputClass} />
        </label>
      )}
    </EditBox>
  );
}

function AddBook({ run, person }: { run: Dashboard["run"]; person?: string | undefined }) {
  const t = useT();
  const [title, setTitle] = useState("");
  const [chapters, setChapters] = useState("");
  // A book is read by one person, so it always has an owner.
  const [owner, setOwner] = useSingleOwner(person);
  const total = Number(chapters);
  const validTotal = chapters === "" || (Number.isInteger(total) && total >= 1);
  const ready = title.trim() !== "" && validTotal;

  const [busy, once] = useOneAtATime();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    void once(async () => {
      const ok = await run(() =>
        api.addBook({ title: title.trim(), ...(chapters === "" ? {} : { chaptersTotal: total }), ...(owner ? { memberId: owner } : {}) }),
      );
      if (ok) {
        setTitle("");
        setChapters("");
      }
    });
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
      {person === undefined ? <OwnerPicker label={t.books.whose} value={owner} onChange={setOwner} everyone={false} /> : null}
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
        <PillButton type="submit" disabled={!ready || busy}>
          <PlusIcon size={16} />
          {t.common.add}
        </PillButton>
      </div>
    </form>
  );
}

/** The day a book was finished, as the reader would say it. */
function finishedDay(day: string, t: Strings): string {
  return new Intl.DateTimeFormat(t.locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
}

/** `person` shows one person's books and adds new ones for them. */
export function BooksPanel({ state, run, person }: { state: DayState; run: Dashboard["run"]; person?: string | undefined }) {
  const t = useT();
  const books = state.books.filter((b) => showsFor(b, person));
  const reading = books.filter((b) => !b.finishedOn);
  // The latest read comes first; the shelf of finished books only grows, so it stays folded until asked for.
  const finished = books.filter((b) => b.finishedOn).sort((a, b) => (b.finishedOn ?? "").localeCompare(a.finishedOn ?? ""));
  const [showFinished, setShowFinished] = useState(false);
  // The finished books open below the button, usually past the bottom of the panel on a phone: bring them up
  // into view, or the tap seems to do nothing. Only the panel scrolls: `scrollIntoView` would also move the
  // page itself, which on an iPhone pushes the whole dashboard up and leaves it there.
  const finishedButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const button = finishedButton.current;
    if (!showFinished || !button) return;
    let box = button.parentElement;
    while (box && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
    if (!box) return;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const top = box.scrollTop + button.getBoundingClientRect().top - box.getBoundingClientRect().top - 8;
    box.scrollTo?.({ top, behavior: still ? "auto" : "smooth" });
  }, [showFinished]);
  const [editing, setEditing] = useState<string | null>(null);
  // A chapter read shows at once, before the server answers: the count goes up with a little bump.
  const [read, setRead] = useState<Record<string, number>>({});
  const [bumped, setBumped] = useState<Record<string, number>>({});
  const chapter = (book: Book) => {
    setRead((all) => ({ ...all, [book.id]: (all[book.id] ?? 0) + 1 }));
    setBumped((all) => ({ ...all, [book.id]: (all[book.id] ?? 0) + 1 }));
    // Once the server has answered, what it says is what shows (also when it said no).
    void run(() => api.readChapter(book.id)).then(() =>
      setRead(({ [book.id]: pending = 0, ...rest }) => (pending > 1 ? { ...rest, [book.id]: pending - 1 } : rest)),
    );
  };
  const shown = (book: Book): Book => (read[book.id] ? { ...book, chapterCurrent: book.chapterCurrent + read[book.id]! } : book);
  return (
    <>
      {reading.length === 0 ? <Empty>{t.books.empty}</Empty> : null}
      <List>
        {reading.map((given) => {
          const book = shown(given);
          if (editing === book.id) return <EditBook key={book.id} book={given} run={run} onClose={() => setEditing(null)} />;
          const allRead = book.chaptersTotal !== undefined && book.chapterCurrent >= book.chaptersTotal;
          return (
            <li key={book.id} className="flex flex-col gap-1 rounded-[14px] border-2 border-ink bg-sand px-3 py-2">
              <div className="flex items-center gap-2">
                <RowText
                  meta={
                    <span key={bumped[book.id] ?? 0} className={bumped[book.id] ? "chapter-bump" : undefined}>
                      {progressText(book, t)}
                    </span>
                  }
                >
                  {book.title}
                </RowText>
                {person === undefined ? <OwnerBadge memberId={book.memberId} /> : null}
                {allRead ? null : (
                  <PillButton onClick={() => chapter(given)}>
                    <PlusIcon size={16} />
                    {t.books.chapter}
                  </PillButton>
                )}
                <EditButton label={t.common.editWhat(book.title)} onClick={() => setEditing(book.id)} />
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
      {person === undefined ? (
        <AddBook run={run} />
      ) : (
        <AddMore label={t.books.addOne}>
          <AddBook run={run} person={person} />
        </AddMore>
      )}
      {finished.length > 0 ? (
        <>
          <button
            ref={finishedButton}
            type="button"
            aria-expanded={showFinished}
            onClick={() => setShowFinished(!showFinished)}
            className="min-h-11 cursor-pointer self-start text-sm font-extrabold tracking-wide text-ink-soft uppercase underline decoration-2 underline-offset-2 hover:text-ink"
          >
            {t.books.finishedCount(finished.length)}
          </button>
          {showFinished ? (
          <List>
            {finished.map((book) =>
              editing === book.id ? (
                <EditBook key={book.id} book={book} run={run} onClose={() => setEditing(null)} />
              ) : (
              <Row key={book.id} done>
                <RowText meta={book.finishedOn ? t.books.finishedOn(finishedDay(book.finishedOn, t)) : undefined}>{book.title}</RowText>
                <span
                  className="flex shrink-0 text-gold [&_svg]:stroke-ink"
                  aria-label={t.books.rating(book.rating ?? 0)}
                  role="img"
                >
                  {Array.from({ length: book.rating ?? 0 }, (_, i) => (
                    <StarIcon key={i} size={14} />
                  ))}
                </span>
                <EditButton label={t.common.editWhat(book.title)} onClick={() => setEditing(book.id)} />
              </Row>
              ),
            )}
          </List>
          ) : null}
        </>
      ) : null}
    </>
  );
}
