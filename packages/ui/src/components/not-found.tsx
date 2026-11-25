import { ArrowLeft, SearchX } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../lib/cn.ts';
import { Button } from './button.tsx';
import { EmptyState } from './empty-state.tsx';

/**
 * An address of a tool that leads nowhere: a page, or an element, that this tool does not have
 * (« support.app/jalon/tickets/99999 »). Never a blank page: what was asked, in one line, and the
 * way back to the tool's home. Used for a whole page (`compact` off) or inside a side panel.
 */
export function NotFound({
  title = 'Page introuvable',
  path,
  description,
  homeLabel,
  onHome,
  actions,
  compact = false,
  className,
}: {
  title?: ReactNode;
  /** The path that was asked (« /jalon/tickets/99999 »), shown in mono. */
  path?: string;
  /** Why, when the tool knows more than « nothing here ». */
  description?: ReactNode;
  /** « Revenir aux tickets ». */
  homeLabel?: string;
  onHome?: () => void;
  /** Other ways out, after the way home (« Ouvrir un projet de démo »). */
  actions?: ReactNode;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div
      data-not-found
      className={cn('flex w-full justify-center', compact ? 'py-4' : 'py-[8vh]', className)}
    >
      <EmptyState
        icon={SearchX}
        hue="ink"
        compact={compact}
        title={title}
        description={
          <>
            {path ? (
              <span className="mb-1 block break-all font-mono text-[12.5px] text-foreground">
                {path}
              </span>
            ) : null}
            {description ?? 'Cette adresse n’existe pas dans cet outil de la démo.'}
          </>
        }
        action={
          (onHome && homeLabel) || actions ? (
            <>
              {onHome && homeLabel ? (
                <Button variant="secondary" size="sm" onClick={onHome}>
                  <ArrowLeft />
                  {homeLabel}
                </Button>
              ) : null}
              {actions}
            </>
          ) : undefined
        }
      />
    </div>
  );
}
