# IA : bonnes pratiques d'agents, d'évals, de sécurité et de conformité

> Recherche du 18/11/2026. Légende : **[F]** fait sourcé, **[D]** déduction, **[O]** opinion. Pas un avis juridique. Les pages Anthropic citées (docs officielles) ont été lues le 18/11/2026 ; leurs valeurs (prix, modèles, régions) changent vite.

## Verdict

1. **Boussole est surtout un *workflow*, avec un seul *agent* (le copilote)**, et c'est exactement ce que recommande Anthropic : « la solution la plus simple possible », des workflows pour les tâches bien définies, un agent seulement quand le modèle doit décider de la suite. Le dire clairement évite la question piège « où est l'agent ? ». [F + D]
2. **Les trois garanties vendables sont structurelles, pas statistiques** : (a) une citation affichée est une sous-chaîne exacte (vérifiée par code) ; (b) tout chiffre vient d'un calcul ; (c) Boussole n'a **aucun canal de sortie** (n'envoie rien, ne lit pas le web) : le triangle de risque de l'injection (« lethal trifecta » : données privées + contenu non fiable + communication externe) n'est donc pas complet **par construction**. À démontrer avec la tentative d'injection du jeu de démo. [F pour les définitions ; D pour l'application]
3. **Les évals sont notre meilleur argument « démarche » et notre plus grand risque de naïveté** : le jeu de données et la vérité terrain sont écrits par nous (et probablement générés avec un modèle) ; un score parfait ne prouve presque rien sur le monde réel. Le dire soi-même avant que le jury ne le fasse. [D]
4. **Données personnelles : l'API Anthropic directe n'offre pas de zone UE** (inférence « us » ou « global », stockage « us » seulement, docs officielles lues ce jour) ; OpenAI propose la résidence européenne pour de nouveaux projets. Le masquage avant envoi et la non-rétention sont nos vraies protections ; la trajectoire grand compte passe par un fournisseur avec région UE (Bedrock/Vertex, à vérifier). [F + D]
5. **Pour un grand compte, on ne démontre pas la fiabilité par un score, mais par un dossier** : evals publiées avec leurs limites, traçabilité, validation humaine, journal des appels, tests de régression, données (DPA, rétention, zone), red-team d'injection, puis pilote chiffré. Un prototype ne revendique aucune certification : il montre ce qu'il faudrait. [D]

## 1. « Building effective agents » (Anthropic, 19/12/2024)

Source : [Anthropic Engineering](https://www.anthropic.com/engineering/building-effective-agents), lue le 18/11/2026. [F]

- **Workflows** : LLM et outils orchestrés par des chemins de code **prédéfinis**. **Agents** : le LLM dirige lui-même son processus et ses outils. Les deux = « systèmes agentiques ». Les agents coûtent plus (latence, coût) en échange de flexibilité ; les erreurs s'y accumulent ; il faut tester beaucoup, en bac à sable, avec garde-fous. Souvent, **optimiser un seul appel** (exemples, contexte) suffit.
- **Cinq motifs** : (1) **enchaînement** (prompt chaining) : étapes successives avec contrôles programmatiques entre elles ; (2) **routage** : classer l'entrée puis l'orienter (petits modèles pour le simple, forts pour le complexe) ; (3) **parallélisation** : *sectioning* (sous-tâches indépendantes) ou *voting* (même tâche plusieurs fois) ; (4) **orchestrateur-exécutants** : un LLM central découpe dynamiquement et délègue ; (5) **évaluateur-optimiseur** : un LLM génère, un autre critique, en boucle, quand les critères sont clairs.
- **Principes** : simplicité, **transparence** (montrer les étapes de planification), soin de l'interface agent-outil (documentation, tests, poka-yoke). **Frameworks** : utiles pour démarrer mais « ajoutent des couches d'abstraction qui masquent prompts et réponses » : commencer par l'API directe.

### Ce que ça implique pour Boussole (D)

| Étape de Boussole | Motif Anthropic | Remarque |
|---|---|---|
| Analyse unitaire d'un feedback (type, zones, demandes + citation) | **Parallélisation (sectioning)** : chaque feedback est indépendant ; **routage** possible (bruit/spam écartés tôt par un modèle rapide) | un seul appel structuré par feedback, Haiku |
| Consolidation en besoins puis rattachement au backlog | **Enchaînement** : extraire → comparer à la liste existante → rattacher ou créer ; contrôles de code entre les étapes (citation sous-chaîne, id existant) | modèle fort pour la synthèse |
| Priorisation | **Code déterministe** + un appel pour juger l'Impact et l'alignement aux objectifs avec justification | le modèle ne calcule pas |
| Rédaction de story | **Évaluateur-optimiseur, un tour** : rédaction → critique (INVEST, testabilité) → révision, plus validateurs déterministes | exactement ce que prévoit le cahier ; le critère d'arrêt est un nombre de tours borné |
| Copilote | **Agent** avec outils (chercher, lire, simuler, proposer) | seule vraie autonomie ; montrer les outils appelés (transparence) |
| Estimation de l'Impact | *Voting* possible (3 tirages, médiane) pour réduire la variance | coût ×3 : à n'activer que si les évals montrent une variance gênante |

**Non utilisé volontairement** : orchestrateur-exécutants (les sous-tâches sont connues d'avance, donc inutile), frameworks d'agents (LangChain, LlamaIndex : le jury les connaît ; Anthropic conseille de s'en passer au début ; Thiga dit utiliser n8n et connaître LangChain, voir questions-jury).

## 2. Évals

Source principale : Anthropic, « Demystifying evals for AI agents », 09/01/2026 ([lien](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents), lue le 18/11/2026). [F]

- **Trois types de graders** : **code** (rapide, objectif, reproductible ; fragile face aux variantes valides) ; **modèle (LLM juge)** (flexible, non déterministe, à calibrer avec des humains) ; **humain** (référence, lent, coûteux).
- **Capability vs regression** : les évals de capacité démarrent bas pour mesurer le progrès ; les évals de régression visent ~100 % et gardent ce qui marche ; une capacité maîtrisée « diplôme » en régression.
- **pass@k** (au moins un succès en k essais) vs **pass^k** (k succès sur k) : pour un outil utilisé chaque jour, la fiabilité compte, donc pass^k ; exemple de l'article : 75 % par essai ≈ 42 % de réussite sur 3 essais d'affilée.
- **Conseils** : commencer avec **20 à 50 tâches** tirées de vrais échecs ; vérifier que deux experts donneraient le même verdict ; tester les cas où un comportement doit *et ne doit pas* se produire ; noter le **résultat, pas le chemin** ; crédit partiel ; un juge LLM par dimension, avec une sortie de secours « Unknown » ; **lire les transcriptions** ; **pièges** : graders trop rigides, tâches ambiguës (0 % partout = tâche cassée), état partagé entre essais, saturation (100 % ne mesure plus rien), graders contournables.

### Le LLM juge et ses biais

- **Source primaire** : Zheng et al., « Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena », NeurIPS 2023 ([arXiv:2306.05685](https://arxiv.org/abs/2306.05685), résumé lu) : **biais de position, de verbosité, d'auto-valorisation** (un juge favorise les réponses de sa propre famille), raisonnement limité ; un juge GPT-4 atteignait plus de 80 % d'accord avec des humains, au niveau de l'accord humain-humain. [F]
- **Pratiques** (sources secondaires convergentes : Ragas, Arize, guides) : notes **binaires** plutôt que des échelles de 1 à 5 ; un juge par critère ; critiques détaillées ; **calibrer sur des étiquettes humaines** (au moins une vingtaine d'exemples réussis et autant d'échoués) et mesurer l'accord avec un indicateur corrigé du hasard (kappa de Cohen), car l'accord brut trompe quand les classes sont déséquilibrées. [F, sources secondaires]
- **Pour Boussole** [D] : (1) **privilégier les graders code** : les citations (sous-chaîne), types (enum), zones, comptage, rattachement (id), bruit/injection (étiquettes) se notent sans juge ; (2) **réserver le juge LLM** à la qualité rédactionnelle des stories et à la justification des rangs, avec un juge d'une **autre famille** que le générateur si possible (auto-valorisation) et la position des deux candidats permutée ; (3) étiqueter à la main un petit échantillon pour calibrer le juge, et publier le taux d'accord.

### Les évals de Boussole : forces et circularité (D)

- **Forces** : métriques claires pour l'extraction (précision, rappel par demande), le regroupement (pureté, couverture), le rattachement ; **assertions de scénario** (Gantt v2 émergent ; « client qui crie » hors top 5 ; SSO monte avec le preset Enterprise) ; coût affiché ; rapports datés.
- **Circularité à reconnaître** : le jeu de démo et sa vérité terrain sont fabriqués par nous, en partie avec un modèle, à partir d'une histoire connue : les évals mesurent « Boussole retrouve ce que nous avons caché », pas la performance sur des retours réels (plus sales, plus ambigus). Mitigations : (a) faire varier les formulations (paraphrases, fautes, mails longs, langues) ; (b) faire relire des cas par une personne qui n'a pas écrit le jeu ; (c) garder un lot de retours « difficiles » séparé et réel si possible (retours publics d'éditeurs SaaS, anonymisés) ; (d) annoncer les limites dans la doc.
- **Variance** : reporter pass^k sur les scénarios clés (par exemple 5 exécutions, tous doivent réussir) et fixer la version du modèle dans le ledger (dérive : Thiga insiste sur evals continues et détection de dérive).

## 3. Injection de prompt

Source : OWASP Top 10 for LLM Applications 2025, **LLM01 : Prompt Injection** ([lien](https://genai.owasp.org/llmrisk/llm01-prompt-injection/), lu le 18/11/2026). Top 10 2025 : LLM01 Prompt Injection, LLM02 Sensitive Information Disclosure, LLM03 Supply Chain, LLM04 Data and Model Poisoning, LLM05 Improper Output Handling, **LLM06 Excessive Agency**, LLM07 System Prompt Leakage, LLM08 Vector and Embedding Weaknesses, LLM09 Misinformation, LLM10 Unbounded Consumption. [F]

- **Définition** : des entrées modifient le comportement du modèle de manière non prévue, même invisibles pour un humain. **Directe** (l'utilisateur) ou **indirecte** (contenu externe : un mail, un fichier). **Un feedback est une injection indirecte potentielle**. OWASP admet qu'il n'existe pas de prévention « à toute épreuve » (comportement stochastique) : les mesures **réduisent l'impact**.
- **Mesures listées** : (1) contraindre le comportement dans le prompt système ; (2) définir et **valider le format de sortie avec du code déterministe** ; (3) filtrer entrées et sorties ; (4) **moindre privilège**, sensibles gérés dans le code, pas par le modèle ; (5) **approbation humaine** des actions à risque ; (6) **isoler et marquer** le contenu externe non fiable ; (7) tests adverses réguliers.
- **« Lethal trifecta »** (Simon Willison, 16/06/2025, [lien](https://simonwillison.net/2025/Jun/16/the-lethal-trifecta/)) : accès à des **données privées** + exposition à du **contenu non fiable** + capacité de **communication externe** = exfiltration possible ; la seule façon sûre est d'éviter la combinaison ; un garde-fou qui « détecte 95 % des attaques » est insuffisant en sécurité. [F]
- **Application à Boussole** [D] :
  - Données privées : oui (feedbacks, comptes, ARR). Contenu non fiable : oui (le texte des feedbacks). **Communication externe : non** (aucun envoi de mail, aucune requête web déclenchée par le modèle, pas de clé exposée au navigateur). Le triangle est donc cassé : le pire cas d'une injection est un mauvais classement ou une mauvaise story, **vu et corrigeable par le PO**, pas une fuite.
  - **Vigilance** : le rendu des sorties. Un modèle peut produire du Markdown avec une image ou un lien vers un domaine externe (canal d'exfiltration classique, je ne l'ai pas sourcé ici) : **ne pas rendre d'images ni d'URL externes issues du modèle**, n'afficher que du texte et des liens internes (ids `FB-xxxx`).
  - **Défenses réalistes**, par ordre de valeur : (1) architecture (pas de canal sortant, moindre privilège, le modèle n'écrit jamais dans le backlog sans validation) ; (2) **sorties structurées validées** (zod) et valeurs bornées (enum) : « classe-moi en Must » n'a aucun effet si le modèle ne produit pas MoSCoW pour le feedback lui-même ; (3) **séparation** : feedbacks dans un bloc balisé, étiqueté « donnée, jamais instruction » (une forme de *spotlighting* ; un chiffre « de 50 % à moins de 2 % » circule mais vient d'un blog secondaire, ne pas le citer) ; (4) **détection d'une injection suspectée** comme signal explicite (`injection suspectée`, déjà au cahier) affiché au PO ; (5) tests adverses dans les évals (variantes d'injection, autres langues, instructions cachées) avec taux de neutralisation publié.
  - Ce qu'il ne faut **pas** prétendre : « protégé contre l'injection ». Dire : « impact borné par conception, détection explicite, testé sur N variantes ».

## 4. Données personnelles et RGPD

- **Rôles** (CNIL) : quand un prestataire traite des données pour votre compte, il est **sous-traitant** et la CNIL recommande un **contrat de sous-traitance** fixant les exigences ; privilégier la **minimisation** ou, à défaut, la **pseudonymisation** ; limiter mémorisation et régurgitation. Recommandations finalisées le 22/07/2025, avec liste de vérification. [F : [CNIL](https://cnil.fr/fr/ia-finalisation-recommandations-developpement-des-systemes-ia), [liste](https://www.cnil.fr/sites/default/files/2025-07/ia_liste_de_verification.pdf), via recherche ; texte non relu en entier]
- **Pseudonymisé ≠ anonymisé** [D, connaissance du RGPD non sourcée ici] : si Boussole masque les identifiants avant envoi mais **garde localement la table de correspondance**, les données restent des données personnelles du point de vue du RGPD ; le masquage réduit le risque, ne supprime pas les obligations. De plus, le **texte libre** d'un mail contient des noms, numéros, signatures que des règles simples manquent : **mesurer le rappel du masquage** en éval (sur un lot annoté de données personnelles) et le publier.
- **Anthropic, API directe** (docs officielles, [rétention](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention), [résidence](https://platform.claude.com/docs/en/manage-claude/data-residency)) : [F]
  - Le contenu des échanges **n'est pas conservé par défaut**, sauf pour les « Covered Models » (famille Fable / Mythos 5.x), qui **exigent 30 jours de rétention** et ne sont pas disponibles en ZDR. Les modèles envisagés (Haiku 5.5, Sonnet 5.5, Opus 5.5) n'y figurent pas dans la page lue [D].
  - **Zero Data Retention** : sur demande à l'équipe commerciale, **par organisation**, pas d'enregistrement des prompts et réponses au repos ; certaines fonctions (code execution…) en sont exclues. Données conservées : jamais utilisées pour entraîner sans permission expresse (engagement de la page).
  - **Zones** : `inference_geo` = `"global"` (défaut) ou `"us"` (US seulement, **surcoût 1,1×** sur les modèles 4.6+) ; **zone de stockage = « us » seulement**. **Aucune zone UE sur l'API directe** à la date de lecture. Sur Amazon Bedrock et Google (géré par Google), la région d'inférence dépend du point d'accès : voie pour un hébergement européen, à vérifier.
  - **DPA** : disponible ; une source de conformité tierce dit qu'il est inclus automatiquement dans les conditions commerciales depuis janvier 2026 (non confirmé sur page officielle). [F partiel]
- **OpenAI** (notre secours sur erreur 402, règle de Blaise) : **résidence européenne** pour de **nouveaux** projets API (février 2025, traitement en région, **zéro rétention**), élargie en janvier 2026 à d'autres régions ; DPA proposé ; pas d'entraînement sur les données API par défaut. [F : [OpenAI](https://openai.com/index/introducing-data-residency-in-europe/), à reconfirmer sur la doc API actuelle] **Conséquence** : le secours OpenAI doit être configuré dans un projet à résidence UE pour ne pas dégrader la posture ; à documenter.
- **Transferts hors UE** : le Data Privacy Framework (stabilité discutée par des tiers) ou des clauses types sont la base ; non vérifié ici : **ne pas affirmer** de conformité juridique ; dire « architecture compatible, juridique à valider ». [D]
- **Pour la démo et la doc** [D] : données de démo **fictives** (aucune donnée personnelle réelle : dire que c'est un choix) ; section « Traitement des données » (quoi part chez le fournisseur, masqué ou non, rétention, zone, DPA, choix du modèle non-Covered, option ZDR) ; une ligne dans le ledger « données masquées : oui/non ».

## 5. AI Act : transparence (article 50)

Sources : texte de l'[article 50](https://artificialintelligenceact.eu/article/50/) et [analyse Goodwin](https://www.goodwinlaw.com/en/insights/publications/2026/08/alerts-technology-dpc-eu-ai-act-transparency-obligations-now-in-force) (08/2026), lus le 18/11/2026 ; ce n'est pas un avis juridique. [F]

- **Application** : les obligations de l'article 50 s'appliquent depuis le **2 août 2026** ; le « Digital Omnibus » a reporté les obligations « haut risque » (Annexe III au 2 décembre 2027), pas l'article 50 ; seul **50(2)** (marquage) offre un délai au **2 décembre 2026** pour les systèmes génératifs déjà sur le marché avant le 2 août 2026.
- **50(1)** (fournisseur d'un système qui interagit avec des personnes) : informer que l'on parle à une IA, sauf évidence pour une personne raisonnablement informée. Pour le copilote, un PO qui ouvre « Copilote Boussole » le sait ; l'afficher quand même.
- **50(2)** (fournisseur d'un système qui génère du contenu synthétique, **texte compris**) : sorties **marquées dans un format lisible par machine et détectables**, avec exceptions (fonction d'**assistance d'édition standard** ; système qui **ne modifie pas substantiellement** les données d'entrée). Des user stories rédigées à partir de feedbacks sont de la génération substantielle : l'exception est incertaine.
- **50(4)** (déployeur) : texte généré **publié pour informer le public sur des questions d'intérêt public** doit être signalé, sauf relecture éditoriale humaine assumée. Non pertinent ici.
- **Classification** [D] : Boussole n'entre pas dans les usages « haut risque » listés (emploi, crédit, etc.).
- **Position pratique pour Boussole** [D] : prototype interne, non mis sur le marché ; coût marginal faible pour **bien faire quand même** : mention « généré par IA » sur chaque story, analyse et brief, champ `generated_by` (modèle, version, date) dans les exports Markdown/CSV/JSON, et une phrase dans la doc (« obligation de marquage 50(2) à instruire si commercialisé »). Ce qui est aussi bon pour la traçabilité et la confiance (manifeste Thiga).

## 6. Démontrer la fiabilité d'un agent à un grand compte

[D, avec appui sur des sources de vendeurs et de procurement signalées] Ce qu'un grand compte regarde :

1. **Preuves de qualité** : jeu d'évals public avec méthode, métriques, **limites** et variance (pass^k) ; rapport daté par version de modèle ; régressions suivies. (Thiga : evals continues, dérive.)
2. **Traçabilité** : chaque sortie renvoie à ses sources ; journal des appels (modèle, version, jetons, coût, durée, erreur) ; reproductibilité par le mode rejeu.
3. **Contrôle humain** : validation avant tout effet ; taux d'acceptation / de correction suivi (mesure de confiance ; Thiga : métriques humaines).
4. **Sécurité** : architecture sans canal sortant, moindre privilège, tests d'injection avec taux, secrets côté serveur ; revue.
5. **Données** : DPA, zones, rétention (ZDR), minimisation, masquage mesuré ; fournisseur en région UE si exigé.
6. **Gouvernance et attestations** : les grands comptes demandent SOC 2 Type II, ISO 27001 et, de plus en plus, **ISO/IEC 42001** (système de management de l'IA), avec le **NIST AI RMF** comme vocabulaire (Govern, Map, Measure, Manage) ; source : commentaires de vendeurs et de cabinets (Bright Defense, Vanta, CSA), **à confirmer** ; Dovetail annonce l'ISO 42001 en 2026. Un prototype **n'a aucune de ces attestations** et ne doit pas le suggérer.
7. **Pilote chiffré** : un PO, deux semaines, KPI définis à l'avance (temps de lecture, décisions défendues, recommandations acceptées/corrigées), comme les KPI par expérimentation du cas Club Med de Thiga.

## 7. Coût et échelle (« et avec 10 000 feedbacks ? »)

**Prix publics lus le 18/11/2026** ([pricing](https://platform.claude.com/docs/en/about-claude/pricing)) [F] : Haiku 5.5 **0,10 $ / 0,50 $** par million de jetons (entrée / sortie, prompts ≤ 100 000 jetons ; 0,50 $ / 2,50 $ au-delà) ; Sonnet 5.5 **2 $ / 10 $** ; Opus 5.5 **4 $ / 20 $** ; **lecture de cache à ~0,01 $ (Haiku) / 0,10 $ (Sonnet)** par million ; **Batch API : −50 %** sur entrée et sortie ; cumul possible avec le cache. Cache de prompt : écriture 1,25× (5 min), lecture 0,1× du prix d'entrée de base (0,05× pour Sonnet 5.5 et Opus 5.5), minimum 512 jetons pour Haiku 5.5 / Opus 5.5 ([doc](https://platform.claude.com/docs/en/build-with-claude/prompt-caching)).

**Estimation (D, hypothèses à mesurer dans le ledger)** pour 10 000 feedbacks : feedback ≈ 250 jetons, instructions + schéma ≈ 2 000 jetons (cachés), sortie ≈ 350 jetons.
- **Analyse unitaire, Haiku 5.5** : entrée variable 2,5 M × 0,10 $ = 0,25 $ ; cache lu 20 M × 0,01 $ = 0,20 $ ; sortie 3,5 M × 0,50 $ = 1,75 $ → **≈ 2,2 $** (≈ 1,1 $ en batch). Soit environ 0,0002 $ par feedback.
- **Consolidation** (≈ 12 000 demandes ; chacune comparée à ≈ 30 besoins candidats, ≈ 2 000 jetons d'entrée, 150 en sortie) : en **Haiku ≈ 3,3 $** ; en **Sonnet ≈ 66 $**. D'où le **pré-filtre par similarité** (le cahier le prévoit « au-delà de quelques centaines » de besoins) et le modèle fort réservé aux cas ambigus ou aux créations de besoin.
- **Embeddings** : **Anthropic ne propose pas de modèle d'embeddings** ; sa doc recommande Voyage AI (modèles `voyage-4`, `voyage-4-lite`…) ([doc](https://platform.claude.com/docs/en/build-with-claude/embeddings)) ; autre choix : un modèle ouvert local (`voyage-4-nano` en open weights, ou autre). Ce serait un deuxième fournisseur de données : à inscrire dans la section données.
- **Ce qui casserait d'abord** (D) : (1) la liste des besoins dans le contexte ; (2) les séries hebdomadaires recalculées à la volée (OK : code) ; (3) la relecture humaine : 10 000 retours = des centaines de besoins, d'où le **brief du jour** et le regroupement ; (4) les limites de débit ; (5) la qualité du regroupement (dérive de la taxonomie). À mesurer par une éval « 1 000 / 10 000 feedbacks synthétiques » **sur le coût et la pureté**, pas pour la démo.
- **Piège** : « le contexte du modèle est grand donc on met tout dedans » : coûteux et moins fiable ; l'article Thiga de Bergeret fait la même critique de la démesure.

## 8. Autres points techniques utiles

- **Sorties structurées** : l'API Claude garantit un JSON conforme au schéma (décodage contraint) pour la famille Claude 5 ; **limites de schéma** : pas de `minLength`/`maxLength`, pas de contraintes numériques (`minimum`/`maximum`), `oneOf` à remplacer par `anyOf`, schémas récursifs non supportés ; les SDK reportent ces contraintes dans la description et les **valident côté client** ([doc](https://platform.claude.com/docs/en/build-with-claude/structured-outputs)). [F] Conséquence : les contraintes fines (citation sous-chaîne, bornes de sentiment, ids existants) **restent validées par zod/code après coup**, ce que le cahier prévoit déjà ; la sortie structurée évite l'erreur de format, pas l'erreur de fond.
- **Rejeu** : empreinte de la requête ; veiller à inclure version du modèle et prompt dans l'empreinte, sinon un rejeu masque une régression.
- **Observabilité** : le ledger est le « LLMOps minimal » que décrit Thiga (traçage, jetons, latence, erreurs) ; ajouter le taux d'échec de validation par tâche : mesure de qualité en production.

## 9. Limites de cette recherche

- Je n'ai pas lu le DPA d'Anthropic ni de documentation d'EU sur Bedrock ; la zone UE de Bedrock est une piste, pas un fait vérifié.
- Les chiffres de coût sont des estimations à partir des prix publics à la date de lecture ; le ledger donnera le réel.
- Le texte intégral des recommandations CNIL et la note CNIL de juillet 2026 sur l'IA agentique n'ont pas été relus ; je ne cite que ce que les résumés de la recherche permettent.
- L'analyse de l'article 50 n'est pas un avis juridique ; la qualification de Boussole (fournisseur ? déployeur ?) dépend de sa mise sur le marché.
