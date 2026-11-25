import { Check, CheckCheck, Undo2 } from 'lucide-react';
import { cn } from '../lib/cn.ts';
import { formatInt } from '../lib/format.ts';
import { Button } from './button.tsx';

/**
 * The PO's yes on one element. Idle: an outlined « Valider »; validated: green, « Validé », and a
 * click takes it back (a validated card stays where it is, ticked and greyed, until the page is
 * left; nothing moves on screen).
 */
export function ValidateButton({
  validated,
  onChange,
  size = 'sm',
  className,
  label = 'Valider',
}: {
  validated: boolean;
  onChange: (next: boolean) => void;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
  label?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={validated}
      onClick={(e) => {
        e.stopPropagation();
        onChange(!validated);
      }}
      title={validated ? 'Annuler la validation' : undefined}
      className={cn(
        'group/v inline-flex shrink-0 items-center gap-1.5 rounded-lg border font-medium transition-[background-color,border-color,color,box-shadow] duration-150 active:translate-y-px',
        size === 'xs' && 'h-7 px-2 text-xs',
        size === 'sm' && 'h-8 px-2.5 text-[13px]',
        size === 'md' && 'h-9 px-3 text-sm',
        validated
          ? 'border-success-line bg-success-soft text-success-ink hover:border-success'
          : 'border-border bg-card text-secondary-foreground shadow-xs hover:border-success hover:text-success-ink',
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          'inline-flex size-4 items-center justify-center rounded-full border transition-colors',
          validated
            ? 'border-success bg-success text-white'
            : 'border-ink-300 text-transparent group-hover/v:border-success group-hover/v:text-success',
        )}
      >
        <Check className="size-3" strokeWidth={3} />
      </span>
      {/* « Validé » and, under the mouse, « Annuler » share one grid cell: the button is as wide as
          the wider of the two, so « Annuler » and its arrow never spill past its border (25/11:
          « Annule|r » cut at 1 440 px, the mouse still on the button after the click). */}
      <span className="inline-grid">
        <span className={cn('[grid-area:1/1]', validated && 'group-hover/v:invisible')}>
          {validated ? 'Validé' : label}
        </span>
        {validated ? (
          <span className="invisible inline-flex items-center gap-1 [grid-area:1/1] group-hover/v:visible">
            <Undo2 className="size-3.5" aria-hidden />
            Annuler
          </span>
        ) : null}
      </span>
    </button>
  );
}

/**
 * The yes on a whole group: says how many elements it validates, and how many of them deserve a
 * closer look (« Valider les 9 tickets (dont 2 à regarder) »). Once done, the group
 * stays in place, greyed, and the button offers to take it back.
 */
export function ValidateGroupButton({
  count,
  done = 0,
  flagged = 0,
  validated,
  onChange,
  noun = 'élément',
  nounPlural = 'éléments',
  size = 'md',
  className,
}: {
  count: number;
  /** Already validated among `count`: the button then says what is left (« les 2 restants »). */
  done?: number;
  flagged?: number;
  validated: boolean;
  onChange: (next: boolean) => void;
  noun?: string;
  nounPlural?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  if (validated) {
    return (
      <Button
        size={size}
        variant="secondary"
        onClick={() => onChange(false)}
        className={cn(
          'border-success-line bg-success-soft text-success-ink hover:bg-success-soft',
          className,
        )}
      >
        <CheckCheck aria-hidden />
        Groupe validé
        <span className="ml-1 inline-flex items-center gap-1 border-l border-success-line pl-2 text-[12px] font-medium opacity-80">
          <Undo2 className="size-3.5!" aria-hidden />
          Annuler
        </span>
      </Button>
    );
  }
  return (
    <Button size={size} variant="validate" onClick={() => onChange(true)} className={className}>
      <CheckCheck aria-hidden />
      {done > 0 && count - done > 1
        ? `Valider les ${formatInt(count - done)} restants`
        : done > 0 && count - done === 1
          ? `Valider le dernier ${noun}`
          : count > 1
            ? `Valider les ${formatInt(count)} ${nounPlural}`
            : `Valider le groupe (1 ${noun})`}
      {flagged > 0 ? (
        <span className="font-normal opacity-85">(dont {formatInt(flagged)} à regarder)</span>
      ) : null}
    </Button>
  );
}
