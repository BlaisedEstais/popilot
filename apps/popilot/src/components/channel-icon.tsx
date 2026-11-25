/**
 * The channel of a feedback as a small square of its tool's color (the list's left column): the
 * badge with its label would take the whole width of a list at a third of the page.
 */
import type { ChannelId } from '@popilot/popilot-api';
import { channel, cn } from '@popilot/ui';

export function ChannelIcon({ id, className }: { id: ChannelId; className?: string }) {
  const c = channel(id);
  const Icon = c.icon;
  return (
    <span
      role="img"
      aria-label={c.label}
      title={c.label}
      className={cn(
        'inline-flex size-8 shrink-0 items-center justify-center rounded-lg',
        className,
      )}
      style={{ backgroundColor: c.color }}
    >
      <Icon className="size-4 text-white" strokeWidth={2.25} aria-hidden />
    </span>
  );
}
