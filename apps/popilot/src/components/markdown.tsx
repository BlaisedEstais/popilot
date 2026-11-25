/**
 * The agent's short Markdown (explanations of « À valider », the copilot's answers, a ticket's
 * description): paragraphs, lists (also right after a title line, as « **Mis à jour** JAL-134 : »
 * followed by its fields), short titles, **bold**, ~~struck~~, `code`, quotes and links. A link to
 * POpilot stays in the app, a link to another tool opens its tab (`SmartLink`). Never HTML: the
 * text is data.
 */

import { cn } from '@popilot/ui';
import { Fragment, type ReactNode } from 'react';
import { unbreakable } from './amounts.ts';
import { withClaudeEur } from './labels.ts';
import { SmartLink } from './links.tsx';

export { unbreakable };

const INLINE =
  /(\*\*(?:(?!\*\*)[\s\S])+\*\*|~~(?:(?!~~)[\s\S])+~~|`[^`\n]+`|\[[^\]]+\]\([^)\s]+\))/g;

/**
 * A piece of plain text: its line breaks become `<br />`, its amounts stay whole, and a cost « avec
 * Claude Code » says its euros too (`withClaudeEur`, 25/11).
 */
function plain(text: string, key: string): ReactNode[] {
  const lines = unbreakable(withClaudeEur(text)).split('\n');
  return lines.flatMap((line, i) =>
    // biome-ignore lint/suspicious/noArrayIndexKey: a static text, never reordered
    i === 0 ? [line] : [<br key={`${key}br${i}`} />, line],
  );
}

export function inline(text: string, keyPrefix = ''): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let i = 0;
  for (const match of text.matchAll(INLINE)) {
    const token = match[0];
    const at = match.index ?? 0;
    const key = `${keyPrefix}${i++}`;
    if (at > last) out.push(...plain(text.slice(last, at), `${key}t`));
    if (token.startsWith('**'))
      out.push(<strong key={key}>{inline(token.slice(2, -2), `${key}-`)}</strong>);
    else if (token.startsWith('~~'))
      out.push(
        <del key={key} title="Avant">
          {inline(token.slice(2, -2), `${key}-`)}
        </del>,
      );
    else if (token.startsWith('`')) out.push(<code key={key}>{token.slice(1, -1)}</code>);
    else {
      const m = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(token);
      out.push(
        m ? (
          <SmartLink key={key} url={m[2] ?? ''}>
            {m[1]}
          </SmartLink>
        ) : (
          token
        ),
      );
    }
    last = at + token.length;
  }
  if (last < text.length) out.push(...plain(text.slice(last), `${keyPrefix}end`));
  return out;
}

type Part =
  | { kind: 'p'; lines: string[] }
  | { kind: 'ul' | 'ol'; items: string[] }
  | { kind: 'quote'; lines: string[] }
  | { kind: 'title'; text: string };

const BULLET = /^\s*[-*•] +/;
const NUMBERED = /^\s*\d+[.)] +/;
const TITLE = /^#{1,4} +/;

/**
 * The parts of a block (lines without a blank line between them), as CommonMark reads them: a
 * list may follow a paragraph's line, and a plain line right after an item continues it.
 */
function parts(block: string): Part[] {
  const out: Part[] = [];
  for (const raw of block.split('\n')) {
    const line = raw.replace(/\s+$/, '');
    if (!line.trim()) continue;
    const prev = out.at(-1);
    if (TITLE.test(line)) out.push({ kind: 'title', text: line.replace(TITLE, '') });
    else if (BULLET.test(line) || NUMBERED.test(line)) {
      const kind = BULLET.test(line) ? 'ul' : 'ol';
      const text = line.replace(kind === 'ul' ? BULLET : NUMBERED, '');
      if (prev?.kind === kind) prev.items.push(text);
      else out.push({ kind, items: [text] });
    } else if (line.startsWith('>')) {
      const text = line.replace(/^>\s?/, '');
      if (prev?.kind === 'quote') prev.lines.push(text);
      else out.push({ kind: 'quote', lines: [text] });
    } else if (prev && (prev.kind === 'ul' || prev.kind === 'ol')) {
      // A lazy continuation of the last item (a long value cut by a line break).
      prev.items[prev.items.length - 1] += `\n${line.trim()}`;
    } else if (prev?.kind === 'p') prev.lines.push(line);
    else out.push({ kind: 'p', lines: [line] });
  }
  return out;
}

export function Markdown({ text, className }: { text: string; className?: string }) {
  const blocks = text.split(/\n{2,}/).flatMap(parts);
  return (
    <div className={cn('pp-prose', className)}>
      {blocks.map((part, b) => {
        const key = `b${b}`;
        switch (part.kind) {
          case 'title':
            return <h3 key={key}>{inline(part.text, `${key}-`)}</h3>;
          case 'ul':
          case 'ol': {
            const List = part.kind;
            return (
              <List key={key}>
                {part.items.map((item, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: a static text, never reordered
                  <li key={`${key}-${i}`}>{inline(item, `${key}-${i}-`)}</li>
                ))}
              </List>
            );
          }
          case 'quote':
            return <blockquote key={key}>{inline(part.lines.join(' '), `${key}-`)}</blockquote>;
          default:
            return (
              <p key={key}>
                {part.lines.map((l, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: a static text, never reordered
                  <Fragment key={`${key}-${i}`}>
                    {i > 0 ? <br /> : null}
                    {inline(l, `${key}-${i}-`)}
                  </Fragment>
                ))}
              </p>
            );
        }
      })}
    </div>
  );
}
