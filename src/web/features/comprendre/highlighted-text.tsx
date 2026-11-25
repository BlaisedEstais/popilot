/**
 * A text with some exact excerpts highlighted: the quotes the requests were extracted from, and
 * the instruction an injection attempt slipped in (« consigne ignorée »). Excerpts are found by
 * the same function as the server (`locateQuote`), so what is highlighted is what was checked.
 * Also the masked text as the model saw it, with its tokens shown as pills.
 */

import { locateQuote } from '@popilot/core/feedback.ts';
import { Fragment } from 'react';

/** One excerpt to highlight. */
export interface Highlight {
  /** The excerpt (exact, or nearly: typography is forgiven as on the server). */
  text: string;
  /** A quote of a request, or an injection attempt. */
  kind: 'quote' | 'injection';
  /** Shown on hover. */
  title?: string;
}

/** Renders `text` with its highlights (line breaks kept). */
export function HighlightedText({ text, highlights }: { text: string; highlights: Highlight[] }) {
  const spans = highlights
    .map((h) => ({ h, at: locateQuote(text, h.text) }))
    .filter((x): x is { h: Highlight; at: { start: number; end: number } } => x.at !== null)
    .sort((a, b) => a.at.start - b.at.start || b.at.end - a.at.end);
  const parts: Array<{ text: string; highlight?: Highlight }> = [];
  let cursor = 0;
  for (const { h, at } of spans) {
    if (at.start < cursor) continue; // overlapping excerpts: the first one wins
    if (at.start > cursor) parts.push({ text: text.slice(cursor, at.start) });
    parts.push({ text: text.slice(at.start, at.end), highlight: h });
    cursor = at.end;
  }
  if (cursor < text.length) parts.push({ text: text.slice(cursor) });
  return (
    <p className="text-sm leading-relaxed whitespace-pre-wrap">
      {parts.map((part, i) =>
        part.highlight ? (
          <mark
            // biome-ignore lint/suspicious/noArrayIndexKey: parts are rebuilt as a whole each render
            key={i}
            title={part.highlight.title}
            className={
              part.highlight.kind === 'injection'
                ? 'rounded-sm bg-red-100 px-0.5 text-red-900 line-through decoration-red-400'
                : 'rounded-sm bg-amber-100 px-0.5 text-foreground'
            }
          >
            {part.text}
          </mark>
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: parts are rebuilt as a whole each render
          <Fragment key={i}>{part.text}</Fragment>
        ),
      )}
    </p>
  );
}

/** The masked text, its tokens as pills (« [PERSONNE_1] »). */
export function MaskedText({ text }: { text: string }) {
  const pieces = text.split(/(\[[A-Z]+_\d+\])/g);
  return (
    <p className="font-mono text-xs leading-relaxed whitespace-pre-wrap text-muted-foreground">
      {pieces.map((piece, i) =>
        /^\[[A-Z]+_\d+\]$/.test(piece) ? (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: pieces are rebuilt as a whole each render
            key={i}
            className="rounded bg-muted px-1 py-0.5 font-medium text-foreground"
          >
            {piece}
          </span>
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: pieces are rebuilt as a whole each render
          <Fragment key={i}>{piece}</Fragment>
        ),
      )}
    </p>
  );
}
