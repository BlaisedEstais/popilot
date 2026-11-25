/** Unknown path. */
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';

/** Page « introuvable ». */
export function NotFoundPage() {
  return (
    <div className="space-y-4">
      <h1 className="font-heading text-2xl font-semibold tracking-tight">Page introuvable</h1>
      <p className="text-muted-foreground">
        Cette adresse ne correspond à aucune page de Boussole.
      </p>
      <Button asChild variant="outline">
        <Link to="/">Revenir au brief du jour</Link>
      </Button>
    </div>
  );
}
