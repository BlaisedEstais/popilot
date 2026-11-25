/**
 * The mailbox's small pieces: how a person is named (« moi » for Camille), the chip of a shared
 * mailbox, a file attached, and the mail's blue.
 */
import { Badge, cn, tool } from '@popilot/ui';
import { AtSign, FileText, Lock, Paperclip } from 'lucide-react';
import type { Address, MailMessage } from './api.ts';

export const BLUE = tool('inbox').color;
export const OWNER_EMAIL = 'camille.martin@jalon.example';

export function isMe(a: Address): boolean {
  return a.email.toLowerCase() === OWNER_EMAIL;
}

/** A person's name as the list shows it: « moi » for Camille, the name, else the address. */
export function who(a: Address): string {
  if (isMe(a)) return 'moi';
  return a.name ?? a.email;
}

/** The first name, or the address before its @. */
export function shortName(a: Address): string {
  if (isMe(a)) return 'moi';
  return a.name?.split(/\s+/)[0] ?? a.email.split('@')[0] ?? a.email;
}

/** « support@ » for « support@jalon.example ». */
export function listShort(address: string): string {
  return `${address.split('@')[0]}@`;
}

export function ListChip({
  address,
  readOnly = false,
  className,
}: {
  address: string;
  readOnly?: boolean;
  className?: string;
}) {
  return (
    <Badge tone="info" size="sm" icon={readOnly ? Lock : AtSign} className={className}>
      {listShort(address)}
    </Badge>
  );
}

/** A file attached to a mail (shown, never downloaded: the demo has no files). */
export function FileChip({ name, sizeKB }: { name: string; sizeKB: number }) {
  const pdf = name.toLowerCase().endsWith('.pdf');
  return (
    <span className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-card px-2.5 text-[12.5px] shadow-xs">
      <span
        aria-hidden
        className={cn(
          'inline-flex size-6 items-center justify-center rounded-md',
          pdf ? 'bg-danger-soft text-danger-ink' : 'bg-info-soft text-info-ink',
        )}
      >
        {pdf ? <FileText className="size-3.5" /> : <Paperclip className="size-3.5" />}
      </span>
      <span className="font-medium text-foreground">{name}</span>
      <span className="text-muted-foreground">{sizeKB} ko</span>
    </span>
  );
}

/** « à Sarah Benali, cc Nathalie Brun ». */
export function recipientsLine(m: MailMessage): string {
  const to = m.to.map(who).join(', ');
  const cc = m.cc.map(who).join(', ');
  return `à ${to}${cc ? ` · cc ${cc}` : ''}`;
}

export function addressText(a: Address): string {
  return a.name ? `${a.name} <${a.email}>` : a.email;
}
