# Phase 5a : le dossier du jury (premier jet) et le kit de Blaise

> 🤖 **Mémoire des agents.** Consignes d'un chantier sans code, écrites par l'orchestrateur le 19/11/2026 d'après la revue du jury ([`revues/2026-11-19-jury.md`](../revues/2026-11-19-jury.md)). Il tourne en même temps que les branchements finaux et le copilote borné.

## Pourquoi

La revue donne 14,3 / 20, dont 12 en présentation (pas de dossier, pas de deck, pas de script) et 14 en démarche. Surtout, elle dit : « le dépôt ne permet pas encore de dire ce que Blaise a décidé, relu et compris », alors que « Qu'avez-vous fait vous-même ? » sera la première question d'un jury qui enseigne Claude Code. Le sujet demande aussi de documenter l'usage de l'IA. Ce chantier écrit la porte d'entrée du jury et prépare ce que Blaise doit faire lui-même, pour que sa part soit réelle, mesurée et défendable.

## À lire d'abord

Le sujet ([`sujet/sujet.md`](../sujet/sujet.md)), la revue (en entier), [`recherche/thiga.md`](../recherche/thiga.md), [`recherche/questions-jury.md`](../recherche/questions-jury.md), [`cahier-des-charges.md`](../cahier-des-charges.md), [`journal-de-bord.md`](../journal-de-bord.md), puis au besoin les journaux des chantiers (`journal/`), [`architecture.md`](../architecture.md), [`copilote.md`](../copilote.md), [`formaliser.md`](../formaliser.md) et les rapports d'éval (`evals/rapports/`).

## Ce qu'il faut écrire

Tout en français, clair pour un lecteur pressé, verdict d'abord, chaque chiffre avec sa source dans le dépôt, fait / déduction / opinion séparés quand ça compte, aucune promesse que le dépôt ne tient pas.

**Deux dépôts.** Ce dépôt est celui du produit : il reçoit les documents 1 à 3. La préparation personnelle de Blaise (documents 4 à 7 : réponses préparées, kit, plan du deck, script) vit dans son dépôt privé de préparation, jamais dans celui-ci ni dans son historique (voir « Pratique »).

1. **`README.md`**, la porte d'entrée du jury (il dit aujourd'hui « En construction ») : ce qu'est Boussole et pour qui (Camille, PO de Jalon), le problème, les trois fonctions du sujet et ce qui les relie (brief, courrier, copilote), les principes (l'agent propose, le PO décide ; le code calcule, l'IA juge ; chaque affirmation a sa preuve ; un retour client est une donnée non fiable ; le coût est piloté), lancer la démo en trois commandes (vérifiées dans `package.json` et en les lançant), le parcours en six étapes, un schéma d'architecture (Mermaid, simple), tests et évals en chiffres avec leurs limites, et les liens vers le reste.
2. **`docs/restitution/demarche.md`** : comment le problème a été compris (recherche, cahier des charges), les décisions produit et ce qui a été refusé (avec pourquoi), la méthode de construction assistée par IA (orchestration d'agents par phases, consignes, propriété des fichiers, évals, coûts réels et durées), et un tableau **« IA / Blaise / contrôle par le code »** : ce que chacun a fait, décidé ou vérifié. Laisse en évidence, à compléter, les lignes qui attendent les vérifications de Blaise (kit ci-dessous). Puis les évals et leurs limites (dont A6, A7 et l'éval des stories défavorable sur 2 items), et la suite.
3. **`docs/restitution/couverture.md`** : chaque exigence du sujet → où elle est (écran, route, fichier), à quel niveau, avec la preuve. Pars du § 5 de la revue et revérifie-le dans le code.
4. **`questions-reponses.md`** (dans le dépôt de préparation) : les 15 questions dures de la revue (§ 6) et celles de `recherche/questions-jury.md`, dédoublonnées et classées par risque ; pour chacune, une réponse de 2 à 4 phrases, la preuve (fichier, écran, chiffre), et « à valider par Blaise » quand la réponse dépend de lui.
5. **`kit-blaise.md`** (dans le dépôt de préparation) : ce que Blaise doit faire lui-même, classé par valeur pour le jury, avec pour chacun le temps estimé, le protocole pas à pas, le matériel prêt à l'emploi et l'endroit où noter le résultat. Au moins : jouer la démo une fois avec le script ; trancher les décisions ouvertes, chacune avec un choix par défaut (la date de la restitution ; sur place ou en visio ; les noms Boussole et Jalon ; un lien vers le dépôt ou l'appli pour le jury, par défaut plus tard ; le ton des mails mail-036, mail-033 et mail-029 ; les notes CRM ; le pic du Gantt ; les prix de 10, 20 et 32 € par siège, l'ARR de 5,2 M€ et la vélocité de 26 ; les rattachements discutables Chorus Pro, mode présentation et A3 ; plus les choix produit discutables que tu repères) ; annoter à l'aveugle une vingtaine de retours (prépare la feuille : retours choisis sur tous les canaux et les cas difficiles, sans la vérité terrain, et la façon de comparer ensuite) ; le temps de décision chronométré (protocole : mêmes questions, retours bruts contre Boussole) ; le calibrage du juge des stories (propose le protocole le moins cher, avec son coût en appels) ; la relecture du réalisme du jeu. Total visé : 2 à 3 heures, découpables en sessions de 20 à 30 minutes.
6. **`deck-plan.md`** (dans le dépôt de préparation) : le plan du deck pour 30 minutes (10 de démo, 5 d'architecture, 5 de démarche, 10 de questions) : une ligne par diapositive (message, visuel, preuve), et ce qui doit être montré ou tu (§ 7 de la revue).
7. **`script-demo.md`** (dans le dépôt de préparation) : premier jet du script de la démo de 10 minutes, minuté, geste par geste et phrase par phrase, avec les pièges (chemin enregistré, mode hybride, « Revenir au matin ») et le plan B sans réseau. Il sera repris après les branchements et la passe d'interface.

## Ne pas faire

- Aucun changement de code, de données ou de tests. Seuls fichiers écrits : dans ce dépôt, `README.md` et `docs/restitution/**` ; dans le dépôt de préparation, les quatre fichiers ci-dessus.
- Aucun appel au modèle (budget : 0 $). Pas de publication, pas de message à qui que ce soit.
- Ne rien inventer sur Blaise : ce qu'il a fait se lit dans les journaux (règles posées, consignes, choix) ; tout le reste est « à compléter par Blaise ».

## Pratique

- Worktree `../boussole-wt/dossier`, branche `feat/dossier`. Fichiers temporaires préfixés `dossier-`.
- Le dépôt de préparation (dépôt privé de Blaise, synchronisé toutes les 2 à 4 minutes par `git-autosync`) : lis d'abord son `AGENTS.md`. Écris dans le dossier principal, sur sa branche principale, sans branche, `stash`, `reset`, `checkout` ni `rebase` à la main ; commite seulement tes fichiers (`git add <fichiers>`, jamais `git add -A`), titre court, puis `git push` (refusé : `git pull --rebase` puis `git push`) ; `git status` propre à la fin. Chaque fichier commence par son titre puis le bandeau `> 🤖 **Mémoire des agents.** Blaise : pas besoin de lire.` (l'orchestrateur fera le document court que Blaise lira). Ne touche pas à `LOG-AGENTS.md` ni aux autres fichiers.
- Si tu lances l'appli pour vérifier les trois commandes du README : `scripts/lourd.sh` pour le build, un port libre (pas 4174), en rejeu, et tout fermé ensuite.
- Pas de retour à la ligne en dur au milieu d'un paragraphe ; bandeau `> 🤖 **Mémoire des agents.**` seulement sur les fichiers pour les agents (le README et les documents de `restitution/` sont pour le jury et pour Blaise : pas de bandeau, mais une ligne de date et de statut « premier jet »).

## Fini quand

Les sept documents sont écrits, relus une fois en entier pour la clarté et l'exactitude (chaque chiffre retrouvé dans le dépôt), commités et poussés sur `feat/dossier`, `git status` propre. Rapport final de 300 mots au plus : ce qui est écrit, ce qui attend Blaise (avec le temps total du kit), les trois réponses du jury les plus fragiles, ce qui devra être repris après les branchements et la passe d'interface.
