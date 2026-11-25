/** Building blocks shared by the pages: header, « coming soon » state, error with « Réessayer ». */
import { AlertTriangle, Construction, RotateCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { NavItem } from '../app/navigation.ts';

/** Title of the page and what it does. */
export function PageHeader({ page, actions }: { page: NavItem; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="max-w-3xl space-y-1.5">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">{page.title}</h1>
        <p className="text-muted-foreground">{page.description}</p>
      </div>
      {actions}
    </div>
  );
}

/** What a page will show, until its block is built. */
export function ComingSoon({ children }: { children: ReactNode }) {
  return (
    <Card className="border-dashed">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Construction className="size-4 text-muted-foreground" aria-hidden />
          En construction
        </CardTitle>
        <CardDescription>{children}</CardDescription>
      </CardHeader>
    </Card>
  );
}

/** An error in words, with a way to try again. */
export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof Error ? error.message : 'Une erreur inattendue est survenue.';
  return (
    <Card className="border-destructive/40">
      <CardContent className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden />
          <p className="text-sm">{message}</p>
        </div>
        {onRetry ? (
          <Button variant="outline" size="sm" onClick={onRetry}>
            <RotateCw aria-hidden />
            Réessayer
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}
