import type { BirthdayOccurrence } from "@kinvila/core";
import { whenText } from "./BirthdaysPanel.tsx";
import { GiftIcon } from "./icons.tsx";
import { useT } from "../i18n/index.ts";

/** The birthday notice that floats above the mailbox. Opens the birthdays panel. The scene places it. */
export function MailboxBalloon({
  birthdays,
  onOpen,
}: {
  birthdays: BirthdayOccurrence[];
  onOpen: () => void;
}) {
  const t = useT();
  const first = birthdays[0];
  const today = first?.daysAway === 0;
  const more = birthdays.length - 1;
  const label = first
    ? today
      ? t.birthdays.isToday(first.birthday.name)
      : t.birthdays.coming(first.birthday.name, whenText(first, t))
    : null;
  const fill = today ? "bg-gold" : "bg-cream";

  return (
    <button
      type="button"
      data-tour="mailbox"
      onClick={onOpen}
      aria-label={label ? t.birthdays.balloon(label, more) : t.panels.birthdays}
      title={t.panels.birthdays}
      className="flex cursor-pointer flex-col items-center border-0 bg-transparent p-0 text-ink"
    >
      <span
        className={`flex min-h-9 items-center gap-1.5 rounded-full border-[3px] border-ink px-3 text-sm font-extrabold whitespace-nowrap ${fill}`}
      >
        <GiftIcon size={15} />
        {label}
        {more > 0 ? <span className="text-ink-soft">+{more}</span> : null}
      </span>
      <span aria-hidden="true" className={`-mt-2 size-3 rotate-45 border-r-[3px] border-b-[3px] border-ink ${fill}`} />
    </button>
  );
}
