/** Small pieces shared by the « Comprendre » screens: type, urgency, sentiment, trend, AI mark. */

import type { FeedbackType, Signal, Urgency } from '@popilot/core/common.ts';
import type { Trend } from '@popilot/core/need.ts';
import { Ban, Sparkles, TrendingDown, TrendingUp } from 'lucide-react';
import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { modelName } from '@/lib/format';
import {
  SENTIMENT_CLASS,
  SENTIMENT_LABEL,
  SIGNAL_LABEL,
  TREND_LABEL,
  TYPE_CLASS,
  TYPE_LABEL,
  URGENCY_CLASS,
  URGENCY_LABEL,
} from './labels.ts';

export function TypeBadge({ type }: { type: FeedbackType }) {
  return (
    <Badge variant="outline" className={TYPE_CLASS[type]}>
      {TYPE_LABEL[type]}
    </Badge>
  );
}

export function UrgencyText({ urgency }: { urgency: Urgency }) {
  return <span className={URGENCY_CLASS[urgency]}>{URGENCY_LABEL[urgency]}</span>;
}

export function SentimentText({ sentiment }: { sentiment: number }) {
  const key = String(sentiment);
  return (
    <span
      className={SENTIMENT_CLASS[key]}
      title={`Sentiment ${sentiment > 0 ? '+' : ''}${sentiment}`}
    >
      {SENTIMENT_LABEL[key] ?? key}
    </span>
  );
}

export function SignalBadge({ signal }: { signal: Signal }) {
  if (signal === 'injection') {
    return (
      <Badge variant="destructive">
        <Ban aria-hidden />
        {SIGNAL_LABEL[signal]}
      </Badge>
    );
  }
  return <Badge variant="secondary">{SIGNAL_LABEL[signal]}</Badge>;
}

/** The trend badge, with its rule and figures on hover. */
export function TrendBadge({ trend, explanation }: { trend: Trend; explanation: string }) {
  const badge =
    trend === 'emerging' ? (
      <Badge className="bg-red-600 text-white">
        <TrendingUp aria-hidden />
        {TREND_LABEL.emerging}
      </Badge>
    ) : trend === 'declining' ? (
      <Badge variant="outline" className="text-muted-foreground">
        <TrendingDown aria-hidden />
        {TREND_LABEL.declining}
      </Badge>
    ) : (
      <Badge variant="outline" className="text-muted-foreground">
        {TREND_LABEL.stable}
      </Badge>
    );
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          className="inline-flex cursor-help"
          aria-label={`${TREND_LABEL[trend]} : ${explanation}`}
        >
          {badge}
        </button>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs">{explanation}</TooltipContent>
    </Tooltip>
  );
}

/** « Proposé par l'IA » (AI Act, art. 50): what the model wrote is marked as such. */
export function AiMark({ model, children }: { model?: string | null; children?: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          className="inline-flex cursor-help items-center gap-1 rounded-md bg-primary/5 px-1.5 py-0.5 text-[0.7rem] font-medium text-primary"
        >
          <Sparkles className="size-3" aria-hidden />
          {children ?? 'Proposé par l’IA'}
        </button>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs">
        Contenu généré par un modèle{model ? ` (${modelName(model)})` : ''}, à vérifier : il
        propose, vous décidez.
      </TooltipContent>
    </Tooltip>
  );
}
