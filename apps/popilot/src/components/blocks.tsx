/**
 * The three blocks of the subject (Comprendre, Arbitrer, Formaliser), named on their pages since
 * the navigation gathers them in one section (Blaise, 25/11; the subject names them), and the two
 * views of « Demandes » (the requests, and their groups).
 */
import { Tabs, TabsList, TabsTrigger } from '@popilot/ui';
import { type LucideIcon, MessageSquareQuote, Scale, SquareKanban } from 'lucide-react';
import { useNavigate } from '../nav.ts';

export type Block = 'comprendre' | 'arbitrer' | 'formaliser';

const BLOCKS: Record<Block, { label: string; icon: LucideIcon }> = {
  comprendre: { label: 'Comprendre', icon: MessageSquareQuote },
  arbitrer: { label: 'Arbitrer', icon: Scale },
  formaliser: { label: 'Formaliser', icon: SquareKanban },
};

/** The eyebrow of a page of the subject's blocks: its icon and its name. */
export function BlockEyebrow({ block }: { block: Block }) {
  const { label, icon: Icon } = BLOCKS[block];
  return (
    <>
      <Icon className="size-3.5" aria-hidden />
      {label}
    </>
  );
}

/** The two views of « Demandes »: the requests word for word, and the groups they form. */
export function DemandesViews({
  view,
  requests,
  groups,
}: {
  view: 'demandes' | 'groupes';
  requests?: number;
  groups?: number;
}) {
  const go = useNavigate();
  return (
    <Tabs
      value={view}
      onValueChange={(v) => go(v === 'groupes' ? '/demandes/groupes' : '/demandes')}
    >
      <TabsList variant="underline" data-testid="demandes-views">
        <TabsTrigger value="demandes" count={requests}>
          Demandes
        </TabsTrigger>
        <TabsTrigger value="groupes" count={groups}>
          Groupes
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
}
