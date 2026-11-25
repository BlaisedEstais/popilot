import { CornerDownLeft, CornerDownRight } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { cn } from '../lib/cn.ts';
import { Avatar } from './avatar.tsx';
import { Badge } from './badge.tsx';
import { Button } from './button.tsx';
import { Kbd } from './misc.tsx';

export interface CommentData {
  id: string;
  author: string;
  /** « PO », « AM », « Agent POpilot »… */
  role?: string;
  agent?: boolean;
  /** Already formatted: « il y a 4 min », « 14:32 ». */
  when: string;
  body: ReactNode;
  /** The follow-up this comment became (« Suite créée : JAL-162 »). */
  followUp?: ReactNode;
}

/** One comment: avatar, name, role, when, the text; the agent's in its cyan. */
export function Comment({ comment }: { comment: CommentData }) {
  return (
    <li className="flex gap-3">
      <Avatar name={comment.author} agent={comment.agent} size="md" className="mt-0.5" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="text-[13px] font-semibold">{comment.author}</span>
          {comment.role ? (
            <Badge tone={comment.agent ? 'agent' : 'neutral'} size="sm">
              {comment.role}
            </Badge>
          ) : null}
          <span className="text-[12px] text-muted-foreground">{comment.when}</span>
        </div>
        <div
          className={cn(
            'mt-1 rounded-xl rounded-tl-sm px-3 py-2 text-[13.5px] leading-relaxed',
            comment.agent ? 'bg-agent-soft text-foreground' : 'bg-muted text-foreground',
          )}
        >
          {comment.body}
        </div>
        {comment.followUp ? (
          <div className="mt-1.5 flex items-center gap-1.5 text-[12px] text-agent-ink">
            <CornerDownRight className="size-3.5" aria-hidden />
            {comment.followUp}
          </div>
        ) : null}
      </div>
    </li>
  );
}

/**
 * The box to comment, growing with the text; ⌘ Entrée sends. A comment becomes a follow-up and
 * never blocks the validation (cahier V2, § 6).
 */
export function CommentComposer({
  onSubmit,
  placeholder = 'Une remarque, une question à l’agent…',
  hint = 'Devient une suite, sans bloquer la validation.',
  author = 'Camille Martin',
  className,
}: {
  onSubmit?: (text: string) => void;
  placeholder?: string;
  hint?: ReactNode;
  author?: string;
  className?: string;
}) {
  const [text, setText] = useState('');
  const send = () => {
    const t = text.trim();
    if (!t) return;
    onSubmit?.(t);
    setText('');
  };
  return (
    <div className={cn('flex gap-3', className)}>
      <Avatar name={author} size="md" className="mt-0.5" />
      <div className="min-w-0 flex-1 rounded-xl border border-border bg-card shadow-xs transition-shadow focus-within:border-pilot-300 focus-within:shadow-[0_0_0_3px_var(--agent-soft)]">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              send();
            }
          }}
          rows={2}
          placeholder={placeholder}
          aria-label="Commentaire"
          className="block max-h-60 min-h-[4.25rem] w-full resize-none bg-transparent px-3 pt-2.5 text-[13.5px] leading-relaxed outline-none placeholder:text-muted-foreground [field-sizing:content]"
        />
        <div className="flex items-center gap-2 px-2 pb-2 pl-3">
          <span className="min-w-0 flex-1 truncate text-[12px] text-muted-foreground">{hint}</span>
          <span className="hidden items-center gap-0.5 sm:inline-flex">
            <Kbd>⌘</Kbd>
            <Kbd>
              <CornerDownLeft className="size-3" aria-label="Entrée" />
            </Kbd>
          </span>
          <Button size="sm" variant="ink" onClick={send} disabled={!text.trim()}>
            Commenter
          </Button>
        </div>
      </div>
    </div>
  );
}

/** A thread: its comments, then the box. */
export function CommentThread({
  comments,
  onSubmit,
  className,
  composer = true,
}: {
  comments: CommentData[];
  onSubmit?: (text: string) => void;
  className?: string;
  composer?: boolean;
}) {
  return (
    <div className={cn('space-y-4', className)}>
      {comments.length ? (
        <ul className="space-y-4">
          {comments.map((c) => (
            <Comment key={c.id} comment={c} />
          ))}
        </ul>
      ) : null}
      {composer ? <CommentComposer onSubmit={onSubmit} /> : null}
    </div>
  );
}
