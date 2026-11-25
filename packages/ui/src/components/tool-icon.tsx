import { Search } from 'lucide-react';
import { cn } from '../lib/cn.ts';
import type { Tool } from '../tools.ts';

/**
 * A tool's icon, as its favicon: its lucide glyph on its color, in a small rounded square (16 px
 * on a tab; bigger on the new-tab page). Without a tool, a grey search glyph (a page outside the
 * demo).
 */
export function ToolIcon({
  tool,
  size = 16,
  className,
}: {
  tool?: Tool;
  size?: number;
  className?: string;
}) {
  if (!tool) {
    return (
      <span
        aria-hidden
        className={cn(
          'inline-flex shrink-0 items-center justify-center rounded-full bg-ink-300',
          className,
        )}
        style={{ width: size, height: size }}
      >
        <Search className="text-white" style={{ width: size * 0.6, height: size * 0.6 }} />
      </span>
    );
  }
  const Icon = tool.icon;
  return (
    <span
      aria-hidden
      className={cn('inline-flex shrink-0 items-center justify-center rounded-[28%]', className)}
      style={{ width: size, height: size, backgroundColor: tool.color, color: tool.glyph }}
    >
      <Icon
        strokeWidth={2.5}
        className={tool.id === 'popilot' ? 'rotate-45 fill-current' : undefined}
        style={{ width: size * 0.64, height: size * 0.64 }}
      />
    </span>
  );
}
