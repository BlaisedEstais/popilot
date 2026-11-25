/**
 * « À décider aujourd'hui »: the choices, what is at stake, and the screen where to decide. When a
 * decision is the arbitration of the Must (the cycle passes its ceiling), the code lays out below it
 * every Must with what taking it out would cost and the weights under which it is the last one:
 * the brief proposes an arbitration, not one candidate.
 */

import type { Brief } from '@popilot/core/brief/schema.ts';
import type { MustArbitrage } from '@popilot/core/scoring/arbitrage.ts';
import { Scale } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ArbitrageList } from '../arbitrer/arbitrage.tsx';

/** The decisions of the brief. */
export function DecisionCard({
  brief,
  arbitrage,
}: {
  brief: Brief;
  /** The arbitration of the Must, computed now (shown under the decision on the cycle). */
  arbitrage: MustArbitrage | null;
}) {
  // Under the first decision on the cycle only.
  const onCycle = brief.decisions.findIndex(
    (d) => d.factIds.includes('capacite') || d.link.id === 'vue:capacite',
  );
  return (
    <Card size="sm" className="border-primary/25 bg-primary/[0.03]" data-testid="brief-decisions">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Scale className="size-4 text-primary" aria-hidden />À décider aujourd’hui
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ol className="space-y-4">
          {brief.decisions.map((d, i) => (
            <li key={d.question} className="space-y-1.5">
              <p className="text-sm leading-snug font-medium">{d.question}</p>
              <p className="text-xs leading-relaxed text-muted-foreground">{d.stakes}</p>
              {arbitrage && i === onCycle ? <ArbitrageList arbitrage={arbitrage} dense /> : null}
              <Button asChild size="xs" variant="outline" className="mt-0.5">
                <Link to={d.link.href}>{d.link.label}</Link>
              </Button>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}
