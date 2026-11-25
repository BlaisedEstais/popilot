# Phase 4c : les défauts trouvés en jouant la démo

> 🤖 **Mémoire des agents.** Consignes d'un petit chantier de code, écrites par l'orchestrateur le 19/11/2026 d'après le rapport du chantier 5b, qui a joué le script de démo trois fois en rejeu.

## Ce qu'il faut corriger

1. **Le bouton « Copilote » caché par une fiche ouverte** (étape 6 du script) : quand une fiche de feedback, de besoin ou d'item est ouverte, le bouton de l'en-tête doit rester visible et cliquable, et ouvrir le copilote à côté de la fiche.
2. **La carte du courrier disparaît au rechargement** : après un courrier, recharger la page doit réafficher sa carte (le serveur garde le dernier passage) jusqu'à ce que le PO la ferme ou revienne au matin de la démo.
3. **Les pluriels** : « 1 retours sur 159 » et tout accord du même genre (chercher les autres).
4. **Les noms de modèles** : jamais d'identifiant brut à l'écran (« claude-haiku-5-5 ») ; un nom lisible (« Claude Haiku 5.5 »), défini à un seul endroit.
5. **« Photo n° 2 » proposé alors que deux photos existent**, jusqu'au rechargement : le numéro proposé doit suivre les photos existantes sans recharger.
6. **Les nombres coupés en fin de ligne** dans les textes écrits par l'IA (« 577 / 536 € » dans le brief) : à l'affichage des textes du modèle (brief, copilote, justifications, stories), les espaces à l'intérieur d'un nombre et avant « € » ou « % » deviennent insécables. Sans changer le texte stocké ni ce qui part au modèle.

## Ne pas faire

- Aucun appel au modèle (budget : 0 $) : rejeu seulement. Ne change ni les consignes envoyées aux modèles, ni les faits qu'ils reçoivent, ni les données de démo.
- Pas de déploiement, pas de publication.

## Pratique

- Worktree `../boussole-wt/finitions`, branche `feat/finitions`, sans `.env` (rejeu). Fichiers temporaires préfixés `finitions-`.
- Commandes lourdes par `scripts/lourd.sh` (jour de semaine : une seule grosse commande à la fois) ; `playwright-cli` muet, navigateur et serveurs fermés à la fin ; port libre (pas 4174) ; jamais de `pkill` large.
- Chaque correction a son test (unitaire ou e2e) qui échouait avant.

## Fini quand

`scripts/lourd.sh pnpm check` vert, `pnpm e2e` vert, `pnpm demo:enregistrer --verifier` vert ; les captures de `docs/restitution/captures/` touchées par ces corrections refaites à l'identique (même cadrage, même nom) ; `docs/journal/2026-11-19-finitions.md` écrit ; branche poussée, `git status` propre, rien d'ouvert. Rapport final de 200 mots au plus.
