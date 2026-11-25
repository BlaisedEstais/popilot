/** Release notes: what shipped, newest first. */
import { Badge, Card, PageHeader } from '@popilot/ui';
import { Sparkles } from 'lucide-react';
import { useJalon } from '../App.tsx';
import { longDate } from '../lib/labels.ts';

export function ReleasesPage() {
  const { data } = useJalon();
  return (
    <div className="pp-scroll min-h-0 flex-1 overflow-y-auto">
      <PageHeader
        eyebrow="Jalon"
        title="Nouveautés"
        description="Ce qui a changé dans Jalon ces dernières semaines."
      />
      <ol className="relative mx-8 mb-24 max-w-3xl space-y-4 border-l-2 border-border pl-6">
        {data.whatsNew.map((r, i) => (
          <li key={r.id} className="relative">
            <span className="absolute top-5 -left-[33px] inline-flex size-4 items-center justify-center rounded-full bg-card ring-2 ring-pilot-500">
              <span className="size-1.5 rounded-full bg-pilot-500" />
            </span>
            <Card className="p-5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-[16px] font-semibold">{r.name}</h2>
                {i === 0 ? (
                  <Badge tone="success" size="sm" icon={Sparkles}>
                    Dernière version
                  </Badge>
                ) : null}
                <span className="ml-auto text-[12.5px] text-muted-foreground first-letter:uppercase">
                  {longDate(r.date)}
                </span>
              </div>
              <p className="mt-2 text-[13.5px] leading-relaxed text-secondary-foreground">
                {r.notes}
              </p>
            </Card>
          </li>
        ))}
      </ol>
    </div>
  );
}
