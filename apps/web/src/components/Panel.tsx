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
      className={`absolute right-3 bottom-[88px] left-3 flex max-h-[62vh] flex-col gap-3 rounded-[22px] bg-cream p-4 md:top-28 md:right-auto md:bottom-auto md:left-[88px] md:max-h-[calc(100vh-9rem)] md:w-[360px] ${outlined}`}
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
