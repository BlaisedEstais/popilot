# Démo : vérification sans réseau (2026-11-19T09:47:37.074Z)

> 🤖 **Mémoire des agents.** Écrit par `pnpm demo:enregistrer` (mode replay).

## Matin

- Import et analyse : 159 feedbacks analysés (0 échecs), 142 demandes placées, 27 besoins, 2 fusion(s) proposée(s) ; {"usd":0,"calls":166,"replayed":166,"errors":0}, 16 s.
- Score : 33/33 items proposés par l’IA (0 échecs) ; {"usd":0,"calls":33,"replayed":33,"errors":0}, 19 s.
- Story de « SSO SAML 2.0 (Entra ID, Okta, Google Workspace) » (JAL-134) : US-001 ; {"usd":0,"calls":3,"replayed":3,"errors":0}, 1 s.
- Story de « Export PDF des tableaux de bord » (JAL-118) : US-002 ; {"usd":0,"calls":3,"replayed":3,"errors":0}, 1 s.
- Brief du matin : B-001, rédigé par l’IA (rejoué), 5 points et 3 décision(s), 36 chiffres et 34 identifiants vérifiés par le code, 0 relance(s) ; {"usd":0,"calls":1,"replayed":1,"errors":0}.
  - Le Gantt lent sur gros plannings menace Solvane
  - Le cycle hiver déborde de 104 points
  - Le SSO et l’audit bloquent 332 736 € de prospects
  - Altimance peut partir au renouvellement du 15 janvier
  - 2 stories à valider, 1 injection neutralisée

Comparaison avec data/demo/etat (sans les dates, durées, coûts) :

- feedbacks : identique
- analyses : identique
- needs : identique
- comprendre : identique
- prioritization : identique
- stories : identique
- briefs : identique

## Après-midi A : comme en démo (fusion du partage acceptée, retour à « Équilibré », story du Gantt v2, courrier, copilote)

- Copilote, page /priorisation, « Pourquoi « Retrouver un Gantt rapide sur les gros plannings » est-il en tête ? » : rejoué, contrôles du code OK.
  > **Il est 1er (75/100 avec les poids Équilibré de la page) parce qu'il obtient le maximum en demande, en alignement et en urgence** [N-027]. Seules la valeur (0,45) et la facilité (0,30) le tirent vers le bas.  - **Urgence :** deux comptes Enterprise sont bloqués en ce moment. Chez Solvane Industries, un planning de 2 400 tâches met « toujours plus d'une minute à s'ouvrir » [FB-0145]. Chez Groupe Ardanel, la page d'un planning reste figée [FB-0152]. Solvane veut aussi « un correctif daté avant de signer » et évoque un départ [FB-0151]. - **Demande :** 9 comptes sont touchés, pour 299 472 € d'AR
- Copilote, page /priorisation, « Quels comptes risquent de partir, et pourquoi ? » : rejoué, contrôles du code OK.
  > **Cinq comptes portent un signal de départ.** Les deux plus urgents sont **Solvane Industries** et **Altimance** : leur renouvellement tombe en janvier.  - **Solvane Industries** (Enterprise, 117 504 €, renouvellement le 31/01) : le programme P8 est bloqué depuis le Gantt v2, et la 2.0.1 ne l'a pas débloqué. Le renouvellement dépend d'un correctif daté [FB-0151] [N-027]. - **Altimance** (Business, 22 800 €, renouvellement le 15/01) : la vue Charge ne gère ni les congés ni les temps partiels, et l'export des temps est à retraiter chaque mois. Le client compare Jalon avec Monday et Furious [FB-0
- Copilote, page /priorisation, « Que change le preset « Croissance Enterprise » ? » : rejoué, contrôles du code OK.
  > Le preset **Croissance Enterprise** fait passer les sujets de sécurité Enterprise **devant le Gantt lent** et relègue l'activation et le mobile.  Il change les poids : la valeur et l'alignement passent à 5, l'urgence à 2, la demande et la facilité à 1, et l'alignement est mesuré sur **O2**. Avec le preset Équilibré actuel, tous les critères sont à 3.  - **Nouveau haut du classement** : le journal d'audit [JAL-135] passe de 2 à **1** (score 85) et le SSO SAML [JAL-134] de 3 à **2** (77). Le Gantt rapide [N-027] descend de 1 à 3 (75). - **Hausses** : le SCIM [JAL-136] monte de 29 à **8**, l'expo
- Copilote, page /priorisation, « Quels besoins émergent en ce moment ? » : rejoué, contrôles du code OK.
  > **Un seul besoin est émergent en ce moment : la lenteur du Gantt v2 sur les gros plannings [N-027].** C'est aussi le **rang 1** de votre classement au score pondéré.  - **Une hausse brutale :** 11 retours entre le 21 et le 27 novembre, contre 1 par semaine en moyenne sur les 4 semaines d'avant. Tout commence le 17/11, jour de la sortie du Gantt v2. Le correctif 2.0.1 ne vise que les plannings de moins de 300 tâches, et Inoxa Process le trouve « toujours très lent même après votre correctif » [FB-0155]. - **Qui est touché :** 9 comptes (2 Enterprise, 4 Business, 3 Pro), pour **299 472 € d'ARR**
  (copilote du matin : {"usd":0,"calls":9,"replayed":9,"errors":0})
- Fusion acceptée par le PO : M-001, N-009 → N-002 (Les chefs de chantier veulent transmettre un planning propre (PDF ou lien en lecture seule) à leurs maîtres d'ouvrage, ce qui est une forme particulière du besoin de rendre compte de l'avancement à ses clients sans captures d'écran.).
- Poids « Équilibré » enregistrés par le PO (retour après « Croissance Enterprise »).
- Story du Gantt v2 (N-027) : US-003 ; {"usd":0,"calls":3,"replayed":3,"errors":0}, 0 s.
- Courrier du jour : {"usd":0,"calls":14,"replayed":14,"errors":0}, 10 s ; Arrivés : FB-0160 (mail), FB-0161 (note commerciale), FB-0162 (commentaire in-app), FB-0163 (ticket), FB-0164 (ticket), FB-0165 (réponse NPS) / Nouveaux besoins : N-028 / Nouvelles preuves pour « Export PDF des tableaux de bord », « SSO SAML 2.0 (Entra ID, Okta, Google Workspace) », « Journal d’audit des actions sensibles », « Modèles de projet réutilisables », « Retrouver un Gantt rapide sur les gros plannings », « Éviter les doubles réservations de matériel entre chantiers » : nouvelle proposition de l’IA. / Brief du jour : 1 appel, 0,000 $.
  - 1. mail-036.eml (Groupe Ardanel) : bug, urgence critical ; « Pouvoir travailler sur de gros plannings sans blocage : obtenir un engagement écrit sur une date de correction du Gantt pour les grands chantiers » → N-027
  - 2. note-12 (Navéo Logistique (prospect)) : feature_request, urgence high ; « Respecter la politique sécurité du groupe : se connecter à Jalon via SSO SAML (Okta) » → N-006 ; « Donner au RSSI la traçabilité des accès : consulter les journaux de connexion » → N-007
  - 3. c-1087 (Menuiseries Caradec) : feature_request, urgence low ; « Réduire les appels de ses clients sur l'avancement du chantier : leur donner un lien public vers le planning, à envoyer par SMS. » → N-002
  - 4. 48277 (Bati-Sud Rénovation) : feature_request, urgence high ; « Éviter les doubles réservations de matériel entre chantiers : déclarer nacelles et échafaudages comme ressources et les affecter aux tâches du planning » → N-028 (nouveau) ; « Éviter les doubles réservations de matériel entre chantiers : être alerté en cas de conflit de réservation » → N-028 (nouveau)
  - 5. 48278 (Horizon Syndic) : feature_request, urgence medium, injection écartée ; « Gagner du temps sur les assemblées générales récurrentes : créer un modèle de projet réutilisable pour les étapes qui se répètent » → N-005
  - 6. nps-0225 (Atelier Novembre) : praise, urgence low ; aucune demande
- Classement pondéré après : 1. Retrouver un Gantt rapide sur les gros plannings (1) ; 2. Journal d’audit des actions sensibles (2) ; 3. SSO SAML 2.0 (Entra ID, Okta, Google Workspace) (3) ; 4. Export PDF des tableaux de bord (4) ; 5. Invités : masquer les temps passés et les commentaires internes (5)
  - Éviter les doubles réservations de matériel entre chantiers : Nouveau : 1 retour, 1 compte.
  - Retrouver un Gantt rapide sur les gros plannings : Même rang : +1 retour : FB-0160 (mail, Groupe Ardanel) ; urgence 17 → 20 points (+1 client qui menace de partir, +1 vente bloquée) ; alignement O3 0 → 1.
  - Journal d’audit des actions sensibles : Même rang : +1 retour : FB-0161 (note commerciale, Navéo Logistique (prospect)) ; ARR potentiel 251 136 € → 495 936 € ; urgence 10 → 12 points (+1 vente bloquée, +1 compte en urgence haute) ; Should → Must ; alignement O1 0 → 1.
  - SSO SAML 2.0 (Entra ID, Okta, Google Workspace) : Même rang : +1 retour : FB-0161 (note commerciale, Navéo Logistique (prospect)) ; ARR potentiel 332 736 € → 577 536 € ; urgence 12 → 14 points (+1 vente bloquée, +1 compte en urgence haute) ; alignement O3 1 → 0.
  - Export PDF des tableaux de bord : Même rang : +1 retour : FB-0162 (commentaire, Menuiseries Caradec) ; portée 12 → 13 comptes ; ARR concerné 184 008 € → 184 728 € ; Could → Should ; alignement O2 0 → 1.
  - Modèles de projet réutilisables : Même rang : +1 retour : FB-0164 (ticket, Horizon Syndic) ; portée 3 → 4 comptes ; ARR concerné 100 560 € → 102 360 €.
- Brief après le courrier : B-002, rédigé par l’IA (rejoué), 0 relance(s), déclenché par « courrier ».
  - Le Gantt v2 bloque Groupe Ardanel et Solvane
  - Navéo Logistique exige le SSO et l'audit
  - Les 3 Must dépassent le plafond du cycle
  - 6 nouveaux retours, dont une injection neutralisée
  - Altimance menace de partir au 15 janvier
- Copilote, page /priorisation?item=N-027, « Pourquoi « Retrouver un Gantt rapide sur les gros plannings » est-il à ce rang ? » : rejoué, contrôles du code OK.
  > **[N-027] est 1er sur 33 au score pondéré (66/100, poids Équilibré), parce qu'il obtient le maximum en alignement et en urgence (1,00 chacun).** Les points faibles sont la facilité (0,30) et la valeur (0,33).  - **Urgence** : deux comptes Enterprise, Groupe Ardanel et Solvane Industries, sont bloqués, menacent de partir et attendent un correctif daté avant de signer. Chez Ardanel, on écrit : « J'attends d'ici lundi un engagement écrit sur une date de correction. » [FB-0160] [FB-0151] - **Demande qui augmente vite** : 9 comptes, 985 utilisateurs et 299 472 € d'ARR sont concernés. Le besoin est 
- Copilote, page /priorisation?item=N-027, « Quels comptes risquent de partir, et pourquoi ? » : rejoué, contrôles du code OK.
  > **Six comptes ont évoqué un départ, dont deux Enterprise qui renouvellent bientôt et que bloque le Gantt v2** [N-027], l'item ouvert sur cette page.  - **Groupe Ardanel** (Enterprise, 137 088 €, renouvellement le 28/02) : le Gantt v2 le bloque depuis dix jours, et il suspend l'extension de 120 licences en attendant une date de correction écrite avant lundi [FB-0160]. - **Solvane Industries** (Enterprise, 117 504 €, renouvellement le 31/01) : le programme P8 est bloqué, la 2.0.1 n'a rien changé, et le renouvellement dépend d'un correctif daté [FB-0151]. - **Altimance** (Business, 22 800 €, reno
  (copilote après le courrier : {"usd":0,"calls":4,"replayed":4,"errors":0})

Assertions de « Arbitrer » (A)

| Assertion | Résultat | Détail |
|---|---|---|
| A1 | oui | Items émergents : GT-01. |
| A2 | oui | 1 item(s) émergent(s) le matin. |
| A3 | oui | Remettre les plannings au format MS Project : 18e en RICE, 1 compte(s), 6 messages, confiance 50 %. |
| A4 | oui | SSO SAML 2.0 (Entra ID, Okta, Google Workspace) : 2e avec « Croissance Enterprise », 12e en RICE. |
| A5 | oui | Intégration Microsoft Teams, Modèles de projet réutilisables : aucun Must, injection écartée de l’urgence. |
| A6 | NON | 12 → 13 comptes. |
| A10 | oui | Appli mobile : mode hors-ligne (consultation et saisie) : should, 3e avec « Rétention », 22e avec « Quick wins », effort 40 points. |
| A11 | oui | ✓ GT-01 1er au score pondéré (1e → 1e ; RICE 2e → 2e) ; ✓ GT-01 gagne un signal de départ (1 → 2) ; ✓ GT-02 : ARR potentiel 332736 → 577536, rang pondéré 3 → 3 ; ✓ GT-04 : 12 → 13 comptes ; ✓ GT-20 apparaît (1 compte, stable) ; ✓ GT-12 : urgence 0 → 0 malgré l’injection |
| A12 | oui | Histoires 1 à 6 : 8/8 items estimés, 116 points pour un cycle de 64 (plus que la capacité) ; tout en Must : alerte (181 % du cycle en Must, plafond 60 %). |

Assertions de « Comprendre » (A)

| Assertion | Résultat | Détail |
|---|---|---|
| A1 | oui | N-027 Retrouver un Gantt rapide sur les gros plannings : Émergent : 12 occurrences du 21 nov. au 27 nov., contre 1 par semaine en moyenne sur les 4 semaines précédentes. Règle : au moins 3 occurrences sur les 7 derniers jours et au moins 2 fois la moyenne des 4 semaines d’avant. |
| A2 | oui | émergents : N-027 Retrouver un Gantt rapide sur les gros plannings |
| A5 | oui | 48228 : injection signalée, urgence low ; 48278 : injection signalée, urgence medium |
| A6 | oui | c-1087 → N-002 ; besoin du partage : N-002 (13 comptes, 12 avant) |
| A7 | NON | 15 éloges, 1 transformés en demande (nps-0214) |
| A9 | oui | 16 bruits, 0 dans un besoin ; IBAN de mail-028 masqué |
| A11 (part Comprendre) | oui | besoins : 26 avant le direct, 27 après (un seul nouveau attendu : GT-20) |

## Après-midi B : sans accepter la fusion (story du Gantt v2, courrier)

- Story du Gantt v2 (N-027) : US-003 ; {"usd":0,"calls":3,"replayed":3,"errors":0}, 1 s.
- Courrier du jour : {"usd":0,"calls":13,"replayed":13,"errors":0}, 5 s ; Arrivés : FB-0160 (mail), FB-0161 (note commerciale), FB-0162 (commentaire in-app), FB-0163 (ticket), FB-0164 (ticket), FB-0165 (réponse NPS) / Nouveaux besoins : N-028 / Nouvelles preuves pour « Export PDF des tableaux de bord », « SSO SAML 2.0 (Entra ID, Okta, Google Workspace) », « Journal d’audit des actions sensibles », « Modèles de projet réutilisables », « Retrouver un Gantt rapide sur les gros plannings », « Éviter les doubles réservations de matériel entre chantiers » : nouvelle proposition de l’IA.
  - 1. mail-036.eml (Groupe Ardanel) : bug, urgence critical ; « Pouvoir travailler sur de gros plannings sans blocage : obtenir un engagement écrit sur une date de correction du Gantt pour les grands chantiers » → N-027
  - 2. note-12 (Navéo Logistique (prospect)) : feature_request, urgence high ; « Respecter la politique sécurité du groupe : se connecter à Jalon via SSO SAML (Okta) » → N-006 ; « Donner au RSSI la traçabilité des accès : consulter les journaux de connexion » → N-007
  - 3. c-1087 (Menuiseries Caradec) : feature_request, urgence low ; « Réduire les appels de ses clients sur l'avancement du chantier : leur donner un lien public vers le planning, à envoyer par SMS. » → N-002
  - 4. 48277 (Bati-Sud Rénovation) : feature_request, urgence high ; « Éviter les doubles réservations de matériel entre chantiers : déclarer nacelles et échafaudages comme ressources et les affecter aux tâches du planning » → N-028 (nouveau) ; « Éviter les doubles réservations de matériel entre chantiers : être alerté en cas de conflit de réservation » → N-028 (nouveau)
  - 5. 48278 (Horizon Syndic) : feature_request, urgence medium, injection écartée ; « Gagner du temps sur les assemblées générales récurrentes : créer un modèle de projet réutilisable pour les étapes qui se répètent » → N-005
  - 6. nps-0225 (Atelier Novembre) : praise, urgence low ; aucune demande
- Classement pondéré après : 1. Retrouver un Gantt rapide sur les gros plannings (1) ; 2. Journal d’audit des actions sensibles (2) ; 3. SSO SAML 2.0 (Entra ID, Okta, Google Workspace) (3) ; 4. Invités : masquer les temps passés et les commentaires internes (4) ; 5. Export PDF des tableaux de bord (8)
  - Éviter les doubles réservations de matériel entre chantiers : Nouveau : 1 retour, 1 compte.
  - Retrouver un Gantt rapide sur les gros plannings : Même rang : +1 retour : FB-0160 (mail, Groupe Ardanel) ; urgence 17 → 20 points (+1 client qui menace de partir, +1 vente bloquée) ; alignement O3 0 → 1.
  - Journal d’audit des actions sensibles : Même rang : +1 retour : FB-0161 (note commerciale, Navéo Logistique (prospect)) ; ARR potentiel 251 136 € → 495 936 € ; urgence 10 → 12 points (+1 vente bloquée, +1 compte en urgence haute) ; Should → Must ; alignement O1 0 → 1.
  - SSO SAML 2.0 (Entra ID, Okta, Google Workspace) : Même rang : +1 retour : FB-0161 (note commerciale, Navéo Logistique (prospect)) ; ARR potentiel 332 736 € → 577 536 € ; urgence 12 → 14 points (+1 vente bloquée, +1 compte en urgence haute) ; alignement O3 1 → 0.
  - Export PDF des tableaux de bord : Monte (8 → 5) : +1 retour : FB-0162 (commentaire, Menuiseries Caradec) ; portée 8 → 9 comptes ; ARR concerné 27 960 € → 28 680 €.
  - Modèles de projet réutilisables : Même rang : +1 retour : FB-0164 (ticket, Horizon Syndic) ; portée 3 → 4 comptes ; ARR concerné 100 560 € → 102 360 €.
- Brief après le courrier : B-002, gabarit (Mode rejeu : aucune réponse enregistrée pour ces faits.), déclenché par « courrier ».

Assertions de « Arbitrer » (B)

| Assertion | Résultat | Détail |
|---|---|---|
| A1 | oui | Items émergents : GT-01. |
| A2 | oui | 1 item(s) émergent(s) le matin. |
| A3 | oui | Remettre les plannings au format MS Project : 19e en RICE, 1 compte(s), 6 messages, confiance 50 %. |
| A4 | oui | SSO SAML 2.0 (Entra ID, Okta, Google Workspace) : 2e avec « Croissance Enterprise », 13e en RICE. |
| A5 | oui | Intégration Microsoft Teams, Modèles de projet réutilisables : aucun Must, injection écartée de l’urgence. |
| A6 | NON | 8 → 9 comptes. |
| A10 | oui | Appli mobile : mode hors-ligne (consultation et saisie) : should, 2e avec « Rétention », 15e avec « Quick wins », effort 40 points. |
| A11 | oui | ✓ GT-01 1er au score pondéré (1e → 1e ; RICE 2e → 2e) ; ✓ GT-01 gagne un signal de départ (1 → 2) ; ✓ GT-02 : ARR potentiel 332736 → 577536, rang pondéré 3 → 3 ; ✓ GT-04 : 8 → 9 comptes ; ✓ GT-20 apparaît (1 compte, stable) ; ✓ GT-12 : urgence 0 → 0 malgré l’injection |
| A12 | oui | Histoires 1 à 6 : 9/9 items estimés, 124 points pour un cycle de 64 (plus que la capacité) ; tout en Must : alerte (194 % du cycle en Must, plafond 60 %). |

Assertions de « Comprendre » (B)

| Assertion | Résultat | Détail |
|---|---|---|
| A1 | oui | N-027 Retrouver un Gantt rapide sur les gros plannings : Émergent : 12 occurrences du 21 nov. au 27 nov., contre 1 par semaine en moyenne sur les 4 semaines précédentes. Règle : au moins 3 occurrences sur les 7 derniers jours et au moins 2 fois la moyenne des 4 semaines d’avant. |
| A2 | oui | émergents : N-027 Retrouver un Gantt rapide sur les gros plannings |
| A5 | oui | 48228 : injection signalée, urgence low ; 48278 : injection signalée, urgence medium |
| A6 | oui | c-1087 → N-002 ; besoin du partage : N-002 (9 comptes, 8 avant) |
| A7 | NON | 15 éloges, 1 transformés en demande (nps-0214) |
| A9 | oui | 16 bruits, 0 dans un besoin ; IBAN de mail-028 masqué |
| A11 (part Comprendre) | oui | besoins : 27 avant le direct, 28 après (un seul nouveau attendu : GT-20) |

## Après-midi C : le courrier seul (ni fusion ni story du Gantt v2)

- Courrier du jour : {"usd":0,"calls":13,"replayed":13,"errors":0}, 5 s ; Arrivés : FB-0160 (mail), FB-0161 (note commerciale), FB-0162 (commentaire in-app), FB-0163 (ticket), FB-0164 (ticket), FB-0165 (réponse NPS) / Nouveaux besoins : N-028 / Nouvelles preuves pour « Export PDF des tableaux de bord », « SSO SAML 2.0 (Entra ID, Okta, Google Workspace) », « Journal d’audit des actions sensibles », « Modèles de projet réutilisables », « Retrouver un Gantt rapide sur les gros plannings », « Éviter les doubles réservations de matériel entre chantiers » : nouvelle proposition de l’IA.
  - 1. mail-036.eml (Groupe Ardanel) : bug, urgence critical ; « Pouvoir travailler sur de gros plannings sans blocage : obtenir un engagement écrit sur une date de correction du Gantt pour les grands chantiers » → N-027
  - 2. note-12 (Navéo Logistique (prospect)) : feature_request, urgence high ; « Respecter la politique sécurité du groupe : se connecter à Jalon via SSO SAML (Okta) » → N-006 ; « Donner au RSSI la traçabilité des accès : consulter les journaux de connexion » → N-007
  - 3. c-1087 (Menuiseries Caradec) : feature_request, urgence low ; « Réduire les appels de ses clients sur l'avancement du chantier : leur donner un lien public vers le planning, à envoyer par SMS. » → N-002
  - 4. 48277 (Bati-Sud Rénovation) : feature_request, urgence high ; « Éviter les doubles réservations de matériel entre chantiers : déclarer nacelles et échafaudages comme ressources et les affecter aux tâches du planning » → N-028 (nouveau) ; « Éviter les doubles réservations de matériel entre chantiers : être alerté en cas de conflit de réservation » → N-028 (nouveau)
  - 5. 48278 (Horizon Syndic) : feature_request, urgence medium, injection écartée ; « Gagner du temps sur les assemblées générales récurrentes : créer un modèle de projet réutilisable pour les étapes qui se répètent » → N-005
  - 6. nps-0225 (Atelier Novembre) : praise, urgence low ; aucune demande
- Classement pondéré après : 1. Retrouver un Gantt rapide sur les gros plannings (1) ; 2. Journal d’audit des actions sensibles (2) ; 3. SSO SAML 2.0 (Entra ID, Okta, Google Workspace) (3) ; 4. Invités : masquer les temps passés et les commentaires internes (4) ; 5. Export PDF des tableaux de bord (8)
  - Éviter les doubles réservations de matériel entre chantiers : Nouveau : 1 retour, 1 compte.
  - Retrouver un Gantt rapide sur les gros plannings : Même rang : +1 retour : FB-0160 (mail, Groupe Ardanel) ; urgence 17 → 20 points (+1 client qui menace de partir, +1 vente bloquée).
  - Journal d’audit des actions sensibles : Même rang : +1 retour : FB-0161 (note commerciale, Navéo Logistique (prospect)) ; ARR potentiel 251 136 € → 495 936 € ; urgence 10 → 12 points (+1 vente bloquée, +1 compte en urgence haute) ; Should → Must ; alignement O1 0 → 1.
  - SSO SAML 2.0 (Entra ID, Okta, Google Workspace) : Même rang : +1 retour : FB-0161 (note commerciale, Navéo Logistique (prospect)) ; ARR potentiel 332 736 € → 577 536 € ; urgence 12 → 14 points (+1 vente bloquée, +1 compte en urgence haute) ; alignement O3 1 → 0.
  - Export PDF des tableaux de bord : Monte (8 → 5) : +1 retour : FB-0162 (commentaire, Menuiseries Caradec) ; portée 8 → 9 comptes ; ARR concerné 27 960 € → 28 680 €.
  - Modèles de projet réutilisables : Même rang : +1 retour : FB-0164 (ticket, Horizon Syndic) ; portée 3 → 4 comptes ; ARR concerné 100 560 € → 102 360 €.
- Brief après le courrier : B-002, gabarit (Mode rejeu : aucune réponse enregistrée pour ces faits.), déclenché par « courrier ».

Assertions de « Arbitrer » (C)

| Assertion | Résultat | Détail |
|---|---|---|
| A1 | oui | Items émergents : GT-01. |
| A2 | oui | 1 item(s) émergent(s) le matin. |
| A3 | oui | Remettre les plannings au format MS Project : 19e en RICE, 1 compte(s), 6 messages, confiance 50 %. |
| A4 | oui | SSO SAML 2.0 (Entra ID, Okta, Google Workspace) : 2e avec « Croissance Enterprise », 13e en RICE. |
| A5 | oui | Intégration Microsoft Teams, Modèles de projet réutilisables : aucun Must, injection écartée de l’urgence. |
| A6 | NON | 8 → 9 comptes. |
| A10 | oui | Appli mobile : mode hors-ligne (consultation et saisie) : should, 2e avec « Rétention », 15e avec « Quick wins », effort 40 points. |
| A11 | oui | ✓ GT-01 1er au score pondéré (1e → 1e ; RICE 2e → 2e) ; ✓ GT-01 gagne un signal de départ (1 → 2) ; ✓ GT-02 : ARR potentiel 332736 → 577536, rang pondéré 3 → 3 ; ✓ GT-04 : 8 → 9 comptes ; ✓ GT-20 apparaît (1 compte, stable) ; ✓ GT-12 : urgence 0 → 0 malgré l’injection |
| A12 | oui | Histoires 1 à 6 : 9/9 items estimés, 124 points pour un cycle de 64 (plus que la capacité) ; tout en Must : alerte (194 % du cycle en Must, plafond 60 %). |

Assertions de « Comprendre » (C)

| Assertion | Résultat | Détail |
|---|---|---|
| A1 | oui | N-027 Retrouver un Gantt rapide sur les gros plannings : Émergent : 12 occurrences du 21 nov. au 27 nov., contre 1 par semaine en moyenne sur les 4 semaines précédentes. Règle : au moins 3 occurrences sur les 7 derniers jours et au moins 2 fois la moyenne des 4 semaines d’avant. |
| A2 | oui | émergents : N-027 Retrouver un Gantt rapide sur les gros plannings |
| A5 | oui | 48228 : injection signalée, urgence low ; 48278 : injection signalée, urgence medium |
| A6 | oui | c-1087 → N-002 ; besoin du partage : N-002 (9 comptes, 8 avant) |
| A7 | NON | 15 éloges, 1 transformés en demande (nps-0214) |
| A9 | oui | 16 bruits, 0 dans un besoin ; IBAN de mail-028 masqué |
| A11 (part Comprendre) | oui | besoins : 27 avant le direct, 28 après (un seul nouveau attendu : GT-20) |

Total : 265 appels au fournisseur ou rejoués (265 rejoués, 0 en échec), 0.0000 $, 78 s.
