/**
 * The detail panels of the pages (a feedback, a need, an item): sheets on the right, below the
 * header, whose « Copilote » button stays visible and clickable while a detail is open. While the
 * copilot is docked beside the page, they are not modal: they open to its left (the rule of
 * `layout.tsx`), the copilot stays readable by screen readers and usable, and a click or a
 * question typed in it keeps the detail open, so that the question carries it as its context (the
 * page and `?item=…` of the address). A click on the header's button opens the copilot beside an
 * open detail, which stays open. Elsewhere (a smaller screen, the copilot closed), they stay
 * modal, as before.
 */
import { createContext, type ReactNode, useContext, useEffect, useRef } from 'react';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';

/** True while the copilot is docked and open beside the page. */
export const CopilotDockedContext = createContext(false);

/** The copilot's panel, docked (`layout.tsx`). */
export const COPILOT_SELECTOR = 'aside[aria-label="Copilote"]';

/** The copilot's panel and the button of the header that opens or closes it (`app-header.tsx`). */
const COPILOT_OR_ITS_BUTTON = `${COPILOT_SELECTOR},[data-copilot-toggle]`;

/**
 * Below the header (`h-14` in `app-header.tsx`): the detail and the shade of a modal one leave it
 * uncovered, so that its « Copilote » button stays visible and clickable.
 */
const BELOW_HEADER = 'data-[side=right]:top-14 data-[side=right]:h-auto';

function inCopilot(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(COPILOT_OR_ITS_BUTTON) !== null;
}

/**
 * Whether the last pointer went down in the copilot (or on its button). A dialog of Radix judges a
 * pointer « outside » only once the click is over (`deferPointerDownOutside`): by then, the
 * question to start with that was clicked has left the page (the conversation replaced it), and its
 * place in the copilot can no longer be read from it. It is read here, when the pointer goes down.
 */
function useDownInCopilot() {
  const down = useRef(false);
  useEffect(() => {
    const onDown = (event: PointerEvent) => {
      down.current = inCopilot(event.target);
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, []);
  return down;
}

/** A detail panel of a page. */
export function DetailSheet({
  open,
  onClose,
  className,
  children,
  testId,
  autoFocus = true,
}: {
  open: boolean;
  onClose: () => void;
  className?: string;
  children: ReactNode;
  testId?: string;
  /** False when the first focusable element would open a tooltip (an « IA » mark). */
  autoFocus?: boolean;
}) {
  const docked = useContext(CopilotDockedContext);
  const downInCopilot = useDownInCopilot();
  return (
    <Sheet open={open} onOpenChange={(next) => (next ? undefined : onClose())} modal={!docked}>
      <SheetContent
        side="right"
        className={cn(BELOW_HEADER, className)}
        overlayClassName="top-14"
        data-testid={testId}
        onOpenAutoFocus={autoFocus ? undefined : (e) => e.preventDefault()}
        // The copilot is not « outside » the detail: talking to it, or opening it, keeps the
        // detail open.
        onInteractOutside={(e) => {
          const pointer = e.detail.originalEvent.type === 'pointerdown';
          if (inCopilot(e.target) || (pointer && downInCopilot.current)) e.preventDefault();
        }}
        onEscapeKeyDown={(e) => {
          if (inCopilot(document.activeElement)) e.preventDefault();
        }}
      >
        {children}
      </SheetContent>
    </Sheet>
  );
}
