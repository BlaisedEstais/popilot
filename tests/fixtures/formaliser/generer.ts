/**
 * Builds the dev dataset of the « Formaliser » block (`jeu.json`) from the real demo files of
 * `data/demo/`: the feedbacks of three needs (the Gantt v2 regression, SSO SAML, sharing progress
 * with clients), their texts copied as they are, the quotes chosen by hand as exact substrings,
 * and the annotations of `verite-terrain.json` for the analyses. It stands in for the outputs of
 * the « Comprendre » block until they exist; it is never the demo state.
 *
 *   node tests/fixtures/formaliser/generer.ts && npx biome format --write tests/fixtures/formaliser/jeu.json
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { FeedbackAnalysisSchema, FeedbackSchema } from '@popilot/core/feedback.ts';
import { GroundTruthSchema } from '@popilot/core/ground-truth.ts';
import type { NeedSchema } from '@popilot/core/need.ts';
import type { z } from 'zod';

// Input types: fields that another block adds later with a default stay optional here.
type FeedbackIn = z.input<typeof FeedbackSchema>;
type AnalysisIn = z.input<typeof FeedbackAnalysisSchema>;
type NeedIn = z.input<typeof NeedSchema>;

import { WorkspaceSchema } from '@popilot/core/workspace.ts';

const DEMO = path.resolve('data/demo');
const OUT = path.resolve('tests/fixtures/formaliser/jeu.json');

/** A request picked by hand in a feedback. */
interface Pick {
  sourceId: string;
  quote: string;
  statement: string;
}

/** The three needs of the dataset and their requests. */
const NEEDS: Array<{
  id: string;
  label: string;
  description: string;
  area: string;
  backlogId: string | null;
  picks: Pick[];
}> = [
  {
    id: 'N-901',
    label: 'Gantt v2 : lenteurs, gels et plantages sur les gros plannings',
    description:
      'Depuis la sortie du Gantt v2, les plannings de plusieurs centaines à plusieurs milliers de tâches mettent de longues secondes à s’ouvrir, figent le navigateur au glisser-déposer ou le font planter ; le correctif 2.0.1 ne règle pas les gros plannings.',
    area: 'gantt',
    backlogId: null,
    picks: [
      {
        sourceId: 'c-1070',
        quote: "le nouveau gantt met 15 sec à s'afficher sur notre planning atelier (600 tâches)",
        statement: 'Afficher le Gantt v2 aussi vite qu’avant sur un planning de 600 tâches',
      },
      {
        sourceId: '48253',
        quote:
          'le planning du chantier "Lyon Part-Dieu - Tour B" (2 870 tâches) ne s\'ouvre plus : la page reste blanche pendant plus d\'une minute, puis Chrome affiche "Cette page ne répond pas"',
        statement: 'Ouvrir un planning de 2 870 tâches dans le Gantt v2',
      },
      {
        sourceId: '48258',
        quote:
          "nos plannings d'affaires (800 à 1 200 tâches) mettent 30 à 40 secondes à s'afficher et chaque déplacement de barre prend plusieurs secondes",
        statement: 'Afficher et manipuler les plannings de 800 à 1 200 tâches sans attente',
      },
      {
        sourceId: 'mail-031.eml',
        quote:
          "les plannings de plus de 1 500 tâches mettent plus d'une minute à s'ouvrir, quand ils s'ouvrent, et le navigateur se fige dès qu'on déplace une barre",
        statement:
          'Rendre le Gantt v2 utilisable sur les plannings de plus de 1 500 tâches, ou revenir à l’ancienne version en attendant',
      },
      {
        sourceId: '48262',
        quote:
          'our programme plans (around 2,400 tasks) take over a minute to load in the Gantt view and Chrome regularly crashes with an "Out of Memory" error when we zoom out to the full timeline',
        statement:
          'Charger un planning de 2 400 tâches et zoomer sur toute la période sans plantage',
      },
      {
        sourceId: '48263',
        quote:
          'le Gantt v2 est très lent et quand je fais glisser une barre, elle revient à sa place au bout de quelques secondes sans enregistrer le changement',
        statement: 'Enregistrer le déplacement d’une barre sur un planning de 1 100 tâches',
      },
      {
        sourceId: 'c-1079',
        quote: "ça rame à mort sur nos gros chantiers 😡 remettez l'ancien !!",
        statement: 'Retrouver des performances correctes sur les gros chantiers, ou l’ancien Gantt',
      },
      {
        sourceId: '48268',
        quote:
          "Le planning \"Plateforme P8 - industrialisation\" (2 400 tâches) met toujours plus d'une minute à s'ouvrir, et le navigateur plante dès qu'on zoome.",
        statement: 'Corriger la lenteur des gros plannings, que le correctif 2.0.1 n’a pas réglée',
      },
      {
        sourceId: 'nps-0222',
        quote: 'Depuis le nouveau Gantt tout est lent sur nos gros chantiers',
        statement: 'Retrouver un Gantt utilisable sur les gros chantiers',
      },
      {
        sourceId: 'mail-034.eml',
        quote:
          'notre planning "Médiathèque Jules-Verne" (environ 900 tâches) met une vingtaine de secondes à s\'afficher et le défilement est saccadé. Même après la mise à jour d\'hier.',
        statement: 'Afficher un planning de 900 tâches sans attente ni saccades',
      },
      {
        sourceId: 'note-11',
        quote: "Programme P8 (2 400 tâches) bloqué depuis le Gantt v2, la 2.0.1 n'a rien changé.",
        statement: 'Débloquer le programme P8 de Solvane, condition du renouvellement',
      },
      {
        sourceId: '48272',
        quote:
          'Planning "Écoquartier Confluence - îlot C" (1 950 tâches) bloqué depuis hier soir, page figée.',
        statement: 'Ouvrir un planning de 1 950 tâches avant la réunion de chantier',
      },
      {
        sourceId: 'c-1082',
        quote:
          'toujours très lent même après votre correctif, on a perdu 2h ce matin en revue de planning',
        statement: 'Corriger la lenteur qui persiste après le correctif',
      },
      {
        sourceId: 'nps-0224',
        quote: 'Le nouveau Gantt est inutilisable sur nos plannings de plus de 1 000 tâches.',
        statement: 'Rendre le Gantt utilisable au-delà de 1 000 tâches',
      },
      {
        sourceId: '48276',
        quote:
          "l'onglet Gantt fait planter Firefox sur notre planning de production de fin d'année (environ 650 tâches). Sur Chrome il finit par s'afficher au bout de 20 secondes.",
        statement: 'Ne plus faire planter Firefox sur un planning de 650 tâches',
      },
    ],
  },
  {
    id: 'N-902',
    label: 'Connexion unique SSO (SAML)',
    description:
      'Se connecter à Jalon avec l’annuaire de l’entreprise (Entra ID, Okta, Google Workspace) en SAML 2.0, et pouvoir interdire la connexion par mot de passe : un prérequis de sécurité des grands comptes et des prospects Enterprise.',
    area: 'admin-securite',
    backlogId: 'JAL-134',
    picks: [
      {
        sourceId: 'note-01',
        quote:
          "2 prérequis bloquants dans leur questionnaire sécurité : SSO SAML via Entra ID + journal d'audit exportable (exigence DORA, ils sont régis par l'ACPR)",
        statement: 'SSO SAML via Entra ID, prérequis de sécurité de Mutuelle Varenne',
      },
      {
        sourceId: 'mail-006.eml',
        quote:
          'nous ne pourrons pas ouvrir Jalon à nos trois filiales sans authentification SAML 2.0 via notre Entra ID',
        statement: 'Authentification SAML 2.0 via Entra ID avant l’extension aux filiales',
      },
      {
        sourceId: 'note-02',
        quote:
          'Extension aux 3 filiales = +250 sièges, ≈ 86 k€ ARR en plus. Conditionnée au SSO SAML (Entra ID) + journal des connexions exportable.',
        statement: 'SSO SAML (Entra ID), condition de l’extension de Keralis',
      },
      {
        sourceId: 'nps-0206',
        quote: 'pas de SSO : nos 220 utilisateurs gèrent un mot de passe de plus, et la DSI tique.',
        statement: 'Se connecter avec le SSO de l’entreprise',
      },
      {
        sourceId: 'note-05',
        quote:
          'Point dur : Wrike a SSO + SCIM, nous non. Le DSI : « sans SSO on ne peut même pas lancer le pilote ».',
        statement: 'SSO pour lancer le pilote de Teknéo',
      },
      {
        sourceId: '48200',
        quote: "Où se trouvent l'URL des métadonnées SAML et l'identifiant d'entité de Jalon ?",
        statement: 'Paramétrer Jalon dans Entra ID en SAML',
      },
      {
        sourceId: 'mail-024.eml',
        quote:
          'à partir du 30 juin 2027, toute application SaaS utilisée par plus de 50 collaborateurs devra passer par notre SSO (Entra ID, en SAML ou OIDC). Les applications non conformes seront retirées du catalogue groupe.',
        statement: 'SSO Entra ID (SAML ou OIDC) avant le 30 juin 2027',
      },
      {
        sourceId: 'note-10',
        quote: "authentification via l'annuaire de la ville (SAML)",
        statement: 'Authentification SAML par l’annuaire de la ville (appel d’offres)',
      },
      {
        sourceId: 'mail-027.eml',
        quote: 'sans engagement daté sur le SSO, Jalon ne sera pas retenu.',
        statement: 'Un engagement daté sur le SSO avant le comité d’architecture',
      },
    ],
  },
  {
    id: 'N-903',
    label: 'Partager l’avancement d’un projet avec ses clients',
    description:
      'Montrer l’avancement à des personnes sans compte Jalon (client, maître d’ouvrage, élus) : export PDF propre d’un tableau de bord ou du planning, impression lisible, récapitulatif envoyé automatiquement, lien ou page en lecture seule.',
    area: 'rapports',
    backlogId: 'JAL-118',
    picks: [
      {
        sourceId: 'mail-002.eml',
        quote:
          "Aujourd'hui je fais des captures d'écran du tableau de bord que je colle dans un PowerPoint... c'est long, et pas très pro quand le client reçoit ça.",
        statement:
          'Exporter un tableau de bord en PDF, avec le logo, pour le point d’avancement client',
      },
      {
        sourceId: '48126',
        quote:
          "Pour les réunions de chantier, nous imprimons le planning en A3 pour le maître d'ouvrage.",
        statement: 'Imprimer ou exporter proprement le planning pour le maître d’ouvrage',
      },
      {
        sourceId: 'c-1013',
        quote:
          "ce serait top de pouvoir envoyer un lien au client pour qu'il voie l'avancement de son site sans devoir lui créer un compte",
        statement: 'Envoyer au client un lien pour suivre l’avancement, sans compte',
      },
      {
        sourceId: 'nps-0203',
        quote:
          "Il manque un vrai reporting client : on fait des captures d'écran du Kanban pour nos comptes rendus hebdo.",
        statement: 'Un reporting client à la place des captures d’écran',
      },
      {
        sourceId: '48161',
        quote:
          "Le maître d'ouvrage du chantier de la résidence Les Cèdres veut recevoir le planning à jour chaque semaine en PDF.",
        statement: 'Envoyer chaque semaine le planning en PDF au maître d’ouvrage',
      },
      {
        sourceId: 'mail-012.eml',
        quote:
          "Est-ce qu'il serait possible d'envoyer automatiquement au client, chaque lundi matin, un récap : tâches terminées, prochaines échéances, points bloquants ? Sans qu'il ait besoin d'un compte, évidemment.",
        statement: 'Envoyer automatiquement un récapitulatif hebdomadaire au client, sans compte',
      },
      {
        sourceId: 'note-03',
        quote:
          "Raison n°1 donnée par la DG : « on ne peut pas montrer l'avancement à nos clients sans leur créer un compte ». Ils voulaient un lien en lecture seule par projet.",
        statement: 'Un lien en lecture seule par projet pour les clients',
      },
      {
        sourceId: 'c-1038',
        quote:
          "Comment on imprime juste le planning d'un lot ? Mon client veut le papier pour sa réunion avec la banque.",
        statement: 'Imprimer le planning d’un seul lot pour le client',
      },
      {
        sourceId: 'mail-020.eml',
        quote:
          'Un accès "spectateur" gratuit, en lecture seule sur un projet, existe-t-il ? Sinon, une page de suivi partageable par lien ferait parfaitement l\'affaire.',
        statement: 'Un accès spectateur gratuit en lecture seule, ou une page de suivi partageable',
      },
      {
        sourceId: 'note-06',
        quote: "pouvoir transmettre le planning à jour aux maîtres d'ouvrage sans captures d'écran",
        statement: 'Transmettre le planning à jour aux maîtres d’ouvrage',
      },
      {
        sourceId: '48219',
        quote:
          "J'aimerais leur donner un accès simple, sur téléphone, avec le planning et les photos du chantier, sans qu'ils puissent rien modifier ni voir mes autres clients.",
        statement:
          'Donner aux clients particuliers un accès en lecture seule au planning et aux photos',
      },
      {
        sourceId: 'note-08',
        quote:
          "critère n°1 = partager les plannings avec les maîtres d'ouvrage en lecture seule (lien ou PDF propre)",
        statement:
          'Partager les plannings en lecture seule (lien ou PDF) avec les maîtres d’ouvrage',
      },
      {
        sourceId: 'nps-0215',
        quote: 'Il manque juste un export PDF propre du planning pour les mairies.',
        statement: 'Un export PDF du planning pour les mairies',
      },
      {
        sourceId: 'c-1063',
        quote: 'un mode présentation pour montrer l’avancement au client pendant les visios ?',
        statement: 'Un mode présentation pour montrer l’avancement au client en visio',
      },
      {
        sourceId: 'mail-032.eml',
        quote:
          'Existe-t-il un moyen de générer un document propre (PDF) à partir des projets, ou de leur envoyer un lien de consultation ?',
        statement: 'Générer un PDF ou un lien de consultation pour les élus',
      },
    ],
  },
];

// --- Reading the raw sources (a small reader for this fixture only; the app's is block A's). ---

function parseCsv(text: string): Array<Record<string, string>> {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || (c === '\r' && text[i + 1] === '\n')) {
      if (c === '\r') i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field !== '' || row.length > 0) rows.push([...row, field]);
  const [header = [], ...rest] = rows;
  return rest
    .filter((r) => r.length > 1)
    .map((r) => Object.fromEntries(header.map((h, j) => [h, r[j] ?? ''])));
}

/** RFC 5322 date (« Fri, 20 Nov 2026 08:12:00 +0100 ») to ISO 8601 with its offset. */
function isoOfMailDate(date: string): string {
  const m = /\w{3}, (\d{2}) (\w{3}) (\d{4}) (\d{2}:\d{2}:\d{2}) ([+-]\d{2})(\d{2})/.exec(date);
  if (!m) throw new Error(`Date de mail illisible : ${date}`);
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  const month = String(months.indexOf(m[2] ?? '') + 1).padStart(2, '0');
  return `${m[3]}-${month}-${m[1]}T${m[4]}${m[5]}:${m[6]}`;
}

interface RawItem {
  channel: FeedbackIn['channel'];
  receivedAt: string;
  text: string;
  authorName: string | null;
  authorEmail: string | null;
  meta: FeedbackIn['meta'];
}

function readSources(): Map<string, RawItem> {
  const items = new Map<string, RawItem>();
  const dir = path.join(DEMO, 'sources');
  for (const file of readdirSync(path.join(dir, 'emails'))) {
    const raw = readFileSync(path.join(dir, 'emails', file), 'utf8');
    const cut = raw.indexOf('\r\n\r\n');
    const headers = Object.fromEntries(
      raw
        .slice(0, cut)
        .split('\r\n')
        .map((l) => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 1).trim()]),
    );
    // New text only: the quoted history (« > ») and its « … a écrit : » line are left out.
    const body = raw
      .slice(cut + 4)
      .split('\r\n')
      .filter((l) => !l.startsWith('>') && !/a écrit :$/.test(l))
      .join('\n')
      .trim();
    const from = String(headers.From ?? '');
    const fromMatch = /^(.*?)\s*<(.+)>$/.exec(from);
    items.set(file, {
      channel: 'email',
      receivedAt: isoOfMailDate(String(headers.Date ?? '')),
      text: body,
      authorName: fromMatch?.[1] ?? null,
      authorEmail: fromMatch?.[2] ?? from,
      meta: {
        from,
        to: String(headers.To ?? ''),
        subject: String(headers.Subject ?? ''),
        messageId: String(headers['Message-ID'] ?? ''),
      },
    });
  }
  for (const t of parseCsv(readFileSync(path.join(dir, 'tickets.csv'), 'utf8'))) {
    items.set(t.id ?? '', {
      channel: 'ticket',
      receivedAt: t.created_at ?? '',
      text: t.description ?? '',
      authorName: t.requester_name ?? null,
      authorEmail: t.requester_email ?? null,
      meta: {
        subject: t.subject ?? '',
        priority: (t.priority ?? 'normal') as 'low' | 'normal' | 'high' | 'urgent',
        status: t.status ?? '',
        tags: (t.tags ?? '').split(' ').filter(Boolean),
        via: (t.via ?? 'web') as 'web' | 'email' | 'chat' | 'phone',
        organization: t.organization ?? null,
      },
    });
  }
  const comments = JSON.parse(readFileSync(path.join(dir, 'commentaires.json'), 'utf8')) as Array<
    Record<string, unknown>
  >;
  for (const c of comments) {
    items.set(String(c.id), {
      channel: 'comment',
      receivedAt: String(c.created_at),
      text: String(c.text),
      authorName: String(c.user_name),
      authorEmail: String(c.user_email),
      meta: { page: String(c.page), rating: typeof c.rating === 'number' ? c.rating : null },
    });
  }
  for (const n of parseCsv(readFileSync(path.join(dir, 'nps.csv'), 'utf8'))) {
    items.set(n.id ?? '', {
      channel: 'nps',
      receivedAt: n.submitted_at ?? '',
      text: n.comment ?? '',
      authorName: null,
      authorEmail: n.user_email ?? null,
      meta: { score: Number(n.score) },
    });
  }
  const notes = JSON.parse(
    readFileSync(path.join(dir, 'notes-commerciales.json'), 'utf8'),
  ) as Array<Record<string, unknown>>;
  for (const n of notes) {
    items.set(String(n.id), {
      channel: 'sales_note',
      receivedAt: String(n.date),
      text: String(n.text),
      authorName: String(n.author),
      authorEmail: null,
      meta: { authorRole: n.author_role === 'csm' ? 'csm' : 'sales' },
    });
  }
  return items;
}

/** A rough masking, enough for this dataset (the app's is block A's `src/ingest/pii.ts`). */
function mask(text: string, names: readonly string[]): string {
  let out = text;
  let email = 0;
  let phone = 0;
  out = out.replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, () => `[EMAIL_${++email}]`);
  out = out.replace(/\b0\d(?: \d{2}){4}\b/g, () => `[TEL_${++phone}]`);
  out = out.replace('Mme Leroy, 12 rue des Lilas', '[PERSONNE_2], [ADRESSE_1]');
  for (const name of names) if (name.trim().length > 3) out = out.replaceAll(name, '[PERSONNE_1]');
  return out;
}

const workspace = WorkspaceSchema.parse(
  JSON.parse(readFileSync(path.join(DEMO, 'workspace.json'), 'utf8')),
);
const truth = GroundTruthSchema.parse(
  JSON.parse(readFileSync(path.join(DEMO, 'verite-terrain.json'), 'utf8')),
);
const sources = readSources();
const at = `${workspace.demoToday}T07:00:00+01:00`;

const feedbacks: FeedbackIn[] = [];
const analyses: AnalysisIn[] = [];
const needs: NeedIn[] = [];
const idOf = new Map<string, string>();

for (const need of NEEDS) {
  const requestIds: string[] = [];
  for (const pick of need.picks) {
    let feedbackId = idOf.get(pick.sourceId);
    const raw = sources.get(pick.sourceId);
    const annotation = truth.items.find((i) => i.sourceId === pick.sourceId && !i.live);
    if (!raw || !annotation) throw new Error(`Source introuvable : ${pick.sourceId}`);
    if (!feedbackId) {
      feedbackId = `FB-${9001 + idOf.size}`;
      idOf.set(pick.sourceId, feedbackId);
      const names = [raw.authorName ?? '', ...(raw.authorName?.split(' ') ?? [])].filter(
        (n) => n.length > 3,
      );
      const maskedText = mask(raw.text, names);
      const accountId = annotation.accountId;
      const prospectId = annotation.prospectId;
      const base = {
        id: feedbackId,
        sourceId: pick.sourceId,
        receivedAt: raw.receivedAt,
        live: false,
        author: {
          name: raw.authorName,
          email: raw.authorEmail,
          role:
            raw.channel === 'sales_note'
              ? (raw.meta as { authorRole: 'sales' | 'csm' }).authorRole
              : prospectId
                ? ('prospect' as const)
                : ('customer' as const),
        },
        accountId,
        prospectId,
        accountMatch: accountId || prospectId ? ('explicit' as const) : ('none' as const),
        text: raw.text,
        maskedText,
      };
      feedbacks.push({ ...base, channel: raw.channel, meta: raw.meta } as FeedbackIn);
      analyses.push({
        feedbackId,
        language: annotation.language,
        type: annotation.type,
        signals: annotation.signals,
        sentiment: annotation.sentiment,
        urgency: annotation.urgency,
        areas: annotation.areas,
        requests: [],
        summary: pick.statement,
        confidence: 0.9,
        rejectedQuotes: [],
        analyzedAt: at,
        model: 'jeu-factice',
        replayed: false,
      });
    }
    const feedback = feedbacks.find((f) => f.id === feedbackId);
    const analysis = analyses.find((a) => a.feedbackId === feedbackId);
    if (!feedback || !analysis) throw new Error(`Incohérence : ${feedbackId}`);
    if (!feedback.maskedText.includes(pick.quote))
      throw new Error(`Citation absente du texte masqué de ${pick.sourceId} : « ${pick.quote} »`);
    const requestId = `${feedbackId}:r${analysis.requests.length + 1}`;
    analysis.requests.push({ id: requestId, statement: pick.statement, quote: pick.quote });
    requestIds.push(requestId);
  }
  needs.push({
    id: need.id,
    label: need.label,
    description: need.description,
    area: need.area,
    requestIds,
    backlogId: need.backlogId,
    status: 'accepted',
    mergedInto: null,
    createdAt: at,
    updatedAt: at,
  });
}

writeFileSync(
  OUT,
  `${JSON.stringify(
    {
      note: 'Jeu factice du bloc Formaliser, tiré de data/demo par tests/fixtures/formaliser/generer.ts (textes copiés tels quels). Ce n’est pas l’état de démo.',
      feedbacks,
      analyses,
      needs,
    },
    null,
    2,
  )}\n`,
);
console.log(
  `${OUT} : ${feedbacks.length} retours, ${analyses.reduce((n, a) => n + a.requests.length, 0)} demandes, ${needs.length} besoins.`,
);
