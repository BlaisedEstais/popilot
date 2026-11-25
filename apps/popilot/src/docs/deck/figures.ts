/**
 * The deck's figures that were not final when it was written (24/11/2026): the results of the
 * orchestration (quality of the pipelines, choice of the models, cost of a live test) and the
 * totals of the end of the build. One place to fill them: set `value` (as it should read on the
 * slide, French format), and the slide shows it; while `value` is null, the slide shows the `hint`
 * (the provisional figure read in the orchestration's journal, if any) with a visible
 * « ⟨à confirmer⟩ ». The list, with what each one is: `docs/journal/2026-11-24-v2-deck.md`.
 */

export interface Figure {
  /** What the figure is, for whoever fills it. */
  label: string;
  /** The final figure, as it reads on the slide; null = not confirmed yet. */
  value: string | null;
  /** The provisional figure, shown with « ⟨à confirmer⟩ » while `value` is null. */
  hint?: string;
  /** Where to read it. */
  source: string;
}

const DATA = {
  readSample: {
    label: 'Arrivées sur lesquelles la lecture et le rattachement ont été mesurés',
    value: '25 arrivées',
    hint: '25 arrivées',
    source:
      'evals/rapports/2026-11-23-orchestration-lecture-haiku-v2.md (S1 6, S2 13, S3 6), lecture-opus.md et s3-lecture-opus.md',
  },
  readFound: {
    label: 'Demandes trouvées par Haiku (consigne retenue), sur les demandes attendues',
    value: '22 sur 22',
    hint: '22 sur 22',
    source:
      'evals/rapports/2026-11-23-orchestration-lecture-haiku-v2.md : 6 / 6, 10 / 10, 6 / 6 ; Opus pareil',
  },
  readNoise: {
    label: 'Bruits et consignes cachées repérés par Haiku',
    value: '25 sur 25',
    hint: '25 sur 25',
    source:
      'evals/rapports/2026-11-23-orchestration-lecture-haiku-v2.md : bruit et consignes cachées, 6 / 6, 13 / 13, 6 / 6 chacun',
  },
  readGroup: {
    label: 'Demandes rattachées au bon groupe par Haiku',
    value: '22 sur 22',
    hint: '22 sur 22',
    source: 'evals/rapports/2026-11-23-orchestration-lecture-haiku-v2.md : 6 / 6, 10 / 10, 6 / 6',
  },
  readCostHaiku: {
    label: 'Coût de la lecture et du rattachement d’une arrivée, Haiku',
    value: '0,0009 $',
    hint: '0,0005 $',
    source:
      'evals/rapports/2026-11-23-orchestration-lecture-haiku-v2.md : 0,0226 $ pour les 25 arrivées (44 appels) ; le 0,0005 $ du journal était le prix d’un appel, pas d’une arrivée',
  },
  readCostOpus: {
    label: 'Coût de la même tâche avec Opus',
    value: '0,030 $',
    hint: '0,031 $',
    source:
      'evals/rapports/2026-11-23-orchestration-lecture-opus.md (0,5691 $, 19 arrivées) et s3-lecture-opus.md (0,1821 $, 6 arrivées) : 0,7512 $ pour 25',
  },
  batchDrafts: {
    label: 'Brouillons de réponse : bien routés, puis contenu conforme (Opus, consigne retenue)',
    value: '25 sur 25 routés, 19 sur 19 conformes',
    hint: '19 sur 19 routés, 14 sur 14 conformes',
    source:
      'evals/rapports/2026-11-23-orchestration-vague3.md (S1, S2, S3, le réenregistrement final que la démo rejoue)',
  },
  batchTickets: {
    label: 'Tickets créés, puis tickets mis à jour, conformes à la vérité terrain',
    value: '6 sur 6 créés, 15 sur 16 mis à jour',
    hint: '6 sur 6 créés, 11 sur 11 mis à jour',
    source:
      'evals/rapports/2026-11-23-orchestration-vague3.md (l’écart : JAL-135 monté d’un cran dans S3, défendable, gardé)',
  },
  batchReprio: {
    label: 'Repriorisations conformes (règle d’équilibre et capacité comprises)',
    value: '13 sur 13',
    hint: '10 sur 10',
    source: 'evals/rapports/2026-11-23-orchestration-vague3.md (5, 5 et 3 contrôles)',
  },
  batchReview: {
    label: 'Groupes de « À valider » conformes à la vérité terrain',
    value: '16 sur 17',
    hint: '11 sur 12',
    source:
      'evals/rapports/2026-11-23-orchestration-vague3.md (l’écart : le regroupement « ESN » de S2, par segment de clients)',
  },
  sonnetBatch: {
    label: 'Sonnet sur le lot, comparé à Opus',
    value: 'les mêmes scores qu’Opus sur S1 et S2, pour moitié prix',
    hint: 'les mêmes scores, pour moitié prix',
    source:
      'evals/rapports/2026-11-23-orchestration-lot-sonnet.md (0,39 $) contre lot-opus.md (0,81 $ pour le lot seul, journal des coûts du chantier)',
  },
  liveTestCost: {
    label:
      'Coût d’un test en direct S1 en appels réels (lecture Haiku, lot Opus), au prix d’origine des réponses',
    value: '0,44 $',
    hint: 'environ 0,45 $',
    source:
      'GET /popilot/api/dashboard sur la démo en ligne après « Petit » rejoué, le 25/11 : llmops.original = 23 appels, 0,441884 $ (KPI « rejoué ; 0,442 $ à l’origine »)',
  },
  liveTestCostSonnet: {
    label:
      'Le même test avec Sonnet pour le lot, mesuré le 24/11 avant les corrections (Opus coûtait alors 0,35 $ ; il n’y a pas de mesure de Sonnet après)',
    value: '0,18 $ (24/11)',
    hint: 'environ 0,20 $',
    source:
      'ledger boussole-wt/v2-orchestration/data/runtime/ledger.jsonl : lot S1 Sonnet 0,1686 $, lot S1 Opus 0,3473 $, lecture S1 Haiku 0,0063 $',
  },
  v2ApiCost: {
    label: 'Appels au modèle de la V2 (mises au point, évals, enregistrements)',
    value: '7,20 $',
    source:
      'journaux des chantiers : portage 0,07 $, orchestration 2,65 $, corrections de l’orchestration 3,12 $, finitions 0,53 $, copilote de la V2 0,75 $, retours de Blaise du 25/11 0,08 $ (la réponse du copilote réenregistrée après l’envoi d’office) ; les autres chantiers, 0 $ (ledgers data/runtime/ledger.jsonl des chantiers)',
  },
  v2Chantiers: {
    label: 'Chantiers d’agents de la V2, en trois vagues',
    value: '24',
    hint: '14 à ce jour',
    source:
      'branches feat/v2-* au 25/11 au soir : 3 en vague 1, 5 en vague 2, 16 en vague 3 (liens, deck et doc, revue jury, trois corrections, seconde revue, chiffres du deck, finitions, copilote de la V2, hygiène, polissage, adresse courte, retours de Blaise sur les écrans, retours de Blaise sur l’agent, rafraîchissement)',
  },
  tests: {
    label: 'Tests automatiques au moment de la restitution (615 à la racine, 66 dans les paquets)',
    value: '681',
    hint: '554 à la racine (23/11)',
    source:
      'scripts/lourd.sh pnpm check sur la branche feat/v2-rafraichir (main bc12c04 et les textes du deck), le 25/11 au soir : 615 tests (74 fichiers) à la racine, puis 9, 46, 3 et 8 dans les paquets',
  },
  smokeChecks: {
    label:
      'Vérifications de bout en bout passées sur l’adresse déployée, le 25/11 au soir (socle 27, portage 27, outils sources 48, outils maison 50, copilote 21, les deux adresses 40, orchestration 42 avec S1, S2, S3 et l’envoi d’office)',
    value: '255',
    hint: '152',
    source:
      'node scripts/v2/smoke*.ts https://popilot.pages.dev, le 25/11 au soir, sur main bc12c04 déployé (smoke-orchestration avec --scenarios=S2,S3) : toutes vertes, 0 échec (journal du chantier « rafraîchissement »)',
  },
  demoDuration: {
    label:
      'Durée du test en direct « Petit » (S1) joué sur l’adresse en ligne, en rejeu, du lancement à « À valider » (la démo parlée reste à chronométrer par Blaise)',
    value: '52 s',
    hint: '9 min 30 prévues',
    source:
      'node scripts/v2/smoke-orchestration.ts https://popilot.pages.dev, le 25/11 au soir (« test S1 joué jusqu’au bout … 52 s ») ; même durée pour les captures du plan C',
  },
  juryAfter: {
    label:
      'Note de la revue jury après les corrections de la vague 3 (une seconde passe de la revue, sur la démo en ligne, main e90bb1a)',
    value: '16/20',
    hint: '16 à 17 visés',
    source:
      'docs/revues/2026-11-25-jury-v2-bis.md § 1 (« 16/20 aujourd’hui (15,8), contre 13 hier »), branche feat/v2-qa2, commit 9a6fcc1',
  },
  workersPaid: {
    label: 'Plan Workers Paid (5 $ par mois) souscrit avant d’envoyer l’adresse ?',
    value: 'Il est pris pour la démo (25/11).',
    hint: 'recommandé, décision de Blaise',
    source:
      'Blaise, vérifié le 25/11 (l’abonnement Cloudflare à 5 $ par mois est ce plan ; limite de processeur de 30 s acceptée) ; docs/v2/architecture.md § 14',
  },
} satisfies Record<string, Figure>;

export type FigureKey = keyof typeof DATA;

export const FIGURES: Record<FigureKey, Figure> = DATA;

/** The figures still to confirm (for the deck's reader view). */
export function pendingFigures(): FigureKey[] {
  return (Object.keys(FIGURES) as FigureKey[]).filter((k) => FIGURES[k].value === null);
}
