# JAL-124 : Mode hors-ligne de l'appli mobile (consultation et saisie)

## User story

**En tant que** technicien terrain utilisant l'appli mobile Jalon,
**je veux** consulter mes tâches et mon planning, cocher des tâches et saisir mes comptes rendus et mes temps même sans réseau,
**afin de** pouvoir travailler en sous-sol, en tunnel, en chaufferie ou en zone blanche sans perdre mes saisies ni revenir au papier.

## Contexte et valeur

- **Retours clients :** 6 retours de 5 clients en 2 mois. Le besoin est récurrent et convergent : caves, chaufferies, tunnels, sous-stations, chantiers ruraux.
- **Enjeu commercial :**
  - **Domotiq Services** conditionne le déploiement à 40 techniciens à cette fonctionnalité. 18 sont actuellement en test (FB-0072).
  - **Ferrovia Maintenance** (70 sièges) en est à sa 3ᵉ relance cette année. Deux comptes rendus ont été **perdus** en cours de saisie et l'équipe revient au papier sur certains sites (FB-0133).
- **Perception produit :** l'appli est jugée « inutilisable » ou « ne sert à rien » sans réseau (FB-0015, FB-0139). Ces retours dégradent le NPS.
- **Priorité absolue : ne jamais perdre une saisie.** C'est la douleur la plus forte et la plus urgente (Ferrovia).

> ⚠️ **Hors périmètre, à traiter à part :** FB-0094 signale des déconnexions intempestives sur Android. C'est probablement un bug de session ou d'authentification distinct, à investiguer dans un ticket dédié. Le mode hors-ligne en atténuera les effets, mais ne le corrige pas.

## Périmètre

| Inclus | Exclu (pour cette itération) |
|---|---|
| Consultation hors-ligne des projets, tâches et planning de l'utilisateur | Consultation des données des autres utilisateurs ou de tous les projets |
| Cocher et décocher une tâche hors-ligne | Création ou suppression de tâches et de projets hors-ligne |
| Saisie de temps hors-ligne | Pièces jointes et photos hors-ligne (à confirmer, voir questions) |
| Saisie de comptes rendus hors-ligne, avec sauvegarde locale automatique | Mode hors-ligne sur l'application web |
| Synchronisation automatique au retour du réseau | |
| Gestion des conflits et indicateurs d'état de synchronisation | |

> Note : l'item JAL-124 parle de « projets / tâches / temps », alors que le besoin client cite aussi les **comptes rendus** et le **planning**. Je les intègre, car ils sont au cœur des retours Ferrovia et Bois Brut.

## Critères d'acceptation

```gherkin
# language: fr
Fonctionnalité: Mode hors-ligne de l'appli mobile
  En tant que technicien terrain
  Je veux consulter et saisir mes données sans réseau
  Afin de travailler sur tous mes sites sans perdre mes saisies

  Contexte:
    Étant donné que je suis connecté à l'appli mobile Jalon
    Et que j'ai ouvert l'appli au moins une fois avec du réseau dans les dernières 72 heures

  # --- Consultation ---

  Scénario: Consulter mes tâches et mon planning sans réseau
    Étant donné que mes projets, mes tâches et mon planning ont été synchronisés lors de ma dernière connexion
    Quand je perds le réseau
    Et que j'ouvre l'appli ou que je navigue entre les écrans
    Alors je vois mes projets, mes tâches et mon planning tels qu'ils étaient lors de la dernière synchronisation
    Et un bandeau indique "Hors connexion – données du <date et heure de dernière synchro>"

  Scénario: Ouvrir l'appli sans réseau après un redémarrage du téléphone
    Étant donné que mes données ont été synchronisées précédemment
    Et que j'ai redémarré mon téléphone
    Quand j'ouvre l'appli sans réseau
    Alors je ne suis pas déconnecté
    Et j'accède à mes données en cache sans avoir à me réauthentifier

  Scénario: Accéder à un écran dont les données n'ont jamais été chargées
    Étant donné que je n'ai jamais consulté un projet auquel je ne suis pas affecté
    Quand je tente d'y accéder sans réseau
    Alors un message m'indique que ce contenu n'est pas disponible hors connexion
    Et l'appli ne plante pas et n'affiche pas d'écran vide

  # --- Saisie hors-ligne ---

  Scénario: Cocher une tâche sans réseau
    Étant donné que je suis hors connexion
    Quand je coche la tâche "Contrôle chaudière B2"
    Alors la tâche apparaît immédiatement comme terminée
    Et elle porte un indicateur "En attente de synchronisation"

  Scénario: Saisir un temps sans réseau
    Étant donné que je suis hors connexion
    Quand je saisis 1h30 sur la tâche "Contrôle chaudière B2" et que je valide
    Alors le temps est enregistré localement
    Et il apparaît dans mes temps avec l'indicateur "En attente de synchronisation"

  Scénario: Saisir un compte rendu sans réseau
    Étant donné que je suis hors connexion
    Quand je rédige un compte rendu d'intervention et que je le valide
    Alors le compte rendu est enregistré localement
    Et il apparaît avec l'indicateur "En attente de synchronisation"

  Scénario: Ne pas perdre une saisie en cas de coupure réseau en cours de rédaction
    Étant donné que je rédige un compte rendu avec du réseau
    Quand le réseau est perdu avant que je valide
    Alors le texte déjà saisi est conservé intégralement
    Et je peux terminer et valider ma saisie hors connexion

  Scénario: Ne pas perdre une saisie si l'appli est fermée
    Étant donné que j'ai commencé un compte rendu sans le valider
    Quand l'appli est fermée, que ce soit par moi, par le système ou par la batterie
    Et que je la rouvre
    Alors je retrouve mon brouillon avec tout le contenu déjà saisi

  # --- Synchronisation ---

  Scénario: Synchronisation automatique au retour du réseau
    Étant donné que j'ai 3 saisies en attente de synchronisation
    Quand le réseau revient
    Alors les saisies sont envoyées automatiquement dans l'ordre où elles ont été faites, sans action de ma part
    Et l'indicateur "En attente de synchronisation" disparaît de chaque saisie envoyée avec succès
    Et les données à jour du serveur sont récupérées

  Scénario: Synchronisation interrompue par une nouvelle perte de réseau
    Étant donné qu'une synchronisation est en cours
    Quand le réseau est perdu à nouveau
    Alors les saisies déjà envoyées ne sont pas renvoyées en double
    Et les saisies restantes sont conservées et renvoyées au prochain retour du réseau

  Scénario: Visualiser l'état de synchronisation
    Étant donné que j'ai des saisies en attente
    Quand je consulte l'indicateur de synchronisation
    Alors je vois le nombre de saisies en attente et la date de dernière synchronisation réussie

  Scénario: Échec de synchronisation d'une saisie
    Étant donné qu'une saisie est refusée par le serveur, par exemple parce que la tâche a été supprimée
    Quand la synchronisation a lieu
    Alors la saisie est marquée "Échec de synchronisation" avec la raison
    Et son contenu reste consultable et copiable afin que je ne le perde pas
    Et les autres saisies continuent d'être synchronisées

  # --- Conflits ---

  Scénario: Saisies de temps concurrentes
    Étant donné que j'ai saisi un temps hors connexion sur une tâche
    Et qu'un collègue a saisi un temps sur la même tâche entre-temps
    Quand la synchronisation a lieu
    Alors les deux saisies de temps sont conservées
    Et aucun conflit n'est signalé

  Scénario: Statut de tâche modifié des deux côtés
    Étant donné que j'ai coché une tâche hors connexion
    Et que la tâche a été modifiée sur le serveur entre-temps, par exemple réassignée ou rouverte
    Quand la synchronisation a lieu
    Alors je suis notifié du conflit
    Et je vois les deux versions
    Et je choisis la version à conserver

  Scénario: Compte rendu modifié des deux côtés
    Étant donné que j'ai modifié un compte rendu existant hors connexion
    Et qu'il a été modifié sur le serveur entre-temps
    Quand la synchronisation a lieu
    Alors aucune des deux versions n'est écrasée silencieusement
    Et je suis invité à choisir ou à fusionner les versions
```

## Estimation

**Cet item ne tient pas dans un 13 : c'est une epic.** Il combine plusieurs sujets à forte incertitude technique :
- architecture de stockage local ;
- file de synchronisation idempotente ;
- résolution de conflits ;
- maintien de session hors-ligne ;
- tests sur appareils réels en conditions dégradées.

Mon estimation globale se situe autour de **35 à 40 points**. Je recommande de la découper ainsi :

| # | Story | SP | Valeur |
|---|---|---|---|
| 0 | **Spike** : choix de la stratégie de stockage local et de synchronisation, puis gestion du jeton d'authentification hors-ligne | timebox 3 j | Lève le risque technique avant de s'engager |
| 1 | Sauvegarde locale automatique des brouillons (CR, temps) : zéro perte de saisie | **5** | Répond à la douleur Ferrovia, livrable rapidement |
| 2 | Consultation hors-ligne des projets, tâches et planning, avec bandeau d'état | **5** | Répond à Bois Brut et Moreau |
| 3 | Cocher des tâches, saisir temps et CR hors-ligne, avec file de synchronisation automatique | **8** | Cœur du besoin de Domotiq et Thermique Ouest |
| 4 | Indicateurs de synchronisation et gestion des échecs | **3** | Confiance utilisateur |
| 5 | Résolution des conflits (statut de tâche, CR) | **8** | Fiabilité des données |
| 6 | Durcissement : tests terrain, volumétrie, batterie, Android et iOS | **5** | Qualité avant déploiement Domotiq |

**Proposition de MVP pour donner une perspective aux clients : stories 0 à 4, soit environ 21 points.** La règle de conflit peut être temporairement simplifiée (« dernier qui écrit gagne » avec notification) en attendant la story 5.

## Questions ouvertes (à trancher avant affinage)

1. **Durée de validité du cache** : combien de jours un technicien peut-il rester hors-ligne ? Ce choix a un impact sur la sécurité et sur l'expiration du jeton.
2. **Périmètre des données en cache** : mes tâches seulement, ou tous les projets auxquels je suis affecté ? Sur quel horizon de planning (J-7 / J+14 ?)
3. **Photos et pièces jointes** dans les comptes rendus : sont-elles indispensables pour Domotiq, qui veut remplacer les fiches papier ? C'est un gros surcoût en stockage et en synchronisation.
4. **Sécurité** : faut-il chiffrer les données locales ? Que se passe-t-il en cas de perte ou de vol du téléphone, avec des saisies non synchronisées ?
5. **Règle de conflit métier** : qui fait foi entre le technicien terrain et le bureau ? À valider avec Ferrovia et Domotiq.
6. **Bêta-testeurs** : proposer à Domotiq (18 techniciens en test) et à Ferrovia de tester le MVP en conditions réelles ?
