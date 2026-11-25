/**
 * A section of a story: read it, edit it by hand (« Modifier »), or ask Boussole to write it again
 * (« Réécrire », with an optional instruction such as « ajoute le cas Safari »).
 */
import { Loader2, Pencil, Sparkles } from 'lucide-react';
import { type ReactNode, useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

/** What a section card needs. */
export interface SectionCardProps {
  /** Title of the card. */
  title: string;
  /** One line under the title. */
  description?: ReactNode;
  /** The section read. */
  children: ReactNode;
  /** The editor, when the PO edits by hand (null: not editable). */
  editor?: ReactNode;
  /** True while the PO edits. */
  editing?: boolean;
  /** Starts editing. */
  onEdit?: () => void;
  /** Writes the section again (null: not offered). */
  onRegenerate?: ((instruction: string | null) => void) | null;
  /** True while the section is being written again. */
  regenerating?: boolean;
  /** Disables the actions (another run, a sketch…). */
  disabled?: boolean;
  /** Test id. */
  testId?: string;
}

/** A card with its edit and rewrite actions. */
export function SectionCard(props: SectionCardProps) {
  const [asking, setAsking] = useState(false);
  const [instruction, setInstruction] = useState('');
  const busy = props.disabled || props.regenerating;
  return (
    <Card data-testid={props.testId}>
      <CardHeader>
        <CardTitle>{props.title}</CardTitle>
        {props.description ? <CardDescription>{props.description}</CardDescription> : null}
        {!props.editing && (props.onEdit || props.onRegenerate) ? (
          <CardAction className="flex gap-1">
            {props.onEdit ? (
              <Button variant="ghost" size="sm" disabled={busy} onClick={props.onEdit}>
                <Pencil aria-hidden />
                Modifier
              </Button>
            ) : null}
            {props.onRegenerate ? (
              <Button
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={() => setAsking((a) => !a)}
                aria-expanded={asking}
              >
                {props.regenerating ? (
                  <Loader2 className="animate-spin" aria-hidden />
                ) : (
                  <Sparkles aria-hidden />
                )}
                {props.regenerating ? 'Réécriture…' : 'Réécrire'}
              </Button>
            ) : null}
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-3">
        {asking && props.onRegenerate && !props.regenerating ? (
          <form
            className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed p-2"
            onSubmit={(e) => {
              e.preventDefault();
              props.onRegenerate?.(instruction.trim() === '' ? null : instruction.trim());
              setAsking(false);
              setInstruction('');
            }}
          >
            <Input
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              placeholder="Consigne (facultatif) : « plus court », « ajoute le cas Safari »…"
              aria-label="Consigne pour la réécriture"
              className="min-w-0 flex-1"
              maxLength={500}
            />
            <Button type="submit" size="sm">
              <Sparkles aria-hidden />
              Réécrire cette section
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setAsking(false)}>
              Annuler
            </Button>
          </form>
        ) : null}
        {props.editing && props.editor ? props.editor : props.children}
      </CardContent>
    </Card>
  );
}

/** A list edited one item per line. */
export function LinesEditor({
  fields,
  saving,
  onSave,
  onCancel,
}: {
  fields: Array<{ label: string; value: readonly string[] }>;
  saving: boolean;
  onSave: (values: string[][]) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const [texts, setTexts] = useState(() => fields.map((f) => f.value.join('\n')));
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(
          texts.map((t) =>
            t
              .split('\n')
              .map((l) => l.trim())
              .filter((l) => l !== ''),
          ),
        );
      }}
    >
      {fields.map((f, i) => (
        <div key={f.label} className="space-y-1 text-sm">
          <label htmlFor={`${id}-${f.label}`}>
            <span className="font-medium">{f.label}</span>
            <span className="text-muted-foreground"> (un élément par ligne)</span>
          </label>
          <Textarea
            id={`${id}-${f.label}`}
            value={texts[i] ?? ''}
            onChange={(e) => setTexts((all) => all.map((t, j) => (j === i ? e.target.value : t)))}
            rows={Math.max(3, (texts[i] ?? '').split('\n').length + 1)}
          />
        </div>
      ))}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={saving}>
          Enregistrer
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          Annuler
        </Button>
      </div>
    </form>
  );
}
