/**
 * The architecture, in five slides: the fake browser and its real tools, one address and one
 * world per visitor, the path of a feedback (bus, triggers, who does what), the cost guard and the
 * security, and the PO's Claude Code through the MCP. Figures: `docs/v2/architecture.md`.
 */
import { Badge, IconChip, ToolIcon, type ToolId, tool as toolOf } from '@popilot/ui';
import {
  BellRing,
  Cookie,
  DatabaseZap,
  FileLock2,
  KeyRound,
  Lock,
  RotateCcw,
  Router,
  ShieldCheck,
  Terminal,
  Users,
  Zap,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Arrow, Box, Code, Fig, Kicker, RoleTag, type SlideDef } from './kit.tsx';

// ── 1. The fake browser, real tools ──────────────────────────────────────────

// In the order of the demo's tabs (25/11): POpilot and its doc, Jalon and its back-office, then
// the PO's other tools.
const TOOL_CARDS: { id: ToolId; holds: string; worker: string }[] = [
  { id: 'popilot', holds: 'demandes, groupes, tickets, « À valider »', worker: 'popilot-agent' },
  { id: 'doc', holds: 'démarche, architecture, ce deck', worker: 'servie par popilot-agent' },
  {
    id: 'jalon',
    holds: 'le SaaS : 7 projets, Gantt, kanban, widget de retour',
    worker: 'popilot-jalon',
  },
  { id: 'backoffice', holds: '53 comptes : plan, ARR, AM, usage', worker: 'popilot-backoffice' },
  { id: 'support', holds: '56 tickets, notes internes, macros', worker: 'popilot-support' },
  { id: 'inbox', holds: '50 mails, transferts des collègues', worker: 'popilot-inbox' },
  { id: 'feedback', holds: 'commentaires in-app, NPS, formulaires', worker: 'popilot-feedback' },
  { id: 'analytics', holds: 'usage par fonctionnalité, entonnoirs', worker: 'popilot-analytics' },
];

const navigateur: SlideDef = {
  id: 'navigateur',
  part: 'architecture',
  label: 'Un faux navigateur, de vrais outils',
  seconds: 60,
  title:
    'Chaque onglet est une vraie application : son code, sa base de données, son API et son MCP.',
  body: () => (
    <div className="flex h-full flex-col gap-4">
      <div className="overflow-hidden rounded-2xl border border-ink-800 bg-ink-950 shadow-raised">
        <div className="flex items-center gap-1.5 px-3.5 pt-2.5">
          <span className="size-2.5 rounded-full bg-[#ff5f57]" />
          <span className="size-2.5 rounded-full bg-[#febc2e]" />
          <span className="size-2.5 rounded-full bg-[#28c840]" />
          <div className="ml-4 flex min-w-0 flex-1 items-end gap-1">
            {TOOL_CARDS.map((c, i) => {
              const t = toolOf(c.id);
              return (
                <span
                  key={c.id}
                  className={
                    i === 0
                      ? 'flex min-w-0 flex-1 items-center gap-1.5 rounded-t-lg bg-ink-800 px-2.5 py-1.5 text-[11.5px] text-white'
                      : 'flex min-w-0 flex-1 items-center gap-1.5 px-2.5 py-1.5 text-[11.5px] text-white/60'
                  }
                >
                  <ToolIcon tool={t} size={14} />
                  <span className="truncate">{t.name}</span>
                </span>
              );
            })}
          </div>
        </div>
        <div className="flex items-center gap-2 bg-ink-800 px-4 py-2">
          <Lock className="size-3.5 text-white/50" aria-hidden />
          <span className="text-[12.5px] text-white">popilot.app</span>
          <span className="text-[12.5px] text-white/45">/tableau-de-bord</span>
        </div>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-4 grid-rows-2 gap-3">
        {TOOL_CARDS.map((c) => {
          const t = toolOf(c.id);
          return (
            <div
              key={c.id}
              className="flex flex-col rounded-2xl border border-border bg-card px-3.5 py-3 shadow-card"
            >
              <div className="flex items-center gap-2">
                <ToolIcon tool={t} size={22} />
                <span className="font-display text-[15.5px] font-semibold tracking-[-0.015em]">
                  {t.name}
                </span>
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">{t.host}</div>
              <p className="mt-2 text-[13px] leading-snug text-secondary-foreground">{c.holds}</p>
              <div className="mt-auto flex items-center gap-1.5 pt-2 font-mono text-[10.5px] text-muted-foreground">
                <DatabaseZap className="size-3 shrink-0" aria-hidden />
                <span className="truncate">{c.worker}</span>
              </div>
            </div>
          );
        })}
      </div>
      <p className="text-[14.5px] leading-snug text-secondary-foreground">
        Les outils ne se parlent que par leurs API :{' '}
        <span className="font-semibold text-foreground">
          POpilot lit le support, la boîte mail, les retours et le back-office comme de vraies
          intégrations
        </span>
        , jamais par leur base.
      </p>
    </div>
  ),
  notes: (
    <>
      <p>
        Le cahier que je me suis fixé : quand on ouvre l’adresse, on tombe sur un navigateur avec
        plusieurs onglets, POpilot, sa doc, et les outils d’où viennent les retours. Ce ne sont pas
        des maquettes : chaque outil est une application à part, avec son code, sa base, son API et
        son serveur MCP.
      </p>
      <p>
        POpilot ne lit jamais la base d’un autre outil ; il passe par leurs API, comme il passerait
        par celles d’un vrai outil de support ou d’une vraie boîte mail. Les noms sont transparents
        : aucune marque copiée.
      </p>
    </>
  ),
  sources: [
    'docs/v2/brief.md § 2 (le brief de Blaise)',
    'docs/v2/architecture.md § 0, § 2, § 5',
    'packages/world-data/README.md (volumes de chaque outil)',
  ],
};

// ── 2. One address, one world per visitor ────────────────────────────────────

const monde: SlideDef = {
  id: 'monde',
  part: 'architecture',
  label: 'Une adresse, un monde par visiteur',
  seconds: 60,
  title:
    'Une seule adresse publique, et un monde à soi pour chaque visiteur, remis à zéro d’un clic.',
  body: () => (
    <div className="grid h-full grid-cols-[1fr_330px] gap-8">
      <div className="flex flex-col justify-center">
        <div className="flex items-center gap-2">
          <Box tone="plain" icon={Users} title="Le visiteur" className="w-[200px]">
            Son navigateur, et un cookie :{' '}
            <span className="text-foreground">l’identifiant de son monde</span>, 130 bits
            aléatoires.
          </Box>
          <Arrow />
          <Box tone="code" icon={Router} title="La passerelle" className="w-[270px]">
            La seule adresse publique. Elle vérifie le monde, retire les en-têtes internes, et
            transmet à l’app sous son chemin : <Code>/support/</Code>, <Code>/popilot/</Code>…
          </Box>
          <Arrow />
          <div className="flex flex-1 flex-col gap-2">
            {(['popilot', 'support', 'inbox', 'feedback'] as ToolId[]).map((id) => {
              const t = toolOf(id);
              return (
                <div
                  key={id}
                  className="flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 shadow-xs"
                >
                  <ToolIcon tool={t} size={18} />
                  <span className="text-[13.5px] font-medium">{t.name}</span>
                </div>
              );
            })}
            <div className="px-1 text-[12px] text-muted-foreground">
              Chacune a sa base SQLite, une par monde et par génération ; Jalon, le back-office et
              l’analytics aussi.
            </div>
          </div>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <Box tone="plain" icon={Cookie} title="Même origine">
            Un seul cookie, des onglets lisibles par le navigateur de la démo, ni CORS ni cookie
            tiers.
          </Box>
          <Box tone="plain" icon={Zap} title="Cloudflare Workers">
            Un Worker par app, une base SQLite par monde (Durable Objects), le temps réel par
            WebSocket.
          </Box>
        </div>
      </div>
      <div className="flex flex-col gap-3">
        <div className="rounded-2xl border border-success-line bg-success-soft p-4">
          <div className="flex items-center gap-2 font-display text-[16px] font-semibold text-success-ink">
            <RotateCcw className="size-4" aria-hidden />
            Réinitialiser
          </div>
          <p className="mt-1.5 text-[14px] leading-snug text-foreground">
            C’est passer à la génération suivante : chaque app ouvre un objet neuf, amorcé depuis
            l’état « avant ». Tout repart d’un coup, sans rien effacer d’abord.
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4 shadow-card">
          <div className="font-display text-[16px] font-semibold">Plusieurs testeurs à la fois</div>
          <p className="mt-1.5 text-[14px] leading-snug text-secondary-foreground">
            Chacun son monde : vos tests ne se mélangent pas, et le backlog de l’un n’explose pas
            sous ceux des autres.
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4 shadow-card">
          <div className="font-display text-[16px] font-semibold">Déterministe</div>
          <p className="mt-1.5 text-[14px] leading-snug text-secondary-foreground">
            Dates du calendrier de la démo, ordre stable : le même scénario donne les mêmes
            requêtes, donc le rejeu.
          </p>
        </div>
      </div>
    </div>
  ),
  notes: (
    <>
      <p>
        Une seule adresse publique, la passerelle. Elle donne à chaque visiteur son monde : un
        identifiant aléatoire dans un cookie. Derrière, chaque app garde une petite base SQLite par
        monde : si plusieurs personnes de Thiga testent en même temps, chacune a son backlog.
      </p>
      <p>
        Réinitialiser, c’est passer à la génération suivante : toutes les apps rouvrent un objet
        neuf, amorcé depuis l’état « avant ». C’est atomique et ça ne coûte rien à effacer.
      </p>
    </>
  ),
  sources: ['docs/v2/architecture.md § 3 (passerelle), § 4 (monde), § 8 (temps réel)'],
};

// ── 3. The path of a feedback ────────────────────────────────────────────────

function Step({
  by,
  tag,
  title,
  children,
}: {
  by: 'code' | 'ia' | 'po' | 'outil';
  tag?: ReactNode;
  title: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Box tone={by === 'outil' ? 'plain' : by} className="flex-1 px-3 py-2.5">
      <div className="flex items-start justify-between gap-2">
        <span className="font-display text-[14.5px] leading-tight font-semibold tracking-[-0.01em]">
          {title}
        </span>
        <RoleTag by={by} className="h-5 px-1.5 text-[11px]">
          {tag}
        </RoleTag>
      </div>
      {children ? (
        <div className="mt-1 text-[12.5px] leading-snug text-secondary-foreground">{children}</div>
      ) : null}
    </Box>
  );
}

function Lane({ head, sub, children }: { head: ReactNode; sub: ReactNode; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[150px_1fr] items-stretch gap-4">
      <div className="flex flex-col justify-center">
        <div className="font-display text-[15px] leading-tight font-semibold">{head}</div>
        <div className="mt-1 text-[12px] leading-snug text-muted-foreground">{sub}</div>
      </div>
      <div className="flex items-stretch gap-1.5">{children}</div>
    </div>
  );
}

const chemin: SlideDef = {
  id: 'chemin',
  part: 'architecture',
  label: 'Le chemin d’un retour',
  seconds: 75,
  title:
    'Chaque retour suit le même chemin, visible étape par étape : le code vérifie, l’IA lit et rédige, le PO valide.',
  body: () => (
    <div className="flex h-full flex-col gap-3.5">
      <Lane head="L’arrivée" sub="le flux fait foi, le signal réveille">
        <Step by="outil" title="Un outil écrit">
          un ticket, un mail, un commentaire
        </Step>
        <Arrow />
        <Step by="code" title="Son flux de changements">
          dans la même transaction
        </Step>
        <Arrow />
        <Step by="code" title="Signal à POpilot">
          par la passerelle
        </Step>
        <Arrow />
        <Step by="code" title="Boîte d’arrivée">
          lue depuis un curseur, sans doublon
        </Step>
      </Lane>
      <Lane head="À chaque élément" sub="en temps réel, peu cher">
        <Step by="ia" tag="Haiku" title="Lecture">
          une demande ? du bruit ? une consigne cachée ?
        </Step>
        <Arrow />
        <Step by="code" title="Enrichissement">
          compte, plan, ARR, AM, usage, journaux
        </Step>
        <Arrow />
        <Step by="code" title="Demandes mot pour mot">
          sous-chaîne exacte de la source
        </Step>
        <Arrow />
        <Step by="ia" tag="Haiku" title="Groupe et type">
          un groupe existant ou nouveau
        </Step>
      </Lane>
      <Lane head="À N en attente, ou à l’heure" sub="le lot : le travail cher">
        <Step by="ia" tag="Opus" title="Tickets">
          créés ou mis à jour, V1 / V2, coût Claude
        </Step>
        <Arrow />
        <Step by="ia" tag="Opus" title="Repriorisation">
          capacité et équilibre vérifiés par le code
        </Step>
        <Arrow />
        <Step by="ia" tag="Opus" title="Brouillons">
          destinataire choisi par le code ; un mail interne part d’office
        </Step>
        <Arrow />
        <Step by="code" title="« À valider »">
          avant / après expliqué, par groupes
        </Step>
      </Lane>
      <Lane head="Le PO" sub="rien ne s’applique sans lui">
        <Step by="po" title="Valide, ou commente">
          un élément, un groupe ; un commentaire devient une suite
        </Step>
        <Arrow />
        <Step by="code" title="Retour dans l’outil">
          réponse au client sur le ticket ou dans le fil de mail : rien ne part pour de vrai
        </Step>
      </Lane>
      <div className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border pt-3 text-[13.5px] text-secondary-foreground">
        <span className="flex items-center gap-2">
          <RoleTag by="code" /> le code : il calcule, vérifie, décide du destinataire
        </span>
        <span className="flex items-center gap-2">
          <RoleTag by="ia">IA</RoleTag> le modèle : il lit et rédige
        </span>
        <span className="flex items-center gap-2">
          <RoleTag by="po" /> le PO : il valide
        </span>
        <span className="ml-auto text-muted-foreground">
          Chaque étape, en direct au tableau de bord : modèle, durée, coût.
        </span>
      </div>
    </div>
  ),
  notes: (
    <>
      <p>
        Le chemin d’un retour. Quand un outil change, il l’écrit dans son flux, et la passerelle
        réveille POpilot, qui lit ce flux : rien ne se perd même si un signal manque, et l’ordre est
        stable, donc rejouable.
      </p>
      <p>
        À chaque élément, le travail peu cher : Haiku lit, le code enrichit depuis le back-office et
        vérifie que chaque demande est citée mot pour mot, Haiku range dans un groupe. Quand les N
        éléments du test sont lus, le lot : Opus écrit les tickets, repriorise et rédige les
        brouillons ; le code vérifie la capacité du cycle, choisit le destinataire d’un brouillon et
        écrit « À valider ». Chaque étape est diffusée en direct au tableau de bord, avec son
        modèle, sa durée et son coût.
      </p>
    </>
  ),
  sources: [
    'docs/v2/architecture.md § 6 (bus et déclencheurs), § 19 (orchestration)',
    'packages/ai/src/config.ts (modèle de chaque tâche)',
  ],
};

// ── 4. The cost guard and the security ───────────────────────────────────────

const garde: SlideDef = {
  id: 'garde',
  part: 'architecture',
  label: 'Coûts et sécurité',
  seconds: 50,
  title:
    'La clé reste au serveur, chaque appel payant est réservé avant d’être fait, et la démo ne dépasse pas 20 $ par jour.',
  body: () => (
    <div className="grid h-full grid-cols-[1.05fr_1fr] gap-8">
      <div className="flex flex-col gap-4">
        <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
          <Kicker>La garde des coûts, une pour toute la démo</Kicker>
          <div className="mt-5">
            <div className="relative h-4 rounded-full bg-muted">
              <div className="absolute inset-y-0 left-0 w-[60%] rounded-l-full bg-success/70" />
              <div className="absolute inset-y-0 left-[60%] w-[40%] rounded-r-full bg-warning/70" />
              <span className="absolute -top-1.5 left-[60%] h-7 w-0.5 bg-foreground" />
            </div>
            <div className="relative mt-2 h-10 text-[13px]">
              <span className="absolute left-0 text-muted-foreground">0 $</span>
              <span className="absolute left-[60%] -translate-x-1/2 text-center leading-tight">
                <span className="flex items-center gap-1 font-semibold">
                  <BellRing className="size-3.5" aria-hidden />
                  12 $
                </span>
                <span className="text-muted-foreground">mail d’alerte</span>
              </span>
              <span className="absolute right-0 text-right leading-tight">
                <span className="font-semibold">20 $ par jour</span>
                <br />
                <span className="text-muted-foreground">puis rejeu</span>
              </span>
            </div>
          </div>
          <ul className="mt-3 space-y-1.5 text-[14px] leading-snug text-secondary-foreground">
            <li>
              <span className="font-semibold text-foreground">50 $ par semaine</span> au plus, mail
              à 60 %.
            </li>
            <li>
              <span className="font-semibold text-foreground">Avant chaque appel</span>, son prix
              estimé est réservé : deux visiteurs ne prennent pas ensemble les derniers dollars.
            </li>
            <li>
              <span className="font-semibold text-foreground">Au plafond</span>, la démo passe en
              rejeu jusqu’à la fin de la période, et l’écran le dit.
            </li>
          </ul>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
          <Kicker>Ce que coûte la démo</Kicker>
          <div className="mt-3 space-y-2 text-[15px]">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-secondary-foreground">Un scénario préparé, rejoué</span>
              <span className="font-semibold">0 $</span>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-secondary-foreground">Lire une arrivée, en appel réel</span>
              <Fig k="readCostHaiku" className="font-semibold" />
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-secondary-foreground">Un test en direct, en appels réels</span>
              <Fig k="liveTestCost" className="font-semibold" />
            </div>
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-2.5">
        <Box tone="code" icon={FileLock2} title="La clé d’API">
          Un secret du seul Worker de POpilot, jamais dans le navigateur.
        </Box>
        <Box tone="code" icon={KeyRound} title="Le code d’accès">
          Appels réels et génération libre derrière un code ; visite et rejeu ouverts à tous.
        </Box>
        <Box tone="code" icon={ShieldCheck} title="Un retour client est une donnée">
          Une consigne cachée est signalée et sans effet ; les citations sont vérifiées par le code.
        </Box>
        <Box tone="code" icon={Lock} title="Les pages">
          Politique de sécurité stricte, en-têtes internes retirés, chemins internes jamais routés.
        </Box>
      </div>
    </div>
  ),
  notes: (
    <>
      <p>
        L’adresse est publique, donc j’ai borné ce qu’elle peut coûter. La clé reste un secret du
        serveur. Avant chaque appel payant, son prix estimé est réservé auprès d’une garde unique :
        20 dollars par jour, 50 par semaine, un mail à 60 %, puis la démo passe en rejeu, et le dit.
      </p>
      <p>
        Les appels réels sont derrière un code d’accès ; la visite et le rejeu sont ouverts. Et
        comme dans la V1, un texte de client est une donnée, jamais une instruction.
      </p>
    </>
  ),
  sources: [
    'docs/v2/architecture.md § 10 (garde des coûts), § 13 (sécurité)',
    'docs/v2/brief.md § 8',
  ],
};

// ── 5. The PO's Claude Code ──────────────────────────────────────────────────

const MCP_TOOLS: { name: string; writes: boolean }[] = [
  { name: 'list_pending', writes: false },
  { name: 'get_request', writes: false },
  { name: 'list_groups', writes: false },
  { name: 'get_ticket', writes: false },
  { name: 'propose_group', writes: true },
  { name: 'propose_ticket', writes: true },
  { name: 'propose_priority', writes: true },
  { name: 'run_consolidation', writes: true },
];

const claudeCode: SlideDef = {
  id: 'claude-code',
  part: 'architecture',
  label: 'Le Claude Code du PO',
  seconds: 55,
  title: 'Le gros du travail est prévu pour le Claude Code du PO, branché sur POpilot par son MCP.',
  body: () => (
    <div className="flex h-full flex-col gap-4">
      <div className="grid grid-cols-2 gap-4">
        <div className="rounded-2xl border border-border bg-card p-4 shadow-card">
          <div className="flex items-center gap-2.5">
            <IconChip icon={Zap} hue="pilot" />
            <div>
              <div className="font-display text-[17px] font-semibold">POpilot, en temps réel</div>
              <div className="text-[13px] text-muted-foreground">
                par l’API Claude, à chaque retour
              </div>
            </div>
          </div>
          <p className="mt-3 text-[14px] leading-snug text-secondary-foreground">
            Ce qui coûte peu : lire, retrouver le client, citer la demande, la ranger.{' '}
            <span className="text-foreground">
              Environ <Fig k="readCostHaiku" /> par retour.
            </span>
          </p>
        </div>
        <div className="rounded-2xl border border-agent-line bg-card p-4 shadow-card">
          <div className="flex items-center gap-2.5">
            <IconChip icon={Terminal} hue="ink" solid />
            <div>
              <div className="font-display text-[17px] font-semibold">Le Claude Code du PO</div>
              <div className="text-[13px] text-muted-foreground">
                par le MCP de POpilot, à son rythme
              </div>
            </div>
          </div>
          <p className="mt-3 text-[14px] leading-snug text-secondary-foreground">
            Ce qui demande du jugement : regrouper finement, écrire les tickets, reprioriser, la
            revue de la semaine.{' '}
            <span className="text-foreground">Ses propositions arrivent dans « À valider ».</span>
          </p>
        </div>
      </div>
      <div className="overflow-hidden rounded-2xl bg-ink-950 text-ink-100 shadow-card">
        <div className="flex items-center gap-2 border-b border-white/10 px-4 py-2 font-mono text-[11px] tracking-[0.04em] text-pilot-300 uppercase">
          <Terminal className="size-3.5" aria-hidden />
          Brancher son Claude Code, une commande
        </div>
        <pre className="px-4 py-3 font-mono text-[13px] leading-relaxed whitespace-pre-wrap break-all">
          claude mcp add --transport http popilot https://popilot.pages.dev/popilot/mcp --header
          "Authorization: Bearer pp_…"
        </pre>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {MCP_TOOLS.map((t) => (
          <Badge
            key={t.name}
            tone={t.writes ? 'agent' : 'outline'}
            className="h-7 rounded-lg px-2.5 font-mono text-[12.5px]"
          >
            {t.name}
          </Badge>
        ))}
        <span className="text-[13px] text-muted-foreground">
          + les onze outils de lecture du copilote, sur la V2
        </span>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <Box tone="plain" title="Un jeton par monde">
          Montré une fois, révocable ; il n’ouvre que le monde du PO.
        </Box>
        <Box tone="plain" title="Un rythme">
          Trois passes par semaine, et la revue le vendredi.
        </Box>
        <Box tone="po" title="Toujours validé">
          Proposer n’applique rien : le PO valide dans « À valider ».
        </Box>
      </div>
    </div>
  ),
  notes: (
    <>
      <p>
        Le partage du travail que je voulais : POpilot fait en temps réel ce qui coûte peu ; le
        travail cher, regrouper, écrire les tickets, reprioriser, la revue de la semaine, est prévu
        pour le Claude Code du PO, sur son abonnement, qui passe par le MCP de POpilot.
      </p>
      <p>
        Une commande pour le brancher, un jeton qui n’ouvre que son monde. Il lit ce qui attend,
        propose des groupes, des tickets, des priorités : tout arrive dans « À valider », comme les
        propositions de POpilot. Dans la démo en ligne, sans Claude Code branché, POpilot fait ces
        étapes lui-même par l’API, dans les plafonds. Le tuto est dans l’onglet Doc.
      </p>
    </>
  ),
  sources: [
    'docs/v2/brief.md § 7',
    'docs/v2/architecture.md § 12 (MCP et jeton), § 19',
    'docs/v2/brancher-claude-code.md (le tuto, outils du MCP)',
  ],
};

export const ARCHITECTURE: SlideDef[] = [navigateur, monde, chemin, garde, claudeCode];
