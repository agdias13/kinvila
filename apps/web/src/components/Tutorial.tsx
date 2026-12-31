import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { outlined } from "./ui.tsx";
import { useT } from "../i18n/index.ts";

/**
 * The first-time tour: seven short balloons over the dashboard, each pointing at one part of the screen
 * (marked in the page with `data-tour`). Only "Next" moves on; it never waits for the person to do anything.
 * A part that is not on screen right now (the mailbox scrolled away, say) gets the balloon in the middle.
 */

/** What each step points at, by `data-tour` (or another selector); none for the ones in the middle. */
const STEPS: { targets: string[] }[] = [
  { targets: [] },
  { targets: ['[data-tour="todos"]'] },
  { targets: ['[data-tour="energy"]'] },
  { targets: ["[data-goal]"] },
  { targets: ['[data-tour="own"]', '[data-tour="face"]'] },
  { targets: ['[data-tour="mailbox"]'] },
  { targets: [] },
];

/** For those who knew the menu as it was before some buttons came together: what moved, and where to. */
const MENU_NEWS: { targets: string[] }[] = [{ targets: ['[data-tour="own"]'] }, { targets: ['[data-tour="todos"]'] }];

/** `tour` is the first-time one, `menuNews` the two balloons about what moved on the menu. */
export type TutorialKind = "tour" | "menuNews";

/** What the last step's buttons and the tasks shortcut open; the dashboard knows how. */
export type TutorialOpen = "todos" | "settings" | "birthdays";

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const PAD = 6;
const GAP = 14;
const MARGIN = 12;

/** Where the marked parts are now, those on screen and visible. */
function boxesOf(selectors: string[]): Box[] {
  const found: Box[] = [];
  for (const selector of selectors) {
    const element = document.querySelector(selector);
    if (!element) continue;
    const r = element.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    if (r.bottom < 0 || r.right < 0 || r.top > window.innerHeight || r.left > window.innerWidth) continue;
    // Something else in front of it (the mailbox behind the top bar, say): not pointed at.
    const x = Math.min(Math.max(r.left + r.width / 2, 0), window.innerWidth - 1);
    const y = Math.min(Math.max(r.top + r.height / 2, 0), window.innerHeight - 1);
    const front = document.elementsFromPoint(x, y).find((e) => !e.closest("[data-tour-layer]"));
    if (front && front !== element && !element.contains(front)) continue;
    found.push({ x: r.left - PAD, y: r.top - PAD, w: r.width + PAD * 2, h: r.height + PAD * 2 });
  }
  return found;
}

/** How much of a side of the screen the phone's own bars cover (see index.css). */
const covered = (side: "t" | "r" | "b" | "l"): number => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(`--safe-${side}`)) || 0;

/** Where the balloon goes, given what it points at: beside it, under it or over it, never on it. */
function placeBalloon(target: Box | undefined, size: { w: number; h: number }): { left: number; top: number } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const left = MARGIN + covered("l");
  const top = MARGIN + covered("t");
  const right = vw - MARGIN - covered("r");
  const bottom = vh - MARGIN - covered("b");
  const clampX = (x: number) => Math.min(Math.max(x, left), right - size.w);
  const clampY = (y: number) => Math.max(Math.min(y, bottom - size.h), top);
  if (!target) return { left: clampX((vw - size.w) / 2), top: clampY((vh - size.h) / 2) };
  const candidates = [
    { left: target.x + target.w + GAP, top: clampY(target.y + target.h / 2 - size.h / 2), fits: target.x + target.w + GAP + size.w <= right },
    { left: clampX(target.x), top: target.y + target.h + GAP, fits: target.y + target.h + GAP + size.h <= bottom },
    { left: clampX(target.x), top: target.y - GAP - size.h, fits: target.y - GAP - size.h >= top },
    { left: target.x - GAP - size.w, top: clampY(target.y + target.h / 2 - size.h / 2), fits: target.x - GAP - size.w >= left },
  ];
  const chosen = candidates.find((c) => c.fits);
  return chosen ? { left: chosen.left, top: chosen.top } : { left: clampX((vw - size.w) / 2), top: clampY((vh - size.h) / 2) };
}

export function Tutorial({
  kind = "tour",
  start = 0,
  onDone,
  onOpen,
}: {
  kind?: TutorialKind;
  /** The step to begin at, as when coming back from the tasks shortcut. */
  start?: number;
  /** Ends the tour, whether finished or skipped; it is not shown again by itself. */
  onDone: () => void;
  /** Opens one of the dashboard's panels. With `resume`, the tour waits and comes back at that step. */
  onOpen: (what: TutorialOpen, resume?: number) => void;
}) {
  const t = useT().tutorial;
  const tour = kind === "tour";
  const steps = tour ? STEPS : MENU_NEWS;
  const last = steps.length - 1;
  const [step, setStep] = useState(start);
  const [holes, setHoles] = useState<Box[]>([]);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const balloon = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  const [view, setView] = useState({ w: window.innerWidth, h: window.innerHeight });

  // The parts move when the window changes or the scene is dragged, so they are looked up a few times a second.
  useEffect(() => {
    const look = () => {
      setHoles(boxesOf(steps[step]!.targets));
      setView({ w: window.innerWidth, h: window.innerHeight });
    };
    look();
    const timer = setInterval(look, 300);
    window.addEventListener("resize", look);
    return () => (clearInterval(timer), window.removeEventListener("resize", look));
  }, [steps, step]);

  useLayoutEffect(() => {
    const element = balloon.current;
    if (element) setSize({ w: element.offsetWidth, h: element.offsetHeight });
  }, [step, view.w]);

  useEffect(() => {
    first.current?.focus();
  }, [step]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onDone();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDone]);

  const next = useCallback(() => (step < last ? setStep(step + 1) : onDone()), [step, last, onDone]);
  const back = () => setStep(Math.max(0, step - 1));
  const where = size.w ? placeBalloon(holes[0], size) : { left: -9999, top: 0 };
  const phone = view.w < 640;
  // The tour's first and last steps are about the whole screen, and stand in the middle.
  const middle = tour && (step === 0 || step === last);
  const width = phone ? view.w - MARGIN * 2 : middle ? 480 : 400;
  const text = (tour ? t.steps : t.menuNews)[step]!;

  return (
    <div data-tour-layer className="fixed inset-0 z-40">
      {/* Dims everything but the parts it points at, and keeps taps off the dashboard meanwhile. */}
      <svg aria-hidden="true" width={view.w} height={view.h} className="absolute inset-0">
        <defs>
          <mask id="kinvila-tour">
            <rect width={view.w} height={view.h} fill="white" />
            {holes.map((h, i) => (
              <rect key={i} x={h.x} y={h.y} width={h.w} height={h.h} rx={Math.min(h.w, h.h) / 2 > 40 ? 18 : Math.min(h.w, h.h) / 2} fill="black" />
            ))}
          </mask>
        </defs>
        <rect width={view.w} height={view.h} fill="rgba(40,26,16,0.55)" mask="url(#kinvila-tour)" />
        {holes.map((h, i) => (
          <rect
            key={i}
            x={h.x}
            y={h.y}
            width={h.w}
            height={h.h}
            rx={Math.min(h.w, h.h) / 2 > 40 ? 18 : Math.min(h.w, h.h) / 2}
            fill="none"
            stroke="var(--color-gold)"
            strokeWidth={5}
          />
        ))}
      </svg>
      <div
        ref={balloon}
        role="dialog"
        aria-modal="true"
        aria-labelledby="kinvila-tour-title"
        style={{ left: where.left, top: where.top, width }}
        className={`absolute flex flex-col gap-3 rounded-[22px] bg-cream p-5 ${outlined}`}
      >
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-extrabold text-ink-soft">{t.count(step + 1, steps.length)}</span>
          {middle || !tour ? null : (
            <button type="button" onClick={onDone} className="min-h-11 cursor-pointer border-0 bg-transparent px-1 text-sm font-extrabold text-ink-soft underline">
              {t.skip}
            </button>
          )}
        </div>
        <h2 id="kinvila-tour-title" className="m-0 text-2xl leading-tight font-black">
          {text.title}
        </h2>
        <p className="m-0 font-semibold">{text.body}</p>

        {tour && step === 1 ? (
          <button
            type="button"
            onClick={() => onOpen("todos", 2)}
            className="min-h-11 cursor-pointer self-start rounded-full border-2 border-ink bg-white px-4 text-sm font-extrabold hover:bg-sand"
          >
            {t.firstTodo}
          </button>
        ) : null}

        {tour && step === last ? (
          <div className="flex flex-col gap-2">
            {[
              { text: t.calendar, button: t.calendarButton, what: "settings" as const },
              { text: t.birthdays, button: t.birthdaysButton, what: "birthdays" as const },
            ].map((row) => (
              <div key={row.what} className="flex items-center justify-between gap-3 rounded-[16px] border-2 border-ink bg-sand px-4 py-2.5">
                <span className="text-sm font-bold">{row.text}</span>
                <button
                  type="button"
                  onClick={() => (onDone(), onOpen(row.what))}
                  className="min-h-11 shrink-0 cursor-pointer rounded-full border-2 border-ink bg-white px-4 text-sm font-extrabold hover:bg-gold"
                >
                  {row.button}
                </button>
              </div>
            ))}
            <p className="m-0 text-xs font-bold text-ink-soft">{t.again}</p>
          </div>
        ) : null}

        <div className="flex items-center justify-between gap-3">
          {middle ? (
            step === 0 ? (
              <button type="button" onClick={onDone} className="min-h-11 cursor-pointer border-0 bg-transparent px-1 font-extrabold text-ink-soft underline">
                {t.notNow}
              </button>
            ) : (
              <span />
            )
          ) : (
            <span aria-hidden="true" className="flex items-center gap-1">
              {steps.map((_, i) => (
                <span key={i} className={`h-2 rounded-full ${i === step ? "w-5 bg-ink" : "w-2 bg-sand-deep"}`} />
              ))}
            </span>
          )}
          <span className="flex items-center gap-2">
            {step > 0 ? (
              <button type="button" onClick={back} className="min-h-11 cursor-pointer border-0 bg-transparent px-2 font-extrabold text-ink-soft">
                {t.back}
              </button>
            ) : null}
            <button
              ref={first}
              type="button"
              onClick={next}
              className={`min-h-11 cursor-pointer rounded-full bg-gold px-5 font-black ${outlined}`}
            >
              {step < last ? (tour && step === 0 ? t.start : t.next) : tour ? t.finish : t.gotIt}
            </button>
          </span>
        </div>
      </div>
    </div>
  );
}
