import {
  CircleAlert,
  CircleCheck,
  Info,
  LoaderCircle,
  Navigation2,
  TriangleAlert,
} from 'lucide-react';
import { Toaster as Sonner, toast } from 'sonner';

/**
 * The toasts (Sonner), in the POpilot look: ink on light, a colored glyph, an action on the right
 * (« Annuler » after a validation). `toast.success('Groupe validé', { action: … })` anywhere; one
 * `<Toaster />` per app. `agentToast` is what the agent says (its cyan arrow).
 */
export function Toaster({
  position = 'bottom-right',
  bottom = 20,
  left = 20,
}: {
  position?: 'bottom-right' | 'bottom-left' | 'bottom-center' | 'top-right';
  /** Space kept under the toasts (px): an app whose panels end with an action bar keeps it free. */
  bottom?: number;
  /** Space kept on their left (px), for `bottom-left`: an app's sidebar stays free. */
  left?: number;
}) {
  return (
    <Sonner
      position={position}
      gap={10}
      offset={bottom === 20 && left === 20 ? 20 : { bottom, right: 20, top: 20, left }}
      visibleToasts={4}
      icons={{
        success: <CircleCheck className="size-[18px] text-success" />,
        info: <Info className="size-[18px] text-info" />,
        warning: <TriangleAlert className="size-[18px] text-warning" />,
        error: <CircleAlert className="size-[18px] text-danger" />,
        loading: <LoaderCircle className="size-[18px] animate-spin text-agent" />,
      }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            'group/toast flex w-[356px] items-start gap-3 rounded-2xl border border-border bg-popover px-4 py-3.5 text-popover-foreground shadow-pop',
          icon: 'mt-px shrink-0',
          content: 'min-w-0 flex-1',
          title: 'text-[13.5px] font-semibold leading-snug',
          description: 'mt-0.5 text-[12.5px] leading-snug text-muted-foreground',
          actionButton:
            'ml-1 shrink-0 rounded-lg border border-border bg-card px-2.5 py-1 text-[12.5px] font-semibold text-foreground shadow-xs hover:bg-accent',
          cancelButton:
            'ml-1 shrink-0 rounded-lg px-2 py-1 text-[12.5px] text-muted-foreground hover:text-foreground',
          closeButton: 'border-border bg-card text-muted-foreground',
        },
      }}
    />
  );
}

/** A message from the agent: « 3 demandes rattachées au groupe… ». */
export function agentToast(title: string, description?: string) {
  return toast(title, {
    description,
    icon: <Navigation2 className="size-[18px] rotate-45 fill-agent text-agent" />,
  });
}

export { toast };
