# @popilot/ui

> 🤖 **Mémoire des agents.** Le design system de POpilot (V2), écrit par le chantier « design » le 23/11/2026. L'identité et ses raisons : [`docs/v2/design-system.md`](../../docs/v2/design-system.md). Tout se voit sur la page « guide de style » (`apps/shell`, `guide.html`).

Jetons, composants React + Tailwind 4 et pont entre le faux navigateur et les apps. Toutes les apps de la démo l'emploient : POpilot, sa doc, Jalon, Support, Mail, Retours clients, Back-office, Analytics.

## Brancher une app

1. Dépendance de l'espace de travail : `"@popilot/ui": "workspace:*"` (et `react`, `react-dom` 19.3).
2. Vite : `react({ jsxImportSource: '@popilot/ui/french' })` (les espaces insécables françaises dans tous les textes, repris de la V1) et `tailwindcss()`. Voir `apps/shell/vite.config.ts`.
3. CSS de l'app, dans cet ordre :

   ```css
   @import "tailwindcss";
   @import "@popilot/ui/theme.css";
   @source "./"; /* les sources de l'app */
   ```

   `theme.css` charge les polices (servies par l'app, aucun appel à Google), déclare les jetons et fait scanner les sources du paquet par Tailwind.
4. Les composants : `import { Button, Card, SidePeek } from '@popilot/ui'`. Le paquet est publié en sources TypeScript : rien à construire, l'app compile.

## Les règles

- **Cyan = l'agent** (magenta jusqu'au 25/11, trop rose pour Blaise ; `docs/v2/design-system.md`, « Pourquoi le cyan »). Ce que l'agent a proposé, écrit ou changé (`AgentBadge`, `Why`, les cartes `variant="agent"`, l'avatar de l'agent). Jamais pour une priorité, un statut ou une décoration.
- **Vert = le oui du PO.** `ValidateButton`, `ValidateGroupButton`, `Button variant="validate"`. Un seul bouton plein vert par écran.
- **Un seul bouton cyan par écran** (`Button variant="primary"`) : ce qui lance quelque chose (« Lancer un test en direct »).
- **Ambre = à regarder, rouge = problème, bleu = information et priorité.** Un statut a toujours son mot et son icône (`StatusBadge`), jamais la couleur seule.
- **Le canal d'un retour porte la couleur de son outil** (`ChannelBadge`, `CHANNELS`, `TOOLS`) : l'orange de Support sur l'onglet, le badge et la part du graphique.
- **Les jetons, pas les couleurs en dur** : `bg-card`, `text-muted-foreground`, `border-border`, `bg-agent-soft`, `text-success-ink`… Le thème sombre (classe `dark` sur `<html>`) redéfinit les jetons, jamais les composants.
- **Les chiffres viennent des données** (règle V1) ; les formats français sont dans `@popilot/ui/format` (`formatEur`, `formatUsd`, `formatDuration`, `formatAgo`, `plural`…).
- **Une citation est une sous-chaîne exacte de sa source** : `Verbatim` ne surligne que si `highlight` est trouvé tel quel dans `text`.

## Les composants

| Famille | Composants |
|---|---|
| Identité | `Logo` (tailles, `tagline`, `inverse`), `LogoMark`, `ToolIcon` (favicon d'un outil) |
| Cadre d'app | `AppShell`, `Sidebar` (`collapsed` : repliée à ses icônes), `SidebarHeader`, `SidebarNav`, `SidebarSection`, `SidebarItem` (`count`, `countTone="agent"`, `live`, `hint` : un mot sous le libellé, `emphasis` : le travail du PO mis à part), `SidebarFooter`, `SidebarToggle` et `useSidebarFold(panneauOuvert)` (repliée d'un clic, et seule quand un panneau latéral s'ouvre ; le choix à la main l'emporte), `PageHeader`, `Section` |
| Base | `Button` (`primary`, `validate`, `secondary`, `ink`, `soft`, `ghost`, `danger`, `link` ; `loading`), `Card` (`default`, `raised`, `flat`, `muted`, `cockpit`, `agent`) et ses parties, `IconChip`, `Avatar`, `AvatarStack`, `Kbd`, `Separator`, `Skeleton`, `KeyValues`, `Mono`, `Menu…`, `Tip` (+ `TipProvider`) |
| Badges | `Badge` (tons), `StatusBadge`, `PriorityBadge` (MoSCoW), `PlanBadge`, `ChannelBadge`, `AgentBadge`, `Dot` (`live`) |
| Données | `Kpi`, `Table` et ses parties (`Th sort`, `Td numeric`, `Tr selected`), `Tabs` (`pills` ou `underline`, `count`), `Progress`, `SegmentedProgress`, `BudgetMeter` |
| Graphiques | `AreaChart`, `BarChart`, `DonutChart`, `Sparkline` (Chart.js 4.6) |
| Revue | `SidePeek`, `SidePeekPane`, `SidePeekPanel`, `DiffView`, `InlineDiff`, `Why`, `DiffSummary`, `Verbatim`, `CommentThread`, `CommentComposer`, `ValidateButton`, `ValidateGroupButton` |
| Retour | `Toaster`, `toast`, `agentToast`, `EmptyState`, `NotFound` (une adresse ou un élément que l’outil n’a pas : jamais de page blanche) |
| Temps réel | `LiveTimeline`, `TimelineRun`, `TimelineStep` |
| Navigateur | `ShellLink`, `useBrowserBridge`, `@popilot/ui/bridge`, `@popilot/ui/tools` |

## Les panneaux latéraux

Par niveaux : la liste, puis un élément ouvert à côté (1/3, 2/3), puis un sous-élément (1/5, 2/5, 2/5). Le panneau mesure **sa propre largeur** (requêtes de conteneur) : entre 640 et 1000 px le niveau 2 passe par-dessus son parent (à partir de 1000 px, les trois colonnes : c'est le cas d'une fenêtre de 1280 px et plus, barre latérale comprise), sous 640 px chaque niveau prend toute la place avec « ← ». Échap ferme le niveau le plus profond.

```tsx
<SidePeek depth={item ? 2 : group ? 1 : 0} onEscape={closeDeepest}>
  <SidePeekPane>…la liste…</SidePeekPane>
  <SidePeekPanel level={1} open={!!group} eyebrow="Groupe" title={group?.title} onClose={…} footer={<ValidateGroupButton …/>}>…</SidePeekPanel>
  <SidePeekPanel level={2} open={!!item} title={…} onClose={…}>…</SidePeekPanel>
</SidePeek>
```

Dans la liste, `data-peek-compact="hide"` retire un élément quand la liste est à 1/5, `data-peek-compact="show"` en fait apparaître un (exemple : `apps/shell/src/maquettes/popilot/AValider.tsx`).

## Le pont avec le faux navigateur

Chaque outil est un document à lui, dans un cadre (`iframe`) du navigateur de la démo. Ils se parlent par `postMessage` (`src/bridge.ts`) :

- l'app dit où elle est : `useBrowserBridge(path, title, navigate, replace?)` (`replace` : une ancienne adresse redirigée remplace celle de l'onglet) (la barre d'adresse et le titre de l'onglet suivent ; précédente, suivante et la barre d'adresse renvoient un chemin à `navigate` ; le premier message d'une app qui vient de se charger remplace l'adresse demandée au lieu d'en ajouter une, depuis le 24/11/2026) ;
- un lien vers un autre outil : `<ShellLink url="support.app/jalon/tickets/48262">Ouvrir le ticket</ShellLink>` l'ouvre dans l'onglet de cet outil (ou un nouvel onglet avec `newTab`).

Le pont surveille aussi la génération du monde (25/11) : `useBrowserBridge` installe une fois `watchGeneration()`, qui lit l'en-tête `x-popilot-generation` que la passerelle met sur chaque réponse ; une génération plus récente que celle de la page (le monde a été réinitialisé ailleurs) fait reconstruire tous les onglets (`world-reset` avec `reason: 'generation'`), ou recharge la page hors du navigateur. POpilot passe aussi la génération de son canal temps réel à `noticeGeneration`.

Les apps routent sur le hash (`#/a-valider/…`) : le navigateur change de page sans recharger le cadre. Où chaque outil est servi : `apps/shell/src/browser/frames.ts`, deux sources : les maquettes (par défaut) ou les vraies apps derrière la passerelle du socle, chacune à `/<id>/` (`VITE_POPILOT_FRAMES=gateway` au build). Les identifiants des outils (`TOOLS`) sont ceux des apps du socle (`@popilot/platform/apps` : `popilot`, `jalon`, `support`, `inbox`, `feedback`, `backoffice`, `analytics`), plus `doc`.

## Vérifier

- `pnpm --filter @popilot/ui typecheck` et `pnpm --filter @popilot/ui test` (le diff par mots), par `scripts/lourd.sh` ;
- Biome, depuis la racine : `pnpm lint`.
