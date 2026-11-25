/** Shown when a page crashes: the error in words, and a way back. */
import { isRouteErrorResponse, Link, useRouteError } from 'react-router';
import { Button } from '@/components/ui/button';

/** Error page of the router. */
export function RouteError() {
  const error = useRouteError();
  const message = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error
      ? error.message
      : 'Erreur inattendue.';
  return (
    <div className="mx-auto max-w-xl space-y-4 p-8">
      <h1 className="font-heading text-2xl font-semibold tracking-tight">
        Cette page a rencontré un problème
      </h1>
      <p className="text-muted-foreground">{message}</p>
      <div className="flex gap-2">
        <Button onClick={() => window.location.reload()}>Recharger</Button>
        <Button variant="outline" asChild>
          <Link to="/">Revenir au brief du jour</Link>
        </Button>
      </div>
    </div>
  );
}
