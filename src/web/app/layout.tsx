/**
 * The frame of every page: sidebar, header, the page, and the copilot. On a wide screen the
 * copilot is docked beside the page (a reference it gives opens the cockpit next to the
 * conversation); on a smaller one it opens as a sheet. Its code is loaded the first time it opens.
 */
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Outlet } from 'react-router';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { SidebarInset, SidebarProvider, useSidebar } from '@/components/ui/sidebar';
import { Skeleton } from '@/components/ui/skeleton';
import { AppHeader } from './app-header.tsx';
import { AppSidebar } from './app-sidebar.tsx';
import { CopilotDockedContext } from './detail-sheet.tsx';

const CopilotPanel = lazy(() => import('./copilot-panel.tsx'));

/**
 * Width from which the copilot is docked beside the page: the sidebar (16 rem), the panel
 * (26 rem) and a page still readable (the ranking table needs about 44 rem). Below, a sheet.
 */
const DOCKED_QUERY = '(min-width: 1400px)';

/**
 * While the copilot is docked, the detail panels of the pages (a feedback, a need, an item: sheets
 * on the right) open beside it instead of over it: a reference the copilot gives opens next to the
 * conversation. They are then not modal (`detail-sheet.tsx`): no shade, the copilot stays usable
 * and readable by screen readers, and a question typed in it keeps the detail open as its context.
 * Plain CSS, outside Tailwind's layers, so it wins over the sheets' own `right-0` and `inset-0`
 * (the shade of a modal sheet, the paste of a message for instance, stops at the copilot too).
 */
const DOCKED_SHEETS_CSS =
  '[data-slot="sheet-overlay"],[data-slot="sheet-content"][data-side="right"]{right:26rem}';

function useDocked(): boolean {
  const [docked, setDocked] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(DOCKED_QUERY).matches,
  );
  useEffect(() => {
    const mql = window.matchMedia(DOCKED_QUERY);
    const onChange = () => setDocked(mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);
  return docked;
}

function PanelFallback() {
  return (
    <div className="space-y-3 p-4">
      <Skeleton className="h-6 w-32" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-5/6" />
    </div>
  );
}

/**
 * The docked copilot. While it is open, the sidebar folds to its icons (and unfolds again when it
 * closes, if it was open): the page keeps room for the ranking table.
 */
function DockedCopilot({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { open: sidebarOpen, setOpen } = useSidebar();
  const restore = useRef<boolean | null>(null);
  useEffect(() => {
    if (open && restore.current === null) {
      restore.current = sidebarOpen;
      if (sidebarOpen) setOpen(false);
    } else if (!open && restore.current !== null) {
      if (restore.current) setOpen(true);
      restore.current = null;
    }
  }, [open, sidebarOpen, setOpen]);
  if (!open) return null;
  return (
    <aside
      aria-label="Copilote"
      // Stays usable while a modal sheet is open (the paste of a message): a modal sheet disables
      // the rest of the page. The details of the pages are not modal while the copilot is docked.
      style={{ pointerEvents: 'auto' }}
      className="sticky top-0 h-svh w-[26rem] shrink-0 border-l bg-background"
    >
      <style>{DOCKED_SHEETS_CSS}</style>
      <Suspense fallback={<PanelFallback />}>
        <CopilotPanel onClose={onClose} />
      </Suspense>
    </aside>
  );
}

/** Layout of the app. */
export function AppLayout() {
  const [copilotOpen, setCopilotOpen] = useState(false);
  const docked = useDocked();
  const close = () => setCopilotOpen(false);
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="min-w-0">
        <AppHeader onOpenCopilot={() => setCopilotOpen((open) => !open)} />
        <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 p-4 md:p-8">
          <CopilotDockedContext.Provider value={docked && copilotOpen}>
            <Outlet />
          </CopilotDockedContext.Provider>
        </main>
      </SidebarInset>
      {docked ? (
        <DockedCopilot open={copilotOpen} onClose={close} />
      ) : (
        <Sheet open={copilotOpen} onOpenChange={setCopilotOpen}>
          <SheetContent
            side="right"
            showCloseButton={false}
            className="gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-md"
          >
            <SheetTitle className="sr-only">Copilote</SheetTitle>
            <SheetDescription className="sr-only">
              Questions libres sur les retours et le backlog, réponses sourcées et vérifiées.
            </SheetDescription>
            <Suspense fallback={<PanelFallback />}>
              <CopilotPanel onClose={close} />
            </Suspense>
          </SheetContent>
        </Sheet>
      )}
    </SidebarProvider>
  );
}
