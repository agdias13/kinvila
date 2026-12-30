import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { StarIcon } from "./icons.tsx";
import { outlined, PillButton } from "./ui.tsx";
import { useT, type Strings } from "../i18n/index.ts";

/** Where each falling star starts, how big it is and how long it takes. Fixed, so the screen looks the same each time. */
const STARS = [
  [4, 20, 0, 5.2], [12, 30, 1.4, 6.1], [21, 16, 0.6, 4.6], [30, 26, 2.2, 5.8], [39, 18, 0.2, 5], [48, 32, 1.8, 6.4], [57, 20, 0.9, 4.8],
  [66, 28, 2.6, 5.6], [75, 16, 0.4, 5.3], [84, 30, 1.2, 6], [93, 22, 2, 4.9], [8, 18, 3, 5.5], [52, 14, 3.4, 5.1], [88, 18, 3.1, 5.7],
] as const;

/**
 * The scene is finished: a celebration, and the choice of what comes next.
 * The family can stay (stars keep counting on the farm as it is) or start
 * over from an empty farm. `ask` opens straight on the second question, for
 * a family that stayed and later changes its mind. In the demo nothing is
 * saved: `onChoose` is simply not given.
 */
export function FarmComplete({
  laps,
  ask = "celebrate",
  onChoose,
  onClose,
  more = false,
  extra,
  texts,
}: {
  /** More to offer at the celebration, such as going on to another scene. */
  extra?: ReactNode;
  /** Words of the embedder's own for this scene, in place of the farm's. */
  texts?: Partial<Strings["farmDone"]> | undefined;
  /** Whether to say that the farm grows further in the hosted Kinvila. */
  more?: boolean;
  /** How many times the family already started over. */
  laps: number;
  ask?: "celebrate" | "restart";
  onChoose?: ((choice: "keep" | "restart") => Promise<boolean>) | undefined;
  onClose: () => void;
}) {
  const base = useT();
  const t = texts ? { ...base, farmDone: { ...base.farmDone, ...texts } } : base;
  const [sure, setSure] = useState(ask === "restart");
  const [busy, setBusy] = useState(false);
  const demo = onChoose === undefined;

  useEffect(() => {
    // Only a family that already chose to stay can walk away from the question.
    if (ask !== "restart" && !demo) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ask, demo, onClose]);

  const choose = async (choice: "keep" | "restart") => {
    if (demo) return onClose();
    setBusy(true);
    if (await onChoose(choice)) onClose();
    else setBusy(false);
  };

  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center overflow-hidden bg-ink/45 p-safe">
      {ask === "celebrate" ? (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          {STARS.map(([left, size, delay, duration], i) => (
            <span
              key={i}
              className="celebrate-star absolute -top-10 text-gold [&_svg]:stroke-ink"
              style={{ left: `${left}%`, animationDelay: `${delay}s`, animationDuration: `${duration}s` } as CSSProperties}
            >
              <StarIcon size={size} />
            </span>
          ))}
        </div>
      ) : null}
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="farm-complete-title"
        className={`celebrate-card relative flex max-h-full w-full max-w-[420px] flex-col gap-3 overflow-y-auto rounded-[22px] bg-cream p-5 text-center ${outlined}`}
      >
        {sure ? (
          <>
            <h2 id="farm-complete-title" className="m-0 text-xl font-extrabold">
              {t.farmDone.restartTitle}
            </h2>
            <p className="m-0 font-bold text-ink-soft">{t.farmDone.restartSure}</p>
            <PillButton onClick={() => void choose("restart")} disabled={busy}>
              {t.farmDone.restartYes}
            </PillButton>
            <PillButton onClick={() => (ask === "restart" ? onClose() : setSure(false))} disabled={busy}>
              {t.common.back}
            </PillButton>
          </>
        ) : (
          <>
            <span aria-hidden="true" className="mx-auto flex size-20 items-center justify-center rounded-full border-[3px] border-ink bg-gold text-cream [&_svg]:stroke-ink">
              <StarIcon size={44} />
            </span>
            <h2 id="farm-complete-title" className="m-0 text-2xl font-extrabold">
              {t.farmDone.title}
            </h2>
            <p className="m-0 font-bold text-ink-soft">{t.farmDone.body}</p>
            {more ? <p className="m-0 text-sm font-extrabold text-ink-soft">{t.farmDone.more}</p> : null}
            {laps > 0 ? <p className="m-0 text-sm font-extrabold text-ink-soft">{t.farmDone.laps(laps + 1)}</p> : null}
            {extra}
            <div className="flex flex-col gap-1 rounded-[14px] border-2 border-ink/40 p-3">
              <PillButton onClick={() => void choose("keep")} disabled={busy}>
                {t.farmDone.keep}
              </PillButton>
              <p className="m-0 text-sm font-bold text-ink-soft">{t.farmDone.keepHint}</p>
            </div>
            <div className="flex flex-col gap-1 rounded-[14px] border-2 border-ink/40 p-3">
              <PillButton onClick={() => setSure(true)} disabled={busy}>
                {t.farmDone.restart}
              </PillButton>
              <p className="m-0 text-sm font-bold text-ink-soft">{t.farmDone.restartHint}</p>
            </div>
          </>
        )}
        {demo ? <p className="m-0 text-sm font-extrabold text-ink-soft">{t.farmDone.demo}</p> : null}
      </section>
    </div>
  );
}
