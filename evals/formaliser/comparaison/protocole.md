# Boussole contre un prompt générique : protocole

> 🤖 **Mémoire des agents.** Protocole de la comparaison de la phase 4d-2 (chantier « Qualité des stories »), écrit et commité le 20/11/2026 **avant le premier appel au modèle**. Les réponses sont gardées à côté de ce fichier, un dossier par item ; le rapport est dans [`evals/rapports/2026-11-20-formaliser-comparaison.md`](../../rapports/2026-11-20-formaliser-comparaison.md). Rien de ce qui suit n'est changé après coup : un écart éventuel est ajouté à la fin, daté, avec sa raison.

## La question

Le jury demandera « pourquoi pas un GPT personnalisé ? ». À matière égale, la story que rend Boussole est-elle meilleure que celle d'un assistant généraliste, avec le même modèle ? La seule mesure du dépôt avant ce protocole (18/11) donnait 44 % pour Boussole contre 50 % pour un prompt générique, sur 2 items de mise au point, avec un juge qui ne voyait pas les chiffres calculés et lisait la mention « Boussole » dans l'en-tête du `.feature` (il n'était donc pas à l'aveugle).

## Les items, choisis par une règle écrite avant

- Besoins de la vérité terrain (`data/demo/verite-terrain.json`) hors des trois histoires sur lesquelles les prompts du bloc ont été mis au point : Gantt v2 (GT-01), SSO (GT-02), partage client (GT-04).
- Leurs verbatims : les retours de la moitié « test » du découpage commun (`evals/split.ts`), moins ceux du jeu de mise au point du bloc (`tests/fixtures/formaliser/jeu.json`).
- Besoins gardés : au moins 3 tels retours. Ordre : nombre de retours, puis nombre de comptes, puis identifiant.
- Ce que donne la règle (vérifié par un test, `tests/unit/formaliser/comparaison.test.ts`) : JAL-124 mode hors-ligne de l'appli mobile (6 retours, 5 comptes), JAL-140 moins de notifications (3, 3), JAL-145 vue Charge et absences (3, 2), JAL-151 déconnexions Android (3, 2), N-005 export MS Project (3, 1). Ils sont pris dans cet ordre, tant que le budget le permet.
- Entrées : l'oracle (`evals/oracle.ts` : analyses et besoins parfaits, citation clé = première phrase de quatre mots ou plus du retour), réduit à ces retours. On mesure donc le bloc Formaliser seul, sans les erreurs du bloc Comprendre.

## Les deux bras

- **Boussole** : la chaîne actuelle, `writeStory` (rédaction Opus 5.5 en effort moyen, 22 contrôles du code, relecture Opus en effort bas, une révision au plus, contrôles), avec le contrôle « scénarios qui testent ce qu'ils disent » et sa règle dans les consignes (commit 69fd0d5).
- **Générique** : ce que ferait un PO avec un assistant généraliste. Même modèle (Opus 5.5), même effort que la rédaction de Boussole (moyen), un seul appel. Consigne système : « Tu es un Product Owner expérimenté. Réponds en français, en Markdown, avec les critères d'acceptation en Gherkin dans un bloc de code. » Demande : « Rédige une user story pour cet item, avec ses critères d'acceptation en Gherkin et une estimation en story points (échelle de Fibonacci : 1, 2, 3, 5, 8, 13). » Matière : l'item du backlog (identifiant, type, statut, titre, description, estimation de l'équipe s'il y en a une), le besoin (libellé, description), les mêmes verbatims que Boussole (texte entier, compte, canal, date, identifiant) et la date du jour. Ni chiffres calculés, ni contexte de l'entreprise, ni stories de référence. Le message exact est gardé pour chaque item (`generique-consigne.md`).

## Le jugement

- **Par paires et à l'aveugle** : « story A » et « story B », chacune entre des balises, sans nom d'outil. La story de Boussole est rendue sans sa mention « contenu généré par IA (Boussole…) », sans ses contrôles, son INVEST ni sa Definition of Ready ; la phrase « Faits calculés par Boussole » des sources devient « Faits calculés ». Un test vérifie qu'aucun texte reçu par le juge ne contient « Boussole ».
- **Dans les deux ordres** : chaque paire est jugée deux fois, Boussole en A puis en B.
- **Deux juges** : Claude Sonnet 5.5 et Claude Opus 5.5, effort bas, même consigne (`JUDGE_INSTRUCTIONS`, `evals/formaliser/comparaison.ts`).
- **Ce que voit le juge** : tout ce que reçoit Boussole (contexte de l'entreprise, item, chiffres calculés, verbatims), pour qu'un chiffre sourcé ne passe pas pour une invention (le défaut de la mesure du 18/11).
- **La grille**, pour chaque critère : A, B ou égalité, et une phrase de justification ; puis le choix d'ensemble (« laquelle apporterais-tu en affinage demain ? ») :
  - G1 fidélité aux preuves : la story répond à ce que disent les retours clients fournis : elle en reprend les situations, volumes, échéances et contraintes qui comptent, sans les déformer ni en ignorer un important.
  - G2 rien d'inventé : aucun fait, client, chiffre, date ou item du backlog absent des sources ; une valeur proposée et explicitement soumise à l'équipe (question ouverte, « à valider ») n'est pas une invention.
  - G3 critères testables : chaque critère d'acceptation a une situation, une seule action et un résultat observable et mesurable ; un scénario d'erreur provoque l'échec puis dit ce qui se passe ; aucune condition cachée dans une étape (« Mais si… ») ; pas de mot vague sans seuil.
  - G4 INVEST : la story est indépendante, négociable (le besoin plutôt qu'une solution imposée), porteuse de valeur pour un client, estimable, petite (ou découpée en tranches livrables seules) et testable.
  - G5 estimation justifiée : les points sont justifiés de façon vérifiable (comparaison avec des travaux connus de l'équipe, ou facteurs de complexité explicites) et cohérents avec le découpage éventuel et la capacité de l'équipe.
  - G6 prête pour l'affinage : l'équipe pourrait la discuter en affinage sans réécriture majeure : le périmètre est clair et les questions ouvertes sont celles qu'il faut trancher.

## Le décompte, fixé avant

- Pour chaque item, chaque juge et chaque question, les deux ordres sont ramenés à « Boussole », « générique » ou « égalité ». **Une story ne gagne que si les deux ordres la désignent** ; deux avis contraires, ou un avis et une égalité, font une égalité (règle prudente de MT-Bench, Zheng et al., 2023).
- **Mesure principale** : le choix d'ensemble, par juge : victoires, égalités et défaites de Boussole sur les n items complets ; taux de victoires avec l'intervalle de Wilson à 95 % ; test du signe bilatéral (égalités écartées).
- **Mesures secondaires** : chaque critère ; la constance entre les deux ordres (biais de position) ; l'accord entre les deux juges (part d'accord et kappa de Cohen) ; ce que mesure le code sur les deux bras (scénarios, lignes que l'éditeur de Boussole ne lit pas, branches cachées, scénarios à plusieurs actions, étapes vagues, longueur) ; coût et durée de chaque bras.
- Les cas où le générique gagne sont rapportés avec les justifications du juge, sans tri.

## Budget et arrêt

- **3 $ d'appels réels au plus**, au ledger du worktree (`data/runtime/ledger.jsonl`), qui fait foi.
- Estimation par item : Boussole 0,35 à 0,45 $, générique 0,10 à 0,15 $, quatre avis de juge 0,15 à 0,20 $, soit 0,60 à 0,80 $ : **4 items attendus, 5 si les coûts le permettent**, moins que les 6 à 8 de la consigne. Le budget est le plafond strict de la consigne ; le nombre d'items est ce qui cède.
- Un item ne démarre que si le reste couvre 1,2 fois la somme des appels les plus chers déjà vus (0,94 $ avant le premier) ; chaque appel vérifie aussi, avant de partir, que 1,5 fois le plus cher de son type tient sous le plafond. Un item incomplet est écarté du décompte principal et signalé.
- Si une réponse vient d'un autre modèle que celui demandé (secours OpenAI, repli après un refus, rejeu), la comparaison s'arrête : ce ne serait plus la même expérience.

## Limites connues d'avance

- **Peu d'items** : avec n = 4 ou 5, l'intervalle est large, et même 4 victoires sur 4 ne seraient pas significatives (test du signe, p = 0,125). C'est une mesure, pas une preuve.
- **Des juges de la même famille** que le rédacteur des deux bras (Claude), non calibrés sur des avis humains ; les juges de modèles de langue favorisent les réponses longues et structurées. Les deux bras sont écrits par le même modèle, ce qui limite l'auto-complaisance à l'un des deux, pas le goût du juge pour une forme.
- **La grille connaît les règles de Boussole** (G3 reprend la règle ajoutée par ce chantier) ; le prompt générique ne les connaît pas. C'est précisément la différence entre les deux, mais un juge qui note sur nos règles nous favorise.
- **Ce n'est pas un GPT personnalisé bien configuré** (backlog, stories de référence et vélocité chargés en connaissance) : la comparaison mesure Boussole contre un assistant généraliste nourri de la même matière brute. Une telle configuration rapprocherait le générique de la première étape de Boussole, sans les contrôles, la relecture ni la traçabilité.
- **Entrées de l'oracle**, pas celles du bloc Comprendre (citation clé = première phrase du retour, pas la phrase la plus parlante).

## Écarts au protocole

- **20/11, après l'item 1 (JAL-124)** : le rendu de la story de Boussole pour le juge écrivait « comparable que JAL-127 » au lieu de « comparable à JAL-127 », et le motif de découpage en anglais (« paths »). Ce sont des coquilles de l'éval, pas de Boussole, et elles ne pouvaient jouer que contre Boussole. Corrigées pour les items suivants. JAL-124 n'est pas rejugé : ses quatre avis donnent déjà Boussole sur le choix d'ensemble, sur le découpage (G4) et sur l'estimation (G5), les seules questions que ces lignes touchent ; le texte exact qu'ont lu ses juges reste dans [`JAL-124/boussole-pour-le-juge.md`](JAL-124/boussole-pour-le-juge.md).
