# 20/11/2026 : chantier « Qualité des stories » (phase 4d-2)

> 🤖 **Mémoire des agents.** Agent : Claude Opus 5.5 (sous-agent de l'orchestrateur), worktree `boussole-wt/qualite-stories`, branche `feat/qualite-stories` partie de `main` fda7009, le 20/11 après-midi. Consignes : [`chantiers/phase-4d-qualite-stories.md`](../chantiers/phase-4d-qualite-stories.md). Référence technique : [`../formaliser.md`](../formaliser.md).

## Mission

Deux défauts relevés par la revue « jury » du 19/11 (§ 3.5 et question 2) : le sens du Gherkin n'était pas contrôlé (le scénario d'erreur de US-003, Gantt v2, ne provoquait aucune erreur et cachait l'échec dans un « Mais si… »), et la seule comparaison avec un prompt générique était défavorable (44 % contre 50 %, 2 items de mise au point, juge défaillant). Il fallait un contrôle du code, la règle dans les consignes, et une comparaison honnête sur des items jamais vus, budget de 3 $ d'appels.

## Ce qui est fait

- **Un 22e contrôle, `scenario-meaning`** (`src/core/stories/meaning.ts`, branché dans `validators.ts`, gravité « erreur ») : une condition dans une étape (« si », « sinon », « en cas de »…, hors « même si », questions indirectes, messages cités et « SI ») ; un scénario d'erreur dont l'Étant donné et le Quand ne provoquent aucun échec ; un scénario d'erreur dont l'Alors, étapes conditionnelles mises à part, ne dit rien de ce que voit l'utilisateur quand ça échoue ; un cas limite qui ne pose pas sa limite (aucun mot de plus qu'un scénario nominal dans son Étant donné et son Quand). Il compte dans T d'INVEST et dans la Definition of Ready, l'éditeur Gherkin le vérifie à la frappe, et ses problèmes vont à la relecture et à la révision comme ceux des autres contrôles.
- **La règle dans les consignes** : rédaction (règles 3 et 5), relecture (point 3), révision (« corrige le détail visé sans retirer ce que le scénario teste ») et description du genre de scénario dans le schéma de sortie.
- **Tests** : le scénario d'erreur de US-003 mot pour mot (refusé pour ses trois défauts, T et Definition of Ready qui tombent), sa version juste, les mots de branche et leurs exceptions, les mots d'échec et de constat, le cas limite recopié. Les scénarios « erreur » du jeu de test des pipelines étaient des cas limites (« 650 tâches sous Firefox, l'onglet ne plante pas ») : passés en cas limite.
- **La comparaison avec un prompt générique** (`evals/formaliser/comparaison.ts`, `paires.ts`) : protocole écrit, commité et poussé avant le premier appel ([`protocole.md`](../../evals/formaliser/comparaison/protocole.md), commit 228839c) ; règle de choix des items vérifiée par un test ; deux bras au même modèle ; jugement par paires, à l'aveugle (vérifié par un test), dans les deux ordres, par Sonnet 5.5 et Opus 5.5 ; garde de budget avant chaque appel ; réponses gardées par item, reprise sans repayer, rapport réécrit sans appel (`--rapport`).
- **L'ancienne éval du bloc rendue aveugle** : son juge lisait l'en-tête du `.feature`, qui dit « Contenu généré par IA (Boussole…) » ; il lit maintenant les scénarios seuls (`evals/formaliser/suite.ts`, sans appel).

## Vérifié, et comment

| Quoi | Comment | Mesure |
|---|---|---|
| Le contrôle ne refuse pas des scénarios justes | script jetable, avant la mise en service : le contrôle passé sur tous les scénarios réels du dépôt (état de démo, archives des chantiers dans `data/runtime/archives` du dossier principal, rejeux de `data/replay/write_story`, exemples de l'éval, réponses du prompt générique du 18/11) | 13 jeux distincts, 69 scénarios (36 nominaux, 22 cas limites, 11 erreurs) : un seul signalé, celui de US-003, pour ses trois défauts ; aucun faux positif |
| L'histoire de US-003 | lecture des rejeux de la relecture et de la révision | le brouillon était juste (« Quand l'enregistrement du déplacement échoue côté serveur ») ; la relecture (R1, majeure) lui a reproché d'inventer la cause ; la révision a retiré l'échec avec la cause et l'a caché dans « Mais si… ». D'où la phrase ajoutée à la consigne de révision |
| Les 4 stories de la comparaison | contrôles de la chaîne | versions finales : aucune erreur, 22 contrôles sur 22 pour trois, 21 pour la quatrième (`split-sum`, un avertissement : tranches de 18 points pour une story de 13, écart justifié par la révision) ; brouillons 22, 20, 21 et 22 sur 22 |
| Les items de test | test unitaire de la règle du protocole | JAL-124, JAL-140, JAL-145, JAL-151, N-005 ; aucun retour du jeu de mise au point |
| L'aveugle | test unitaire | aucun texte reçu par le juge ne contient « Boussole » ni « généré par IA » |
| Le décompte et les statistiques | tests unitaires (Wilson, test du signe, kappa calculé à la main) | voir `tests/unit/formaliser/comparaison.test.ts` |
| Le reste du dépôt | `scripts/lourd.sh pnpm check` (Mac chargé, charge moyenne autour de 100) | vert en 3 min : types, Biome (370 fichiers), Vitest à un worker 408 tests dont 76 du bloc (14 nouveaux), build. E2E non lancés : l'étape 4 du parcours attend le réenregistrement de la démo |

## La comparaison : résultats

Rapport complet : [`evals/rapports/2026-11-20-formaliser-comparaison.md`](../../evals/rapports/2026-11-20-formaliser-comparaison.md). Réponses, stories et avis : [`evals/formaliser/comparaison/`](../../evals/formaliser/comparaison/).

| Juge | Boussole gagne | Égalités | Générique gagne | Taux de victoires (IC 95 % de Wilson) |
|---|---|---|---|---|
| Sonnet 5.5 | 4 | 0 | 0 | 100 % (51 à 100 %), test du signe p = 0,125 |
| Opus 5.5 | 3 | 0 | 1 (vue Charge, JAL-145) | 75 % (30 à 95 %), p = 0,625 |

- **Fait mesuré** : les deux juges préfèrent Boussole sur 3 items sur 4, dans les deux ordres à chaque fois ; ils divergent sur la vue Charge. Accord sur 75 % des 28 verdicts (kappa 0,47) ; constance entre les deux ordres : 82 % des questions pour Sonnet, 93 % pour Opus. Par critère, Boussole gagne l'estimation (G5) partout, pour les deux juges ; la fidélité aux verbatims (G1) n'est jamais gagnée par le générique (2 victoires de Boussole, 2 égalités) ; la testabilité (G3) est partagée (Sonnet 1 victoire, 2 égalités, 1 défaite ; Opus 2, 1, 1).
- **Où le générique gagne, et pourquoi** (justifications des juges, toutes dans le rapport) : la vue Charge, où il écrit 12 scénarios datés et chiffrés avec un tableau de données contre 4 pour Boussole, et tranche droits, confidentialité et date d'effet (Opus : « plus précise et directement discutable ») ; les notifications, pour Sonnet seulement, sur « rien d'inventé » (Boussole a ajouté un scénario « lien Slack révoqué » qu'aucun retour ne décrit, et quatre types d'événements) et sur « prête pour l'affinage ».
- **Déduction** : l'avantage de Boussole n'est pas dans la prose, que le même modèle écrit aussi bien des deux côtés, mais dans ce que la chaîne ajoute : l'équipe (estimation comparée aux stories livrées, taille, découpage), et des faits vérifiés. Le générique estime « en l'air » (35 à 40 points pour le hors-ligne, sans ancre, soit un epic) et décide parfois à la place de l'équipe ; il écrit en revanche plus de scénarios, plus concrets. Boussole coûte quatre fois plus (0,36 $ la story contre 0,09 $) et prend deux fois plus de temps (67 à 104 s contre 30 à 50 s).
- **Ce que ça apprend sur Boussole** (pistes, rien n'est changé ni mesuré ici) : (1) autoriser plus de scénarios et les tableaux d'exemples (plans de scénario) pour les stories de règles de calcul, ce qui demande que l'éditeur les lise ; (2) un scénario d'erreur sans verbatim doit le dire dans son titre (« cas technique, sans verbatim », comme la story du SSO l'a fait d'elle-même) ou devenir une question à l'équipe ; (3) les juges divergent sur « trancher ou demander » (droits, heure d'envoi) : c'est un choix de PO, à calibrer sur une vingtaine d'avis de Blaise avant de croire les chiffres par critère ; (4) garder dans la trace quels contrôles ont échoué sur le brouillon, pas seulement leur nombre : on ne sait pas si le nouveau contrôle a joué sur les brouillons de JAL-140 et JAL-145.
- **Limites** : n = 4, fixé par le budget ; juges de la même famille que le rédacteur, non calibrés ; grille qui reprend des règles de Boussole (G3, G5) ; réponse générique plus longue (8 600 caractères en moyenne contre 6 000), ce qui joue plutôt pour elle ; pas un GPT personnalisé chargé du backlog ; entrées de l'oracle. Le contrôle des scénarios n'a rien eu à refuser dans les 4 versions finales, et le générique n'a pas écrit de « Mais si » non plus : sur cet échantillon, le défaut de US-003 ne s'est pas reproduit.

## Essayé puis abandonné (avec la mesure)

- **Rendre le nouveau contrôle bloquant** (`GENERATION_CHECKS`, une relance puis une erreur) : un faux positif de la liste de mots ferait échouer toute la chaîne après 0,40 $ dépensés. Il va à la relecture et à la révision, et s'affiche en rouge.
- **6 à 8 items** : impossible sous 3 $. Mesuré : 0,46 à 0,72 $ par item complet (story, réponse générique, quatre avis) ; 6 items auraient coûté environ 3,60 $. La règle d'arrêt du protocole a lancé 4 items et laissé N-005 (2,42 $ dépensés, 0,93 $ estimés pour un item de plus).
- **Un juge d'une autre famille (OpenAI)** : la couche `src/ai` n'appelle OpenAI qu'en secours après un 402 ; l'ouvrir comme fournisseur principal touchait la couche commune, hors périmètre. Sonnet et Opus, comme le proposait la consigne.
- **Arrêter la passe après la réponse générique du premier item**, pour corriger deux coquilles du rendu pour le juge (« comparable que JAL-127 », motif « paths ») : l'arrêt automatique a échoué (deux identifiants de processus dans la même variable) et la passe a fini l'item. Coquilles corrigées pour les items suivants ; JAL-124 n'est pas rejugé (elles ne pouvaient jouer que contre Boussole, qui y gagne déjà les quatre avis d'ensemble, de découpage et d'estimation) ; écart écrit au protocole.

## Écarts aux consignes

- **4 items au lieu de 6 à 8** : le plafond de 3 $ est strict, le nombre d'items est ce qui a cédé (écrit au protocole avant le premier appel).
- **Deux juges de la même famille** (Claude Sonnet 5.5 et Opus 5.5), pas de familles différentes au sens des fournisseurs.
- **Démo** : les consignes de rédaction, de relecture et de révision ont changé, donc l'empreinte de chaque appel `write_story` et `critique_story` : les rejeux de la démo (story du Gantt v2) et l'étape 4 du parcours e2e (`tests/e2e/demo/parcours.spec.ts`) ne trouvent plus leur réponse tant que la démo n'est pas réenregistrée. `pnpm check` n'en dépend pas ; je n'ai pas lancé les e2e. Rien n'a été enregistré, rien n'a touché `data/replay/` ni `data/demo/`.

## Coût des appels réels

**2,42 $** au ledger du worktree (plafond 3 $), tout pour la comparaison : chaîne de Boussole 1,45 $ (4 stories, 0,29 à 0,41 $), prompt générique 0,37 $ (0,06 à 0,11 $), 16 avis de juge 0,61 $ (Sonnet 0,018 à 0,044 $, Opus 0,036 à 0,082 $ ; le contexte de l'entreprise est relu en cache d'un avis à l'autre). Le contrôle, les tests et l'étalonnage n'ont rien coûté.

## Ce qui reste

- **Réenregistrer la démo** (l'orchestrateur, une seule fois après cette passe et celle de Comprendre) : la story du Gantt v2 (US-003) et les deux du matin (US-001, US-002) se réécrivent avec les nouvelles consignes, environ 0,40 $ chacune. À vérifier ensuite sur US-003 : « Scénarios qui testent ce qu'ils disent » au vert (22 sur 22) et un scénario d'erreur qui provoque l'échec. Les deux stories du matin passent déjà le nouveau contrôle. Le README et `docs/restitution/couverture.md` disent « 21 contrôles » : 22 désormais.
- Mesurer N-005 et d'autres items quand le budget le permet (environ 0,60 $ l'item, `node evals/formaliser/comparaison.ts` reprend où il s'est arrêté).
- Calibrer les juges sur une vingtaine d'avis de Blaise.
- Les quatre pistes du paragraphe « Ce que ça apprend ».
