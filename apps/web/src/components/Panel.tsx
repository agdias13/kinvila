import { useEffect, type ReactNode } from "react";
import { CloseIcon } from "./icons.tsx";
import { outlined } from "./ui.tsx";
import { useT } from "../i18n/index.ts";

/** The shell every panel opens in: beside the dock on wide screens, a bottom sheet on phones. */
export function Panel({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const t = useT();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <section
      aria-label={title}
      className={`absolute right-[calc(0.75rem+var(--safe-r))] bottom-[calc(72px+max(1rem,var(--safe-b)))] left-[calc(0.75rem+var(--safe-l))] flex max-h-[62vh] flex-col gap-3 rounded-[22px] bg-cream p-4 md:top-[calc(7rem+var(--safe-t))] md:right-auto md:bottom-auto md:left-[calc(88px+var(--safe-l))] md:max-h-[calc(100vh-9rem-var(--safe-t)-var(--safe-b))] md:w-[360px] ${outlined}`}
    >
      <header className="flex items-center justify-between gap-3">
        <h2 className="m-0 text-xl font-extrabold">{title}</h2>
        <button
          type="button"
          aria-label={t.common.closePanel}
          onClick={onClose}
          className="flex size-11 cursor-pointer items-center justify-center rounded-full border-[3px] border-ink bg-cream hover:bg-sand"
        >
          <CloseIcon size={18} />
        </button>
      </header>
      <div className="flex min-h-0 flex-col gap-3 overflow-y-auto pr-1">{children}</div>
    </section>
  );
}

export function List({ children }: { children: ReactNode }) {
  return <ul className="m-0 flex list-none flex-col gap-2 p-0">{children}</ul>;
}
