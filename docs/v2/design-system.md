# POpilot : l'identité et le design system (V2)

> 🤖 **Mémoire des agents.** Écrit par le chantier « design » le 23/11/2026, à partir du cahier [`docs/chantiers/v2-cahier.md`](../chantiers/v2-cahier.md) (§ 1, § 2, § 6) et du retour de Blaise sur la V1 (« c'est horrible comme design, ça fait pas du tout rêver, faut faire un truc trop beau, couleurs, cards, et side peeks en demi-page comme sur le backlog Medley »). Le mode d'emploi pour coder : [`packages/ui/README.md`](../../packages/ui/README.md). Les captures : [`captures-design/`](captures-design/).

## L'idée : un cockpit

POpilot, c'est « PO » + autopilot, signé « Your backlog on autopilot. ». L'interface reprend l'idée des écrans d'un avion de ligne, où chaque couleur a un sens : le **vert** pour les modes actifs, l'**ambre** pour ce qui demande l'attention, le **rouge** pour les alarmes ([pmflight](https://pmflight.co.uk/a320-primary-flight-display/), vérifié le 23/11/2026). Dans POpilot :

- **cyan = ce que l'agent gère** : ce qu'il a proposé, écrit ou changé (la marque « Proposé par l'agent », les « Pourquoi », la flèche de l'agent, l'étape en cours). Jusqu'au 25/11 c'était le magenta des écrans d'Airbus (ce que gère le système) ; Blaise l'a trouvé trop rose (« bof sur le rose »), voir « Pourquoi le cyan » ci-dessous ;
- **vert = ce que le PO a validé** : le bouton « Valider », un groupe validé, une étape faite ;
- **ambre = ce qui attend un regard**, **rouge = ce qui ne va pas** ;
- **bleu = l'information et la priorité** (l'échelle MoSCoW, qui reste le choix du PO) ;
- tout le reste en **encre**, un bleu nuit à peine violet, sur un papier légèrement froid.

Le jury voit en un coup d'œil ce que l'IA a fait et ce que l'humain a décidé : c'est le propos du produit, rendu visible. La V1 (blanc, gris, un bleu « boussole ») n'en disait rien.

## La marque

- **Le nom** : « POpilot », « PO » en cyan (le Product Owner aux commandes) et « pilot » en encre, en Bricolage Grotesque gras serré. La signature « Your backlog on autopilot. » en JetBrains Mono, comme une ligne d'instrument.
- **Le signe** : la flèche `navigation-2` de lucide, pleine et inclinée à 45° (un cap tenu), sur un carré aux coins arrondis à 30 %, dégradé du cyan 400 au 800, éclairé d'en haut. Tout en HTML et CSS (`LogoMark`), aucun SVG dessiné à la main ; le favicon de l'onglet est le même signe en 16 px (`ToolIcon`), et le fichier `favicon.png` (64 px) se refait avec `node scripts/v2/favicon.ts` (le glyphe de lucide, les couleurs de `theme.css`).
- **Les outils de la démo** ont chacun leur couleur et leur glyphe lucide, sur leur onglet, leurs badges et leurs parts de graphique : POpilot cyan (`popilot.app`), Doc encre (`docs.popilot.app`), Jalon vert d'eau (`jalon.app`), Back-office gris ardoise, volontairement terne (`admin.jalon.app`), Support orange (`support.app`), Mail bleu (`mail.app`), Retours clients violet (`retours.app`), Analytics jaune (`analytics.app`). C'est aussi l'ordre des onglets depuis le 25/11 : POpilot et sa doc, puis le produit que gère le PO (Jalon) avec son Back-office à côté, puis les autres outils du PO. Des noms transparents, aucune marque copiée (cahier, § 2).

## Les couleurs

| Rôle | Clair | Usage |
|---|---|---|
| Pilot 500 | `#0e9bb1` (`oklch(0.635 0.109 212)`) | les marques (signe, liseré de l'agent) : glyphe blanc 3,3:1 |
| Pilot 600 | `#07798a` | fond sous un texte blanc : 5,1:1 |
| Pilot 700 | `#04606e` | texte cyan : 7,2:1 |
| Encre 900 | `#171628` | texte : 17,8:1 |
| Encre 500 | `#6f7081` | texte secondaire le plus clair : 4,9:1 (AA) |
| Vert « validé » | `oklch(0.54 0.125 158)` | bouton « Valider », texte blanc AA |
| Papier | `#f9f9fc` | fond des pages |

Les composants n'emploient que des **rôles** (`agent`, `success`, `warning`, `danger`, `info`, chacun en plein, `-soft`, `-ink` et `-line`), définis une fois dans `theme.css` ; le **thème sombre** (classe `dark`) les redéfinit, jamais les composants. Il est prêt et se voit dans le guide de style ; la démo reste en clair.

**Pourquoi le cyan** (25/11, retour de Blaise sur le rose). La roue est déjà prise : rouge (problème, 25°), orange (Support, 42°), ambre et jaune (attention, Analytics, 72-75°), verts (« validé » 158°, Jalon 162°), bleu (Mail et la priorité, 255°), violet (Retours clients, 285°). Restent trois plages libres : vert-jaune (trop près du vert « validé », et le vert veut dire « le PO a dit oui »), violet-rose (le rose, justement, et trop près du violet de Retours pour les daltonismes : écart 3 à 5) et cyan (175 à 245°). Le cyan (teinte 212, entre le vert d'eau de Jalon et le bleu de Mail) est la seule qui ne soit ni rose ni un vert de validation. Mesuré (OKLab × 100, vision normale / pire daltonisme) : le cyan 500 des marques est à 14 / 14 du vert « validé », 13 / 13 du bleu de priorité, 13 / 12 du bleu de Mail, 12 / 11 du vert d'eau de Jalon, plus de 20 de tout le reste ; le cyan 600 des boutons est plus près (10 à 12 du vert et du bleu). C'est moins séparé que le magenta (environ 30), d'où la règle de toujours : un statut, une priorité ou une marque de l'agent ont leur mot et leur icône, jamais la couleur seule. Les contrastes : texte cyan 700 sur blanc 7,2:1, texte blanc sur cyan 600 5,1:1 (AA), glyphe blanc sur cyan 500 3,3:1 (élément graphique ≥ 3:1). En sombre, le bouton principal passe au 600 (texte blanc 5,1:1).

**Les graphiques** suivent la méthode de la compétence dataviz, et leurs palettes sont passées au contrôleur (`validate_palette.js`), en clair sur blanc et en sombre sur la carte sombre :

- thème **« Cockpit »** (séries dans cet ordre, jamais recyclées) : cyan `#0b90a4` (sombre `#0e9db3`), jaune `#eda100`, vert d'eau `#1baf7a`, orange `#eb6834`, bleu `#2a78d6`, vert `#008300`, violet `#6250d6`, rouge `#e34948`. Repassé au contrôleur le 25/11 avec le cyan en tête, en clair sur blanc et en sombre sur la carte sombre (`#161523`) : tout passe, avec les mêmes chiffres qu'avant, la paire la plus proche restant jaune et vert d'eau (écart pour les daltonismes 9,1 en clair et 8,4 en sombre, cible ≥ 8 ; vision normale 22,9 et 19,8, plancher 15) ;
- thème **« Canaux »** (la couleur de l'outil d'où vient le retour) : Support orange, Mail bleu, in-app vert d'eau, NPS violet, notes commerciales jaune (écart 23,1 en clair, 17,3 en sombre).
- En clair, le jaune et le vert d'eau sont sous 3:1 sur blanc : ils vont toujours avec une étiquette (la légende chiffrée de l'anneau), règle « relief » de la méthode.

## Les typographies

Trois familles Google Fonts, servies par l'appli elle-même (paquets Fontsource, versions du 19/07/2026) : aucun appel à Google, donc rien à déclarer au visiteur.

- **Bricolage Grotesque** (axes graisse et taille optique) : les titres, les chiffres clés, la marque. Du caractère, sans être une police d'affiche.
- **Instrument Sans** : toute l'interface, 14 px le texte courant, 13 px le secondaire, 12 px les légendes.
- **JetBrains Mono** : les identifiants (`JAL-160`, `#48262`), les heures des étapes, les journaux, la signature.

Les espaces insécables françaises (avant « ? », « ! », « : », dans « … », entre les milliers) sont posées par le moteur JSX repris de la V1 (`@popilot/ui/french`), dans toutes les apps.

## Les formes

Rayons : 6 px (badge), 10 px (bouton, champ), 14 px (ligne, petite carte), 18 px (carte), 24 px (vitrine). Ombres douces teintées d'encre : `xs`, `card`, `raised` (ce qui est ouvert ou choisi), `pop` (ce qui passe par-dessus), `pilot` (le bouton cyan, avec un liseré de lumière en haut). Les états : survol (fond ou bord plus marqué), focus clavier (anneau cyan de 2 px partout), inactif (45 % d'opacité), chargement (un cercle qui tourne à la place de l'icône), validé (vert, rien ne bouge).

## Le faux navigateur

`apps/shell` dessine une fenêtre Chrome crédible : les trois feux de macOS, une barre d'onglets encre où les favicons colorés ressortent, l'onglet actif qui se fond dans la barre d'outils (coins arrondis et courbes rentrantes à sa base, en CSS), un séparateur fin entre les autres, un « × » au survol, le « + » d'un nouvel onglet ; puis précédente, suivante, actualiser (un « × » pendant le chargement, et le favicon qui tourne), la barre d'adresse (cadenas, hôte en encre et chemin en gris, étoile), un menu « Démo » (les onglets de la démo, réinitialiser, guide de style, doc) et le profil de Camille Martin, la PO.

- **La bulle d'accueil** (25/11, retour de Blaise) : sous la barre d'outils, une bulle courte et horizontale dit qui est qui (POpilot, l'agent IA au service du PO, et sa doc ; Jalon, le produit que gère le PO, et son Back-office ; Support, Mail, Retours, Analytics, les autres outils du PO, eux aussi branchés sur POpilot). Elle prend sa propre place au-dessus de la page, ne couvre jamais un bouton d'outil, se ferme d'un clic et ne revient plus (stockage local `popilot.bienvenue`, lu et écrit sous `try`/`catch` : refusé, elle se ferme pour la visite seulement) ; « Démo › Les onglets de la démo » la rouvre. `?bienvenue=0` la cache, `?bienvenue=1` la montre (scripts de captures, tests).
- **Réinitialiser remet tout à neuf** (25/11, bug vu par Blaise) : les deux boutons (« Démo › Réinitialiser la démo » et « Réinitialiser » de POpilot) reconstruisent chaque cadre comme une page neuve (une « ère » dans la clé des cadres, `apps/shell/src/browser/state.ts`), les outils à leur page d'accueil. Avant, le menu gardait le cadre de POpilot s'il n'avait jamais été rechargé : ancienne page, temps réel branché sur l'ancienne génération, et le test suivant restait affiché à « 1 sur 6 ». En plus, chaque page se recale seule : la passerelle renvoie la génération du monde sur chaque réponse (`x-popilot-generation`) et POpilot la reçoit à l'ouverture de son canal temps réel ; une page qui en voit une plus récente fait reconstruire tous les onglets (`noticeGeneration`, `@popilot/ui/bridge`), et le navigateur dit « Démo réinitialisée ailleurs ».
- **La barre latérale se replie** (25/11) : un clic sur le bouton à côté du logo la réduit à ses icônes (64 px, le libellé en infobulle, un point pour ce qui attend) ; elle se replie aussi seule quand un panneau latéral s'ouvre (un niveau ou deux) et revient à la fermeture ; un choix fait à la main l'emporte pour la suite de la visite (`useSidebarFold`, `SidebarToggle`, `Sidebar collapsed` de `@popilot/ui`). Fait dans POpilot ; les autres outils peuvent le brancher de la même façon.

- **Chaque onglet est une page plein cadre** : un `iframe` par outil, comme de vrais sites séparés (cahier, § 2 : chaque outil a son code). Un onglet garde son état quand on en change.
- **Chaque onglet a son historique** ; précédente et suivante y circulent, la barre d'adresse accepte une adresse de la démo (une adresse inconnue donne une page « hors de la démo »).
- **Un lien d'un outil ouvre une page dans l'onglet d'un autre** (`ShellLink` → message `open` → l'onglet de l'outil, sinon un nouvel onglet).
- **Fermer un onglet est fictif** : rien n'est détruit, l'outil se rouvre depuis la page « Nouvel onglet » (ses raccourcis vers les huit outils) ; le dernier onglet fermé laisse un nouvel onglet, jamais une fenêtre vide.
- **Lien profond** : `/#popilot.app/a-valider/regression-gantt-v2` ouvre la démo sur cette page (utile pour les captures et pour envoyer un lien précis).
- **L'adresse de la fenêtre suit la page active** (24/11/2026, chantier « liens entre onglets ») : le hash devient `#<adresse de l'onglet actif>` à chaque changement, si bien que recharger la démo ou copier son adresse redonne la même page. La première adresse que donne une app qui vient de se charger remplace celle qui a été demandée (message `navigated` avec `replace`, `@popilot/ui/bridge`) : « Précédente » ne ramène jamais vers une page qui renvoie aussitôt ailleurs.
- **Chaque outil sert les adresses que citent les autres** (`sourceUrl` de `@popilot/popilot-api`, les liens des outils entre eux) et ouvre directement l'élément ; une adresse inconnue d'un outil connu donne sa page « introuvable » (`NotFound` de `@popilot/ui`), jamais une page blanche. Le détail par outil est dans leurs README (section « Les adresses ») ; le parcours est `tests/v2/liens.spec.ts`, les captures `captures-liens/`.

## Les trois écrans maquettés

Données factices, fidèles à l'univers Jalon de la V1 (vendredi 27 novembre, Camille Martin, Solvane, Ardanel, JAL-160…), dans `apps/shell/src/maquettes/popilot/`.

- **Le tableau de bord temps réel** : le cockpit (où en sont les six arrivées du test, étape par étape, l'étape en cours qui balaie de cyan), quatre chiffres clés avec leur courbe, le fil « En direct » (chaque arrivée, ses étapes, leur modèle, durée, coût, entrée, sortie et journal ; un remerciement « sans suite » ; une consigne cachée signalée), le rythme, le coût par étape, les arrivées par canal, LLMOps.
- **« À valider »** : les groupes (liseré de catégorie, nouveautés, « à regarder », avancement), un groupe ouvert à côté (ce qui a changé depuis la dernière validation, l'explication de l'agent, les demandes mot pour mot, le ticket mis à jour, le brouillon pour l'AM, les commentaires), puis l'élément à côté (l'avant / après expliqué de JAL-160) : 1/3–2/3 puis 1/5–2/5–2/5.
- **Un ticket** : la user story en vitrine, les critères Gherkin avec leurs sources, le découpage V1 / V2 avec le coût Claude estimé de chaque version, le contexte (comptes, ARR), la priorisation et sa justification notée, l'horizon.

## Les captures

À 1440 × 900, dans [`captures-design/`](captures-design/), chacune regardée : `01-tableau-de-bord`, `02-a-valider-groupe` (1/3–2/3), `03-a-valider-element` (1/5–2/5–2/5), `04-ticket`, `05-nouvel-onglet` (le navigateur et ses huit outils), puis le guide de style : `06-guide-identite`, `07-guide-composants`, `08-guide-panneaux` (les trois largeurs), `09-guide-avant-apres`, `10-guide-graphiques`, `11-guide-sombre`. Pour les refaire : construire `apps/shell` (`scripts/lourd.sh pnpm --filter @popilot/shell build`), le servir (`pnpm --filter @popilot/shell preview`, port 5289), et ouvrir `http://localhost:5289/#popilot.app/a-valider/regression-gantt-v2/jal-160` (le lien profond choisit la page).

## Ce qui reste aux chantiers suivants

- Brancher les vraies apps : construire `apps/shell` avec `VITE_POPILOT_FRAMES=gateway` (chaque onglet charge alors `/<id>/` de la passerelle du socle, la doc `/popilot/docs/`), lier `apps/shell/dist` au Worker du shell (`assets` dans son `wrangler.jsonc`, ligne prête en commentaire), et mettre `useBrowserBridge` dans chaque app.
- « Réinitialiser la démo » (menu « Démo ») appelle déjà `POST /_world/reset` du socle, puis remet les onglets à leur page d'accueil ; sans serveur de démo (les maquettes en `vite preview`), il ne remet que les onglets, et le dit.
- Les écrans « Nouveaux retours », « Demandes », « Groupes », « Priorisation », « Réglages » et les sept autres outils : avec ces composants, dans ces couleurs.
