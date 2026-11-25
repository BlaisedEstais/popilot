/**
 * « Brancher Claude Code »: the guided setup of the cahier (§ 7) and of the architecture (§ 12).
 * The PO's Claude Code does the expensive work (grouping, tickets, reprioritization, the weekly
 * review) through POpilot's remote MCP, with a token created in POpilot's settings.
 */
import { Badge, Card, cn, IconChip, ShellLink, toast } from '@popilot/ui';
import {
  CalendarClock,
  Check,
  Copy,
  KeyRound,
  ListChecks,
  type LucideIcon,
  MessageSquareText,
  PlugZap,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { type ReactNode, useState } from 'react';

export const MCP_URL = 'https://popilot.pages.dev/popilot/mcp';
const ADD_COMMAND = `claude mcp add --transport http popilot ${MCP_URL} --header "Authorization: Bearer pp_…"`;

function CopyBlock({ code, label }: { code: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      toast('Copie impossible ici : sélectionnez la commande à la main.');
    }
  };
  return (
    <div className="overflow-hidden rounded-xl bg-ink-950 text-ink-100 shadow-card">
      <div className="flex items-center gap-2 border-b border-white/10 px-3.5 py-1.5">
        <Terminal className="size-3.5 text-pilot-300" aria-hidden />
        <span className="font-mono text-[11px] tracking-[0.04em] text-pilot-300 uppercase">
          {label}
        </span>
        <button
          type="button"
          onClick={copy}
          className="ml-auto inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11.5px] text-white/70 transition-colors hover:bg-white/10 hover:text-white"
          aria-label={`Copier : ${label}`}
        >
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
          {copied ? 'Copié' : 'Copier'}
        </button>
      </div>
      <pre className="px-3.5 py-3 font-mono text-[12.5px] leading-relaxed break-all whitespace-pre-wrap">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function Step({
  n,
  icon,
  title,
  children,
  last = false,
}: {
  n: number;
  icon: LucideIcon;
  title: ReactNode;
  children: ReactNode;
  last?: boolean;
}) {
  return (
    <li className="relative flex gap-4">
      {last ? null : (
        <span aria-hidden className="absolute top-11 bottom-0 left-[19px] w-px bg-border" />
      )}
      <span className="relative z-[1] inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-agent-line bg-card font-display text-[15px] font-semibold text-agent-ink shadow-xs">
        {n}
      </span>
      <div className={cn('min-w-0 flex-1', last ? '' : 'pb-9')}>
        <div className="flex items-center gap-2 pt-1.5">
          <IconChip icon={icon} hue="pilot" size="sm" />
          <h2 className="font-display text-[18px] font-semibold tracking-[-0.015em]">{title}</h2>
        </div>
        <div className="mt-3 space-y-3 text-[14.5px] leading-relaxed text-secondary-foreground">
          {children}
        </div>
      </div>
    </li>
  );
}

const ASKS = [
  {
    title: 'Regrouper et mettre à jour',
    text: 'Lis les nouvelles demandes depuis la dernière validation, rattache-les aux groupes existants ou crée-en, puis mets à jour les tickets concernés.',
  },
  {
    title: 'Écrire les tickets',
    text: 'Pour le groupe « Droits d’administration », rédige la user story, les critères d’acceptation et le découpage V1 / V2 avec le coût Claude estimé.',
  },
  {
    title: 'Reprioriser',
    text: 'Repriorise le backlog avec les demandes de la semaine, sans laisser une demande d’aujourd’hui passer devant les cent d’avant ; justifie chaque mouvement.',
  },
  {
    title: 'La revue de la semaine',
    text: 'Fais la revue hebdomadaire : ce qui a bougé, les groupes qui grossissent, les clients à risque, et ce que je dois trancher.',
  },
];

export function ClaudeCodeGuide() {
  return (
    <div className="space-y-8">
      <Card variant="agent" className="flex flex-wrap items-start gap-3 p-4">
        <IconChip icon={PlugZap} hue="pilot" />
        <div className="min-w-0 flex-1 text-[14px] leading-relaxed text-secondary-foreground">
          <p>
            <strong className="text-foreground">Pourquoi le brancher.</strong> POpilot lit chaque
            retour à son arrivée par l’API Claude (peu cher). Le travail coûteux (regrouper, écrire
            les tickets, reprioriser, la revue de la semaine) est prévu pour <em>votre</em> Claude
            Code, qui passe par le MCP de POpilot : il travaille dans le même monde que votre
            navigateur, et ses changements arrivent dans « À valider ».
          </p>
        </div>
      </Card>

      <ol className="list-none">
        <Step n={1} icon={KeyRound} title="Créer un jeton dans POpilot">
          <p>
            Dans POpilot, ouvrez{' '}
            <ShellLink url="popilot.app/reglages">Réglages › Brancher Claude Code</ShellLink> et
            créez un jeton. Il commence par <code className="font-mono text-[13px]">pp_</code> et
            n’est montré qu’une fois : copiez-le tout de suite.
          </p>
          <p className="flex items-start gap-2 text-[13.5px]">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success-ink" aria-hidden />
            Le jeton ouvre votre monde seulement, et se révoque au même endroit. Ne le collez ni
            dans un dépôt ni dans un fichier partagé.
          </p>
        </Step>

        <Step n={2} icon={Terminal} title="Ajouter le serveur MCP de POpilot">
          <p>
            Dans un terminal, remplacez <code className="font-mono text-[13px]">pp_…</code> par
            votre jeton :
          </p>
          <CopyBlock label="Terminal" code={ADD_COMMAND} />
          <p className="text-[13.5px]">
            Adresse du MCP : <code className="font-mono text-[13px] break-all">{MCP_URL}</code>{' '}
            (transport HTTP, sans état).
          </p>
        </Step>

        <Step n={3} icon={ListChecks} title="Vérifier le branchement">
          <CopyBlock label="Terminal" code="claude mcp list" />
          <p>
            <strong className="text-foreground">popilot</strong> doit y apparaître comme connecté.
            Sinon, vérifiez le jeton (révoqué ? mal copié ?) et relancez la commande de l’étape 2.
          </p>
        </Step>

        <Step n={4} icon={MessageSquareText} title="Lui confier le gros du travail">
          <p>Dans Claude Code, demandez-lui en français, par exemple :</p>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {ASKS.map((a) => (
              <Card key={a.title} variant="flat" className="p-3.5">
                <div className="text-[12.5px] font-semibold text-agent-ink">{a.title}</div>
                <p className="mt-1 text-[13.5px] leading-snug text-foreground">« {a.text} »</p>
              </Card>
            ))}
          </div>
          <p className="text-[13.5px]">
            Il passe toujours par le MCP de POpilot (et celui de chaque outil), jamais par le code
            ni la base d’un outil. Vous relisez et validez ensuite dans{' '}
            <ShellLink url="popilot.app/a-valider">À valider</ShellLink>.
          </p>
        </Step>

        <Step n={5} icon={CalendarClock} title="Le rythme conseillé" last>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <Card variant="flat" className="p-3.5">
              <Badge tone="info" size="sm">
                Opérationnel
              </Badge>
              <p className="mt-2 text-[13.5px] leading-snug text-foreground">
                Quelques passes par semaine (par exemple lundi, mercredi et vendredi matin) :
                regroupement, tickets, repriorisation, brouillons de réponse.
              </p>
            </Card>
            <Card variant="flat" className="p-3.5">
              <Badge tone="violet" size="sm">
                Revue
              </Badge>
              <p className="mt-2 text-[13.5px] leading-snug text-foreground">
                Une fois par semaine : la revue d’ensemble du backlog (ce qui a bougé, les groupes
                qui grossissent, ce qui reste à trancher).
              </p>
            </Card>
          </div>
          <p className="text-[13.5px]">
            Sans Claude Code branché, la démo en ligne fait ces étapes par l’API, dans les plafonds
            de la garde des coûts (20 $ par jour, 50 $ par semaine), ou les rejoue.
          </p>
        </Step>
      </ol>
    </div>
  );
}
