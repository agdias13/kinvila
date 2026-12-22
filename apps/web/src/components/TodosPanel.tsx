import { useEffect, useRef, useState, type FormEvent } from "react";
import type { DayState } from "@kinvila/core";
import { api } from "../api.ts";
import type { Dashboard } from "../useDashboard.ts";
import { CheckIcon } from "./icons.tsx";
import { List } from "./Panel.tsx";
import { OwnerButton, OwnerPicker, showsFor } from "./People.tsx";
import {
  AddLine,
  AddMore,
  EditButton,
  Empty,
  inputClass,
  PillButton,
  Row,
  RowText,
  useOneAtATime,
} from "./ui.tsx";
import { useT } from "../i18n/index.ts";

/** How long a todo that was just ticked stays where it is, so that the tick is seen before it joins the done ones. */
const SHOWN_DONE_MS = 1200;
const LANDING_MS = 400;
/** On a person's card the list of todos is one of four, so a long one shows this many until asked for the rest. */
const FOLDED = 4;

/** `celebrate` plays the tick: for the moment right after it was checked. */
export function Checkbox({
  checked,
  label,
  onChange,
  celebrate = false,
}: {
  checked: boolean;
  label: string;
  onChange: () => void;
  celebrate?: boolean;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={`flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-[12px] border-2 border-ink ${
        checked
          ? "bg-leaf text-white"
          : "bg-white text-transparent hover:text-ink/30"
      } ${celebrate ? "todo-pop" : ""}`}
    >
      <CheckIcon size={20} />
    </button>
  );
}

/** A todo opened for changes: its words, or removing it. */
function EditTodo({
  todo,
  run,
  onClose,
}: {
  todo: { id: string; text: string };
  run: Dashboard["run"];
  onClose: () => void;
}) {
  const t = useT();
  const [text, setText] = useState(todo.text);
  const [busy, once] = useOneAtATime();
  const save = (e: FormEvent) => {
    e.preventDefault();
    const value = text.trim();
    if (!value) return;
    if (value === todo.text) return onClose();
    void once(async () => {
      if (await run(() => api.editTodo(todo.id, value))) onClose();
    });
  };
  return (
    <li
      data-editing
      className="flex flex-col gap-2 rounded-[14px] border-2 border-ink bg-sand p-3"
    >
      <form onSubmit={save} className="flex flex-col gap-2">
        <input
          aria-label={t.todos.text}
          value={text}
          maxLength={200}
          autoFocus
          onChange={(e) => setText(e.target.value)}
          className={inputClass}
        />
        <div className="flex flex-wrap gap-2">
          <PillButton type="submit" disabled={busy || !text.trim()}>
            {t.common.save}
          </PillButton>
          <PillButton onClick={onClose} disabled={busy}>
            {t.common.cancel}
          </PillButton>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void once(
                async () => void (await run(() => api.deleteTodo(todo.id))),
              )
            }
            className="ml-auto min-h-11 cursor-pointer rounded-full px-4 text-sm font-extrabold text-berry hover:bg-sand-deep disabled:opacity-50"
          >
            {t.common.delete}
          </button>
        </div>
      </form>
    </li>
  );
}

/** `person` shows one person's todos (and the shared ones) and adds new ones for them. */
export function TodosPanel({
  state,
  run,
  person,
}: {
  state: DayState;
  run: Dashboard["run"];
  person?: string | undefined;
}) {
  const t = useT();
  const [owner, setOwner] = useState<string | undefined>(person);
  // The todo opened for changes, if any: one at a time.
  const [editing, setEditing] = useState<string | null>(null);
  // What was just tapped shows at once, before the server answers.
  const [tapped, setTapped] = useState<Record<string, boolean>>({});
  // A todo just ticked stays in its place for a moment ("fresh"), then joins the done ones ("landed").
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const [landed, setLanded] = useState<ReadonlySet<string>>(new Set());
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (ms: number, then: () => void) =>
    void timers.current.push(setTimeout(then, ms));
  const without = (set: ReadonlySet<string>, id: string) =>
    new Set([...set].filter((other) => other !== id));

  // A todo just added shows at once, greyed, until the server has it and it takes its place.
  const [adding, setAdding] = useState<{ key: number; text: string }[]>([]);
  const counter = useRef(0);
  const add = async (text: string) => {
    const key = ++counter.current;
    setAdding((all) => [{ key, text }, ...all]);
    const ok = await run(() => api.addTodo(text, owner));
    setAdding((all) => all.filter((one) => one.key !== key));
    return ok;
  };

  const isDone = (todo: { id: string; done: boolean }) =>
    tapped[todo.id] ?? todo.done;
  const toggle = (todo: { id: string; done: boolean }) => {
    const done = !isDone(todo);
    setTapped((all) => ({ ...all, [todo.id]: done }));
    if (done) {
      setFresh((set) => new Set(set).add(todo.id));
      later(SHOWN_DONE_MS, () => {
        setFresh((set) => without(set, todo.id));
        setLanded((set) => new Set(set).add(todo.id));
        later(LANDING_MS, () => setLanded((set) => without(set, todo.id)));
      });
    } else {
      setFresh((set) => without(set, todo.id));
    }
    // Once the server has answered, what it says is what shows (also when it said no).
    void run(() => api.setTodoDone(todo.id, done)).then(() =>
      setTapped(({ [todo.id]: _answered, ...rest }) => rest),
    );
  };

  // Still to do first, then the done ones; one just ticked keeps its place for a moment.
  const settled = (todo: { id: string; done: boolean }) =>
    isDone(todo) && !fresh.has(todo.id);
  // Newest first: by when it was added, and by its day for todos from before that was kept.
  // In the panel, the person picked above is also whose todos show (with the shared ones).
  const shown = state.todos
    .filter((t) => showsFor(t, person ?? owner))
    .map((todo, at) => ({ todo, at }))
    .sort(
      (a, b) =>
        (b.todo.addedAt ?? b.todo.day).localeCompare(
          a.todo.addedAt ?? a.todo.day,
        ) || b.at - a.at,
    )
    .map(({ todo }) => todo);
  const todos = [
    ...shown.filter((todo) => !settled(todo)),
    ...shown.filter(settled),
  ];
  // A person's card also holds their reminders, routines and books: a long list of todos does not push them out of sight.
  const [unfolded, setUnfolded] = useState(false);
  const foldable = person !== undefined && todos.length > FOLDED;
  const visible = foldable && !unfolded ? todos.slice(0, FOLDED) : todos;
  return (
    <>
      {person === undefined ? (
        // In the panel, whose and the line to add come first, above the list.
        <>
          <OwnerPicker
            label={t.todos.showFor}
            value={owner}
            onChange={setOwner}
          />
          <AddLine
            label={t.todos.label}
            placeholder={t.todos.placeholder}
            onAdd={add}
          />
        </>
      ) : null}
      {todos.length === 0 && adding.length === 0 ? (
        <Empty>{t.todos.empty}</Empty>
      ) : null}
      <List>
        {adding.map((one) => (
          <Row key={`adding-${one.key}`} done={false} className="opacity-60">
            <span
              aria-hidden="true"
              className="size-11 shrink-0 rounded-[12px] border-2 border-ink/40 bg-white"
            />
            <RowText done={false}>{one.text}</RowText>
          </Row>
        ))}
        {visible.map((todo) =>
          editing === todo.id ? (
            <EditTodo
              key={todo.id}
              todo={todo}
              run={run}
              onClose={() => setEditing(null)}
            />
          ) : (
            <Row
              key={todo.id}
              done={isDone(todo)}
              className={landed.has(todo.id) ? "todo-landed" : ""}
            >
              <Checkbox
                checked={isDone(todo)}
                label={todo.text}
                celebrate={fresh.has(todo.id)}
                onChange={() => toggle(todo)}
              />
              <RowText done={isDone(todo)}>{todo.text}</RowText>
              {person === undefined ? (
                <OwnerButton
                  memberId={todo.memberId}
                  item={todo.text}
                  onChange={(memberId) =>
                    void run(() => api.setTodoOwner(todo.id, memberId))
                  }
                />
              ) : null}
              <EditButton
                label={t.common.editWhat(todo.text)}
                onClick={() => setEditing(todo.id)}
              />
            </Row>
          ),
        )}
      </List>
      {foldable ? (
        <button
          type="button"
          aria-expanded={unfolded}
          onClick={() => setUnfolded(!unfolded)}
          className="min-h-11 cursor-pointer self-start text-sm font-extrabold tracking-wide text-ink-soft uppercase underline decoration-2 underline-offset-2 hover:text-ink"
        >
          {unfolded ? t.todos.seeLess : t.todos.seeMore(todos.length - FOLDED)}
        </button>
      ) : null}
      {person !== undefined ? (
        // On a person's card the list comes first; adding waits behind a button.
        <AddMore label={t.todos.addOne}>
          <AddLine
            label={t.todos.label}
            placeholder={t.todos.placeholder}
            onAdd={add}
          />
        </AddMore>
      ) : null}
    </>
  );
}
