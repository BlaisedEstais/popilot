/**
 * On a narrow screen (under 768 px), the sidebar leaves room for the page: a top bar with the
 * app's mark and a « Menu » button that opens the sidebar over the page; a link closes it.
 */
import { Menu as MenuIcon, X } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';

export function MobileNav({
  brand,
  sidebar,
  path,
}: {
  brand: ReactNode;
  sidebar: ReactNode;
  path: string;
}) {
  const [open, setOpen] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new page closes the menu.
  useEffect(() => setOpen(false), [path]);
  return (
    <>
      <div className="flex h-12 shrink-0 items-center gap-3 border-b border-border bg-sidebar px-4 md:hidden">
        {brand}
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-[13px] font-medium"
        >
          <MenuIcon className="size-4" />
          Menu
        </button>
      </div>
      {open ? (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="h-full shadow-pop">{sidebar}</div>
          <button
            type="button"
            aria-label="Fermer le menu"
            onClick={() => setOpen(false)}
            className="flex-1 bg-ink-950/40"
          >
            <X className="ml-auto mr-4 size-5 text-white" />
          </button>
        </div>
      ) : null}
    </>
  );
}
