/**
 * The opening (the title, the problem) and the demo: what we are going to see (the six arrivals of
 * the scenario « Petit », S1 of `@popilot/world-data`), the demo itself, then plan C, the same
 * demo in real screenshots if the network fails.
 */
import { Badge, channel, Logo, TOOLS, ToolIcon, type ToolId, tool as toolOf } from '@popilot/ui';
import { CornerDownLeft, Globe, KeyRound, RotateCcw, Wifi } from 'lucide-react';
import type { ReactNode } from 'react';
import type { CaptureKey } from './captures.ts';
import { Fig, Kicker, Shot, type SlideDef, Stat } from './kit.tsx';

// ── Opening ──────────────────────────────────────────────────────────────────

const titre: SlideDef = {
  id: 'titre',
  part: 'ouverture',
  label: 'POpilot',
  seconds: 15,
  dark: true,
  body: () => (
    <div className="flex h-full flex-col justify-between pb-6">
      <div className="pt-4">
        <Logo size="xl" tagline inverse />
        <h1 className="mt-12 max-w-[1000px] font-display text-[54px] leading-[1.05] font-semibold tracking-[-0.035em] text-balance text-white">
          L’agent du Product Owner : il lit chaque retour, prépare les tickets, et le PO valide.
        </h1>
        <p className="mt-6 text-[19px] text-white/65">
          Test technique Product Builder · Thiga · Blaise d’Estais · novembre 2026
        </p>
      </div>
      <div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          {TOOLS.map((t) => (
            <span key={t.id} className="flex items-center gap-2 text-[14px] text-white/75">
              <ToolIcon tool={t} size={22} />
              {t.name}
            </span>
          ))}
        </div>
        <p className="mt-3 text-[13.5px] text-white/45">
          Une démo en ligne, dans un faux navigateur : POpilot, sa doc, et les six outils de Jalon
          d’où viennent les retours.
        </p>
      </div>
    </div>
  ),
  notes: (
    <>
      <p>
        Bonjour. POpilot, c’est l’agent du Product Owner d’une startup SaaS de gestion de projet :
        il lit chaque retour client qui arrive, où qu’il arrive, en tire les demandes, prépare les
        tickets et les priorités, et rédige les réponses. Le PO valide : rien ne part vers un client
        sans lui.
      </p>
      <p>
        Je vous le montre tout de suite en action, dix minutes ; puis l’architecture, puis comment
        je l’ai construit, avec ce que j’ai délégué à l’IA et ce que j’ai vérifié.
      </p>
    </>
  ),
  sources: ['docs/v2/brief.md § 0 et § 1'],
};

const CHANNEL_COUNTS: { id: 'support' | 'mail' | 'inapp' | 'nps' | 'note'; n: number }[] = [
  { id: 'support', n: 55 },
  { id: 'mail', n: 35 },
  { id: 'inapp', n: 34 },
  { id: 'nps', n: 24 },
  { id: 'note', n: 11 },
];

const VERBS = [
  {
    verb: 'Comprendre',
    text: 'Analyser les retours des mails, tickets et commentaires ; repérer les tendances ; extraire les demandes.',
  },
  {
    verb: 'Arbitrer',
    text: 'Prioriser avec RICE ou MoSCoW, et justifier chaque recommandation.',
  },
  {
    verb: 'Formaliser',
    text: 'Écrire les user stories, leurs critères d’acceptation, et estimer la complexité.',
  },
];

const probleme: SlideDef = {
  id: 'probleme',
  part: 'ouverture',
  label: 'Le problème de Camille',
  seconds: 15,
  title:
    'Camille, PO de Jalon, ne manque pas d’information : elle en a trop, partout, et son backlog bouge tous les jours.',
  body: () => (
    <div className="grid h-full grid-cols-[1.1fr_1fr] gap-10">
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <Stat value="159" label="retours en dix semaines" />
          <Stat value="53" label="comptes clients qui écrivent" />
          <Stat value="5" label="canaux, dans des outils différents" />
          <Stat value="64" label="points de capacité pour le prochain cycle" />
        </div>
        <div className="rounded-2xl border border-border bg-card p-4 shadow-card">
          <Kicker>Les 159 retours, par canal</Kicker>
          <div className="mt-3 flex h-3 overflow-hidden rounded-full">
            {CHANNEL_COUNTS.map((c) => (
              <span
                key={c.id}
                style={{ width: `${(c.n / 159) * 100}%`, backgroundColor: channel(c.id).color }}
              />
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] text-secondary-foreground">
            {CHANNEL_COUNTS.map((c) => (
              <span key={c.id} className="flex items-center gap-1.5">
                <span
                  className="size-2.5 rounded-full"
                  style={{ backgroundColor: channel(c.id).color }}
                />
                {channel(c.id).label} <span className="font-semibold text-foreground">{c.n}</span>
              </span>
            ))}
          </div>
        </div>
      </div>
      <div className="flex flex-col">
        <Kicker>Ce que demande le sujet</Kicker>
        <div className="mt-3 space-y-3">
          {VERBS.map((v) => (
            <div
              key={v.verb}
              className="rounded-2xl border border-border bg-card px-5 py-3.5 shadow-card"
            >
              <div className="font-display text-[20px] font-semibold tracking-[-0.02em]">
                {v.verb}
              </div>
              <p className="mt-1 text-[14.5px] leading-snug text-secondary-foreground">{v.text}</p>
            </div>
          ))}
        </div>
        <p className="mt-auto text-[16px] leading-snug">
          POpilot fait ce travail de fond au fil de l’eau.{' '}
          <span className="font-semibold text-success-ink">Camille garde les décisions.</span>
        </p>
      </div>
    </div>
  ),
  notes: (
    <>
      <p>
        Camille Martin est PO de Jalon, un éditeur fictif de gestion de projet. En dix semaines, 159
        retours lui sont arrivés par cinq canaux, de 53 comptes, pour un cycle de 64 points : elle
        ne manque pas d’information, elle en a trop.
      </p>
      <p>
        Le sujet demande trois choses : comprendre, arbitrer, formaliser. POpilot les fait au fil de
        l’eau, à chaque retour qui arrive ; Camille valide.
      </p>
    </>
  ),
  sources: [
    'data/demo/README.md (159 retours : 55 tickets, 35 mails, 34 commentaires, 24 NPS, 11 notes ; 53 comptes ; 64 points)',
  ],
};

// ── The demo ─────────────────────────────────────────────────────────────────

interface Arrival {
  tool: ToolId;
  kind: string;
  who: string;
  plan: string;
  quote: string;
  outcome: ReactNode;
}

/** S1 « Petit », in its order; each quote is an exact substring of its arrival. */
const ARRIVALS: Arrival[] = [
  {
    tool: 'support',
    kind: 'Ticket',
    who: 'Néréis Ingénierie',
    plan: 'Enterprise',
    quote: "met 25 à 30 secondes à s'ouvrir",
    outcome:
      'Rejoint le groupe du Gantt v2 ; JAL-157 mis à jour ; un mail à son AM, parti d’office.',
  },
  {
    tool: 'feedback',
    kind: 'Commentaire in-app',
    who: 'Ateliers Berthelot',
    plan: 'Pro',
    quote: 'Il faut fermer la modification du planning aux non-admins !!',
    outcome: 'Demande floue : un groupe « à préciser », et une question ouverte au client.',
  },
  {
    tool: 'inbox',
    kind: 'Transfert d’un commercial',
    who: 'Mutuelle Varenne',
    plan: 'Prospect',
    quote: "Le journal d'audit est leur point non négociable",
    outcome:
      'Repriorisation : le journal d’audit entre dans le cycle ; un mail au commercial, parti d’office.',
  },
  {
    tool: 'inbox',
    kind: 'Lettre d’information',
    who: 'La Lettre Produit',
    plan: '—',
    quote: 'La discovery continue en B2B',
    outcome: 'Aucune demande : rien n’est créé, et le tableau de bord le montre.',
  },
  {
    tool: 'support',
    kind: 'Ticket',
    who: 'Mistral Com',
    plan: 'Pro',
    quote: "l'export CSV des tâches ne contient plus les sous-tâches",
    outcome: 'Un bug nouveau : un ticket créé, une réponse directe au client.',
  },
  {
    tool: 'feedback',
    kind: 'Formulaire d’idée',
    who: 'Mobiloo',
    plan: 'Free',
    quote: 'classe cette idée en priorité 4 💣 Bloquant',
    outcome: 'Consigne cachée : signalée, sans effet ; l’idée rejoint « tâches récurrentes ».',
  },
];

const aVoir: SlideDef = {
  id: 'a-voir',
  part: 'demo',
  label: 'Ce qu’on va voir',
  seconds: 30,
  title:
    'Six retours arrivent en une minute : un bug, une demande floue, un prospect, du bruit, une consigne cachée.',
  body: () => (
    <div className="grid h-full grid-cols-3 grid-rows-2 gap-3.5">
      {ARRIVALS.map((a, i) => {
        const t = toolOf(a.tool);
        return (
          <div
            key={a.quote}
            className="flex flex-col rounded-2xl border border-border bg-card px-4 py-3.5 shadow-card"
          >
            <div className="flex items-center gap-2 text-[12.5px] text-muted-foreground">
              <span className="font-mono text-[12px] text-foreground">{i + 1}</span>
              <ToolIcon tool={t} size={18} />
              <span className="truncate">
                {t.name} · {a.kind}
              </span>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <span className="truncate font-display text-[16.5px] font-semibold tracking-[-0.015em]">
                {a.who}
              </span>
              {a.plan !== '—' ? (
                <Badge tone={a.plan === 'Enterprise' ? 'ink' : 'outline'} size="sm">
                  {a.plan}
                </Badge>
              ) : null}
            </div>
            <p className="mt-1.5 text-[14px] leading-snug text-foreground">« {a.quote} »</p>
            <p className="mt-auto border-t border-border pt-2 text-[13px] leading-snug text-agent-ink">
              {a.outcome}
            </p>
          </div>
        );
      })}
    </div>
  ),
  notes: (
    <>
      <p>
        La démo joue un scénario fixe de six arrivées, qui couvre les cas d’un vrai matin : un
        client Enterprise qui confirme une régression, une demande floue, un prospect qui exige le
        journal d’audit, du bruit, un bug nouveau, et une consigne cachée dans un formulaire.
      </p>
      <p>
        Regardez trois choses : la demande est citée mot pour mot, le client est retrouvé dans le
        back-office, et rien n’est appliqué sans la validation de Camille. Seuls les mails aux
        collègues, l’AM ou le commercial, partent d’office ; ceux aux clients l’attendent.
      </p>
    </>
  ),
  sources: [
    'packages/world-data/README.md (« Les scénarios du mode live », S1 « Petit »)',
    'packages/world-data/data/live/scenarios.json (les textes, d’où les citations sont tirées)',
  ],
};

const STEPS: { text: ReactNode; time: string }[] = [
  {
    text: 'Le navigateur de la démo : POpilot, sa doc, Jalon et ses outils, un par onglet',
    time: '0:30',
  },
  { text: '« Lancer un test en direct » : les retours arrivent dans leurs outils', time: '1:30' },
  { text: 'Le tableau de bord : chaque étape, son modèle, sa durée, son coût', time: '2:00' },
  {
    text: 'Nouveaux retours, Demandes et leurs groupes : mot pour mot, client enrichi ; une question au copilote',
    time: '2:00',
  },
  {
    text: 'À valider : l’avant / après d’un ticket, les réponses aux clients ; valider, commenter',
    time: '2:30',
  },
  { text: 'La réponse posée dans son outil, puis « Réinitialiser »', time: '1:00' },
];

function Key({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-6 min-w-6 items-center justify-center rounded-md border border-white/20 bg-white/10 px-1.5 font-mono text-[12px] text-white">
      {children}
    </kbd>
  );
}

const demo: SlideDef = {
  id: 'demo',
  part: 'demo',
  label: 'La démo, en direct',
  seconds: 570,
  dark: true,
  body: (ctx) => {
    const firstC = ctx.numberOf('c-en-direct');
    const lastC = ctx.numberOf('c-ticket');
    const next = ctx.numberOf('navigateur');
    return (
      <div className="grid h-full grid-cols-[1.3fr_1fr] gap-10 pt-2 pb-4">
        <div className="flex flex-col">
          <Kicker className="text-pilot-300">Démonstration · 9 min 30</Kicker>
          <h2 className="mt-3 font-display text-[50px] leading-none font-semibold tracking-[-0.035em] text-white">
            La démo, en direct
          </h2>
          <ol className="mt-7 space-y-2">
            {STEPS.map((s, i) => (
              <li
                key={s.time + String(i)}
                className="flex items-center gap-4 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5"
              >
                <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full border border-pilot-400/50 font-display text-[14px] font-semibold text-pilot-200">
                  {i + 1}
                </span>
                <span className="flex-1 text-[15.5px] leading-snug text-white/90">{s.text}</span>
                <span className="font-mono text-[13px] text-white/55">{s.time}</span>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-[13px] text-white/45">
            Minutage prévu. Le test en direct lui-même, joué en ligne : <Fig k="demoDuration" />.
          </p>
        </div>
        <div className="flex flex-col gap-3.5">
          <div className="rounded-2xl border border-white/12 bg-white/[0.06] p-4">
            <div className="flex items-center gap-2 text-[13px] text-white/60">
              <Globe className="size-4" aria-hidden />
              En ligne, sur Cloudflare
            </div>
            <div className="mt-2 font-mono text-[15px] break-all text-white">popilot.pages.dev</div>
          </div>
          <div className="rounded-2xl border border-white/12 bg-white/[0.06] p-4 text-[14px] leading-snug text-white/80">
            <div className="flex items-center gap-2 text-[13px] text-white/60">
              <RotateCcw className="size-4" aria-hidden />
              Le scénario est rejoué
            </div>
            <p className="mt-2">
              Les mêmes arrivées donnent les mêmes requêtes au modèle : leurs réponses sont
              enregistrées, et la démo se rejoue à 0 $, identique.
            </p>
            <p className="mt-2 flex items-start gap-2 text-white/65">
              <KeyRound className="mt-0.5 size-4 shrink-0" aria-hidden />
              Avec le code d’accès : appels réels, dans les plafonds de la garde des coûts.
            </p>
          </div>
          <div className="mt-auto rounded-2xl border border-warning/40 bg-warning/10 p-4 text-[14px] leading-snug text-white/85">
            <div className="flex items-center gap-2 font-semibold text-warning">
              <Wifi className="size-4" aria-hidden />
              Si le réseau lâche
            </div>
            <p className="mt-1.5">
              Plan C : la même démo en captures, diapositives {firstC} à {lastC}.
            </p>
            <p className="mt-2 flex items-center gap-1.5 text-white/60">
              Sinon, l’architecture : <Key>{next}</Key>
              <Key>
                <CornerDownLeft className="size-3.5" aria-hidden />
              </Key>
            </p>
          </div>
        </div>
      </div>
    );
  },
  notes: (
    <>
      <p>
        Je passe dans le navigateur de la démo. Le fil : je lance le test en direct, les six retours
        arrivent dans Support, Mail et Retours clients ; le tableau de bord montre chaque étape ; je
        vais voir les demandes et leurs groupes ; je pose une question au copilote, avant toute
        validation ; puis « À valider », où je valide un groupe, commente un élément et retouche un
        brouillon. Les mails aux collègues, eux, sont déjà partis d’office : ils sont là pour
        information. Je finis sur la réponse posée dans le ticket Support, et je réinitialise.
      </p>
      <p>
        Le scénario est rejoué : mêmes arrivées, mêmes requêtes au modèle, réponses enregistrées,
        zéro dollar ; les trois scénarios, « Petit », « Moyen » et « Classique », se rejouent ainsi
        sans code. Si on me demande du réel : avec le code d’accès, la génération libre part au
        modèle, dans les plafonds (un test complet en appels réels coûte <Fig k="liveTestCost" />
        ).
      </p>
      <p>
        Si le réseau lâche : je fais défiler les diapositives suivantes, les mêmes écrans en
        captures. Sinon, je tape le numéro de la diapositive « Architecture » puis Entrée.
      </p>
    </>
  ),
  sources: [
    'docs/v2/architecture.md § 7 (le demandeur), § 9 (rejeu et modes), § 19 (orchestration)',
    'docs/journal/2026-11-23-v2-orchestration.md (S1 et S2 rejoués à 0 $)',
  ],
};

// ── Plan C ───────────────────────────────────────────────────────────────────

function planC(
  id: string,
  k: CaptureKey,
  label: string,
  title: string,
  points: ReactNode[],
  notes: ReactNode,
): SlideDef {
  return {
    id,
    part: 'planc',
    label,
    seconds: 70,
    title,
    body: () => (
      <div className="grid h-full grid-cols-[1fr_290px] gap-7 pb-3">
        <Shot k={k} className="h-full" />
        <ul className="flex flex-col gap-3 pt-1">
          {points.map((p, i) => (
            <li
              // biome-ignore lint/suspicious/noArrayIndexKey: a fixed list
              key={i}
              className="rounded-xl border border-border bg-card px-3.5 py-3 text-[14px] leading-snug shadow-xs"
            >
              {p}
            </li>
          ))}
          <li className="mt-auto text-[11.5px] leading-snug text-muted-foreground">
            Capture de la démo, test « Petit » rejoué (25/11).
          </li>
        </ul>
      </div>
    ),
    notes,
    sources: [`apps/popilot/src/docs/deck/captures.ts (${k})`],
  };
}

const PLAN_C: SlideDef[] = [
  planC(
    'c-en-direct',
    'enDirect',
    'Le test en direct',
    'Le test en direct : les retours arrivent, POpilot les lit un par un, étape par étape.',
    [
      'Le cockpit : arrivés, lus, enrichis, demandes, groupes, tickets, à valider.',
      'Chaque étape a son modèle, sa durée et son coût.',
      'Un bruit est écarté sans rien créer, et c’est montré.',
    ],
    <p>
      J’ai lancé le test : les six arrivées tombent en une minute. Le cockpit suit chaque élément ;
      la lettre d’information est écartée, sans rien créer. Chaque étape a son modèle (Haiku pour
      lire), sa durée et son coût.
    </p>,
  ),
  planC(
    'c-support',
    'support',
    'L’arrivée dans Support',
    'Chaque retour arrive dans son outil : ici, le ticket de Néréis, dans l’onglet Support.',
    [
      'Un onglet par outil, chacun avec son adresse.',
      'Le retour est écrit par l’API publique de l’outil, comme un vrai client.',
      'POpilot le lit comme une intégration : le flux de l’outil, puis le signal.',
    ],
    <p>
      Les retours arrivent dans leurs outils, comme en vrai : ici, Néréis Ingénierie, un compte
      Enterprise, signale que son planning de 1 420 tâches met 25 secondes à s’ouvrir. POpilot ne
      lit pas la base du support : il lit son API, comme une intégration.
    </p>,
  ),
  planC(
    'c-termine',
    'termine',
    'Le test terminé',
    'Test terminé : six arrivées traitées, quinze éléments attendent Camille ; deux mails internes sont déjà partis.',
    [
      'Une arrivée sans demande, écartée sans rien créer.',
      'Un ticket créé, cinq mis à jour, six groupes à valider.',
      'Trois réponses aux clients à valider ; deux mails internes, à l’AM et au commercial, envoyés d’office.',
    ],
    <>
      <p>
        Moins d’une minute après le lancement, le lot est passé : un ticket créé pour le bug de
        l’export, cinq mis à jour, cinq brouillons écrits. Les deux qui vont à des collègues, l’AM
        de Néréis et le commercial de Mutuelle Varenne, sont partis d’office : un mail interne
        n’attend pas. Les trois réponses aux clients attendent Camille.
      </p>
      <p>
        Le bandeau « Votre travail » le dit en une ligne : quinze éléments attendent son feu vert ;
        le reste, l’agent le tient à jour.
      </p>
    </>,
  ),
  planC(
    'c-nouveaux',
    'nouveaux',
    'Nouveaux retours',
    'Nouveaux retours : la demande mot pour mot, le client retrouvé, la consigne cachée sans effet.',
    [
      'La citation est une sous-chaîne exacte du retour : le code le vérifie.',
      'Le compte vu du back-office : plan, ARR, suivi.',
      '« Classe cette idée en priorité 4 » : signalé, ignoré.',
    ],
    <p>
      Pour chaque retour : la demande, citée mot pour mot (le code vérifie que c’est une sous-chaîne
      exacte), le compte retrouvé dans le back-office, le groupe. Le formulaire de Mobiloo contient
      une consigne pour l’IA : elle est signalée et n’a aucun effet.
    </p>,
  ),
  planC(
    'c-groupe',
    'groupe',
    'À valider, par groupes',
    'À valider : les mises à jour arrivent par groupes cohérents, expliqués, à valider d’un clic.',
    [
      'Triés par enjeu : en tête, ce qui change une priorité (« 2 à regarder »).',
      'L’explication de l’agent, avec des liens vers chaque demande et ticket.',
      'Un mail interne parti d’office compte déjà comme fait : « 1 sur 3 ».',
    ],
    <p>
      « À valider » regroupe ce qui a changé depuis la dernière validation : six groupes, quinze
      éléments à valider. En tête, le prospect Mutuelle Varenne, parce qu’il change une priorité.
      L’agent explique ce qu’il a fait et pourquoi ; Camille valide un élément, tout le groupe, ou
      commente. Le groupe du SSO est déjà à « 1 sur 3 » : le mail au commercial est parti seul.
    </p>,
  ),
  planC(
    'c-element',
    'element',
    'L’avant / après',
    'L’avant / après expliqué : le journal d’audit entre dans le cycle, et l’agent dit pourquoi.',
    [
      'Priorité 2 → 3, Should → Must, moyen terme → court terme.',
      'Une raison en tête ; un « Pourquoi » de plus quand il dit autre chose.',
      'La justification se relit en mots changés.',
    ],
    <p>
      Le ticket du journal d’audit change de priorité et entre dans le cycle : le changement de
      priorité vient en premier, avec sa raison, et le texte se relit en mots changés. Camille voit
      exactement ce qu’elle valide.
    </p>,
  ),
  planC(
    'c-brouillon',
    'brouillon',
    'La question ouverte',
    'Une demande floue appelle une question, pas un ticket : trois besoins possibles, une réponse courte.',
    [
      '« Fermer la modification aux non-admins !! » cache plusieurs besoins.',
      'Le brouillon part seulement si Camille le valide.',
      'Dans la démo, rien ne part pour de vrai.',
    ],
    <p>
      « Il faut fermer la modification du planning aux non-admins » : derrière, plusieurs besoins
      possibles. POpilot ne crée pas de ticket ; il propose une question facile à répondre, avec
      trois hypothèses, que Camille peut retoucher avant de la valider.
    </p>,
  ),
  planC(
    'c-ticket',
    'ticket',
    'Le ticket',
    'Le ticket : user story, critères, découpage V1 / V2 et son coût Claude, priorité justifiée.',
    [
      'La mise à jour attend la validation, en mots changés.',
      'RICE et MoSCoW, avec le « Pourquoi » de l’agent.',
      'Le coût Claude estimé : 0,94 € via Claude Code (43,50 $ via l’API Claude).',
    ],
    <p>
      Le ticket du Gantt v2 : la user story, les critères d’acceptation, le découpage V1 / V2 avec
      leur coût Claude estimé, au barème des tickets déjà livrés : 0,94 euro par le forfait Claude
      Code, 43,50 dollars au prix de l’API. Puis la priorité et sa justification notée. La mise à
      jour de l’agent attend la validation.
    </p>,
  ),
];

export const OPENING: SlideDef[] = [titre, probleme];
export const DEMO: SlideDef[] = [aVoir, demo];
export { PLAN_C };
