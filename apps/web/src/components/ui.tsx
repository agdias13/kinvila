import { useCallback, useRef, useState, type FormEvent, type ReactNode } from "react";
import { EnergyIcon, PlusIcon, PencilIcon, TrashIcon } from "./icons.tsx";
import { useT } from "../i18n/index.ts";

export const outlined = "border-[3px] border-ink shadow-[0_3px_0_var(--color-ink)]";

export function RoundButton({
  label,
  onClick,
  active = false,
  children,
  small = false,
  count = 0,
}: {
  label: string;
  onClick: () => void;
  active?: boolean;
  small?: boolean;
  /** How many things wait behind the button. Shown on its corner when there are any. */
  count?: number;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={count > 0 ? `${label}: ${count}` : label}
      aria-pressed={active}
      title={label}
      onClick={onClick}
      className={`relative flex shrink-0 cursor-pointer items-center justify-center rounded-full text-ink ${outlined} ${
        small ? "size-11" : "size-12"
      } ${active ? "bg-gold" : "bg-cream hover:bg-sand"}`}
    >
      {children}
      {count > 0 ? (
        <span
          aria-hidden="true"
          className="absolute -top-1.5 -right-1.5 flex h-[22px] min-w-[22px] items-center justify-center rounded-full border-2 border-cream bg-ink px-1 text-xs leading-none font-extrabold text-cream"
        >
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </button>
  );
}

/** The two halves of a panel that holds two lists, one shown at a time. */
export function Tabs<Id extends string>({
  tabs,
  value,
  onChange,
}: {
  /** `count` is how many things wait in that half. */
  tabs: { id: Id; label: string; count?: number }[];
  value: Id;
  onChange: (id: Id) => void;
}) {
  return (
    <div role="group" className="grid shrink-0 auto-cols-fr grid-flow-col gap-1 rounded-full border-2 border-ink bg-sand-deep p-1">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          aria-pressed={tab.id === value}
          onClick={() => onChange(tab.id)}
          className={`flex min-h-11 min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-full px-2 font-extrabold ${tab.id === value ? "bg-gold" : "hover:bg-sand"}`}
        >
          {tab.label}
          {tab.count ? <span className="rounded-full bg-ink px-1.5 text-xs leading-5 text-cream">{tab.count > 99 ? "99+" : tab.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

/** One line of a panel list: main content on the left, actions on the right. */
export function Row({ children, done = false, className = "" }: { children: ReactNode; done?: boolean; className?: string }) {
  return (
    <li
      className={`flex items-center gap-2 rounded-[14px] border-2 border-ink px-3 py-2 ${
        done ? "bg-sand-deep" : "bg-sand"
      } ${className}`}
    >
      {children}
    </li>
  );
}

export function RowText({ children, meta, done = false }: { children: ReactNode; meta?: ReactNode; done?: boolean }) {
  return (
    <span className="flex min-w-0 flex-1 flex-col">
      <span className={`font-bold break-words ${done ? "line-through opacity-70" : ""}`}>{children}</span>
      {meta ? <span className="text-sm font-bold text-ink-soft">{meta}</span> : null}
    </span>
  );
}

/** The energy sign, in the green of the bars it fills. */
export function EnergyMark({ size = 14 }: { size?: number }) {
  return (
    <span data-energy className="inline-flex shrink-0 text-leaf [&_svg]:stroke-ink">
      <EnergyIcon size={size} />
    </span>
  );
}

/** "+10" and the energy sign: how much energy something gives, without spelling the word out each time. */
export function EnergyGain({ amount }: { amount: number }) {
  const t = useT();
  return (
    <span className="inline-flex items-center gap-0.5 align-bottom whitespace-nowrap">
      +{amount}
      <EnergyMark />
      <span className="sr-only">{t.common.energy}</span>
    </span>
  );
}

export function DeleteButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-soft hover:bg-sand-deep hover:text-berry"
    >
      <TrashIcon size={18} />
    </button>
  );
}

/** Opens a row for changes; removing it is one of them. */
export function EditButton({ label, onClick, open = false }: { label: string; onClick: () => void; open?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-expanded={open}
      title={label}
      onClick={onClick}
      className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-soft hover:bg-sand-deep hover:text-ink aria-expanded:bg-gold aria-expanded:text-ink"
    >
      <PencilIcon size={18} />
    </button>
  );
}

/**
 * A row opened for changes: its fields, then Save, Cancel and, apart from them, Delete.
 * `onSave` and `onDelete` say whether it went through; then the row closes.
 */
export function EditBox({
  children,
  canSave,
  onSave,
  onDelete,
  onClose,
}: {
  children: ReactNode;
  canSave: boolean;
  onSave: () => Promise<boolean>;
  onDelete: () => Promise<boolean>;
  onClose: () => void;
}) {
  const t = useT();
  const [busy, once] = useOneAtATime();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    void once(async () => void ((await onSave()) && onClose()));
  };
  return (
    <li data-editing className="flex flex-col rounded-[14px] border-2 border-ink bg-sand p-3">
      <form onSubmit={submit} className="flex flex-col gap-2">
        {children}
        <div className="flex flex-wrap gap-2">
          <PillButton type="submit" disabled={busy || !canSave}>
            {t.common.save}
          </PillButton>
          <PillButton onClick={onClose} disabled={busy}>
            {t.common.cancel}
          </PillButton>
          <button
            type="button"
            disabled={busy}
            onClick={() => void once(async () => void ((await onDelete()) && onClose()))}
            className="ml-auto min-h-11 cursor-pointer rounded-full px-4 text-sm font-extrabold text-berry hover:bg-sand-deep disabled:opacity-50"
          >
            {t.common.delete}
          </button>
        </div>
      </form>
    </li>
  );
}

export function PillButton({
  children,
  onClick,
  type = "button",
  disabled = false,
}: {
  children: ReactNode;
  onClick?: () => void;
  type?: "button" | "submit";
  disabled?: boolean;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className="flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-1 rounded-full border-2 border-ink bg-cream px-4 text-sm font-extrabold hover:bg-gold disabled:cursor-not-allowed disabled:opacity-50"
    >
      {children}
    </button>
  );
}

export const inputClass =
  "min-h-11 w-full min-w-0 rounded-[12px] border-2 border-ink bg-white px-3 font-bold placeholder:font-semibold placeholder:text-ink-soft/70";

/** A single text box with an add button; the commonest way to add something. */
/**
 * For a form that adds something: `once(work)` runs `work` unless the last one is still on its way, so tapping
 * "add" twice while the server answers adds it once. `busy` is for greying the button meanwhile.
 */
export function useOneAtATime(): [busy: boolean, once: (work: () => Promise<unknown>) => Promise<void>] {
  const going = useRef(false);
  const [busy, setBusy] = useState(false);
  const once = useCallback(async (work: () => Promise<unknown>) => {
    if (going.current) return;
    going.current = true;
    setBusy(true);
    try {
      await work();
    } finally {
      going.current = false;
      setBusy(false);
    }
  }, []);
  return [busy, once];
}

export function AddLine({
  label,
  placeholder,
  onAdd,
}: {
  label: string;
  placeholder: string;
  onAdd: (text: string) => Promise<boolean>;
}) {
  const t = useT();
  const [text, setText] = useState("");
  // The line empties the moment it is sent, so a second tap while the server answers adds nothing; if the
  // server says no, what was typed comes back (unless something new was typed meanwhile).
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const value = text.trim();
    if (!value) return;
    setText("");
    if (!(await onAdd(value))) setText((now) => (now === "" ? value : now));
  };
  return (
    <form onSubmit={submit} className="flex gap-2">
      <input
        aria-label={label}
        placeholder={placeholder}
        value={text}
        maxLength={200}
        onChange={(e) => setText(e.target.value)}
        className={inputClass}
      />
      {/* Only the plus sign: the words would take the room the text box needs, above all on a narrow card. */}
      <button
        type="submit"
        disabled={!text.trim()}
        aria-label={t.common.add}
        title={t.common.add}
        className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 border-ink bg-cream hover:bg-gold disabled:cursor-not-allowed disabled:opacity-50"
      >
        <PlusIcon size={18} />
      </button>
    </form>
  );
}

/** A form that waits behind a button, for places where adding is not the main thing. */
export function AddMore({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex min-h-11 cursor-pointer items-center justify-center gap-1 self-start rounded-full border-2 border-ink/40 px-4 text-sm font-extrabold text-ink-soft hover:border-ink hover:text-ink aria-expanded:border-ink aria-expanded:bg-gold aria-expanded:text-ink"
      >
        <PlusIcon size={16} />
        {label}
      </button>
      {open ? children : null}
    </>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="m-0 rounded-[14px] border-2 border-dashed border-ink/50 px-3 py-4 text-center font-bold text-ink-soft">{children}</p>;
}
