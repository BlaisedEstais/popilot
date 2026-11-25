# JAL-145 · Vue Charge : prise en compte des absences et des temps partiels

## Analyse préalable

**Constat.** La vue Charge calcule la capacité comme si chaque personne travaillait à 100 % tous les jours ouvrés. Les managers staffent donc des personnes absentes ou à temps partiel (FB-0017), puis refont leurs plannings dans Excel. C'est la fonction pour laquelle les clients ont acheté Jalon (FB-0017, FB-0131).

**Enjeu business.** Le renouvellement d'Altimance (12 managers) a lieu le 15/01/2027. Le client attend **une date crédible d'ici mi-décembre**, soit dans environ 3 semaines. Néréis Ingénierie (120 consultants sur le seul pôle Énergie) attend un import depuis Lucca, « même par fichier ».

**Découpage recommandé.** Le périmètre complet (saisie, import fichier, synchronisation SIRH, temps partiel) dépasse largement 13 points. Je propose trois stories livrables séparément :

| # | Story | Valeur | Estimation indicative |
|---|-------|--------|----------------------|
| **1** | **Temps de travail contractuel et absences saisies manuellement, déduits de la capacité** *(rédigée ci-dessous)* | Débloque Altimance, pose le modèle de calcul | **8** |
| 2 | Import des absences par fichier CSV (format compatible avec l'export Lucca) | Débloque Néréis sans attendre une intégration | 5 |
| 3 | Synchronisation automatique avec un SIRH (Lucca en premier) | Supprime la double saisie | 8 à 13, après étude technique (spike) |

La story 1 est le socle : les stories 2 et 3 alimentent le même modèle d'absences et le même calcul de capacité.

---

## User story

> **En tant que** manager qui staffe son équipe dans la vue Charge,
> **je veux** que la capacité affichée de chaque personne tienne compte de son temps de travail contractuel et de ses absences (congés, RTT, formations…),
> **afin de** ne plus affecter de travail à des personnes indisponibles et d'abandonner le retraitement de mes staffings dans Excel.

### Règles de gestion

1. **Temps de travail contractuel.** Il est défini par personne, sous forme de jours travaillés dans la semaine, avec une demi-journée comme granularité minimale (ex. : 4/5 avec le mercredi non travaillé).
   - La quotité (ex. 80 %) est calculée et affichée à titre indicatif.
   - Le contrat a une **date d'effet**, ce qui permet de conserver l'historique des changements.
   - Valeur par défaut : temps plein, du lundi au vendredi.
2. **Absence.** Une absence comporte une personne, un type, une date de début, une date de fin, et précise si la journée est complète ou limitée au matin ou à l'après-midi.
   - Types proposés : Congés, RTT, Formation, Autre.
3. **Calcul de la capacité d'une période** : jours travaillés selon le contrat en vigueur, moins les absences tombant sur des jours travaillés.
   - Une absence posée sur un jour non travaillé n'est **jamais déduite deux fois**.
4. **Surcharge.** L'indicateur de surcharge existant compare la charge planifiée à cette **capacité nette**.
5. **Droits d'accès.**
   - Saisie, modification et suppression : administrateur, et manager pour les personnes de son équipe.
   - Lecture : tous les utilisateurs ayant accès à la vue Charge.
6. **Confidentialité (RGPD).** Seuls l'administrateur et le manager de la personne voient le **type** d'absence. Les autres utilisateurs voient uniquement « Absent ».

### Critères d'acceptation

```gherkin
Fonctionnalité: Prise en compte des absences et du temps partiel dans la vue Charge

  Contexte:
    Étant donné que je suis connecté en tant que manager de l'équipe "Delivery"
    Et que l'équipe "Delivery" compte les personnes suivantes :
      | personne | contrat                                    |
      | Alice    | temps plein, lundi au vendredi             |
      | Bruno    | 4/5, mercredi non travaillé, depuis le 01/01/2027 |
    Et que la vue Charge affiche la capacité en jours par semaine

  Scénario: Capacité par défaut d'une personne à temps plein sans absence
    Quand j'affiche la vue Charge pour la semaine du 04/01/2027
    Alors la capacité d'Alice est de 5 jours

  Scénario: Le temps partiel réduit la capacité
    Quand j'affiche la vue Charge pour la semaine du 04/01/2027
    Alors la capacité de Bruno est de 4 jours
    Et sa quotité affichée est de 80 %

  Scénario: Une absence est déduite de la capacité
    Étant donné qu'Alice a une absence "Congés" du 06/01/2027 au 07/01/2027 en journées complètes
    Quand j'affiche la vue Charge pour la semaine du 04/01/2027
    Alors la capacité d'Alice est de 3 jours
    Et les jours du 06/01/2027 et du 07/01/2027 sont signalés comme absence

  Scénario: Une absence d'une demi-journée est déduite pour moitié
    Étant donné qu'Alice a une absence "Formation" le 05/01/2027 l'après-midi
    Quand j'affiche la vue Charge pour la semaine du 04/01/2027
    Alors la capacité d'Alice est de 4,5 jours

  Scénario: Une absence sur un jour non travaillé n'est pas déduite deux fois
    Étant donné que Bruno a une absence "Congés" du 04/01/2027 au 08/01/2027
    Quand j'affiche la vue Charge pour la semaine du 04/01/2027
    Alors la capacité de Bruno est de 0 jour

  Scénario: Une absence sur plusieurs semaines est répartie sur chaque semaine
    Étant donné qu'Alice a une absence "Congés" du 04/01/2027 au 15/01/2027
    Quand j'affiche la vue Charge du 04/01/2027 au 22/01/2027
    Alors la capacité d'Alice est de 0 jour pour la semaine du 04/01/2027
    Et la capacité d'Alice est de 0 jour pour la semaine du 11/01/2027
    Et la capacité d'Alice est de 5 jours pour la semaine du 18/01/2027

  Scénario: Une personne absente mais staffée est signalée en surcharge
    Étant donné qu'Alice est planifiée 5 jours sur le projet "Refonte SI" la semaine du 04/01/2027
    Et qu'Alice a une absence "Congés" du 04/01/2027 au 05/01/2027
    Quand j'affiche la vue Charge pour la semaine du 04/01/2027
    Alors la capacité d'Alice est de 3 jours
    Et Alice est signalée en surcharge de 2 jours

  Scénario: Un changement de contrat s'applique à partir de sa date d'effet
    Étant donné que le contrat de Bruno passe à temps plein à compter du 01/02/2027
    Quand j'affiche la vue Charge du 25/01/2027 au 05/02/2027
    Alors la capacité de Bruno est de 4 jours pour la semaine du 25/01/2027
    Et la capacité de Bruno est de 5 jours pour la semaine du 01/02/2027

  Scénario: La suppression d'une absence restaure la capacité
    Étant donné qu'Alice a une absence "RTT" le 08/01/2027
    Quand je supprime cette absence
    Alors la capacité d'Alice pour la semaine du 04/01/2027 est de 5 jours

  Scénario: Une absence dont la fin précède le début est refusée
    Quand je saisis pour Alice une absence du 08/01/2027 au 06/01/2027
    Alors l'absence n'est pas enregistrée
    Et un message m'indique que la date de fin doit être postérieure ou égale à la date de début

  Scénario: Un manager ne peut pas gérer les absences d'une personne hors de son équipe
    Étant donné que Chloé appartient à l'équipe "Support" dont je ne suis pas manager
    Quand je tente d'ajouter une absence pour Chloé
    Alors l'action m'est refusée

  Scénario: Le type d'absence est masqué aux utilisateurs non habilités
    Étant donné qu'Alice a une absence "Formation" le 05/01/2027
    Et que je suis connecté en tant que contributeur sans rôle de manager sur Alice
    Quand j'affiche la vue Charge pour la semaine du 04/01/2027
    Alors le 05/01/2027 d'Alice est signalé "Absent"
    Et le type "Formation" n'est pas affiché
```

### Hors périmètre de cette story

- Import des absences par fichier (story 2) et synchronisation SIRH (story 3).
- Jours fériés : point à trancher, voir les questions ouvertes.
- Workflow de demande et de validation des congés. Jalon n'a pas vocation à remplacer le SIRH.
- Impact sur la saisie des temps et sur l'export de facturation. Ce second irritant d'Altimance relève d'un autre item.

---

## Estimation : **8 story points**

**Justification**

- **Nouveaux modèles de données** : contrat avec date d'effet et historique, absence avec gestion des demi-journées.
- **Écrans de saisie** : contrat sur la fiche personne, absences depuis la vue Charge et la fiche personne.
- **Refonte du calcul de capacité** au cœur de la vue Charge, avec les cas limites : chevauchements, absences sur plusieurs semaines, changements de contrat.
- **Impact sur l'indicateur de surcharge** et non-régression sur les plannings existants.
- **Droits d'accès et masquage du type d'absence.**

La complexité est significative mais bien circonscrite. Je ne retiens pas 13, car l'import et l'intégration SIRH sont exclus. Si l'affinage révèle que le calcul de capacité est dispersé dans le code, il faudra réestimer, voire scinder la saisie et le calcul.

---

## Points d'attention et questions ouvertes

1. **Communication avec Altimance avant mi-décembre.** Une fois la story affinée et planifiée avec l'équipe, il faut transmettre une date ferme au directeur delivery et à son DAF. Ne communiquer cette date qu'après validation par l'équipe : une date manquée serait pire que pas de date.
2. **Néréis Ingénierie.** Il faut lui confirmer que l'import par fichier (story 2) suivra. Je recommande de récupérer dès maintenant un export Lucca anonymisé pour caler le format.
3. **Jours fériés.** Faut-il les déduire automatiquement, avec un calendrier par pays ? Ils pèsent beaucoup sur décembre, que cite Néréis. Ils pourraient faire l'objet d'une story dédiée, de petite taille.
4. **Absences maladie.** Ce sont des données de santé. Je propose de ne pas créer de type « Maladie » et de passer par le type « Autre », à valider avec le DPO.
5. **Unité d'affichage.** La vue Charge affiche-t-elle des jours ou des heures ? Si elle affiche des heures, il faut ajouter au contrat une durée journalière (ex. 7 h).
