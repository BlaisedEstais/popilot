/**
 * The states every screen shares: loading (skeletons shaped like the page), an error of the API
 * in French with « Réessayer », and the scrolling page.
 */
import { ApiError } from '@popilot/popilot-api';
import { Button, cn, EmptyState, Skeleton } from '@popilot/ui';
import { CloudOff, RotateCcw } from 'lucide-react';
import type { ReactNode } from 'react';

export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('pp-scroll min-h-0 flex-1 overflow-y-auto', className)}>{children}</div>
  );
}

export function PageBody({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('space-y-5 px-4 pb-10 md:px-8', className)}>{children}</div>;
}

export function Loading({ rows = 4 }: { rows?: number }) {
  return (
    <div
      className="space-y-4 px-4 pt-6 md:px-8"
      role="status"
      aria-busy="true"
      aria-label="Chargement"
    >
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-4 w-96 max-w-full" />
      <div className="grid gap-4 pt-2 md:grid-cols-3">
        {Array.from({ length: rows }, (_, i) => `s${i}`).map((k) => (
          <Skeleton key={k} className="h-28 rounded-2xl" />
        ))}
      </div>
    </div>
  );
}

export function ErrorState({ error, retry }: { error: unknown; retry?: () => void }) {
  const message =
    error instanceof ApiError || error instanceof Error ? error.message : 'Erreur inconnue.';
  const notYet = error instanceof ApiError && (error.status === 404 || error.status === 405);
  return (
    <div className="flex flex-1 items-center justify-center px-6 py-16">
      <EmptyState
        icon={CloudOff}
        hue="rose"
        title={notYet ? 'Cet écran attend son API' : 'POpilot n’a pas pu répondre'}
        description={
          notYet
            ? `${message.replace(/[.\s]*$/, '.')} La route est décrite dans le contrat (@popilot/popilot-api) ; l’orchestration l’implémente.`
            : message
        }
        action={
          retry ? (
            <Button variant="secondary" onClick={retry}>
              <RotateCcw />
              Réessayer
            </Button>
          ) : null
        }
      />
    </div>
  );
}
