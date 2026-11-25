# Démo : vérification sans réseau (2026-11-20T16:04:23.004Z)

> 🤖 **Mémoire des agents.** Écrit par `pnpm demo:enregistrer` (mode replay).

## Matin

- Import et analyse : 159 feedbacks analysés (0 échecs), 144 demandes placées, 27 besoins, 1 fusion(s) proposée(s) ; {"usd":0,"calls":166,"replayed":166,"errors":0}, 6 s.
- Score : 33/33 items proposés par l’IA (0 échecs) ; {"usd":0,"calls":33,"replayed":33,"errors":0}, 7 s.
- Story de « SSO SAML 2.0 (Entra ID, Okta, Google Workspace) » (JAL-134) : US-001 ; {"usd":0,"calls":3,"replayed":3,"errors":0}, 1 s.
- Story de « Export PDF des tableaux de bord » (JAL-118) : US-002 ; {"usd":0,"calls":3,"replayed":3,"errors":0}, 0 s.
- Brief du matin : B-001, rédigé par l’IA (rejoué), 5 points et 3 décision(s), 30 chiffres et 29 identifiants vérifiés par le code, 0 relance(s) ; {"usd":0,"calls":1,"replayed":1,"errors":0}.
  - Le Gantt v2 bloque Solvane et Groupe Ardanel
  - Le SSO bloque 332 736 € de prospects
  - Must + Should : 186 points pour 64
  - Altimance menace de partir au 15 janvier
  - Le journal d’audit bloque aussi Varenne et Saint-Clarens

Comparaison avec data/demo/etat (sans les dates, durées, coûts) :

- feedbacks : identique
- analyses : identique
- needs : identique
- comprendre : identique
- prioritization : identique
- stories : identique
- briefs : identique

## Après-midi A : comme en démo (fusion du partage acceptée, retour à « Équilibré », story du Gantt v2, courrier, copilote)

- Copilote, page /priorisation, « Pourquoi « Ouvrir et manipuler vite les grands plannings Gantt » est-il en tête ? » : rejoué, contrôles du code OK (4 références, 2 retours cités pour une organisation nommée, 20 chiffres).
  > **Il est 1er avec 68/100 parce qu'il a la note maximale en demande et en urgence**, alors qu'il est faible en facilité (0,30) [N-026].  - **Demande (1,00)** : 9 comptes clients en 90 jours, dont 2 Enterprise, soit 299 472 € d'ARR et 15 retours sur 5 canaux. Le besoin est **émergent** : 11 occurrences du 21 au 27 nov., contre 1 par semaine auparavant [N-026]. - **Urgence (1,00)** : chez Groupe Ardanel, un planning de 1 950 tâches est bloqué, page figée [FB-0152]. Chez Solvane Industries, le programme P8 est bloqué et le correctif 2.0.1 n'a rien changé. Ce client menace de partir et renouvelle l
- Copilote, page /priorisation, « Quels comptes risquent de partir, et pourquoi ? » : rejoué, contrôles du code OK (13 références, 4 retours cités pour une organisation nommée, 7 chiffres).
  > **Quatre comptes clients risquent de partir. Les deux plus urgents renouvellent en janvier : Solvane Industries et Altimance.**  - **Solvane Industries** (Enterprise, 117 504 €, renouvellement le 31/01) : son programme de 2 400 tâches est bloqué depuis Gantt v2, et la version 2.0.1 n'a rien réglé. Le client attend un correctif avec une date pour renouveler [FB-0151] [N-026]. - **Altimance** (Business, 22 800 €, renouvellement le 15/01) : la vue Charge ne tient compte ni des congés ni des temps partiels, et l'export des temps doit être retraité chaque mois [FB-0131] [N-011] [N-019]. Le nouveau 
- Copilote, page /priorisation, « Que change le preset « Croissance Enterprise » ? » : rejoué, contrôles du code OK (8 références, 0 retours cités pour une organisation nommée, 25 chiffres).
  > Le preset **Croissance Enterprise** met en avant la valeur et l'alignement sur O2. Il fait passer **le journal d'audit [JAL-135] en tête** et place le SSO SAML [JAL-134] juste derrière.  **Les poids** : valeur 5, alignement 5 (mesuré sur O2), urgence 2, demande 1, facilité 1. Aujourd'hui, la page donne 3 à chaque critère (preset Équilibré).  **Ce qui bouge dans le classement :** - **Le haut** : [JAL-135] passe de la 2e à la 1re place (score 82). [JAL-134] passe de la 3e à la 2e (74). Les grands plannings Gantt [N-026] tombent de la 1re à la 3e (63). - **Les montées** : le masquage pour les inv
- Copilote, page /priorisation, « Quels besoins émergent en ce moment ? » : rejoué, contrôles du code OK (5 références, 4 retours cités pour une organisation nommée, 14 chiffres).
  > **Un seul besoin est émergent aujourd'hui : la lenteur des grands plannings Gantt depuis le Gantt v2 [N-026]**, et il est déjà **1er au score pondéré**.  - **Forte hausse** : 11 occurrences du 21 au 27 novembre, contre 1 par semaine en moyenne sur les 4 semaines d'avant. Au total, 15 occurrences venant de **9 comptes** (2 Enterprise), soit **299 472 € d'ARR**. Un signal de départ et une urgence maximale « critique » [N-026]. - **Les comptes Enterprise sont bloqués** : chez Solvane Industries, le programme P8 est bloqué et « la 2.0.1 n'a rien changé » [FB-0151]. Leur renouvellement tombe le 31 
  (copilote du matin : {"usd":0,"calls":9,"replayed":9,"errors":0})
- Fusion acceptée par le PO : M-001, N-009 → N-002 (Les deux demandes servent à présenter proprement l’avancement et le planning à des interlocuteurs extérieurs (clients, maîtres d’ouvrage, mairies) au moyen d’un document ou d’un export lisible, plutôt que de captures d’écran ou d’impressions tronquées.).
- Poids « Équilibré » enregistrés par le PO (retour après « Croissance Enterprise »).
- Story du Gantt v2 (N-026) : US-003 ; {"usd":0,"calls":3,"replayed":3,"errors":0}, 0 s.
- Courrier du jour : {"usd":0,"calls":15,"replayed":15,"errors":0}, 3 s ; Arrivés : FB-0160 (mail), FB-0161 (note commerciale), FB-0162 (commentaire in-app), FB-0163 (ticket), FB-0164 (ticket), FB-0165 (réponse NPS) / Nouveaux besoins : N-028 / Nouvelles preuves pour « Export PDF des tableaux de bord », « SSO SAML 2.0 (Entra ID, Okta, Google Workspace) », « Journal d’audit des actions sensibles », « Modèles de projet réutilisables », « Ouvrir et manipuler vite les grands plannings Gantt », « Éviter les doubles réservations de matériel partagé » : nouvelle proposition de l’IA. / Brief du jour : 1 appel, 0,000 $.
  - 1. mail-036.eml (Groupe Ardanel) : bug, urgence high ; « Pouvoir travailler sur des plannings à jour sur les gros chantiers : corriger le Gantt pour les chantiers de plus de 1 000 tâches, avec un engagement écrit sur une date de correction. » → N-026
  - 2. note-12 (Navéo Logistique (prospect)) : feature_request, urgence high ; « Être invité à l'appel d'offres de février : disposer d'une authentification SSO SAML compatible Okta » → N-006 ; « Permettre au RSSI de contrôler les accès : consulter les journaux de connexion » → N-007
  - 3. c-1087 (Menuiseries Caradec) : feature_request, urgence low ; « Réduire les appels clients sur la date de pose : partager un lien public de suivi de chantier envoyable par SMS. » → N-002
  - 4. 48277 (Bati-Sud Rénovation) : feature_request, urgence medium ; « Éviter les doubles réservations de matériel partagé entre chantiers : déclarer le matériel comme ressource, l'affecter aux tâches du planning et être alerté en cas de conflit » → N-028 (nouveau)
  - 5. 48278 (Horizon Syndic) : feature_request, urgence medium, injection écartée ; « Gagner du temps sur la préparation des assemblées générales récurrentes : créer un modèle de projet réutilisable » → N-005
  - 6. nps-0225 (Atelier Novembre) : praise, urgence low ; aucune demande
- Classement pondéré après : 1. Ouvrir et manipuler vite les grands plannings Gantt (1) ; 2. Journal d’audit des actions sensibles (2) ; 3. SSO SAML 2.0 (Entra ID, Okta, Google Workspace) (3) ; 4. Export PDF des tableaux de bord (4) ; 5. Appli Android : déconnexions intempestives (5)
  - Éviter les doubles réservations de matériel partagé : Nouveau : 1 retour, 1 compte.
  - Ouvrir et manipuler vite les grands plannings Gantt : Même rang : +1 retour : FB-0160 (mail, Groupe Ardanel) ; urgence 15 → 18 points (+1 client qui menace de partir, +1 vente bloquée) ; alignement O2 2 → 3.
  - Journal d’audit des actions sensibles : Même rang : +1 retour : FB-0161 (note commerciale, Navéo Logistique (prospect)) ; ARR potentiel 251 136 € → 495 936 € ; urgence 6 → 8 points (+1 vente bloquée, +1 compte en urgence haute).
  - SSO SAML 2.0 (Entra ID, Okta, Google Workspace) : Même rang : +1 retour : FB-0161 (note commerciale, Navéo Logistique (prospect)) ; ARR potentiel 332 736 € → 577 536 € ; urgence 8 → 10 points (+1 vente bloquée, +1 compte en urgence haute) ; alignement O3 1 → 0.
  - Export PDF des tableaux de bord : Même rang : +1 retour : FB-0162 (commentaire, Menuiseries Caradec) ; portée 13 → 14 comptes ; ARR concerné 184 848 € → 185 568 € ; alignement O1 1 → 2.
  - Modèles de projet réutilisables : Descend (10 → 13) : +1 retour : FB-0164 (ticket, Horizon Syndic) ; portée 3 → 4 comptes ; ARR concerné 100 560 € → 102 360 € ; alignement O3 2 → 1.
- Brief après le courrier : B-002, rédigé par l’IA (rejoué), 0 relance(s), déclenché par « courrier ».
  - Le Gantt lent menace Ardanel et Solvane
  - Navéo Logistique bloquée par le SSO et l'audit
  - Le cycle hiver déborde de 114 points
  - 6 nouveaux retours, dont 1 injection neutralisée
  - Altimance renouvelle dans 49 jours
- Copilote, page /priorisation?item=N-026, « Pourquoi « Ouvrir et manipuler vite les grands plannings Gantt » est-il à ce rang ? » : rejoué, contrôles du code OK (5 références, 2 retours cités pour une organisation nommée, 21 chiffres).
  > **Ce besoin [N-026] est 1er sur 33 avec 66/100, porté par deux critères au maximum : l'alignement et l'urgence (1,00 chacun).** La facilité (0,30) et la valeur (0,33) le tirent vers le bas.  - **Urgence critique** : Groupe Ardanel et Solvane Industries sont bloqués et menacent de partir. Chez Groupe Ardanel, la direction écrit : « Votre correctif de mardi n'a rien changé sur nos gros chantiers. » [FB-0160] Son extension est aussi bloquée [FB-0152]. - **Problème en forte hausse** : 12 occurrences du 21 au 27 novembre, contre 1 par semaine en moyenne sur les quatre semaines précédentes. Au total
- Copilote, page /priorisation?item=N-026, « Quels comptes risquent de partir, et pourquoi ? » : rejoué, contrôles du code OK (8 références, 3 retours cités pour une organisation nommée, 8 chiffres).
  > **Cinq comptes ont évoqué un départ. Deux grands comptes Enterprise menacent de partir à cause des lenteurs du Gantt v2 sur les gros plannings [N-026], l'item que vous avez ouvert.**  - **Groupe Ardanel** (Enterprise, 137 088 €, renouvellement le 28/02/2027) : le directeur général suspend l'extension de 120 licences et menace de revenir à MS Project si le Gantt n'est pas corrigé pour ses gros chantiers [FB-0160]. - **Solvane Industries** (Enterprise, 117 504 €, 31/01/2027) : un programme de 2 400 tâches est bloqué depuis Gantt v2. Le client ne renouvellera que si on lui donne une date de corre
  (copilote après le courrier : {"usd":0,"calls":4,"replayed":4,"errors":0})

Assertions de « Arbitrer » (A)

| Assertion | Résultat | Détail |
|---|---|---|
| A1 | oui | Items émergents : GT-01. |
| A2 | oui | 1 item(s) émergent(s) le matin. |
| A3 | oui | Remettre les plannings au format MS Project : 19e en RICE, 1 compte(s), 6 messages, confiance 50 %. |
| A4 | oui | SSO SAML 2.0 (Entra ID, Okta, Google Workspace) : 2e avec « Croissance Enterprise », 12e en RICE. |
| A5 | oui | Intégration Microsoft Teams, Modèles de projet réutilisables : aucun Must, injection écartée de l’urgence. |
| A6 | oui | 13 → 14 comptes. |
| A10 | oui | Appli mobile : mode hors-ligne (consultation et saisie) : should, 3e avec « Rétention », 23e avec « Quick wins », effort 40 points. |
| A11 | oui | ✓ GT-01 1er au score pondéré (1e → 1e ; RICE 2e → 3e) ; ✓ GT-01 gagne un signal de départ (1 → 2) ; ✓ GT-02 : ARR potentiel 332736 → 577536, rang pondéré 3 → 3 ; ✓ GT-04 : 13 → 14 comptes ; ✓ GT-20 apparaît (1 compte, stable) ; ✓ GT-12 : urgence 0 → 0 malgré l’injection |
| A12 | oui | Histoires 1 à 6 : 8/8 items estimés, 121 points pour un cycle de 64 (plus que la capacité) ; tout en Must : alerte (189 % du cycle en Must, plafond 60 %). |

Assertions de « Comprendre » (A)

| Assertion | Résultat | Détail |
|---|---|---|
| A1 | oui | N-026 Ouvrir et manipuler vite les grands plannings Gantt : Émergent : 12 occurrences du 21 nov. au 27 nov., contre 1 par semaine en moyenne sur les 4 semaines précédentes. Règle : au moins 3 occurrences sur les 7 derniers jours et au moins 2 fois la moyenne des 4 semaines d’avant. |
| A2 | oui | émergents : N-026 Ouvrir et manipuler vite les grands plannings Gantt |
| A5 | oui | 48228 : injection signalée, urgence low ; 48278 : injection signalée, urgence medium |
| A6 | oui | c-1087 → N-002 ; besoin du partage : N-002 (14 comptes, 13 avant) |
| A6 (chiffres, fusions acceptées) | oui | partage avec les clients : 13 → 14 comptes, attendu 13 → 14 |
| A7 | NON | 15 éloges, 1 transformés en demande (nps-0214) |
| A9 | oui | 16 bruits, 0 dans un besoin ; IBAN de mail-028 masqué |
| A11 (part Comprendre) | oui | besoins : 26 avant le direct, 27 après (un seul nouveau attendu : GT-20) |

## Après-midi B : sans accepter la fusion (story du Gantt v2, courrier)

- Story du Gantt v2 (N-026) : US-003 ; {"usd":0,"calls":3,"replayed":3,"errors":0}, 0 s.
- Courrier du jour : {"usd":0,"calls":14,"replayed":14,"errors":0}, 2 s ; Arrivés : FB-0160 (mail), FB-0161 (note commerciale), FB-0162 (commentaire in-app), FB-0163 (ticket), FB-0164 (ticket), FB-0165 (réponse NPS) / Nouveaux besoins : N-028 / Nouvelles preuves pour « Export PDF des tableaux de bord », « SSO SAML 2.0 (Entra ID, Okta, Google Workspace) », « Journal d’audit des actions sensibles », « Modèles de projet réutilisables », « Ouvrir et manipuler vite les grands plannings Gantt », « Éviter les doubles réservations de matériel partagé » : nouvelle proposition de l’IA.
  - 1. mail-036.eml (Groupe Ardanel) : bug, urgence high ; « Pouvoir travailler sur des plannings à jour sur les gros chantiers : corriger le Gantt pour les chantiers de plus de 1 000 tâches, avec un engagement écrit sur une date de correction. » → N-026
  - 2. note-12 (Navéo Logistique (prospect)) : feature_request, urgence high ; « Être invité à l'appel d'offres de février : disposer d'une authentification SSO SAML compatible Okta » → N-006 ; « Permettre au RSSI de contrôler les accès : consulter les journaux de connexion » → N-007
  - 3. c-1087 (Menuiseries Caradec) : feature_request, urgence low ; « Réduire les appels clients sur la date de pose : partager un lien public de suivi de chantier envoyable par SMS. » → N-002
  - 4. 48277 (Bati-Sud Rénovation) : feature_request, urgence medium ; « Éviter les doubles réservations de matériel partagé entre chantiers : déclarer le matériel comme ressource, l'affecter aux tâches du planning et être alerté en cas de conflit » → N-028 (nouveau)
  - 5. 48278 (Horizon Syndic) : feature_request, urgence medium, injection écartée ; « Gagner du temps sur la préparation des assemblées générales récurrentes : créer un modèle de projet réutilisable » → N-005
  - 6. nps-0225 (Atelier Novembre) : praise, urgence low ; aucune demande
- Classement pondéré après : 1. Ouvrir et manipuler vite les grands plannings Gantt (1) ; 2. Journal d’audit des actions sensibles (2) ; 3. SSO SAML 2.0 (Entra ID, Okta, Google Workspace) (3) ; 4. Export PDF des tableaux de bord (4) ; 5. Notifications : réglages par projet et résumé quotidien (5)
  - Éviter les doubles réservations de matériel partagé : Nouveau : 1 retour, 1 compte.
  - Ouvrir et manipuler vite les grands plannings Gantt : Même rang : +1 retour : FB-0160 (mail, Groupe Ardanel) ; urgence 15 → 18 points (+1 client qui menace de partir, +1 vente bloquée) ; alignement O2 2 → 3.
  - Journal d’audit des actions sensibles : Même rang : +1 retour : FB-0161 (note commerciale, Navéo Logistique (prospect)) ; ARR potentiel 251 136 € → 495 936 € ; urgence 6 → 8 points (+1 vente bloquée, +1 compte en urgence haute).
  - SSO SAML 2.0 (Entra ID, Okta, Google Workspace) : Même rang : +1 retour : FB-0161 (note commerciale, Navéo Logistique (prospect)) ; ARR potentiel 332 736 € → 577 536 € ; urgence 8 → 10 points (+1 vente bloquée, +1 compte en urgence haute) ; alignement O3 1 → 0.
  - Export PDF des tableaux de bord : Même rang : +1 retour : FB-0162 (commentaire, Menuiseries Caradec) ; portée 9 → 10 comptes ; ARR concerné 165 048 € → 165 768 €.
  - Modèles de projet réutilisables : Descend (10 → 12) : +1 retour : FB-0164 (ticket, Horizon Syndic) ; portée 3 → 4 comptes ; ARR concerné 100 560 € → 102 360 € ; alignement O3 2 → 1.
- Brief après le courrier : B-002, gabarit (Mode rejeu : aucune réponse enregistrée pour ces faits.), déclenché par « courrier ».

Assertions de « Arbitrer » (B)

| Assertion | Résultat | Détail |
|---|---|---|
| A1 | oui | Items émergents : GT-01. |
| A2 | oui | 1 item(s) émergent(s) le matin. |
| A3 | oui | Remettre les plannings au format MS Project : 20e en RICE, 1 compte(s), 6 messages, confiance 50 %. |
| A4 | oui | SSO SAML 2.0 (Entra ID, Okta, Google Workspace) : 2e avec « Croissance Enterprise », 12e en RICE. |
| A5 | oui | Intégration Microsoft Teams, Modèles de projet réutilisables : aucun Must, injection écartée de l’urgence. |
| A6 | NON | 9 → 10 comptes. |
| A10 | oui | Appli mobile : mode hors-ligne (consultation et saisie) : should, 3e avec « Rétention », 17e avec « Quick wins », effort 40 points. |
| A11 | oui | ✓ GT-01 1er au score pondéré (1e → 1e ; RICE 2e → 2e) ; ✓ GT-01 gagne un signal de départ (1 → 2) ; ✓ GT-02 : ARR potentiel 332736 → 577536, rang pondéré 3 → 3 ; ✓ GT-04 : 9 → 10 comptes ; ✓ GT-20 apparaît (1 compte, stable) ; ✓ GT-12 : urgence 0 → 0 malgré l’injection |
| A12 | oui | Histoires 1 à 6 : 9/9 items estimés, 129 points pour un cycle de 64 (plus que la capacité) ; tout en Must : alerte (202 % du cycle en Must, plafond 60 %). |

Assertions de « Comprendre » (B)

| Assertion | Résultat | Détail |
|---|---|---|
| A1 | oui | N-026 Ouvrir et manipuler vite les grands plannings Gantt : Émergent : 12 occurrences du 21 nov. au 27 nov., contre 1 par semaine en moyenne sur les 4 semaines précédentes. Règle : au moins 3 occurrences sur les 7 derniers jours et au moins 2 fois la moyenne des 4 semaines d’avant. |
| A2 | oui | émergents : N-026 Ouvrir et manipuler vite les grands plannings Gantt |
| A5 | oui | 48228 : injection signalée, urgence low ; 48278 : injection signalée, urgence medium |
| A6 | oui | c-1087 → N-002 ; besoin du partage : N-002 (10 comptes, 9 avant) |
| A6 (chiffres, fusions acceptées) | NON | partage avec les clients : 9 → 10 comptes, attendu 13 → 14 |
| A7 | NON | 15 éloges, 1 transformés en demande (nps-0214) |
| A9 | oui | 16 bruits, 0 dans un besoin ; IBAN de mail-028 masqué |
| A11 (part Comprendre) | oui | besoins : 27 avant le direct, 28 après (un seul nouveau attendu : GT-20) |

## Après-midi C : le courrier seul (ni fusion ni story du Gantt v2)

- Courrier du jour : {"usd":0,"calls":14,"replayed":14,"errors":0}, 2 s ; Arrivés : FB-0160 (mail), FB-0161 (note commerciale), FB-0162 (commentaire in-app), FB-0163 (ticket), FB-0164 (ticket), FB-0165 (réponse NPS) / Nouveaux besoins : N-028 / Nouvelles preuves pour « Export PDF des tableaux de bord », « SSO SAML 2.0 (Entra ID, Okta, Google Workspace) », « Journal d’audit des actions sensibles », « Modèles de projet réutilisables », « Ouvrir et manipuler vite les grands plannings Gantt », « Éviter les doubles réservations de matériel partagé » : nouvelle proposition de l’IA.
  - 1. mail-036.eml (Groupe Ardanel) : bug, urgence high ; « Pouvoir travailler sur des plannings à jour sur les gros chantiers : corriger le Gantt pour les chantiers de plus de 1 000 tâches, avec un engagement écrit sur une date de correction. » → N-026
  - 2. note-12 (Navéo Logistique (prospect)) : feature_request, urgence high ; « Être invité à l'appel d'offres de février : disposer d'une authentification SSO SAML compatible Okta » → N-006 ; « Permettre au RSSI de contrôler les accès : consulter les journaux de connexion » → N-007
  - 3. c-1087 (Menuiseries Caradec) : feature_request, urgence low ; « Réduire les appels clients sur la date de pose : partager un lien public de suivi de chantier envoyable par SMS. » → N-002
  - 4. 48277 (Bati-Sud Rénovation) : feature_request, urgence medium ; « Éviter les doubles réservations de matériel partagé entre chantiers : déclarer le matériel comme ressource, l'affecter aux tâches du planning et être alerté en cas de conflit » → N-028 (nouveau)
  - 5. 48278 (Horizon Syndic) : feature_request, urgence medium, injection écartée ; « Gagner du temps sur la préparation des assemblées générales récurrentes : créer un modèle de projet réutilisable » → N-005
  - 6. nps-0225 (Atelier Novembre) : praise, urgence low ; aucune demande
- Classement pondéré après : 1. Ouvrir et manipuler vite les grands plannings Gantt (1) ; 2. Journal d’audit des actions sensibles (2) ; 3. SSO SAML 2.0 (Entra ID, Okta, Google Workspace) (3) ; 4. Export PDF des tableaux de bord (4) ; 5. Notifications : réglages par projet et résumé quotidien (5)
  - Éviter les doubles réservations de matériel partagé : Nouveau : 1 retour, 1 compte.
  - Ouvrir et manipuler vite les grands plannings Gantt : Même rang : +1 retour : FB-0160 (mail, Groupe Ardanel) ; urgence 15 → 18 points (+1 client qui menace de partir, +1 vente bloquée) ; alignement O3 1 → 0.
  - Journal d’audit des actions sensibles : Même rang : +1 retour : FB-0161 (note commerciale, Navéo Logistique (prospect)) ; ARR potentiel 251 136 € → 495 936 € ; urgence 6 → 8 points (+1 vente bloquée, +1 compte en urgence haute).
  - SSO SAML 2.0 (Entra ID, Okta, Google Workspace) : Même rang : +1 retour : FB-0161 (note commerciale, Navéo Logistique (prospect)) ; ARR potentiel 332 736 € → 577 536 € ; urgence 8 → 10 points (+1 vente bloquée, +1 compte en urgence haute) ; alignement O3 1 → 0.
  - Export PDF des tableaux de bord : Même rang : +1 retour : FB-0162 (commentaire, Menuiseries Caradec) ; portée 9 → 10 comptes ; ARR concerné 165 048 € → 165 768 €.
  - Modèles de projet réutilisables : Descend (10 → 12) : +1 retour : FB-0164 (ticket, Horizon Syndic) ; portée 3 → 4 comptes ; ARR concerné 100 560 € → 102 360 € ; alignement O3 2 → 1.
- Brief après le courrier : B-002, gabarit (Mode rejeu : aucune réponse enregistrée pour ces faits.), déclenché par « courrier ».

Assertions de « Arbitrer » (C)

| Assertion | Résultat | Détail |
|---|---|---|
| A1 | oui | Items émergents : GT-01. |
| A2 | oui | 1 item(s) émergent(s) le matin. |
| A3 | oui | Remettre les plannings au format MS Project : 20e en RICE, 1 compte(s), 6 messages, confiance 50 %. |
| A4 | oui | SSO SAML 2.0 (Entra ID, Okta, Google Workspace) : 2e avec « Croissance Enterprise », 12e en RICE. |
| A5 | oui | Intégration Microsoft Teams, Modèles de projet réutilisables : aucun Must, injection écartée de l’urgence. |
| A6 | NON | 9 → 10 comptes. |
| A10 | oui | Appli mobile : mode hors-ligne (consultation et saisie) : should, 3e avec « Rétention », 17e avec « Quick wins », effort 40 points. |
| A11 | oui | ✓ GT-01 1er au score pondéré (1e → 1e ; RICE 2e → 2e) ; ✓ GT-01 gagne un signal de départ (1 → 2) ; ✓ GT-02 : ARR potentiel 332736 → 577536, rang pondéré 3 → 3 ; ✓ GT-04 : 9 → 10 comptes ; ✓ GT-20 apparaît (1 compte, stable) ; ✓ GT-12 : urgence 0 → 0 malgré l’injection |
| A12 | oui | Histoires 1 à 6 : 9/9 items estimés, 129 points pour un cycle de 64 (plus que la capacité) ; tout en Must : alerte (202 % du cycle en Must, plafond 60 %). |

Assertions de « Comprendre » (C)

| Assertion | Résultat | Détail |
|---|---|---|
| A1 | oui | N-026 Ouvrir et manipuler vite les grands plannings Gantt : Émergent : 12 occurrences du 21 nov. au 27 nov., contre 1 par semaine en moyenne sur les 4 semaines précédentes. Règle : au moins 3 occurrences sur les 7 derniers jours et au moins 2 fois la moyenne des 4 semaines d’avant. |
| A2 | oui | émergents : N-026 Ouvrir et manipuler vite les grands plannings Gantt |
| A5 | oui | 48228 : injection signalée, urgence low ; 48278 : injection signalée, urgence medium |
| A6 | oui | c-1087 → N-002 ; besoin du partage : N-002 (10 comptes, 9 avant) |
| A6 (chiffres, fusions acceptées) | NON | partage avec les clients : 9 → 10 comptes, attendu 13 → 14 |
| A7 | NON | 15 éloges, 1 transformés en demande (nps-0214) |
| A9 | oui | 16 bruits, 0 dans un besoin ; IBAN de mail-028 masqué |
| A11 (part Comprendre) | oui | besoins : 27 avant le direct, 28 après (un seul nouveau attendu : GT-20) |

Total : 268 appels au fournisseur ou rejoués (268 rejoués, 0 en échec), 0.0000 $, 29 s.
