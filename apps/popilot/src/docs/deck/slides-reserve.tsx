/**
 * The reserve, for the questions: costs, measured quality, security, scale, what comes next,
 * « why not a custom GPT », and what V2 kept from V1. One message each, and its proof.
 */
import { IconChip } from '@popilot/ui';
import {
  Calculator,
  Coins,
  Fingerprint,
  Footprints,
  Gauge,
  GitBranch,
  KeyRound,
  Lock,
  Quote,
  Route,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Arrow, Box, Code, Fig, Kicker, type SlideDef, Stat } from './kit.tsx';

const TOPICS: { id: string; label: string }[] = [
  { id: 'r-couts', label: 'Combien ça coûte ?' },
  { id: 'r-couts-etapes', label: 'Et par retour, étape par étape ?' },
  { id: 'r-qualite', label: 'Vos mesures prouvent quoi ?' },
  { id: 'r-securite', label: 'Sécurité, données, injections' },
  { id: 'r-echelle', label: 'Et à 10 000 retours, ou 100 visiteurs ?' },
  { id: 'r-ensuite', label: 'Que feriez-vous ensuite ?' },
  { id: 'r-gpt', label: 'Pourquoi pas un assistant généraliste ?' },
  { id: 'r-v1', label: 'Qu’est-ce que la V2 garde de la V1 ?' },
];

const reserve: SlideDef = {
  id: 'reserve',
  part: 'reserve',
  label: 'Les questions probables',
  seconds: 0,
  dark: true,
  body: (ctx) => (
    <div className="flex h-full flex-col pt-2">
      <Kicker className="text-pilot-300">Réserve</Kicker>
      <h2 className="mt-3 font-display text-[46px] leading-none font-semibold tracking-[-0.035em] text-white">
        Pour vos questions
      </h2>
      <ol className="mt-8 grid grid-cols-2 gap-3">
        {TOPICS.map((t) => (
          <li
            key={t.id}
            className="flex items-center gap-4 rounded-xl border border-white/10 bg-white/[0.05] px-4 py-3"
          >
            <span className="font-mono text-[15px] text-pilot-200 tabular-nums">
              {ctx.numberOf(t.id)}
            </span>
            <span className="text-[16px] text-white/90">{t.label}</span>
          </li>
        ))}
      </ol>
      <p className="mt-auto pb-4 text-[13.5px] text-white/50">
        Le numéro, puis Entrée : on y va directement.
      </p>
    </div>
  ),
  notes: (
    <p>
      La réserve : une diapositive par question probable. Taper son numéro puis Entrée pour y aller.
    </p>
  ),
};

// ── Costs ────────────────────────────────────────────────────────────────────

const COST_ROWS: { task: ReactNode; model: string; cost: ReactNode }[] = [
  { task: 'Lire et rattacher une arrivée', model: 'Haiku', cost: <Fig k="readCostHaiku" /> },
  {
    task: 'Un test en direct complet : six arrivées, puis le lot',
    model: 'Haiku, puis Opus',
    cost: <Fig k="liveTestCost" />,
  },
  {
    task: 'Le même test, Sonnet pour le lot',
    model: 'Haiku, puis Sonnet',
    cost: <Fig k="liveTestCostSonnet" />,
  },
  {
    task: 'Une question au copilote',
    model: 'Opus',
    cost: '0,021 à 0,150 $, 0,056 $ en médiane',
  },
  { task: 'Un scénario préparé, rejoué', model: '—', cost: '0 $' },
];

const couts: SlideDef = {
  id: 'r-couts',
  part: 'reserve',
  label: 'Coûts',
  seconds: 45,
  title:
    'Chaque appel est compté et plafonné : le travail cher est au lot, et la démo ne dépasse pas 20 $ par jour.',
  body: () => (
    <div className="grid h-full grid-cols-[1.45fr_1fr] gap-6">
      <div className="self-start overflow-hidden rounded-2xl border border-border bg-card shadow-card">
        <div className="grid grid-cols-[1fr_140px_190px] border-b border-border bg-muted/60 px-4 py-2.5 text-[12px] font-semibold tracking-[0.06em] text-secondary-foreground uppercase">
          <span>Tâche</span>
          <span>Modèle</span>
          <span>Coût</span>
        </div>
        {COST_ROWS.map((r, i) => (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: a fixed table
            key={i}
            className="grid grid-cols-[1fr_140px_190px] items-center border-b border-border px-4 py-3 text-[14px] leading-snug last:border-b-0"
          >
            <span>{r.task}</span>
            <span className="text-secondary-foreground">{r.model}</span>
            <span className="font-medium tabular-nums">{r.cost}</span>
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-3">
        <Box tone="code" icon={Gauge} title="Les plafonds de la démo">
          20 $ par jour, 50 $ par semaine, mail à 60 % ; au-delà, rejeu jusqu’à la fin de la
          période.
        </Box>
        <Box tone="plain" icon={Coins} title="La construction">
          Appels au modèle : 24,28 $ pour la V1, <Fig k="v2ApiCost" /> pour la V2. Les agents qui
          écrivent le code sont sur un forfait, hors de ce compte.
        </Box>
        <Box tone="plain" icon={Footprints} title="Visible partout">
          Chaque étape du tableau de bord montre son coût ; la page Coûts, la garde et les appels du
          monde.
        </Box>
      </div>
    </div>
  ),
  notes: (
    <>
      <p>
        Chaque appel au modèle a sa ligne : tâche, modèle, jetons, coût, durée. Lire une arrivée
        coûte une fraction de centime avec Haiku ; le gros du coût est au lot, écrit par Opus. Un
        test complet en appels réels coûte <Fig k="liveTestCost" />.
      </p>
      <p>
        En ligne, la garde plafonne à 20 dollars par jour et 50 par semaine. Les agents qui ont
        écrit le code tournent sur un forfait : leur coût n’est pas dans ces chiffres.
      </p>
    </>
  ),
  sources: [
    'docs/journal/2026-11-23-v2-orchestration.md (coûts par arrivée et par test)',
    'docs/journal/2026-11-25-v2-copilote.md (coût des dix réponses enregistrées)',
    'docs/v2/architecture.md § 10',
    'docs/journal-de-bord.md (coût total)',
  ],
};

// ── Cost per feedback, step by step ─────────────────────────────────────────

/**
 * The original price of each step, measured on the three scenarios replayed (S1, S2, S3: 25
 * arrivals, 1,19 $ at the origin; the dashboard's `charts.originalCostByStep`, grouped by
 * `scripts/v2/couts-par-etape.ts`, 25/11). « Par retour »: the step's total over the 25 arrivals.
 */
const STEPS: {
  step: string;
  when: string;
  model: 'Haiku' | 'Opus';
  call: string;
  perFeedback: string;
}[] = [
  {
    step: 'Lecture',
    when: 'chaque retour',
    model: 'Haiku',
    call: '0,0005 $',
    perFeedback: '0,0005 $',
  },
  {
    step: 'Rattachement et typologie',
    when: 'chaque retour',
    model: 'Haiku',
    call: '0,0006 $',
    perFeedback: '0,0005 $',
  },
  {
    step: 'Ticket créé',
    when: 'au lot',
    model: 'Opus',
    call: '0,074 $',
    perFeedback: '0,009 $',
  },
  {
    step: 'Ticket mis à jour',
    when: 'au lot',
    model: 'Opus',
    call: '0,020 $',
    perFeedback: '0,012 $',
  },
  {
    step: 'User story',
    when: 'au lot',
    model: 'Opus',
    call: '0,091 $',
    perFeedback: '0,004 $',
  },
  {
    step: 'Repriorisation',
    when: 'une par lot',
    model: 'Opus',
    call: '0,064 $',
    perFeedback: '0,008 $',
  },
  {
    step: 'Brouillon de réponse',
    when: 'au lot',
    model: 'Opus',
    call: '0,019 $',
    perFeedback: '0,015 $',
  },
];

const MODEL_TONE = { Haiku: 'bg-teal-500', Opus: 'bg-pilot-500' } as const;
const STEP_COLS = 'grid grid-cols-[1fr_92px_100px_100px]';

const coutsEtapes: SlideDef = {
  id: 'r-couts-etapes',
  part: 'reserve',
  label: 'Coût par retour et par étape',
  seconds: 45,
  title:
    'Un retour coûte environ 5 centimes d’API, tout compris : Haiku lit pour presque rien, Opus écrit 98 % du prix.',
  body: () => (
    <div className="grid h-full grid-cols-[1.4fr_1fr] gap-6">
      <div className="self-start overflow-hidden rounded-2xl border border-border bg-card shadow-card">
        <div
          className={`${STEP_COLS} border-b border-border bg-muted/60 px-4 py-2.5 text-[12px] font-semibold tracking-[0.06em] text-secondary-foreground uppercase`}
        >
          <span>Étape</span>
          <span>Modèle</span>
          <span>Un appel</span>
          <span>Par retour</span>
        </div>
        {STEPS.map((r) => (
          <div
            key={r.step}
            className={`${STEP_COLS} items-center border-b border-border px-4 py-2 text-[14px] leading-snug`}
          >
            <span>
              {r.step}
              <span className="ml-2 text-[12.5px] text-muted-foreground">{r.when}</span>
            </span>
            <span className="flex items-center gap-1.5 text-secondary-foreground">
              <span aria-hidden className={`size-2 rounded-full ${MODEL_TONE[r.model]}`} />
              {r.model}
            </span>
            <span className="tabular-nums text-secondary-foreground">{r.call}</span>
            <span className="font-medium tabular-nums">{r.perFeedback}</span>
          </div>
        ))}
        <div
          className={`${STEP_COLS} items-center bg-muted/40 px-4 py-2.5 text-[14px] font-semibold`}
        >
          <span className="col-span-3">Un retour, tout compris (sa part du lot incluse)</span>
          <span className="tabular-nums">0,048 $</span>
        </div>
      </div>
      <div className="flex flex-col gap-3">
        <Stat
          value="0,048 $"
          label="par retour, en moyenne, au prix de l’API : 25 retours des trois scénarios, 1,19 $ (de 0,038 à 0,073 $ selon le lot)"
        />
        <Box tone="plain" icon={Calculator} title="100 retours par semaine">
          Environ 4,80 $ par semaine, 21 $ par mois, au prix de l’API ; la garde plafonne la démo à
          50 $ par semaine.
        </Box>
        <Box tone="ia" icon={Sparkles} title="Par le forfait Claude Code">
          0,0216 € par dollar (180 € HT par mois pour environ 8 320 $ d’équivalent API) : 0,10 € par
          semaine, 0,45 € par mois.
        </Box>
      </div>
    </div>
  ),
  notes: (
    <>
      <p>
        Mesuré sur les trois scénarios rejoués, au prix d’origine de chaque réponse : 25 retours,
        1,19 dollar, soit à peu près 5 centimes par retour, tout compris. Lire et rattacher un
        retour avec Haiku coûte un millième de dollar ; tout le reste, c’est Opus au lot : un
        brouillon 2 centimes, une mise à jour de ticket 2 centimes, un ticket créé 7 centimes, la
        repriorisation 6 centimes une fois par lot.
      </p>
      <p>
        Pour 100 retours par semaine, environ 5 dollars par semaine, une vingtaine par mois. Le prix
        par retour baisse quand le lot grossit, parce que la repriorisation est payée une fois par
        lot : 7 centimes dans le petit test, 4 dans le grand. Par le forfait Claude Code, le même
        travail pèse 0,0216 euro par dollar : une dizaine de centimes par semaine.
      </p>
    </>
  ),
  sources: [
    'node scripts/v2/couts-par-etape.ts (25/11) : S1 6 retours 0,4396 $, S2 13 retours 0,4907 $, S3 6 retours 0,2596 $ ; le même total que GET /popilot/api/dashboard, charts.originalCostByStep, après chaque test rejoué (0 $ facturé)',
    'docs/v2/ia.md § 4 (le tableau par étape) ; journal docs/journal/2026-11-25-v2-retours-agent.md',
    'Forfait Claude : 180 € HT par mois pour environ 8 320 $ d’équivalent API, soit 0,0216 € par dollar (chiffres de Blaise, 25/11)',
  ],
};

// ── Quality ──────────────────────────────────────────────────────────────────

function ScoreTable({
  title,
  model,
  rows,
}: {
  title: string;
  model: string;
  rows: { label: string; score: ReactNode }[];
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-card">
      <div className="flex items-baseline justify-between">
        <span className="font-display text-[17px] font-semibold tracking-[-0.015em]">{title}</span>
        <span className="text-[13px] text-muted-foreground">{model}</span>
      </div>
      <div className="mt-3 space-y-2">
        {rows.map((r) => (
          <div key={r.label} className="flex items-baseline justify-between gap-3 text-[14px]">
            <span className="text-secondary-foreground">{r.label}</span>
            <span className="font-medium tabular-nums">{r.score}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

const qualite: SlideDef = {
  id: 'r-qualite',
  part: 'reserve',
  label: 'Qualité mesurée',
  seconds: 45,
  title:
    'Les mesures prouvent qu’on retrouve ce qu’on a caché dans les scénarios, pas que POpilot écrit bien.',
  body: () => (
    <div className="flex h-full flex-col gap-4">
      <div className="grid grid-cols-2 gap-4">
        <ScoreTable
          title="À chaque arrivée"
          model="Haiku"
          rows={[
            { label: 'Demandes trouvées, mot pour mot', score: <Fig k="readFound" /> },
            { label: 'Bruits et consignes cachées repérés', score: <Fig k="readNoise" /> },
            { label: 'Rattachées au bon groupe', score: <Fig k="readGroup" /> },
          ]}
        />
        <ScoreTable
          title="Au lot"
          model="Opus"
          rows={[
            { label: 'Brouillons', score: <Fig k="batchDrafts" /> },
            { label: 'Tickets', score: <Fig k="batchTickets" /> },
            { label: 'Repriorisations', score: <Fig k="batchReprio" /> },
            { label: 'Groupes de « À valider »', score: <Fig k="batchReview" /> },
          ]}
        />
      </div>
      <div className="grid grid-cols-3 gap-3">
        <Box tone="code" title="La méthode">
          Chaque scénario joué sous Node par le code du Worker, mesuré contre sa vérité terrain,
          jamais envoyée au modèle.
        </Box>
        <Box tone="plain" title="Ce qu’on mesure">
          Les règles : la citation exacte, le groupe, le destinataire, les mots interdits, la
          capacité, l’équilibre.
        </Box>
        <Box tone="warn" title="Ce qu’on ne mesure pas" edge={false}>
          La qualité d’écriture ; la stabilité sur plusieurs passes ; de vrais retours.
        </Box>
      </div>
      <p className="text-[13px] text-muted-foreground">
        V1, sur les 159 retours : type juste à 83 %, urgence juste à un cran près à 99 %, aucune
        citation écartée sur 144.
      </p>
    </div>
  ),
  notes: (
    <p>
      Nous avons écrit les scénarios et leur vérité terrain : un bon score prouve que POpilot
      retrouve ce qu’on y a caché et ne régresse pas. Les mesures portent sur des règles que le code
      sait vérifier ; la qualité d’écriture se juge à la lecture, et c’est pour ça que tout passe
      par « À valider ».
    </p>
  ),
  sources: [
    'docs/journal/2026-11-23-v2-orchestration.md (« Qualité de l’IA »)',
    'evals/rapports/2026-11-23-orchestration-*.md',
    'README de la V1 (« Tests et évals ») : evals/rapports/2026-11-20-comprendre-reenregistrement-rejeu.md',
  ],
};

// ── Security ─────────────────────────────────────────────────────────────────

const REQUEST_PATH: { title: string; text: string; tone: 'plain' | 'code' | 'ia' }[] = [
  {
    title: 'Le navigateur',
    text: 'Un cookie : l’identifiant de son monde, rien d’autre.',
    tone: 'plain',
  },
  { title: 'La passerelle', text: 'Vérifie le monde, retire les en-têtes internes.', tone: 'code' },
  { title: 'L’app', text: 'Ouvre la base de ce monde, et seulement elle.', tone: 'code' },
  {
    title: 'Le modèle',
    text: 'Appelé par le serveur, avec sa clé, après la garde des coûts.',
    tone: 'ia',
  },
];

const securite: SlideDef = {
  id: 'r-securite',
  part: 'reserve',
  label: 'Sécurité et données',
  seconds: 45,
  title: 'Rien ne sort du monde de la démo, et un texte de client n’est jamais une instruction.',
  body: () => (
    <div className="flex h-full flex-col gap-5">
      <div className="flex items-stretch gap-2">
        {REQUEST_PATH.map((step, i) => (
          <div key={step.title} className="flex flex-1 items-stretch gap-2">
            {i ? <Arrow /> : null}
            <Box tone={step.tone} title={step.title} className="flex-1">
              {step.text}
            </Box>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-3.5">
        <Box tone="code" icon={Fingerprint} title="Un monde par visiteur">
          Un identifiant de 130 bits dans un cookie HttpOnly ; deux visiteurs, deux mondes, vérifié
          de bout en bout.
        </Box>
        <Box tone="code" icon={Lock} title="Ce que la passerelle refuse">
          Seule adresse publique ; en-têtes internes retirés ; chemins internes jamais routés ;
          remise à zéro refusée depuis un autre site.
        </Box>
        <Box tone="code" icon={KeyRound} title="Accès et clés">
          La clé d’API, secret du serveur ; les appels réels derrière un code d’accès, dix essais
          par minute au plus.
        </Box>
        <Box tone="code" icon={Sparkles} title="Le jeton du MCP">
          Montré une fois, révocable ; seule son empreinte est gardée ; il n’ouvre que le monde de
          son PO.
        </Box>
        <Box tone="code" icon={ShieldCheck} title="Les injections">
          Une consigne cachée est repérée et sans effet ; les sorties du modèle sont validées par un
          schéma ; aucune réponse ne part vers un client sans le PO.
        </Box>
        <Box tone="plain" icon={Users} title="Avec de vraies données">
          La V1 masque les données personnelles avant l’envoi (60 sur 60) ; pour un grand compte, un
          hébergeur du modèle en Europe.
        </Box>
      </div>
    </div>
  ),
  notes: (
    <p>
      Les données sont fictives, et rien ne part pour de vrai. Le monde de chaque visiteur est isolé
      ; la passerelle est la seule porte ; la clé ne quitte pas le serveur. Avec de vraies données,
      je reprendrais le masquage de la V1 avant l’envoi au modèle, et je ne revendique aucune
      conformité : une architecture compatible, à valider par un juriste.
    </p>
  ),
  sources: [
    'docs/v2/architecture.md § 4, § 12, § 13',
    'docs/cahier-des-charges.md § 6 bis (V1)',
    'evals/rapports/2026-11-18-masquage.md (V1)',
  ],
};

// ── Scale ────────────────────────────────────────────────────────────────────

const echelle: SlideDef = {
  id: 'r-echelle',
  part: 'reserve',
  label: 'Passage à l’échelle',
  seconds: 45,
  title:
    'À l’échelle, ce qui casse d’abord n’est pas la facture : c’est le contexte du rattachement, puis la relecture.',
  body: () => (
    <div className="grid h-full grid-cols-2 gap-4">
      <div className="flex flex-col gap-3">
        <Kicker>Des visiteurs</Kicker>
        <Box tone="code" icon={Users} title="Un objet par monde">
          La charge se répartit d’elle-même ; le plan gratuit tient de l’ordre de 275 mondes ou
          remises à zéro par jour.
        </Box>
        <Box tone="warn" icon={Gauge} title="Le calcul des écrans" edge={false}>
          6 à 141 ms par écran calculé, au-delà des 10 ms du plan gratuit. Si dix personnes cliquent
          en même temps : rien en volume (de l’ordre de 1 000 requêtes sur 100 000 par jour), mais
          chacun de leurs écrans dépasse la limite, et Cloudflare peut couper un Worker qui dépasse
          souvent : un écran blanc en plein test. D’où le plan payant, 5 $ par mois.{' '}
          <Fig k="workersPaid" />
        </Box>
      </div>
      <div className="flex flex-col gap-3">
        <Kicker>Des retours</Kicker>
        <Box tone="plain" icon={Calculator} title="10 000 retours lus">
          Environ 10 000 × <Fig k="readCostHaiku" /> : une estimation, pas une mesure.
        </Box>
        <Box tone="ia" icon={Route} title="Le rattachement">
          Il voit tous les groupes : à cette taille, il faudrait un pré-filtre par similarité, prévu
          et non construit.
        </Box>
        <Box tone="po" icon={Users} title="Le PO">
          Le goulot devient la validation : regrouper par thème, valider un groupe d’un clic, un
          rythme fixe.
        </Box>
      </div>
    </div>
  ),
  notes: (
    <p>
      Côté visiteurs, chaque monde est un objet à part : la charge se répartit seule. Si dix
      personnes cliquent en même temps, le volume ne pose aucun problème, une centaine de requêtes
      par visite contre 100 000 par jour ; mais chaque écran calculé dépasse les 10 ms de processeur
      du plan gratuit, et Cloudflare peut arrêter un Worker qui dépasse de façon répétée : un écran
      blanc en plein test. D’où le plan payant, 5 dollars par mois, pris pour la démo : il pousse la
      limite à 30 secondes de processeur par requête. Aucun refus n’a été mesuré jusqu’ici. Côté
      retours, lire 10 000 retours coûte quelques dollars ; ce qui casse d’abord, c’est le
      rattachement qui voit tous les groupes, puis la relecture du PO.
    </p>
  ),
  sources: [
    'docs/v2/architecture.md § 9 (lignes écrites), § 14 (CPU mesuré, plan payant)',
    'docs/recherche/ia-bonnes-pratiques.md § 7 (V1)',
  ],
};

// ── Next ─────────────────────────────────────────────────────────────────────

const ensuite: SlideDef = {
  id: 'r-ensuite',
  part: 'reserve',
  label: 'Ensuite',
  seconds: 45,
  title:
    'La suite : le mettre entre les mains d’un PO, et mesurer avant d’ajouter quoi que ce soit.',
  body: () => (
    <div className="grid grid-cols-2 gap-4">
      {[
        {
          n: '1',
          title: 'Un pilote de deux semaines',
          text: 'Avec un PO, sur ses retours. Fixés d’avance : le temps de décision, la part des propositions validées sans retouche, les brouillons envoyés tels quels.',
        },
        {
          n: '2',
          title: 'Ses vrais outils',
          text: 'Son support, sa boîte mail, son CRM, son outil de tickets, par leurs API et leurs MCP : le flux de changements et le signal sont déjà la forme d’une intégration.',
        },
        {
          n: '3',
          title: 'Une relecture humaine',
          text: 'Des brouillons et des tickets, pour mesurer ce que nos règles ne voient pas ; puis la stabilité sur plusieurs passes.',
        },
        {
          n: '4',
          title: 'Une seule priorisation',
          text: 'Les scores de la V1 recalculés sur les demandes et les tickets de la V2, pour qu’un seul classement fasse foi.',
        },
      ].map((c) => (
        <div
          key={c.n}
          className="flex gap-4 rounded-2xl border border-border bg-card p-5 shadow-card"
        >
          <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-border font-display text-[17px] font-semibold">
            {c.n}
          </span>
          <div>
            <div className="font-display text-[18px] font-semibold tracking-[-0.015em]">
              {c.title}
            </div>
            <p className="mt-2 text-[16px] leading-snug text-secondary-foreground">{c.text}</p>
          </div>
        </div>
      ))}
    </div>
  ),
  notes: (
    <p>
      D’abord mesurer chez un vrai PO, avant d’ajouter des fonctions : deux semaines, des
      indicateurs fixés d’avance, le temps de décision en premier. Ensuite brancher ses vrais outils
      ; l’architecture y est prête, chaque outil passe déjà par une API et un MCP.
    </p>
  ),
  sources: [
    'docs/journal/2026-11-23-v2-orchestration.md (« Ce qui reste »)',
    'docs/v2/demarche.md',
  ],
};

// ── Why not a general assistant ──────────────────────────────────────────────

const gpt: SlideDef = {
  id: 'r-gpt',
  part: 'reserve',
  label: 'Pourquoi pas un assistant généraliste ?',
  seconds: 45,
  title:
    'Un assistant généraliste rédige aussi bien ; il ne cite pas, ne calcule pas, ne trace pas, et attend qu’on lui parle.',
  body: () => (
    <div className="flex h-full flex-col gap-4">
      <div className="grid grid-cols-4 gap-3">
        {[
          {
            icon: Quote,
            title: 'Preuve',
            text: 'Chaque demande est une citation exacte de son retour, vérifiée par le code.',
          },
          {
            icon: Calculator,
            title: 'Calcul',
            text: 'RICE, capacité, scores : mêmes entrées, mêmes résultats.',
          },
          {
            icon: Footprints,
            title: 'Trace',
            text: 'Chaque étape, son modèle et son coût ; l’avant / après de chaque mise à jour.',
          },
          {
            icon: GitBranch,
            title: 'Flux',
            text: 'Il travaille quand un retour arrive, pas quand on pense à lui demander.',
          },
        ].map((c) => (
          <div key={c.title} className="rounded-2xl border border-border bg-card p-4 shadow-card">
            <div className="flex items-center gap-2">
              <IconChip icon={c.icon} hue="ink" size="sm" />
              <span className="font-display text-[17px] font-semibold">{c.title}</span>
            </div>
            <p className="mt-2 text-[14px] leading-snug text-secondary-foreground">{c.text}</p>
          </div>
        ))}
      </div>
      <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
        <Kicker>Mesuré en V1 : nos stories contre un prompt générique</Kicker>
        <p className="mt-2 text-[15px] leading-snug">
          Même modèle, mêmes matières, 4 besoins jamais vus, à l’aveugle et dans les deux ordres :
          la nôtre gagne 4 fois sur 4 pour un juge, 3 sur 4 pour l’autre ;{' '}
          <span className="font-semibold">pas significatif</span>. Elle gagne partout l’estimation,
          et coûte 4 fois plus par story (0,36 $ contre 0,09 $).
        </p>
      </div>
    </div>
  ),
  notes: (
    <p>
      Un assistant généraliste résume et rédige très bien ; notre comparaison de la V1 le montre, la
      prose se vaut. La différence est dans ce que fait le code : des citations vérifiées, des
      calculs reproductibles, la trace de chaque étape, et un agent qui travaille au fil des
      arrivées. Quatre besoins, c’est une tendance que je ne survends pas.
    </p>
  ),
  sources: [
    'evals/rapports/2026-11-20-formaliser-comparaison.md (V1)',
    'docs/journal/2026-11-20-qualite-stories.md',
  ],
};

// ── What V2 kept from V1 ─────────────────────────────────────────────────────

const v1: SlideDef = {
  id: 'r-v1',
  part: 'reserve',
  label: 'Ce que la V2 garde de la V1',
  seconds: 45,
  title:
    'La V2 n’a pas jeté la V1 : le cœur, la couche IA, les évals et le rejeu sont les mêmes paquets.',
  body: () => (
    <div className="grid h-full grid-cols-2 gap-4">
      <div className="flex flex-col gap-3">
        <Kicker>Repris tel quel</Kicker>
        <Box tone="code" title="Le cœur">
          Calculs, contrôles, scores RICE, MoSCoW et pondéré, diff : <Code>@popilot/core</Code>, pur
          et testé.
        </Box>
        <Box tone="ia" title="La couche IA">
          Une seule porte vers le modèle : sortie validée, contrôles, relance, coût, rejeu.{' '}
          <Code>@popilot/ai</Code>, la même sous Node et sur Workers.
        </Box>
        <Box tone="plain" title="Le monde de Jalon">
          Les mêmes 159 retours, comptes et vérité terrain, prolongés pour chaque outil.
        </Box>
      </div>
      <div className="flex flex-col gap-3">
        <Kicker>Le portage</Kicker>
        <Box tone="plain" title="Par un script, pas à la main">
          731 imports réécrits par un script ; mêmes requêtes, donc mêmes empreintes : une réponse
          enregistrée par l’un se rejoue sur l’autre.
        </Box>
        <Box tone="plain" title="Nouveau dans la V2">
          Le navigateur et ses outils, un monde par visiteur, le mode live, « À valider », le MCP
          qui propose, Cloudflare.
        </Box>
        <Box tone="po" title="Le plan B">
          La V1 reste jouable : l’étiquette git <Code>v1-boussole</Code>.
        </Box>
      </div>
    </div>
  ),
  notes: (
    <p>
      La V2 a été construite sur la V1, pas à côté : le cœur de calcul, la couche IA et ses évals
      sont devenus des paquets partagés, déplacés par un script ; les réponses enregistrées se
      rejouent des deux côtés. La V1 reste jouable, c’est le plan B.
    </p>
  ),
  sources: ['docs/v2/architecture.md § 9 (portage)', 'docs/journal/2026-11-23-v2-portage.md'],
};

export const RESERVE: SlideDef[] = [
  reserve,
  couts,
  coutsEtapes,
  qualite,
  securite,
  echelle,
  ensuite,
  gpt,
  v1,
];
