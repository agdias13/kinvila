import type { BirthdayOccurrence } from "@kinvila/core";
import { whenText } from "./BirthdaysPanel.tsx";
import { GiftIcon } from "./icons.tsx";

/** The birthday notice that floats above the mailbox. Opens the birthdays panel. */
export function MailboxBalloon({
  birthdays,
  x,
  y,
  onOpen,
}: {
  birthdays: BirthdayOccurrence[];
  x: number;
  y: number;
  onOpen: () => void;
}) {
  const first = birthdays[0];
  const today = first?.daysAway === 0;
  const more = birthdays.length - 1;
  const label = first
    ? today
      ? `${first.birthday.name}'s birthday today!`
      : `${first.birthday.name} ${whenText(first)}`
    : null;
  const fill = today ? "bg-gold" : "bg-cream";

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={label ? `Birthdays: ${label}${more > 0 ? `, and ${more} more` : ""}` : "Birthdays"}
      title="Birthdays"
      className="absolute flex -translate-x-1/2 -translate-y-full cursor-pointer flex-col items-center border-0 bg-transparent p-0 text-ink"
      style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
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
