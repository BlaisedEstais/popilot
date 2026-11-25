import { cva, type VariantProps } from 'class-variance-authority';
import { LoaderCircle } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.ts';

/**
 * Buttons. `primary` (the agent's cyan) is the one action of a screen that starts something (« Lancer un
 * test en direct »); `validate` (green) is the PO's yes; `secondary` is the default; `ink` stands
 * out on a light page without being the brand; `ghost` lives in toolbars.
 */
export const buttonVariants = cva(
  [
    'relative inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap font-medium',
    'transition-[background-color,border-color,box-shadow,color,transform] duration-150 ease-out',
    'active:translate-y-px disabled:pointer-events-none disabled:opacity-45',
    '[&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
  ],
  {
    variants: {
      variant: {
        primary:
          'bg-primary text-primary-foreground shadow-pilot hover:bg-primary-hover focus-visible:outline-pilot-400',
        validate:
          'bg-success text-white shadow-[0_1px_0_0_oklch(1_0_0/0.2)_inset,0_6px_16px_-8px_var(--success)] hover:brightness-[0.94]',
        secondary:
          'border border-border bg-card text-foreground shadow-xs hover:border-border-strong hover:bg-accent',
        ink: 'bg-ink-900 text-white shadow-xs hover:bg-ink-800 dark:bg-white dark:text-ink-900 dark:hover:bg-ink-100',
        soft: 'bg-agent-soft text-agent-ink hover:bg-pilot-100 dark:hover:bg-pilot-900/40',
        ghost: 'text-secondary-foreground hover:bg-accent hover:text-foreground',
        danger: 'bg-danger text-white shadow-xs hover:brightness-95',
        link: 'h-auto px-0 text-agent-ink underline-offset-4 hover:underline',
      },
      size: {
        xs: 'h-7 gap-1.5 rounded-md px-2.5 text-xs [&_svg]:size-3.5',
        sm: 'h-8 gap-1.5 rounded-lg px-3 text-[13px] [&_svg]:size-3.5',
        md: 'h-9 rounded-lg px-3.5 text-sm',
        lg: 'h-11 rounded-xl px-5 text-[15px] font-semibold',
        icon: 'size-9 rounded-lg',
        'icon-sm': 'size-8 rounded-lg [&_svg]:size-3.5',
      },
    },
    compoundVariants: [{ variant: 'link', className: 'h-auto px-0' }],
    defaultVariants: { variant: 'secondary', size: 'md' },
  },
);

export interface ButtonProps extends ComponentProps<'button'>, VariantProps<typeof buttonVariants> {
  /** Shows a spinner in place of the icon and blocks the button. */
  loading?: boolean;
}

export function Button({
  className,
  variant,
  size,
  loading = false,
  disabled,
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      data-slot="button"
      className={cn(buttonVariants({ variant, size }), className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? <LoaderCircle className="animate-spin" aria-hidden /> : null}
      {children}
    </button>
  );
}
