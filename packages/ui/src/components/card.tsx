import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '../lib/cn.ts';

export const cardVariants = cva('relative rounded-2xl border text-card-foreground', {
  variants: {
    variant: {
      /** White on the paper, a soft shadow: the default. */
      default: 'border-border bg-card shadow-card',
      /** Lifted: what is open or selected. */
      raised: 'border-border bg-card shadow-raised',
      /** Flat, for cards inside a card. */
      flat: 'border-border bg-card',
      /** Tinted, for a quiet aside. */
      muted: 'border-transparent bg-muted',
      /** The cockpit: ink, for the agent's live instruments. */
      cockpit:
        'border-ink-800 bg-ink-950 text-white shadow-raised [--border:oklch(1_0_0/0.1)] dark:border-white/10',
      /** The agent's proposal, edged in the agent's cyan. */
      agent: 'border-agent-line bg-card shadow-card',
    },
    interactive: {
      true: 'cursor-pointer transition-[box-shadow,border-color,transform] duration-200 hover:-translate-y-px hover:border-border-strong hover:shadow-raised',
      false: '',
    },
  },
  defaultVariants: { variant: 'default', interactive: false },
});

export interface CardProps extends ComponentProps<'div'>, VariantProps<typeof cardVariants> {}

export function Card({ className, variant, interactive, ...props }: CardProps) {
  return (
    <div
      data-slot="card"
      className={cn(cardVariants({ variant, interactive }), className)}
      {...props}
    />
  );
}

/** A card's head: an optional icon, a title, a description, and actions on the right. */
export function CardHeader({
  className,
  icon,
  title,
  description,
  actions,
  children,
  ...props
}: Omit<ComponentProps<'div'>, 'title'> & {
  icon?: ReactNode;
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div
      data-slot="card-header"
      className={cn('flex items-start gap-3 px-5 pt-4.5 pb-3', className)}
      {...props}
    >
      {icon}
      <div className="min-w-0 flex-1">
        {title ? <CardTitle>{title}</CardTitle> : null}
        {description ? <CardDescription>{description}</CardDescription> : null}
        {children}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-1.5">{actions}</div> : null}
    </div>
  );
}

export function CardTitle({ className, ...props }: ComponentProps<'h3'>) {
  return (
    <h3
      data-slot="card-title"
      className={cn(
        'font-display text-[15px] font-semibold leading-snug tracking-[-0.01em]',
        className,
      )}
      {...props}
    />
  );
}

export function CardDescription({ className, ...props }: ComponentProps<'p'>) {
  return (
    <p
      data-slot="card-description"
      className={cn('mt-0.5 text-[13px] text-muted-foreground', className)}
      {...props}
    />
  );
}

export function CardContent({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="card-content" className={cn('px-5 pb-5', className)} {...props} />;
}

export function CardFooter({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-footer"
      className={cn(
        'flex items-center gap-2 border-t border-border px-5 py-3 text-[13px] text-muted-foreground',
        className,
      )}
      {...props}
    />
  );
}
