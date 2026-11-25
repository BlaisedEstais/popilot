# JAL-118 : Export PDF du planning et du tableau de bord pour les parties prenantes externes

## Ce que disent les 15 retours

L'intitulé de JAL-118 parle du **tableau de bord en PDF**. Les retours montrent un besoin plus large : **communiquer l'avancement d'un projet à des personnes qui n'ont pas de compte Jalon** (maîtres d'ouvrage, élus, clients d'agence, particuliers).

| Besoin exprimé | Retours | Poids business |
|---|---|---|
| **PDF / impression propre du Gantt** | FB-9029, FB-9026, FB-9037, FB-9032, FB-9034, FB-9036 | Ingéplan (≈ 28,8 k€ ARR, fin d'essai le **04/12**), Ardanel (extension de 120 sièges en janvier) |
| **PDF du tableau de bord** (avec logo) | FB-9025, FB-9039, FB-9028 (Kanban) | Agences, collectivités |
| **Lien de consultation en lecture seule, sans compte** | FB-9031, FB-9033, FB-9027, FB-9035, FB-9036, FB-9039 | Deal perdu Studio Kobalt (≈ 8,4 k€ ARR) |
| Récapitulatif automatique par e-mail | FB-9030 | — |
| Mode présentation | FB-9038 | — |
| Consultation hors réseau | FB-9034 | — |

**Recommandation : découper JAL-118 en deux stories.** L'export PDF du **Gantt** est le plus demandé. Il est aussi bloquant pour l'essai Ingéplan. Il passe donc en premier, avant le tableau de bord.

- **JAL-118a**, Export PDF du Gantt : détaillée ci-dessous.
- **JAL-118b**, Export PDF du tableau de bord : résumée en fin de document. Elle réutilise le moteur de rendu et l'en-tête de JAL-118a.
- **Nouvel item à créer**, Lien de partage en lecture seule : c'est un besoin distinct, et sans doute le plus important à moyen terme. Il apparaît dans 6 retours et il est la cause du deal perdu. Le PDF n'y répond qu'en partie.

---

## JAL-118a : Export PDF du planning (Gantt)

### User story

**En tant que** chef de projet ou conducteur de travaux,
**je veux** exporter le planning Gantt d'un projet en un PDF lisible et prêt à imprimer, avec mon logo, la période choisie et la date d'édition,
**afin de** transmettre chaque semaine un planning à jour à mes maîtres d'ouvrage et clients sans compte Jalon, sans passer une heure à assembler des captures d'écran.

### Critères d'acceptation

```gherkin
# language: fr
Fonctionnalité: Export PDF du planning Gantt

  Contexte:
    Étant donné que je suis connecté avec un droit de lecture sur le projet "Groupe scolaire Les Tilleuls"
    Et que je suis sur la vue Gantt du projet

  Scénario: Export PDF avec les options par défaut
    Quand je clique sur "Exporter en PDF"
    Et que je valide sans modifier les options
    Alors un fichier PDF est téléchargé
    Et le fichier est nommé "<nom-du-projet>_planning_<AAAA-MM-JJ>.pdf"
    Et chaque page affiche en en-tête le logo de l'organisation, le nom du projet, la période exportée et la date d'édition
    Et chaque page affiche en pied de page la pagination "page X / Y"
    Et le PDF contient une légende des couleurs et des symboles (jalons, dépendances, retard)

  Scénario: Choix de la période exportée
    Quand j'ouvre les options d'export
    Et que je choisis la période du "06/01/2025" au "28/03/2025"
    Et que je lance l'export
    Alors seules les tâches qui chevauchent cette période apparaissent dans le PDF
    Et l'en-tête indique "Période : 06/01/2025 – 28/03/2025"

  Scénario: Choix du format et de l'orientation
    Quand je choisis le format "A3" et l'orientation "Paysage"
    Et que je lance l'export
    Alors le PDF est généré en A3 paysage

  Plan du scénario: Formats de page proposés
    Quand je choisis le format "<format>"
    Alors le PDF est généré au format "<format>"
    Exemples:
      | format |
      | A4     |
      | A3     |

  Scénario: Planning volumineux sans barres coupées
    Étant donné que le projet compte 180 tâches
    Et que le zoom choisi est "Semaines"
    Quand j'exporte en A3 paysage
    Alors aucun libellé de tâche n'est tronqué au point d'être illisible
    Et la colonne des libellés est répétée sur chaque page
    Et l'échelle de temps est répétée en haut de chaque page
    Et aucune barre ne se trouve coupée horizontalement entre deux pages

  Scénario: Export d'un seul lot
    Étant donné que le projet contient les lots "Gros œuvre" et "Électricité"
    Quand je filtre la vue sur le lot "Électricité"
    Et que j'exporte en PDF
    Alors le PDF ne contient que les tâches du lot "Électricité"
    Et l'en-tête mentionne le filtre "Lot : Électricité"

  Scénario: Les informations internes ne sont pas exportées
    Étant donné que des tâches comportent des commentaires et des pièces jointes
    Quand j'exporte en PDF
    Alors le PDF ne contient ni commentaires, ni pièces jointes, ni assignés
    Sauf si j'ai coché l'option "Afficher les assignés"

  Scénario: Organisation sans logo
    Étant donné que mon organisation n'a pas de logo configuré
    Quand j'exporte en PDF
    Alors l'en-tête affiche le nom de l'organisation à la place du logo
    Et l'export n'est pas bloqué

  Scénario: Période sans aucune tâche
    Quand je choisis une période où aucune tâche n'est planifiée
    Et que je lance l'export
    Alors un message m'indique "Aucune tâche sur cette période"
    Et aucun fichier n'est généré

  Scénario: Génération longue
    Étant donné que la génération dépasse 5 secondes
    Quand j'exporte en PDF
    Alors un indicateur de progression s'affiche
    Et le téléchargement démarre automatiquement à la fin de la génération

  Scénario: Échec de génération
    Étant donné que la génération du PDF échoue
    Alors un message d'erreur explicite s'affiche avec la possibilité de réessayer
    Et l'erreur est journalisée côté serveur
```

### Règles de gestion

1. **Droits** : tout utilisateur ayant au moins un droit de lecture sur le projet peut exporter. Un invité n'exporte que ce qu'il voit.
2. **Fidélité au filtre** : le PDF reflète les filtres actifs (lot, assigné, statut). Le zoom (jours, semaines, mois) est repris par défaut et reste modifiable dans les options.
3. **En-tête obligatoire** : logo (ou nom) de l'organisation, nom du projet, période, date et heure d'édition, filtre actif le cas échéant.
4. **Logo** : c'est celui des paramètres de l'organisation. Il n'y a pas d'upload dans la fenêtre d'export.
5. **Contenu exclu par défaut** : commentaires, pièces jointes, champs personnalisés et données de temps passé.
6. **Pagination** : les libellés et l'échelle de temps sont répétés sur chaque page. Le découpage en pages se fait par lignes et par blocs de temps complets.
7. **Langue et fuseau** : on utilise la langue de l'utilisateur et le fuseau horaire de l'organisation pour les dates.
8. **Limite** : export synchrone jusqu'à 500 tâches. Le comportement au-delà est à trancher (voir les questions ouvertes).
9. **Traçabilité** : un événement analytique `gantt_pdf_exported` est envoyé, avec le format, le nombre de tâches et la durée de génération. Il servira à mesurer l'adoption.

### Cas limites

- Le libellé d'une tâche est très long : retour à la ligne sur 2 lignes au maximum, puis troncature avec « … ».
- Un projet s'étend sur plusieurs années en zoom « Jours » : il faut un avertissement sur le nombre de pages estimé.
- Une dépendance relie deux tâches situées sur des pages différentes : on affiche un marqueur de continuité.
- Le logo est très grand ou dans un format exotique (SVG, PNG transparent) : il est redimensionné dans un cadre fixe.
- Certains caractères spéciaux et accents (« Rénov'Habitat », « Gaïa ») doivent être bien rendus.
- Un jalon tombe pile sur une limite de période : il est inclus.
- Le projet est modifié pendant la génération : le PDF reflète l'état au moment du clic.

### Hors périmètre

- **Lien de partage public en lecture seule** : item séparé à créer (FB-9031, 9033, 9027, 9035, 9036, 9039).
- **Export PDF du tableau de bord** : traité dans JAL-118b.
- Export du Kanban (FB-9028).
- Envoi automatique et récurrent par e-mail (FB-9030).
- Mode présentation (FB-9038) et consultation hors réseau (FB-9034).
- Personnalisation avancée de la mise en page : couleurs de marque, page de garde, choix des colonnes.
- Exports dans d'autres formats (PNG, Excel, MS Project).

### Dépendances

- **Moteur de rendu PDF côté serveur** (par exemple Chromium headless) : c'est à confirmer avec l'équipe technique. Il conditionne la qualité de la pagination et sera réutilisé par JAL-118b.
- **Logo de l'organisation** dans les paramètres : il faut vérifier qu'il existe déjà. Sinon, il faut une mini-story pour l'ajouter.
- **Design** : une maquette de mise en page A4 et A3 est nécessaire, avec l'en-tête, la légende et les marqueurs de continuité.
- **Sales et CS** : il faut prévoir une démonstration pour Ingéplan avant le 04/12 et un retour à Ardanel, Bati-Sud et Archipel au moment de la livraison.

### Questions ouvertes

1. **Date** : peut-on livrer, même en version bêta, avant le **04/12** pour l'essai Ingéplan ? Si ce n'est pas possible, quelle solution de repli Sales peut-elle montrer ?
2. Faut-il un **export asynchrone** (avec un e-mail contenant le lien de téléchargement) au-delà de 500 tâches, ou une simple limite avec un message ?
3. Les **assignés** doivent-ils être affichés par défaut ? Les maîtres d'ouvrage veulent souvent savoir quelle entreprise intervient.
4. Faut-il un **pourcentage d'avancement** et une ligne « aujourd'hui » dans le PDF ? Ce serait cohérent avec la demande d'une « date du jour en en-tête ».
5. La fonctionnalité est-elle disponible **sur tous les plans** ou réservée aux plans Business et supérieurs ?
6. Faut-il garder un **historique des exports** par projet, utile pour prouver ce qui a été transmis au maître d'ouvrage ?

### Estimation : **8 points**

Le principal facteur de complexité est la pagination fiable du Gantt : barres non coupées, libellés et échelle répétés, formats A3 et A4, projets de plus de 180 tâches. S'y ajoute la mise en place du moteur PDF, qui sera mutualisé avec JAL-118b. Si le moteur n'existe pas encore, il faut prévoir un spike de 2 à 3 jours avant le démarrage.

---

## JAL-118b : Export PDF du tableau de bord (résumé)

**En tant que** directrice de clientèle, **je veux** exporter le tableau de bord d'un projet en PDF avec notre logo et la période choisie, **afin d'**envoyer un point d'avancement professionnel à mes clients sans assembler de captures d'écran dans un PowerPoint (FB-9025, FB-9039).

- Ce PDF reprend l'en-tête, le logo et le moteur de rendu de JAL-118a.
- Chaque widget est rendu entier, jamais coupé entre deux pages.
- La période choisie s'applique à tous les widgets.
- **Estimation : 5 points** si JAL-118a est livrée avant, 8 points dans le cas contraire.
