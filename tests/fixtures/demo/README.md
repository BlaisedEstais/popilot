# Jeu factice de test

> 🤖 **Mémoire des agents.** Blaise : pas besoin de lire.

Petit jeu de données conforme au contrat de `data/demo/` (voir `docs/architecture.md`, « Données de démo »), écrit par le chantier « squelette » le 18/11/2026. Il sert aux tests automatiques et de repli quand `data/demo/` n'existe pas (le Store s'initialise alors depuis ici et `/api/health` l'indique : `seedSource: "fixture"`).

Contenu : 3 comptes, 1 prospect, 3 zones produit, 4 items de backlog (dont 2 stories de référence), 2 besoins annotés et une source par canal (plus un ticket à description sur plusieurs lignes, un message en anglais et une arrivée en direct avec une tentative d'injection). Ce n'est pas le jeu de la démo : ne pas l'enrichir pour la démo, le faire dans `data/demo/`.
