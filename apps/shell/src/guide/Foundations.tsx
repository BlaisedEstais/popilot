/**
 * The style guide's foundations: the identity (name, mark, signature), the colors and why, the
 * type, the radii, shadows and states.
 */
import { Badge, cn, ToolIcon as Favicon, Logo, LogoMark } from '@popilot/ui';
import { CHANNELS, TOOLS } from '@popilot/ui/tools';
import type { ReactNode } from 'react';

export function Block({
  title,
  note,
  children,
  className,
}: {
  title: string;
  note?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('space-y-3', className)}>
      <div>
        <h3 className="font-display text-[15px] font-semibold tracking-[-0.01em]">{title}</h3>
        {note ? (
          <p className="mt-0.5 max-w-3xl text-[13px] leading-relaxed text-muted-foreground">
            {note}
          </p>
        ) : null}
      </div>
      {children}
    </div>
  );
}

function Swatch({
  name,
  value,
  light = false,
  label,
}: {
  name: string;
  value: string;
  light?: boolean;
  label?: string;
}) {
  return (
    <div className="min-w-0">
      <div
        className={cn('h-14 rounded-xl ring-1 ring-inset', light ? 'ring-ink-200' : 'ring-black/5')}
        style={{ background: value }}
      />
      <div className="mt-1.5 truncate text-[12px] font-medium">{name}</div>
      {label ? (
        <div className="truncate font-mono text-[10.5px] text-muted-foreground">{label}</div>
      ) : null}
    </div>
  );
}

const PILOT = [
  ['50', '#e8fbff'],
  ['100', '#d1f6fe'],
  ['200', '#a3ecfb'],
  ['300', '#64daf1'],
  ['400', '#14bdd7'],
  ['500', '#0e9bb1'],
  ['600', '#07798a'],
  ['700', '#04606e'],
  ['800', '#024b57'],
  ['900', '#003a43'],
  ['950', '#00242b'],
] as const;

const INK = [
  ['25', '#fafafd'],
  ['50', '#f6f6fa'],
  ['100', '#f0f0f6'],
  ['200', '#dfe0e9'],
  ['300', '#cbcbd6'],
  ['400', '#a1a1b1'],
  ['500', '#6f7081'],
  ['600', '#5a5a6d'],
  ['700', '#424155'],
  ['800', '#2b2a3e'],
  ['900', '#171628'],
  ['950', '#0e0d1b'],
] as const;

const SHORT_CHANNEL: Record<string, string> = {
  support: 'Support',
  mail: 'Mail',
  inapp: 'In-app',
  nps: 'NPS',
  note: 'Notes',
};

const COCKPIT = [
  '#0b90a4',
  '#eda100',
  '#1baf7a',
  '#eb6834',
  '#2a78d6',
  '#008300',
  '#6250d6',
  '#e34948',
];

export function Identity() {
  return (
    <div className="space-y-8">
      <div className="grid grid-cols-[1.3fr_1fr] gap-5">
        <div className="relative overflow-hidden rounded-3xl bg-ink-950 p-8 text-white shadow-raised">
          <div
            aria-hidden
            className="absolute -top-24 -right-16 size-80 rounded-full bg-pilot-500/35 blur-3xl"
          />
          <div
            aria-hidden
            className="absolute -bottom-28 -left-10 size-72 rounded-full bg-violet-600/25 blur-3xl"
          />
          <div className="relative">
            <Logo size="xl" tagline inverse />
            <p className="mt-8 max-w-md text-[14px] leading-relaxed text-white/75">
              « PO » + autopilot. L’agent lit chaque retour, l’enrichit, le range et prépare les
              tickets ; le Product Owner garde la main sur ce qui part.
            </p>
            <div className="mt-8 grid grid-cols-3 gap-3">
              {[
                ['bg-pilot-500', 'Cyan', 'ce que l’agent gère'],
                ['bg-[oklch(0.68_0.14_158)]', 'Vert', 'ce que le PO valide'],
                ['bg-amber-400', 'Ambre', 'ce qui attend un regard'],
              ].map(([cls, name, use]) => (
                <div
                  key={name}
                  className="rounded-2xl bg-white/[0.06] p-3 ring-1 ring-white/10 ring-inset"
                >
                  <span className={cn('block h-1.5 w-8 rounded-full', cls)} />
                  <div className="mt-2.5 text-[13px] font-semibold">{name}</div>
                  <div className="text-[12px] text-white/60">{use}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="flex flex-col justify-between gap-4 rounded-3xl border border-border bg-card p-6 shadow-card">
          <div className="flex items-center gap-4">
            <LogoMark size={64} />
            <LogoMark size={44} />
            <LogoMark size={32} />
            <LogoMark size={22} />
            <Favicon tool={TOOLS[0]} />
          </div>
          <p className="text-[13px] leading-relaxed text-secondary-foreground">
            La marque : la flèche « navigation-2 » de lucide, pleine et inclinée vers l’avant (un
            cap tenu par le pilote automatique), sur un carré arrondi cyan éclairé d’en haut. Du
            HTML et du CSS, aucun dessin à la main.
          </p>
          <div className="flex flex-wrap items-center gap-4 rounded-2xl bg-muted p-4">
            <Logo size="lg" />
            <Logo size="md" tagline />
            <Logo size="sm" />
          </div>
        </div>
      </div>
      <Block
        title="Les outils de la démo"
        note="Chaque outil a sa couleur, sur son onglet, ses badges et ses parts de graphique ; les noms sont transparents, aucune marque n’est copiée."
      >
        <div className="grid grid-cols-4 gap-3">
          {TOOLS.map((t) => (
            <div
              key={t.id}
              className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3 shadow-xs"
            >
              <Favicon tool={t} size={32} />
              <div className="min-w-0">
                <div className="truncate text-[13px] font-semibold">{t.name}</div>
                <div className="truncate font-mono text-[11px] text-muted-foreground">{t.host}</div>
              </div>
            </div>
          ))}
        </div>
      </Block>
    </div>
  );
}

export function Colors() {
  return (
    <div className="space-y-8">
      <div className="grid grid-cols-3 gap-4">
        {[
          {
            name: 'Cyan « pilot »',
            hex: '#07798a',
            body: 'Ce que le pilote automatique gère : ce que l’agent a proposé, écrit ou changé. Jamais pour une priorité ni un statut. Le seul ton libre entre le vert d’eau de Jalon et le bleu de Mail (le magenta d’avant faisait trop rose).',
            cls: 'bg-[linear-gradient(140deg,var(--color-pilot-400),var(--color-pilot-700))]',
          },
          {
            name: 'Vert « validé »',
            hex: '#058452',
            body: 'Le oui du PO : un élément, un groupe, un brouillon validés. Le seul bouton plein vert de l’interface.',
            cls: 'bg-[linear-gradient(140deg,oklch(0.68_0.14_158),oklch(0.5_0.12_158))]',
          },
          {
            name: 'Encre',
            hex: '#171628',
            body: 'Tout le reste : textes, cadres, le cockpit du tableau de bord, la barre d’onglets du navigateur. Un bleu nuit à peine violet.',
            cls: 'bg-[linear-gradient(140deg,var(--color-ink-700),var(--color-ink-950))]',
          },
        ].map((c) => (
          <div
            key={c.name}
            className="overflow-hidden rounded-2xl border border-border bg-card shadow-card"
          >
            <div className={cn('flex h-24 items-end p-4 text-white', c.cls)}>
              <span className="font-mono text-[12px] opacity-85">{c.hex}</span>
            </div>
            <div className="p-4">
              <div className="font-display text-[15px] font-semibold">{c.name}</div>
              <p className="mt-1 text-[13px] leading-relaxed text-secondary-foreground">{c.body}</p>
            </div>
          </div>
        ))}
      </div>
      <Block
        title="Pilot"
        note="Le cyan de l’agent : 500 pour les marques (glyphe blanc 3,3:1), 600 sous un texte blanc (5,1:1), 700 pour un texte (7,2:1)."
      >
        <div className="grid grid-cols-11 gap-2">
          {PILOT.map(([k, v]) => (
            <Swatch key={k} name={k} value={v} label={v} light={Number(k) < 200} />
          ))}
        </div>
      </Block>
      <Block
        title="Encre"
        note="Les neutres, légèrement froids. 500 est le texte secondaire le plus clair qui passe AA sur blanc (4,9:1)."
      >
        <div className="grid grid-cols-12 gap-2">
          {INK.map(([k, v]) => (
            <Swatch key={k} name={k} value={v} label={v} light={Number(k) < 300} />
          ))}
        </div>
      </Block>
      <Block
        title="Rôles"
        note="Les composants n’emploient que ces rôles ; le thème sombre les redéfinit, jamais les composants."
      >
        <div className="grid grid-cols-5 gap-3">
          {(
            [
              ['agent', 'Agent', 'Proposé, écrit par l’agent'],
              ['success', 'Validé', 'Le oui du PO, fait'],
              ['warning', 'Attention', 'À regarder, en attente'],
              ['danger', 'Problème', 'Bug, bloqué, retiré'],
              ['info', 'Information', 'Nouveau, priorité'],
            ] as const
          ).map(([k, name, use]) => (
            <div
              key={k}
              className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs"
            >
              <div className="flex h-12">
                <div className="flex-1" style={{ background: `var(--${k})` }} />
                <div className="flex-1" style={{ background: `var(--${k}-soft)` }} />
                <div className="flex-1" style={{ background: `var(--${k}-line)` }} />
              </div>
              <div className="p-3">
                <div className="text-[13px] font-semibold" style={{ color: `var(--${k}-ink)` }}>
                  {name}
                </div>
                <div className="text-[12px] text-muted-foreground">{use}</div>
              </div>
            </div>
          ))}
        </div>
      </Block>
      <Block
        title="Graphiques"
        note="Thème « Cockpit » (le cyan de l’agent d’abord, puis dans cet ordre, jamais recyclé) et thème « Canaux » (la couleur de l’outil d’où vient le retour). Validés par le contrôleur de palette de la compétence dataviz, en clair et en sombre : écart pour les daltonismes ≥ 8,4, vision normale ≥ 19,8. Le jaune et le vert d’eau, sous 3:1 en clair, vont toujours avec une étiquette."
      >
        <div className="grid grid-cols-2 gap-4">
          <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
            <div className="mb-2.5 text-[12px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
              Cockpit
            </div>
            <div className="flex gap-1.5">
              {COCKPIT.map((c, i) => (
                <div key={c} className="flex-1">
                  <div className="h-10 rounded-lg" style={{ background: c }} />
                  <div className="mt-1 text-center font-mono text-[10.5px] text-muted-foreground">
                    {i + 1}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
            <div className="mb-2.5 text-[12px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
              Canaux
            </div>
            <div className="flex gap-1.5">
              {CHANNELS.slice(0, 5).map((c) => (
                <div key={c.id} className="min-w-0 flex-1">
                  <div className="h-10 rounded-lg" style={{ background: c.color }} />
                  <div className="mt-1 truncate text-center text-[10.5px] text-muted-foreground">
                    {SHORT_CHANNEL[c.id] ?? c.label}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Block>
    </div>
  );
}

export function Typography() {
  return (
    <div className="grid grid-cols-3 gap-4">
      <div className="col-span-3 rounded-2xl border border-border bg-card p-6 shadow-card">
        <div className="flex items-baseline justify-between gap-4">
          <div className="font-display text-[52px] font-bold leading-none tracking-[-0.045em]">
            Votre backlog, piloté.
          </div>
          <Badge tone="outline">Bricolage Grotesque · titres et chiffres</Badge>
        </div>
        <div className="mt-5 grid grid-cols-4 gap-6 border-t border-border pt-5">
          <div>
            <div className="font-display text-[30px] font-semibold tracking-[-0.03em] tabular-nums">
              577 536 €
            </div>
            <div className="text-[12px] text-muted-foreground">Chiffre clé · 30 px</div>
          </div>
          <div>
            <div className="font-display text-[26px] font-semibold tracking-[-0.025em]">
              Bonjour Camille
            </div>
            <div className="text-[12px] text-muted-foreground">Titre de page · 26 px</div>
          </div>
          <div>
            <div className="font-display text-[17px] font-semibold tracking-[-0.015em]">
              Régression du Gantt v2
            </div>
            <div className="text-[12px] text-muted-foreground">Titre de panneau · 17 px</div>
          </div>
          <div>
            <div className="font-display text-[15px] font-semibold tracking-[-0.01em]">
              Coût par étape
            </div>
            <div className="text-[12px] text-muted-foreground">Titre de carte · 15 px</div>
          </div>
        </div>
      </div>
      <div className="col-span-2 rounded-2xl border border-border bg-card p-6 shadow-card">
        <Badge tone="outline">Instrument Sans · l’interface</Badge>
        <p className="mt-4 text-[15px] leading-relaxed">
          Depuis la mise à jour, le planning du programme Lyon Part-Dieu met plus d’une minute à
          s’ouvrir et fige dès qu’on déplace une barre.
        </p>
        <p className="mt-2 text-[14px] leading-relaxed text-secondary-foreground">
          14 px pour le texte courant, 13 px pour le secondaire, 12 px pour les légendes. Les
          espaces insécables françaises sont posées par le moteur JSX : jamais un « ? » ni un « » »
          en début de ligne.
        </p>
      </div>
      <div className="rounded-2xl border border-border bg-ink-950 p-6 text-white shadow-card">
        <Badge tone="ink" className="bg-white/10 text-white">
          JetBrains Mono · les traces
        </Badge>
        <pre className="mt-4 font-mono text-[12px] leading-relaxed text-ink-200">
          {
            'JAL-160  #48262  mail-031\n14:32:05  claude-haiku\n1 184 jetons · 0,0009 $\ncitation exacte ✓'
          }
        </pre>
      </div>
    </div>
  );
}

export function Surfaces() {
  return (
    <div className="space-y-6">
      <Block
        title="Rayons"
        note="Petits pour ce qui se clique, grands pour ce qui contient : 6, 8, 10, 14, 18 et 24 px."
      >
        <div className="flex items-end gap-4">
          {[
            ['md', 'rounded-md', 'Badge'],
            ['lg', 'rounded-lg', 'Bouton'],
            ['xl', 'rounded-xl', 'Champ, ligne'],
            ['2xl', 'rounded-2xl', 'Carte'],
            ['3xl', 'rounded-3xl', 'Bloc vitrine'],
          ].map(([k, cls, use]) => (
            <div key={k} className="text-center">
              <div className={cn('size-20 border-2 border-pilot-300 bg-pilot-50', cls)} />
              <div className="mt-1.5 text-[12px] font-medium">{k}</div>
              <div className="text-[11px] text-muted-foreground">{use}</div>
            </div>
          ))}
        </div>
      </Block>
      <Block
        title="Ombres"
        note="Douces et teintées d’encre ; la plus forte pour ce qui passe par-dessus (menus, panneaux, toasts)."
      >
        <div className="grid grid-cols-5 gap-4 rounded-2xl bg-muted p-6">
          {[
            ['xs', 'shadow-xs', 'Ligne, bouton'],
            ['card', 'shadow-card', 'Carte'],
            ['raised', 'shadow-raised', 'Ouvert, choisi'],
            ['pop', 'shadow-pop', 'Par-dessus'],
            ['pilot', 'shadow-pilot', 'Action principale'],
          ].map(([k, cls, use]) => (
            <div
              key={k}
              className={cn(
                'flex h-24 flex-col items-center justify-center rounded-2xl',
                k === 'pilot' ? 'bg-primary text-white' : 'bg-card',
                cls,
              )}
            >
              <div className="text-[13px] font-semibold">{k}</div>
              <div
                className={cn(
                  'text-[11.5px]',
                  k === 'pilot' ? 'text-white/80' : 'text-muted-foreground',
                )}
              >
                {use}
              </div>
            </div>
          ))}
        </div>
      </Block>
    </div>
  );
}
