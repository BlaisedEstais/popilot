/**
 * What a tool's tab shows until its app exists (its own chantier): the tool's colors and name,
 * the fake page asked for, and what the tool will hold. Honest: it says it is a placeholder.
 */
import { Badge, Card, cn } from '@popilot/ui';
import { TOOLS } from '@popilot/ui/tools';
import { Hammer } from 'lucide-react';

export function ToolPlaceholder({ toolId, path }: { toolId: string; path: string }) {
  const tool = TOOLS.find((t) => t.id === toolId) ?? TOOLS[2];
  if (!tool) return null;
  const Icon = tool.icon;
  return (
    <div className="flex h-full flex-col bg-background">
      <div
        className="h-1.5 shrink-0"
        style={{ background: `linear-gradient(90deg, ${tool.color}, ${tool.color}99)` }}
      />
      <div className="flex flex-1 items-center justify-center p-10">
        <Card className="w-full max-w-lg p-8 text-center">
          <span
            className={cn(
              'mx-auto inline-flex size-16 items-center justify-center rounded-[22px] shadow-raised',
            )}
            style={{ backgroundColor: tool.color, color: tool.glyph }}
          >
            <Icon className="size-8" strokeWidth={2} />
          </span>
          <h1 className="mt-5 font-display text-2xl font-semibold tracking-tight">{tool.name}</h1>
          <p className="mt-1 text-[14px] text-secondary-foreground">{tool.description}</p>
          <p className="mt-4 font-mono text-[12.5px] text-muted-foreground">
            {tool.host}
            {path === '/' ? '' : path}
          </p>
          <div className="mt-6 flex justify-center">
            <Badge tone="outline" icon={Hammer}>
              Maquette : l’outil arrive avec son chantier
            </Badge>
          </div>
        </Card>
      </div>
    </div>
  );
}
