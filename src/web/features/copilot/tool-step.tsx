/**
 * One tool call of an answer, as a compact line: what the copilot looked up (the tool, its
 * parameters in a few words), how many results came back, and, unfolded, the raw result it read.
 * The PO sees that the answer rests on the data, not on the model's memory.
 */

import { type ToolName, toolByName } from '@popilot/core/tools/registry.ts';
import {
  AlertTriangle,
  BookText,
  Check,
  FileText,
  Lightbulb,
  ListOrdered,
  Loader2,
  type LucideIcon,
  PencilLine,
  Scale,
  Search,
  SlidersHorizontal,
} from 'lucide-react';

const ICONS: Record<ToolName, LucideIcon> = {
  search_feedbacks: Search,
  read_feedback: FileText,
  list_needs: Lightbulb,
  read_need: Lightbulb,
  list_backlog: ListOrdered,
  explain_rank: Scale,
  simulate_weights: SlidersHorizontal,
  prepare_story: BookText,
  propose_change: PencilLine,
};

/** A tool part of a message, as the AI SDK gives it. */
export interface ToolPartView {
  type: string;
  toolCallId: string;
  state: string;
  input?: unknown;
  output?: unknown;
  errorText?: string;
}

/** The name of the tool of a part (`tool-search_feedbacks` → `search_feedbacks`). */
export function toolNameOf(part: { type: string }): string {
  return part.type.startsWith('tool-') ? part.type.slice(5) : part.type;
}

function safe<T>(f: () => T, fallback: T): T {
  try {
    return f();
  } catch {
    return fallback;
  }
}

/** One tool call. */
export function ToolStep({ part }: { part: ToolPartView }) {
  const name = toolNameOf(part);
  const def = toolByName(name);
  const Icon = ICONS[name as ToolName] ?? Search;
  const label = def?.label ?? name;
  const params = safe(
    () =>
      (def?.describeInput as ((i: unknown) => string) | undefined)?.(
        (part.input ?? {}) as unknown,
      ) ?? '',
    '',
  );
  const running = part.state === 'input-streaming' || part.state === 'input-available';
  const failed = part.state === 'output-error' || part.state === 'output-denied';
  const result =
    part.state === 'output-available'
      ? safe(() => (def ? (def.describeOutput as (o: unknown) => string)(part.output) : ''), '')
      : '';
  return (
    <details className="group rounded-md border bg-muted/30 text-xs" data-tool={name}>
      <summary className="flex cursor-pointer list-none items-center gap-2 px-2 py-1.5 [&::-webkit-details-marker]:hidden">
        <Icon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
        <span className="min-w-0 flex-1 truncate">
          <span className="font-medium">{label}</span>
          {params ? <span className="text-muted-foreground"> · {params}</span> : null}
        </span>
        {running ? (
          <span className="flex shrink-0 items-center gap-1 text-muted-foreground">
            <Loader2 className="size-3 animate-spin" aria-hidden />
            en cours
          </span>
        ) : failed ? (
          <span className="flex shrink-0 items-center gap-1 text-amber-700 dark:text-amber-400">
            <AlertTriangle className="size-3" aria-hidden />
            refusé
          </span>
        ) : (
          <span className="flex shrink-0 items-center gap-1 text-muted-foreground">
            <Check className="size-3 text-emerald-600" aria-hidden />
            {result}
          </span>
        )}
      </summary>
      <div className="space-y-1 border-t px-2 py-1.5 text-muted-foreground">
        {failed ? (
          <p className="text-amber-800 dark:text-amber-300">
            {part.errorText ?? 'L’outil a refusé ces paramètres.'}
          </p>
        ) : null}
        <p>
          Paramètres : <code className="break-all">{JSON.stringify(part.input ?? {})}</code>
        </p>
        {part.state === 'output-available' ? (
          <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-all rounded bg-background p-1.5 font-mono text-[0.68rem]">
            {JSON.stringify(part.output, null, 1).slice(0, 4_000)}
          </pre>
        ) : null}
      </div>
    </details>
  );
}
