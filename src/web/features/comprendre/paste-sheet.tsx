/** « Coller un message » : a mail (headers included or not), a ticket, a comment or a note, analyzed at once. */

import type { PasteFeedback } from '@popilot/core/comprendre.ts';
import type { Workspace } from '@popilot/core/workspace.ts';
import { ClipboardPaste } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';

const AUTO = '__auto__';

/** The panel to paste a message. */
export function PasteSheet({
  open,
  onOpenChange,
  workspace,
  onSubmit,
  busy,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspace: Workspace | undefined;
  onSubmit: (message: PasteFeedback) => void;
  busy: boolean;
}) {
  const [text, setText] = useState('');
  const [channel, setChannel] = useState<PasteFeedback['channel']>('email');
  const [account, setAccount] = useState(AUTO);
  const tooShort = text.trim().length < 3;
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full data-[side=right]:sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>Coller un message</SheetTitle>
          <SheetDescription>
            Un mail (avec ses en-têtes ou non), un ticket, un commentaire ou une note. Il est
            masqué, analysé puis rattaché à un besoin comme les autres retours.
          </SheetDescription>
        </SheetHeader>
        <div className="space-y-3 px-4">
          <Textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={12}
            placeholder={'From: Prénom Nom <adresse@client.fr>\nSubject: …\n\nBonjour, …'}
            aria-label="Message à analyser"
          />
          <div className="grid gap-2 sm:grid-cols-2">
            <Select
              value={channel}
              onValueChange={(v) => setChannel(v as PasteFeedback['channel'])}
            >
              <SelectTrigger className="w-full" aria-label="Canal">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="email">Mail</SelectItem>
                <SelectItem value="ticket">Ticket</SelectItem>
                <SelectItem value="comment">Commentaire</SelectItem>
                <SelectItem value="sales_note">Note commerciale</SelectItem>
              </SelectContent>
            </Select>
            <Select value={account} onValueChange={setAccount}>
              <SelectTrigger className="w-full" aria-label="Compte">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={AUTO}>Compte : d’après l’adresse</SelectItem>
                {(workspace?.accounts ?? []).map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <SheetFooter>
          <Button
            disabled={busy || tooShort}
            onClick={() => {
              onSubmit({ text, channel, accountId: account === AUTO ? null : account });
              setText('');
              onOpenChange(false);
            }}
          >
            <ClipboardPaste aria-hidden />
            Analyser ce message
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
