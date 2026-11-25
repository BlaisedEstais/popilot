/**
 * The approach (the path from V1 to V2, who did what, the model choices measured), the limits,
 * and the conclusion. What is said of Blaise is what is established in the repository: his
 * annotated subject, his feedback of 23/11, his two challenges of Haiku, his budgets.
 */
import { Badge, IconChip, Logo } from '@popilot/ui';
import {
  CircleCheck,
  CircleSlash,
  Compass,
  FlaskConical,
  MessageSquareQuote,
  Rocket,
  TriangleAlert,
  Wrench,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Fig, type SlideDef } from './kit.tsx';

// ── 1. The path ──────────────────────────────────────────────────────────────

function Milestone({
  date,
  title,
  children,
  tone = 'plain',
}: {
  date: string;
  title: ReactNode;
  children: ReactNode;
  tone?: 'plain' | 'turn' | 'now';
}) {
  return (
    <div className="relative flex flex-1 flex-col">
      <div className="flex items-center gap-2">
        <span
          className={
            tone === 'turn'
              ? 'size-3.5 rounded-full bg-warning ring-4 ring-warning-soft'
              : tone === 'now'
                ? 'size-3.5 rounded-full bg-pilot-500 ring-4 ring-pilot-100'
                : 'size-3.5 rounded-full bg-ink-700 ring-4 ring-ink-100'
          }
        />
        <span className="font-mono text-[12.5px] text-muted-foreground">{date}</span>
      </div>
      <div
        className={
          tone === 'turn'
            ? 'mt-3 flex-1 rounded-2xl border border-warning-line bg-warning-soft p-4'
            : 'mt-3 flex-1 rounded-2xl border border-border bg-card p-4 shadow-card'
        }
      >
        <div className="font-display text-[17px] leading-tight font-semibold tracking-[-0.015em]">
          {title}
        </div>
        <div className="mt-2 space-y-1.5 text-[13.5px] leading-snug text-secondary-foreground">
          {children}
        </div>
      </div>
    </div>
  );
}

const CHANGES: { what: string; before: string; after: string }[] = [
  { what: 'Le nom', before: 'Boussole', after: 'POpilot' },
  { what: 'Le design', before: 'un outil interne', after: 'un cockpit, des cartes, des panneaux' },
  { what: 'La démo', before: 'une appli', after: 'un navigateur, sept outils, le mode live' },
  { what: 'En ligne', before: 'non', after: 'Cloudflare, un monde par visiteur' },
];

const chemin: SlideDef = {
  id: 'demarche-chemin',
  part: 'demarche',
  label: 'De la V1 à la V2',
  seconds: 50,
  title:
    'Deux versions en une semaine : la V1 a tenu le sujet, la V2 tient le cahier que j’avais écrit.',
  body: () => (
    <div className="flex h-full flex-col">
      <div className="relative flex gap-4">
        <span aria-hidden className="absolute top-[6px] right-2 left-2 h-px bg-border" />
        <Milestone date="18/11" title="Le sujet, et mes notes">
          <p>
            Reçu le soir. J’écris mes exigences en marge : un navigateur à onglets, une démo en
            ligne, le mode live.
          </p>
        </Milestone>
        <Milestone date="18 → 20/11" title="V1, « Boussole »">
          <p>
            Vingt chantiers d’agents en deux jours : les trois blocs, des évals, une démo rejouable.
          </p>
          <p>24,28 $ d’appels au modèle.</p>
        </Milestone>
        <Milestone date="23/11" title="Mon retour sur la V1" tone="turn">
          <p>
            Le nom ne va pas. Le design ne fait pas rêver. Il manque le navigateur à onglets, et la
            démo n’est pas en ligne.
          </p>
          <p className="font-medium text-foreground">
            La cause : les agents n’avaient pas lu mes annotations.
          </p>
        </Milestone>
        <Milestone date="23 → 24/11" title="V2, « POpilot »" tone="now">
          <p>Un cahier V2 qui reprend mes annotations une à une et fait foi.</p>
          <p>
            <Fig k="v2Chantiers" /> chantiers en trois vagues, sur Cloudflare ; le cœur de la V1
            réutilisé.
          </p>
          <p>
            Une revue par un agent qui joue votre jury : 13/20, puis 16/20 après les corrections.
          </p>
        </Milestone>
      </div>
      <div className="mt-5">
        <div className="text-[12px] font-semibold tracking-[0.1em] text-muted-foreground uppercase">
          Ce qui a changé
        </div>
        <div className="mt-2 grid grid-cols-4 gap-3">
          {CHANGES.map((c) => (
            <div
              key={c.what}
              className="rounded-xl border border-border bg-card px-4 py-2.5 shadow-xs"
            >
              <div className="text-[12.5px] font-semibold text-muted-foreground">{c.what}</div>
              <div className="mt-1 text-[14px] leading-snug">
                <span className="text-muted-foreground line-through decoration-ink-300">
                  {c.before}
                </span>{' '}
                → <span className="font-medium">{c.after}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="mt-auto flex items-center gap-3 rounded-2xl border border-border bg-card px-5 py-3.5 shadow-card">
        <IconChip icon={Compass} hue="ink" />
        <p className="text-[15px] leading-snug">
          <span className="font-semibold">Ce que j’en retiens :</span> le contexte donné aux agents
          est la première chose à vérifier. Chaque chantier de la V2 coche, dans son journal, les
          exigences du cahier qu’il couvre, et dit pourquoi il a laissé les autres.
        </p>
      </div>
    </div>
  ),
  notes: (
    <>
      <p>
        J’ai reçu le sujet le 18 au soir, et je l’ai annoté. La V1, Boussole, a été construite en
        deux jours par vingt chantiers d’agents : elle couvrait le sujet, avec des évals et une démo
        rejouable.
      </p>
      <p>
        Le 23, je l’ai regardée en entier et je l’ai rejetée sur l’expérience ; mes mots, à l’époque
        : « horrible comme design », « il est où le browser avec plusieurs onglets ? », « la démo
        doit être sur Cloudflare » ; et le nom ne m’allait pas. La cause : mes annotations du sujet
        n’avaient jamais été passées aux agents.
      </p>
      <p>
        D’où la V2 : un cahier qui reprend mes annotations une à une et qui fait foi, que chaque
        chantier coche ; le cœur de la V1, ses pipelines et ses évals réutilisés. Et, comme pour la
        V1, une revue par un agent qui joue votre jury, sur la démo en ligne : 13/20 le 24 au soir,
        cinq défauts bloquants, répartis entre les chantiers pour être corrigés ; la note après
        corrections : <Fig k="juryAfter" />.
      </p>
    </>
  ),
  sources: [
    'docs/v2/brief.md (le brief de Blaise : ses exigences et le retour du 23/11)',
    'docs/revues/2026-11-24-jury-v2.md (la revue jury de la V2)',
    'docs/journal-de-bord.md (18/11 → 24/11)',
    'docs/v2/demarche.md',
  ],
};

// ── 2. Who did what ──────────────────────────────────────────────────────────

const ROWS: { what: string; ai: ReactNode; me: ReactNode; check: ReactNode }[] = [
  {
    what: 'Cadrage',
    ai: 'Le découpage en chantiers, leurs consignes, le cahier V2 rédigé d’après mes annotations.',
    me: 'Le sujet annoté, le but, les règles : rien vers l’extérieur, des brouillons d’abord.',
    check: 'Le cahier fait foi ; chaque chantier coche ses exigences.',
  },
  {
    what: 'Produit',
    ai: 'Les écrans, le design system, les données de démo, les règles des brouillons.',
    me: 'Le retour du 23/11 : le nom, le design, le navigateur, Cloudflare.',
    check: 'Chaque écran regardé en capture avant d’être dit fini.',
  },
  {
    what: 'Code',
    ai: 'Tout le code, en TypeScript strict.',
    me: 'Je ne l’ai pas relu ligne à ligne.',
    check: (
      <>
        <Fig k="tests" /> tests ; <Fig k="smokeChecks" /> vérifications de bout en bout sur
        l’adresse en ligne.
      </>
    ),
  },
  {
    what: 'Modèles',
    ai: 'Les évals, les comparaisons, les rapports.',
    me: '« Haiku, sûr de la qualité ? », deux fois ; Opus pour ce que lisent les clients.',
    check: 'Une règle de décision écrite avant la mesure ; la vérité jamais envoyée au modèle.',
  },
  {
    what: 'Budget',
    ai: 'Chaque appel compté et chiffré.',
    me: '30 $ pour la V1, 30 à 60 $ pour la V2 ; en ligne, 20 $ par jour au plus.',
    check: 'Le journal des coûts, la garde de la démo.',
  },
  {
    what: 'Revue',
    ai: 'Un agent joue votre jury sur la démo en ligne, sans toucher au code.',
    me: '—',
    check: (
      <>
        13/20, puis <Fig k="juryAfter" /> après les corrections
      </>
    ),
  },
];

const quiAFait: SlideDef = {
  id: 'qui-a-fait',
  part: 'demarche',
  label: 'Délégué, vérifié',
  seconds: 45,
  title:
    'Les agents ont écrit le code ; j’ai fixé le cadre, contesté des choix, et le code vérifie le reste.',
  body: () => (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
      <div className="grid grid-cols-[120px_1fr_1fr_1fr] border-b border-border bg-muted/60 text-[12.5px] font-semibold tracking-[0.06em] text-secondary-foreground uppercase">
        <div className="px-4 py-2.5" />
        <div className="flex items-center gap-2 px-4 py-2.5">
          <span className="size-2 rounded-full bg-agent" />
          Les agents (Claude Code)
        </div>
        <div className="flex items-center gap-2 px-4 py-2.5">
          <span className="size-2 rounded-full bg-success" />
          Moi
        </div>
        <div className="flex items-center gap-2 px-4 py-2.5">
          <span className="size-2 rounded-full bg-ink-500" />
          Le contrôle
        </div>
      </div>
      {ROWS.map((r) => (
        <div
          key={r.what}
          className="grid grid-cols-[120px_1fr_1fr_1fr] border-b border-border text-[14px] leading-snug last:border-b-0"
        >
          <div className="px-4 py-3 font-display text-[15px] font-semibold">{r.what}</div>
          <div className="px-4 py-3 text-secondary-foreground">{r.ai}</div>
          <div className="px-4 py-3 text-foreground">{r.me}</div>
          <div className="px-4 py-3 text-secondary-foreground">{r.check}</div>
        </div>
      ))}
    </div>
  ),
  notes: (
    <>
      <p>
        Le code est écrit par des agents, et je ne le cache pas : c’est le métier de Product Builder
        tel que vous le décrivez. Une session Claude Code orchestre : elle découpe en chantiers,
        écrit leurs consignes, lance les agents, relit et fusionne.
      </p>
      <p>
        Ma part : le sujet annoté, le but et les règles ; le retour qui a fait la V2 ; deux remises
        en cause du modèle de lecture, qui ont déclenché des mesures ; les budgets. Je n’ai pas relu
        le code ligne à ligne : ce sont les types, les tests, les vérifications en ligne et les
        évals qui le contrôlent, et une revue par un agent qui joue votre jury, sur la démo en ligne
        : 13/20, dont cinq défauts bloquants, puis corrigés par les chantiers : la seconde revue met
        16/20.
      </p>
    </>
  ),
  sources: [
    'docs/v2/demarche.md (§ « Qui a fait quoi »)',
    'docs/chantiers/ (les consignes des chantiers)',
    'docs/v2/brief.md § 8 (les budgets de Blaise, 23/11)',
  ],
};

// ── 3. Three obstacles, three solutions ──────────────────────────────────────

const OBSTACLES: { obstacle: ReactNode; solution: ReactNode; result: ReactNode }[] = [
  {
    obstacle:
      'Le rejeu casse dès qu’une donnée lue par un prompt change : la réponse enregistrée ne se retrouve plus. En ligne, des arrivées traitées dans le désordre faisaient le même effet.',
    solution:
      'Un ordre imposé aux chantiers : les données d’abord, le réenregistrement en dernier. POpilot traite les arrivées une à une, dans l’ordre où elles arrivent.',
    result: '86 réponses sur 86 rejouées, à 0 $ ; les trois scénarios sans erreur en ligne.',
  },
  {
    obstacle:
      'Le calcul des écrans dépasse les 10 ms de processeur du plan gratuit de Cloudflare (6 à 141 ms). Et le Mac qui construit n’a que deux cœurs, pour quatre chantiers en parallèle.',
    solution:
      'Une étape par alarme, au plus un appel au modèle. Un verrou commun à tout travail lourd (tests, build, navigateur de test) : un seul à la fois.',
    result: 'Aucun refus mesuré en ligne ; le plan payant (5 $ par mois) pris pour la démo.',
  },
  {
    obstacle:
      'Un agent qui joue votre jury, hors du chemin prévu, met 13/20 : 37 défauts, dont cinq bloquants.',
    solution:
      'Les défauts répartis entre quatre chantiers, dans un ordre : le contrat d’API d’abord, le réenregistrement en dernier ; chaque correction vérifiée en ligne.',
    result: (
      <>
        <Fig k="juryAfter" /> à la seconde revue : 29 défauts réglés, 7 en partie.
      </>
    ),
  },
];

const obstacles: SlideDef = {
  id: 'obstacles',
  part: 'demarche',
  label: 'Obstacles',
  seconds: 60,
  title: 'Trois obstacles, et ce qui les a levés.',
  body: () => (
    <div className="flex h-full flex-col gap-2.5">
      <div className="grid grid-cols-[1.15fr_1.15fr_0.8fr] gap-4 px-5 text-[12.5px] font-semibold tracking-[0.08em] text-muted-foreground uppercase">
        <span className="flex items-center gap-2">
          <TriangleAlert className="size-4 text-warning-ink" aria-hidden />
          Obstacle
        </span>
        <span className="flex items-center gap-2">
          <Wrench className="size-4 text-agent-ink" aria-hidden />
          Solution
        </span>
        <span className="flex items-center gap-2">
          <CircleCheck className="size-4 text-success-ink" aria-hidden />
          Résultat
        </span>
      </div>
      {OBSTACLES.map((o, i) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: a fixed list
          key={i}
          className="grid flex-1 grid-cols-[1.15fr_1.15fr_0.8fr] items-center gap-4 rounded-2xl border border-border bg-card px-5 py-3 shadow-card"
        >
          <p className="text-[14.5px] leading-snug font-medium">{o.obstacle}</p>
          <p className="text-[14px] leading-snug text-secondary-foreground">{o.solution}</p>
          <p className="text-[14px] leading-snug font-medium text-success-ink">{o.result}</p>
        </div>
      ))}
    </div>
  ),
  notes: (
    <>
      <p>
        Trois obstacles. Le premier, le rejeu : une réponse enregistrée se retrouve par l’empreinte
        de sa requête ; si une donnée lue par un prompt change, elle ne se retrouve plus. D’où un
        ordre imposé aux chantiers, les données d’abord et le réenregistrement en dernier, et des
        arrivées traitées une à une, dans l’ordre. Résultat : tout se rejoue, à zéro dollar.
      </p>
      <p>
        Le deuxième, la machine : le calcul des écrans dépasse la limite de processeur du plan
        gratuit de Cloudflare, et mon Mac n’a que deux cœurs pour quatre chantiers. Une étape par
        alarme en ligne, un verrou pour les travaux lourds en local. Le troisième, la revue jury :
        13 sur 20, 37 défauts répartis entre quatre chantiers ; la seconde revue met 16 sur 20.
      </p>
    </>
  ),
  sources: [
    'docs/chantiers/v2-vague-3-corrections.md (« L’ordre des données et du rejeu »)',
    'docs/journal/2026-11-23-v2-orchestration.md (les corrections de concurrence)',
    'docs/journal/2026-11-25-v2-finitions.md (86 réponses sur 86 rejouées, après le réenregistrement des finitions)',
    'docs/v2/architecture.md § 14 (le CPU mesuré) ; scripts/lourd.sh (le verrou)',
    'docs/revues/2026-11-24-jury-v2.md et docs/revues/2026-11-25-jury-v2-bis.md',
  ],
};

// ── 4. Haiku challenged, the measure decides ─────────────────────────────────

function Measure({
  when,
  task,
  sample,
  rows,
  note,
  verdict,
}: {
  when: string;
  task: string;
  sample: ReactNode;
  rows: { label: ReactNode; haiku: ReactNode; opus: ReactNode }[];
  note?: ReactNode;
  verdict: ReactNode;
}) {
  return (
    <div className="flex flex-col rounded-2xl border border-border bg-card p-4 shadow-card">
      <div className="flex items-center gap-2">
        <Badge tone="outline" size="md">
          {when}
        </Badge>
        <span className="font-display text-[17px] font-semibold tracking-[-0.015em]">{task}</span>
      </div>
      <div className="mt-1 text-[13px] text-muted-foreground">{sample}</div>
      <div className="mt-4 grid grid-cols-[1fr_auto_auto] gap-x-6 gap-y-2.5 text-[16px]">
        <span />
        <span className="text-[12px] font-semibold text-muted-foreground uppercase">Haiku</span>
        <span className="text-[12px] font-semibold text-muted-foreground uppercase">Opus</span>
        {rows.map((r, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a fixed table
          <div key={i} className="contents">
            <span className="text-secondary-foreground">{r.label}</span>
            <span className="font-semibold tabular-nums">{r.haiku}</span>
            <span className="tabular-nums">{r.opus}</span>
          </div>
        ))}
      </div>
      {note ? (
        <p className="mt-4 text-[13.5px] leading-snug text-muted-foreground">{note}</p>
      ) : null}
      <div className="mt-auto flex items-start gap-2 border-t border-border pt-3 text-[15px] leading-snug">
        <CircleCheck className="mt-0.5 size-4 shrink-0 text-success-ink" aria-hidden />
        <span>{verdict}</span>
      </div>
    </div>
  );
}

const haiku: SlideDef = {
  id: 'haiku',
  part: 'demarche',
  label: 'Haiku contesté, mesuré',
  seconds: 45,
  title:
    'J’ai contesté Haiku deux fois ; deux fois la mesure l’a gardé pour lire, et Opus écrit ce que lisent les clients.',
  body: () => (
    <div className="flex h-full flex-col gap-4">
      <div className="grid grid-cols-2 gap-4">
        <Measure
          when="V1 · 20/11"
          task="Lire un retour client"
          sample="79 retours jamais vus pendant la mise au point, règle de décision écrite avant"
          rows={[
            { label: 'Type juste', haiku: '82 %', opus: '87 %' },
            { label: 'Urgence juste', haiku: '73 %', opus: '73 %' },
            { label: 'Prix par retour', haiku: '1', opus: '23 fois plus' },
          ]}
          note="Sonnet, mesuré aussi : meilleur sur rien, pour 12 fois le prix."
          verdict="Haiku gardé : l’écart sur le type est dans le bruit (p = 0,22)."
        />
        <Measure
          when="V2 · 24/11"
          task="Lire et rattacher une arrivée"
          sample={
            <>
              <Fig k="readSample" /> des scénarios, contre leur vérité terrain
            </>
          }
          rows={[
            { label: 'Demandes trouvées', haiku: <Fig k="readFound" />, opus: 'idem' },
            { label: 'Bruits et consignes', haiku: <Fig k="readNoise" />, opus: 'idem' },
            { label: 'Bon groupe', haiku: <Fig k="readGroup" />, opus: 'idem' },
            {
              label: 'Prix par arrivée',
              haiku: <Fig k="readCostHaiku" />,
              opus: <Fig k="readCostOpus" />,
            },
          ]}
          note="La consigne resserrée : une question sur la date d’un correctif n’est pas une demande de plus."
          verdict="Haiku gardé, après une consigne resserrée."
        />
      </div>
      <div className="flex items-start gap-3 rounded-2xl border border-agent-line bg-agent-soft px-5 py-3.5">
        <FlaskConical className="mt-0.5 size-5 shrink-0 text-agent-ink" aria-hidden />
        <p className="text-[14.5px] leading-snug">
          <span className="font-semibold">Le lot (tickets, priorités, brouillons) :</span> Sonnet
          obtient <Fig k="sonnetBatch" />. Opus reste : nos mesures notent les règles, pas
          l’écriture, et ces textes partent chez les clients et dans l’équipe.
        </p>
      </div>
    </div>
  ),
  notes: (
    <>
      <p>
        Deux fois, j’ai demandé si Haiku, le plus petit modèle, suffisait pour lire les retours.
        Deux fois, la réponse est venue d’une mesure, pas d’une opinion. Dans la V1, sur 79 retours
        jamais vus, Opus ne lisait pas mieux au-delà du bruit, pour 23 fois le prix. Dans la V2,
        après une consigne resserrée, Haiku trouve ce qu’Opus trouve sur nos scénarios, pour
        beaucoup moins cher.
      </p>
      <p>
        Pour le lot, Sonnet égale Opus sur nos mesures. J’ai gardé Opus : nos mesures notent la
        structure et les règles, pas la qualité d’écriture, et ces brouillons partent chez des
        clients. Passer à Sonnet, c’est une ligne de configuration par tâche.
      </p>
    </>
  ),
  sources: [
    'docs/journal/2026-11-20-qualite-comprendre.md § 5 et § 6 (V1)',
    'docs/journal/2026-11-23-v2-orchestration.md (« Qualité de l’IA »)',
    'packages/ai/src/config.ts (le modèle de chaque tâche, et pourquoi)',
  ],
};

// ── 5. The limits ────────────────────────────────────────────────────────────

const LIMITS: { not: ReactNode; bound: ReactNode }[] = [
  {
    not: 'Les données et leur vérité terrain sont écrites par nous.',
    bound:
      'La vérité n’est jamais envoyée au modèle ; pour la lecture, un scénario sert de témoin, jamais vu pendant la mise au point.',
  },
  {
    not: 'Aucun vrai PO ne l’a essayé ; le temps gagné n’est pas mesuré.',
    bound: 'C’est la première mesure d’un pilote, fixée d’avance.',
  },
  {
    not: 'Nos mesures notent la structure et les règles, pas la qualité d’écriture.',
    bound:
      'Rien ne part vers un client sans validation ; une relecture humaine des brouillons est la suite.',
  },
  {
    not: (
      <>
        De petits échantillons (<Fig k="readSample" />
        ), une passe par configuration.
      </>
    ),
    bound: 'Une tendance, pas une preuve : je ne la présente pas autrement.',
  },
  {
    not: 'Rien n’est branché sur de vrais outils : le monde est fictif.',
    bound:
      'Chaque outil passe déjà par une API et un MCP : brancher un vrai outil, c’est changer l’adresse.',
  },
];

const limites: SlideDef = {
  id: 'limites',
  part: 'demarche',
  label: 'Les limites',
  seconds: 40,
  title: 'Ce qui n’est pas prouvé, dit avant que vous le demandiez.',
  body: () => (
    <div className="flex h-full flex-col gap-2.5">
      <div className="grid grid-cols-2 gap-4 px-1 text-[12.5px] font-semibold tracking-[0.08em] text-muted-foreground uppercase">
        <span className="flex items-center gap-2">
          <CircleSlash className="size-4 text-danger-ink" aria-hidden />
          Pas prouvé
        </span>
        <span className="flex items-center gap-2">
          <CircleCheck className="size-4 text-success-ink" aria-hidden />
          Ce qui le borne
        </span>
      </div>
      {LIMITS.map((l, i) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: a fixed list
          key={i}
          className="grid flex-1 grid-cols-2 items-center gap-4 rounded-2xl border border-border bg-card px-5 py-3 shadow-card"
        >
          <p className="text-[15px] leading-snug font-medium">{l.not}</p>
          <p className="text-[14.5px] leading-snug text-secondary-foreground">{l.bound}</p>
        </div>
      ))}
    </div>
  ),
  notes: (
    <>
      <p>
        Les limites, avant que vous ne les cherchiez. Les données et la vérité terrain sont les
        nôtres : un bon score prouve qu’on retrouve ce qu’on a caché, pas que ça marche sur de vrais
        retours. Personne n’a encore utilisé POpilot comme PO, et je n’ai pas mesuré le temps gagné.
      </p>
      <p>
        Nos mesures vérifient des règles (le bon destinataire, les mots interdits, la capacité), pas
        la qualité de l’écriture ; c’est pour ça que rien ne part vers un client sans validation
        (seuls les mails internes, aux collègues, partent d’office). Et les échantillons sont petits
        : une tendance, pas une preuve.
      </p>
    </>
  ),
  sources: [
    'docs/v2/demarche.md (§ « Limites »)',
    'docs/journal/2026-11-23-v2-orchestration.md (« Ce qui reste »)',
  ],
};

// ── Conclusion ───────────────────────────────────────────────────────────────

const conclusion: SlideDef = {
  id: 'conclusion',
  part: 'conclusion',
  label: 'Conclusion',
  seconds: 30,
  dark: true,
  body: () => (
    <div className="flex h-full flex-col pt-2 pb-5">
      <Logo size="lg" inverse />
      <div className="flex flex-1 flex-col justify-center">
        <h2 className="max-w-[1000px] font-display text-[54px] leading-[1.05] font-semibold tracking-[-0.035em] text-white">
          POpilot prépare la décision ; le PO la prend.
        </h2>
        <div className="mt-10 grid grid-cols-3 gap-4">
          {[
            {
              icon: CircleCheck,
              title: 'Il fait',
              text: 'Lire chaque retour, citer la demande mot pour mot, retrouver le client, proposer tickets et priorités, rédiger les réponses.',
            },
            {
              icon: CircleSlash,
              title: 'Il ne fait pas',
              text: 'Décider, ni répondre à un client : tout passe par « À valider » ; seuls les mails internes partent d’office.',
            },
            {
              icon: Rocket,
              title: 'Ensuite',
              text: 'Un pilote de deux semaines avec un PO, en mesurant d’abord le temps de décision ; puis ses vrais outils, par leurs API.',
            },
          ].map((c) => (
            <div key={c.title} className="rounded-2xl border border-white/12 bg-white/[0.06] p-5">
              <div className="flex items-center gap-2 font-display text-[18px] font-semibold text-white">
                <c.icon className="size-5 text-pilot-300" aria-hidden />
                {c.title}
              </div>
              <p className="mt-2 text-[15.5px] leading-snug text-white/75">{c.text}</p>
            </div>
          ))}
        </div>
      </div>
      <div className="flex items-end justify-between">
        <p className="flex items-center gap-2 font-display text-[24px] font-semibold text-white">
          <MessageSquareQuote className="size-6 text-pilot-300" aria-hidden />
          Merci. Vos questions.
        </p>
        <p className="font-mono text-[14px] text-white/55">popilot.pages.dev</p>
      </div>
    </div>
  ),
  notes: (
    <>
      <p>
        POpilot prépare la décision et la rend défendable ; il ne la prend pas, et ne répond à aucun
        client sans le PO : seuls les mails aux collègues partent d’office. Ce que je ferais ensuite
        : un pilote de deux semaines avec un PO, sur ses propres retours, avec des indicateurs fixés
        d’avance, le temps de décision d’abord ; puis ses vrais outils, par leurs API.
      </p>
      <p>Merci. Je prends vos questions.</p>
    </>
  ),
};

export const DEMARCHE: SlideDef[] = [chemin, quiAFait, obstacles, haiku, limites];
export const CONCLUSION: SlideDef[] = [conclusion];
