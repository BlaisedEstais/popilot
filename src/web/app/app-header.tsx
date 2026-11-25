/**
 * The header: where we are, the mode of the model calls (real calls, hybrid, replay, recording,
 * always visible and switched in Réglages), a warning when
 * the key is missing or the backup is answering, the total cost of the calls, and the copilot.
 */
import {
  AlertTriangle,
  CircleDot,
  Coins,
  History,
  LifeBuoy,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import { Link, useLocation } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { formatDateTime, formatUsd } from '@/lib/format';
import { useHealth, useLedger } from '@/lib/queries';
import { MODE_INFO } from './llm-mode.ts';
import { pageOf } from './navigation.ts';

function ModeBadge() {
  const health = useHealth();
  if (health.isPending) return <Skeleton className="h-6 w-24" />;
  if (health.isError) {
    return (
      <Badge variant="destructive" aria-label="Serveur injoignable">
        <AlertTriangle aria-hidden />
        Serveur injoignable
      </Badge>
    );
  }
  const { mode, anthropic, openai } = health.data.llm;
  const info = MODE_INFO[mode];
  const icon =
    mode === 'replay' ? (
      <History aria-hidden />
    ) : mode === 'hybrid' ? (
      <Shuffle className="text-primary" aria-hidden />
    ) : (
      <CircleDot
        className={mode === 'record' ? 'text-destructive' : 'text-emerald-600'}
        aria-hidden
      />
    );
  const badges = [
    <Tooltip key="mode">
      <TooltipTrigger asChild>
        <Badge variant={mode === 'replay' ? 'secondary' : 'outline'} asChild>
          <Link to="/reglages" data-testid="mode-badge" data-mode={mode}>
            {icon}
            {info.label}
          </Link>
        </Badge>
      </TooltipTrigger>
      <TooltipContent className="max-w-72">{info.hint} Changer de mode : Réglages.</TooltipContent>
    </Tooltip>,
  ];
  if (mode !== 'replay' && !anthropic.configured) {
    badges.push(
      <Tooltip key="key">
        <TooltipTrigger asChild>
          <Badge variant="destructive">
            <AlertTriangle aria-hidden />
            Clé absente
          </Badge>
        </TooltipTrigger>
        <TooltipContent>
          Ajoutez ANTHROPIC_API_KEY dans .env, ou passez en mode rejeu (Réglages).
        </TooltipContent>
      </Tooltip>,
    );
  }
  if (anthropic.pausedUntil) {
    badges.push(
      <Tooltip key="backup">
        <TooltipTrigger asChild>
          <Badge variant="outline" className="border-amber-500/50 text-amber-700">
            <LifeBuoy aria-hidden />
            Secours OpenAI
          </Badge>
        </TooltipTrigger>
        <TooltipContent>
          Crédits Anthropic épuisés : OpenAI répond jusqu’au {formatDateTime(anthropic.pausedUntil)}{' '}
          ({formatUsd(openai.monthUsd)} sur {formatUsd(openai.capUsd)} ce mois-ci).
        </TooltipContent>
      </Tooltip>,
    );
  }
  return <div className="flex items-center gap-1.5">{badges}</div>;
}

function CostLink() {
  const ledger = useLedger();
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="sm" asChild>
          <Link to="/reglages" aria-label="Coût des appels au modèle">
            <Coins aria-hidden />
            {ledger.isPending ? (
              <Skeleton className="h-4 w-14" />
            ) : (
              <span data-testid="total-cost">
                {ledger.isError ? '—' : formatUsd(ledger.data.summary.total.costUsd)}
              </span>
            )}
          </Link>
        </Button>
      </TooltipTrigger>
      <TooltipContent>Coût cumulé des appels au modèle (détail dans Réglages).</TooltipContent>
    </Tooltip>
  );
}

/** The header of every page. */
export function AppHeader({ onOpenCopilot }: { onOpenCopilot: () => void }) {
  const { pathname } = useLocation();
  return (
    <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b bg-background/95 px-4 backdrop-blur">
      <SidebarTrigger className="-ml-1" />
      <Separator
        orientation="vertical"
        className="mr-1 data-vertical:h-4 data-vertical:self-center"
      />
      <span className="hidden truncate text-sm font-medium sm:inline">
        {pageOf(pathname).title}
      </span>
      <div className="ml-auto flex items-center gap-2">
        <ModeBadge />
        <CostLink />
        <Button
          size="sm"
          onClick={onOpenCopilot}
          aria-label="Copilote"
          // A detail of a page (a feedback, a need, an item) opens below the header: this button
          // stays visible, and clickable even while the detail is modal (it disables the rest of
          // the page); a click on it keeps the detail open beside the copilot (`detail-sheet.tsx`).
          data-copilot-toggle
          style={{ pointerEvents: 'auto' }}
        >
          <Sparkles aria-hidden />
          <span className="hidden sm:inline">Copilote</span>
        </Button>
      </div>
    </header>
  );
}
