/**
 * The style guide: everything `@popilot/ui` offers, on one page, with the fake data of the
 * maquettes. It is also what the « Doc et présentation » tab shows until the doc exists.
 */
import {
  AgentBadge,
  AreaChart,
  Avatar,
  AvatarStack,
  agentToast,
  Badge,
  BarChart,
  BudgetMeter,
  Button,
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  ChannelBadge,
  CommentThread,
  cn,
  DiffView,
  DonutChart,
  Dot,
  EmptyState,
  formatUsd,
  IconChip,
  InlineDiff,
  Kbd,
  Kpi,
  LiveTimeline,
  Logo,
  PlanBadge,
  PriorityBadge,
  Progress,
  SegmentedProgress,
  ShellLink,
  Sparkline,
  StatusBadge,
  Table,
  TableFrame,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  TBody,
  Td,
  THead,
  Th,
  type TimelineRunData,
  TipProvider,
  Toaster,
  Tr,
  toast,
  useBrowserBridge,
  ValidateButton,
  ValidateGroupButton,
  Verbatim,
} from '@popilot/ui';
import { CHANNELS } from '@popilot/ui/tools';
import {
  Activity,
  Coins,
  Inbox,
  ListChecks,
  MessageSquareQuote,
  Moon,
  PartyPopper,
  Play,
  RotateCcw,
  SearchX,
  Sun,
  Wind,
} from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import {
  ARRIVALS_BY_CHANNEL,
  COST_BY_STEP,
  GANTT_DEMANDS,
  GROUP_COMMENTS,
  JAL_160_CHANGES,
  RUNS,
  THROUGHPUT,
  TICKET,
} from '../maquettes/popilot/data.ts';
import { Block, Colors, Identity, Surfaces, Typography } from './Foundations.tsx';
import { PeekDemo } from './PeekDemo.tsx';

const SECTIONS = [
  ['identite', 'Identité'],
  ['couleurs', 'Couleurs'],
  ['typographie', 'Typographie'],
  ['surfaces', 'Rayons et ombres'],
  ['boutons', 'Boutons'],
  ['badges', 'Badges et statuts'],
  ['cartes', 'Cartes et KPI'],
  ['onglets', 'Onglets et tableau'],
  ['panneaux', 'Panneaux latéraux'],
  ['diff', 'Avant / après'],
  ['validation', 'Validation et commentaires'],
  ['retours', 'Toasts et états vides'],
  ['graphiques', 'Graphiques'],
  ['direct', 'Temps réel'],
] as const;

function Section({
  id,
  title,
  intro,
  children,
}: {
  id: string;
  title: string;
  intro?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-6 border-t border-border pt-10 first:border-0 first:pt-0">
      <h2 className="font-display text-[24px] font-semibold tracking-[-0.025em]">{title}</h2>
      {intro ? (
        <p className="mt-1 max-w-3xl text-[14px] leading-relaxed text-secondary-foreground">
          {intro}
        </p>
      ) : null}
      <div className="mt-6">{children}</div>
    </section>
  );
}

function Buttons() {
  const variants = ['primary', 'validate', 'secondary', 'ink', 'soft', 'ghost', 'danger'] as const;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary">
          <Play className="fill-current" />
          Lancer un test en direct
        </Button>
        <Button variant="validate">
          <ListChecks />
          Valider les 5 éléments
        </Button>
        <Button>
          <RotateCcw />
          Réinitialiser
        </Button>
        <Button variant="ink">Commenter</Button>
        <Button variant="soft">Demander à l’agent</Button>
        <Button variant="ghost">Annuler</Button>
        <Button variant="link">Voir les 15 demandes</Button>
      </div>
      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
        <div className="grid grid-cols-[120px_repeat(4,1fr)] border-b border-border bg-muted/50 px-4 py-2 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
          <span>Variante</span>
          <span>Repos</span>
          <span>Petit</span>
          <span>Chargement</span>
          <span>Inactif</span>
        </div>
        {variants.map((v) => (
          <div
            key={v}
            className="grid grid-cols-[120px_repeat(4,1fr)] items-center border-b border-border px-4 py-2.5 last:border-0"
          >
            <span className="font-mono text-[12px] text-muted-foreground">{v}</span>
            <span>
              <Button variant={v}>Valider</Button>
            </span>
            <span>
              <Button variant={v} size="sm">
                Valider
              </Button>
            </span>
            <span>
              <Button variant={v} loading>
                Envoi
              </Button>
            </span>
            <span>
              <Button variant={v} disabled>
                Valider
              </Button>
            </span>
          </div>
        ))}
      </div>
      <p className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
        Le focus clavier se voit partout : un anneau cyan de 2 px. Raccourci des commentaires :{' '}
        <Kbd>⌘</Kbd>
        <Kbd>Entrée</Kbd>
      </p>
    </div>
  );
}

function Badges() {
  return (
    <div className="space-y-6">
      <Block
        title="Statuts"
        note="Toujours un mot et une icône : la couleur ne porte jamais le sens seule."
      >
        <div className="flex flex-wrap gap-2">
          {(
            [
              'nouveau',
              'rattache',
              'a-valider',
              'valide',
              'brouillon',
              'envoye',
              'en-cours',
              'ignore',
            ] as const
          ).map((s) => (
            <StatusBadge key={s} status={s} />
          ))}
        </div>
      </Block>
      <div className="grid grid-cols-3 gap-6">
        <Block title="Priorité MoSCoW" note="Une échelle d’un seul bleu, du plein au barré.">
          <div className="flex flex-wrap gap-2">
            <PriorityBadge value="must" />
            <PriorityBadge value="must" trend="up" />
            <PriorityBadge value="should" />
            <PriorityBadge value="could" />
            <PriorityBadge value="wont" />
          </div>
        </Block>
        <Block title="Plans" note="Du plus discret (Free) au plus affirmé (Enterprise).">
          <div className="flex flex-wrap gap-2">
            <PlanBadge plan="free" size="md" />
            <PlanBadge plan="pro" size="md" />
            <PlanBadge plan="business" size="md" />
            <PlanBadge plan="enterprise" size="md" />
          </div>
        </Block>
        <Block title="L’agent" note="Ce que l’agent a écrit ou proposé porte sa flèche cyan.">
          <div className="flex flex-wrap items-center gap-2">
            <AgentBadge />
            <AgentBadge size="sm">Ajouté aujourd’hui</AgentBadge>
            <span className="inline-flex items-center gap-1.5 text-[13px]">
              <Dot live /> En direct
            </span>
            <span className="inline-flex items-center gap-1.5 text-[13px]">
              <Dot tone="agent" live /> L’agent écrit
            </span>
          </div>
        </Block>
      </div>
      <Block
        title="Canaux"
        note="Le canal d’un retour, à la couleur de son outil (celle de l’onglet)."
      >
        <div className="flex flex-wrap gap-2">
          {CHANNELS.map((c) => (
            <ChannelBadge key={c.id} id={c.id} />
          ))}
          <ChannelBadge id="support" label="#48262" />
        </div>
      </Block>
      <Block title="Tons" note="Pour tout le reste.">
        <div className="flex flex-wrap gap-2">
          {(
            [
              'neutral',
              'outline',
              'agent',
              'success',
              'warning',
              'danger',
              'info',
              'violet',
              'teal',
              'ink',
            ] as const
          ).map((t) => (
            <Badge key={t} tone={t}>
              {t}
            </Badge>
          ))}
        </div>
      </Block>
    </div>
  );
}

function Cards() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-4 gap-4">
        <Kpi
          label="Retours lus aujourd’hui"
          value="24"
          icon={Inbox}
          hue="blue"
          delta={{ value: '+6', direction: 'up', label: 'dont 6 du test en direct' }}
          trend={THROUGHPUT.values}
        />
        <Kpi
          label="Demandes extraites"
          value="23"
          icon={MessageSquareQuote}
          hue="violet"
          delta={{ value: '3 bruits', direction: 'flat', label: 'écartés sans rien créer' }}
          trend={[2, 4, 1, 3, 1, 2, 4]}
        />
        <Kpi
          label="À valider"
          value="17"
          icon={ListChecks}
          hue="pilot"
          delta={{ value: '+5', direction: 'up', label: '4 groupes, dont 4 brouillons' }}
          trend={[3, 4, 6, 8, 9, 12, 17]}
        />
        <Kpi
          label="Coût du jour"
          value="0,42"
          unit="$"
          icon={Coins}
          hue="amber"
          delta={{ value: '2 %', direction: 'flat', good: true, label: 'du plafond de 20 $' }}
          trend={[0.03, 0.08, 0.02, 0.06, 0.01, 0.05, 0.17]}
        />
      </div>
      <div className="grid grid-cols-3 gap-4">
        <Card>
          <CardHeader
            icon={<IconChip icon={Activity} hue="pilot" size="sm" />}
            title="Carte"
            description="Blanche sur le papier, une ombre douce"
          />
          <CardContent className="text-[13px] text-secondary-foreground">
            Le contenant par défaut : un titre, une description, des actions à droite.
          </CardContent>
          <CardFooter>
            <AvatarStack
              names={[
                'Lucie Ferrand',
                'Julien Roche',
                'Hugo Lemaire',
                'Inès Garnier',
                'Paul Morel',
              ]}
            />
            <span>5 AM concernés</span>
          </CardFooter>
        </Card>
        <Card variant="cockpit" className="p-5">
          <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-white/55">
            Cockpit
          </div>
          <div className="mt-2 font-display text-[28px] font-semibold tabular-nums">4 sur 6</div>
          <p className="mt-1 text-[13px] text-white/65">Les instruments de l’agent, en direct.</p>
          <Progress value={4} max={6} className="mt-4 bg-white/12" />
        </Card>
        <Card variant="agent" className="p-5">
          <AgentBadge size="sm">Proposé par l’agent</AgentBadge>
          <p className="mt-3 text-[13.5px] leading-relaxed">
            Passer <strong>JAL-160</strong> en Must : 11 retours en 7 jours, dont 2 comptes
            Enterprise.
          </p>
          <div className="mt-4 flex gap-2">
            <ValidateButton validated={false} onChange={() => {}} />
            <Button size="sm" variant="ghost">
              Commenter
            </Button>
          </div>
        </Card>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Verbatim
          channel={GANTT_DEMANDS[0]?.channel ?? 'inapp'}
          source={GANTT_DEMANDS[0]?.source}
          account={GANTT_DEMANDS[0]?.account}
          plan="enterprise"
          arr="117 504 €"
          when="aujourd’hui, 14:31"
          text={GANTT_DEMANDS[0]?.text ?? ''}
          highlight={GANTT_DEMANDS[0]?.highlight}
          footer={
            <ShellLink url="retours.app/jalon/commentaires/c-1092" showTool>
              Ouvrir la source
            </ShellLink>
          }
        />
        <Card className="p-5">
          <div className="text-[13px] font-semibold">Avancement et budget</div>
          <div className="mt-4 space-y-4">
            <SegmentedProgress
              segments={[
                { value: 3, tone: 'success', label: 'validés' },
                { value: 1, tone: 'agent', label: 'commentés' },
                { value: 2, tone: 'warning', label: 'à valider' },
              ]}
            />
            <BudgetMeter spent={0.42} limit={20} />
            <BudgetMeter spent={13.1} limit={20} label="Alerte à 60 %" />
            <BudgetMeter spent={18.6} limit={20} label="Bientôt en rejeu" />
          </div>
        </Card>
      </div>
    </div>
  );
}

function TabsAndTable() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start gap-10">
        <Tabs defaultValue="maj">
          <TabsList>
            <TabsTrigger value="maj" count={4} countTone="agent">
              Mises à jour
            </TabsTrigger>
            <TabsTrigger value="brouillons" count={4}>
              Brouillons de réponse
            </TabsTrigger>
            <TabsTrigger value="valides">Validés</TabsTrigger>
          </TabsList>
        </Tabs>
        <Tabs defaultValue="criteres" className="min-w-[420px]">
          <TabsList variant="underline">
            <TabsTrigger value="criteres" count={3}>
              Critères d’acceptation
            </TabsTrigger>
            <TabsTrigger value="technique">Détails techniques</TabsTrigger>
            <TabsTrigger value="historique" count={4}>
              Historique
            </TabsTrigger>
          </TabsList>
          <TabsContent value="criteres" className="pt-1 text-[13px] text-muted-foreground">
            Le contenu de l’onglet apparaît en douceur.
          </TabsContent>
        </Tabs>
      </div>
      <TableFrame>
        <Table>
          <THead>
            <tr>
              <Th sort="none">Compte</Th>
              <Th>Plan</Th>
              <Th numeric sort="desc">
                ARR
              </Th>
              <Th numeric>Demandes</Th>
              <Th>Dernier signal</Th>
              <Th>Statut</Th>
            </tr>
          </THead>
          <TBody>
            {TICKET.accounts.map((a, i) => (
              <Tr key={a.name} selected={i === 1}>
                <Td>
                  <span className="flex items-center gap-2.5 font-medium">
                    <Avatar name={a.name} size="sm" />
                    {a.name}
                  </span>
                </Td>
                <Td>
                  <PlanBadge plan={a.plan} />
                </Td>
                <Td numeric>{a.arr}</Td>
                <Td numeric>{a.demands}</Td>
                <Td className="text-muted-foreground">{a.last}</Td>
                <Td>
                  <StatusBadge status={i < 2 ? 'a-valider' : 'rattache'} size="sm" />
                </Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      </TableFrame>
    </div>
  );
}

function Validation() {
  const [one, setOne] = useState(false);
  const [two, setTwo] = useState(true);
  const [group, setGroup] = useState(false);
  return (
    <div className="grid grid-cols-2 gap-6">
      <div className="space-y-6">
        <Block
          title="Valider un élément"
          note="Un clic valide, un autre annule ; rien ne bouge à l’écran."
        >
          <div className="flex flex-wrap items-center gap-3">
            <ValidateButton validated={one} onChange={setOne} />
            <ValidateButton validated={two} onChange={setTwo} />
            <ValidateButton
              validated={false}
              onChange={() => {}}
              size="md"
              label="Valider le brouillon"
            />
          </div>
        </Block>
        <Block
          title="Valider un groupe"
          note="Le bouton dit combien d’éléments il valide, et combien méritent un regard."
        >
          <div className="flex flex-wrap items-center gap-3">
            <ValidateGroupButton
              count={5}
              flagged={1}
              validated={group}
              onChange={(v) => {
                setGroup(v);
                if (v)
                  toast.success('Groupe validé', {
                    description: 'Régression du Gantt v2 : 5 éléments',
                    action: { label: 'Annuler', onClick: () => setGroup(false) },
                  });
              }}
            />
          </div>
        </Block>
        <Block
          title="Mot pour mot"
          note="Une citation est une sous-chaîne exacte de sa source ; la demande lue y est surlignée."
        >
          <div className="rounded-xl border border-border bg-card px-4 py-3 text-[14px] leading-relaxed">
            <InlineDiff
              before="Plusieurs clients signalent des lenteurs du Gantt v2 sur les grands plannings."
              after="Quinze retours de neuf comptes signalent que le Gantt v2 fige au-delà de 600 tâches."
            />
          </div>
        </Block>
      </div>
      <Block
        title="Commentaires"
        note="Un commentaire devient une suite et ne bloque pas la validation."
      >
        <CommentThread comments={GROUP_COMMENTS} />
      </Block>
    </div>
  );
}

function Feedback() {
  return (
    <div className="space-y-6">
      <Block
        title="Toasts"
        note="En bas à droite, quatre au plus ; une action à droite quand on peut revenir en arrière."
      >
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() =>
              toast.success('Groupe validé', {
                description: 'Régression du Gantt v2 : 5 éléments',
                action: { label: 'Annuler', onClick: () => {} },
              })
            }
          >
            Succès avec annulation
          </Button>
          <Button
            onClick={() =>
              agentToast('3 demandes rattachées', 'au groupe « SSO et journal d’audit »')
            }
          >
            De l’agent
          </Button>
          <Button
            onClick={() =>
              toast.warning('Plafond à 60 %', {
                description: '12,00 $ sur 20 $ aujourd’hui : un mail est parti.',
              })
            }
          >
            Attention
          </Button>
          <Button
            onClick={() =>
              toast.error('Modèle injoignable', {
                description: 'La démo passe en rejeu, sans coût.',
              })
            }
          >
            Erreur
          </Button>
          <Button onClick={() => toast.loading('L’agent regroupe les demandes…')}>En cours</Button>
        </div>
      </Block>
      <Block
        title="États vides"
        note="Jamais un « Aucun résultat » sec : ce que ça veut dire, et quoi faire."
      >
        <div className="grid grid-cols-3 gap-4">
          <Card>
            <EmptyState
              icon={PartyPopper}
              hue="emerald"
              title="Tout est validé"
              description="L’agent vous préviendra dès qu’un groupe attend votre feu vert."
              compact
            />
          </Card>
          <Card>
            <EmptyState
              icon={Wind}
              hue="pilot"
              title="Aucun retour pour l’instant"
              description="Lancez un test en direct : six éléments arrivent dans Support, Mail et Retours."
              action={
                <Button variant="primary" size="sm">
                  <Play className="fill-current" />
                  Lancer un test
                </Button>
              }
              compact
            />
          </Card>
          <Card>
            <EmptyState
              icon={SearchX}
              hue="ink"
              title="Aucune demande avec ces filtres"
              description="Essayez sans le filtre « Enterprise »."
              action={
                <Button size="sm" variant="secondary">
                  Retirer les filtres
                </Button>
              }
              compact
            />
          </Card>
        </div>
      </Block>
    </div>
  );
}

function Charts() {
  return (
    <div className="grid grid-cols-2 gap-4">
      <Card>
        <CardHeader
          title="Rythme de l’agent"
          description="Une série : son aire, son cyan, la croix au survol"
        />
        <CardContent>
          <AreaChart
            label="Éléments lus par heure"
            labels={THROUGHPUT.labels}
            series={[{ label: 'Éléments lus', values: THROUGHPUT.values }]}
            height={180}
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader
          title="Coût par étape"
          description="Des catégories : une seule couleur, la longueur dit la valeur"
        />
        <CardContent>
          <BarChart
            label="Coût par étape"
            labels={COST_BY_STEP.labels}
            series={[{ label: 'Coût', values: COST_BY_STEP.values }]}
            format={(v) => formatUsd(v)}
            horizontal
            height={180}
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader
          title="Arrivées par canal"
          description="Une part du tout : l’anneau, et ses étiquettes à côté"
        />
        <CardContent>
          <DonutChart
            label="Arrivées par canal"
            slices={ARRIVALS_BY_CHANNEL.map((a) => ({
              label: a.label,
              value: a.value,
              color: CHANNELS.find((c) => c.id === a.id)?.color,
            }))}
            center="47"
            centerLabel="retours"
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader
          title="Retours et demandes"
          description="Deux séries : deux couleurs du thème, dans l’ordre, avec leur légende"
        />
        <CardContent>
          <div className="mb-2 flex gap-4 text-[12px] text-secondary-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-[3px] bg-chart-1" />
              Retours lus
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-[3px] bg-chart-2" />
              Demandes extraites
            </span>
          </div>
          <BarChart
            label="Retours lus et demandes extraites par jour"
            labels={['lun.', 'mar.', 'mer.', 'jeu.', 'ven.']}
            series={[
              { label: 'Retours lus', values: [14, 22, 18, 31, 24] },
              { label: 'Demandes extraites', values: [9, 15, 11, 19, 17] },
            ]}
            height={150}
          />
        </CardContent>
      </Card>
      <Card className="col-span-2 p-5">
        <div className="grid grid-cols-4 gap-6">
          {[
            ['Retours lus', THROUGHPUT.values, '#2a78d6'],
            ['Demandes', [2, 4, 1, 3, 1, 2, 4], '#6250d6'],
            ['À valider', [1, 1, 2, 2, 3, 5, 9], '#0b90a4'],
            ['Coût', [0.03, 0.08, 0.02, 0.06, 0.01, 0.05, 0.17], '#eda100'],
          ].map(([name, values, color]) => (
            <div key={name as string}>
              <div className="text-[12px] text-muted-foreground">{name as string}</div>
              <Sparkline
                values={values as number[]}
                color={color as string}
                height={40}
                className="mt-1"
              />
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

const SIM_STEPS = [
  'Lecture',
  'Enrichissement',
  'Demande créée',
  'Rattachement',
  'Brouillon de réponse',
  'Mise à jour du ticket',
];

function LiveDemo() {
  const [tick, setTick] = useState(6);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearInterval(timer.current);
    },
    [],
  );
  const play = () => {
    if (timer.current) clearInterval(timer.current);
    setTick(0);
    timer.current = setInterval(() => {
      setTick((t) => {
        if (t >= SIM_STEPS.length && timer.current) clearInterval(timer.current);
        return t + 1;
      });
    }, 1100);
  };
  const template = RUNS[0];
  const sim: TimelineRunData | null = template
    ? {
        ...template,
        id: 'sim',
        status: tick >= SIM_STEPS.length ? 'done' : 'running',
        summary:
          tick >= SIM_STEPS.length
            ? '6 étapes · 4,1 s · 0,0031 $'
            : `${Math.min(tick, 6)} étapes sur 6`,
        steps: template.steps.map((s, i) => ({
          ...s,
          status:
            i < tick
              ? s.status === 'pending' || s.status === 'running'
                ? 'done'
                : s.status
              : i === tick
                ? 'running'
                : 'pending',
        })),
      }
    : null;
  return (
    <div className="grid grid-cols-[1.4fr_1fr] gap-5">
      <div className="space-y-2.5">
        {sim ? <LiveTimeline runs={[sim, ...RUNS.slice(1)]} /> : null}
      </div>
      <div className="space-y-4">
        <Card className="p-5">
          <div className="text-[13.5px] font-semibold">Une arrivée, étape par étape</div>
          <p className="mt-1 text-[13px] leading-relaxed text-secondary-foreground">
            Chaque élément arrivé a sa carte ; chaque étape dit ce qui entre et ce qui sort, son
            modèle, son temps et son coût, et ouvre son journal. Une étape en cours balaie d’une
            lumière cyan ; un élément sans demande se dit « sans suite » ; une consigne cachée est
            signalée en ambre.
          </p>
          <Button variant="primary" className="mt-4" onClick={play}>
            <Play className="fill-current" />
            Rejouer l’arrivée
          </Button>
        </Card>
        <Card className="p-5">
          <div className="mb-3 text-[13.5px] font-semibold">Les états d’une étape</div>
          <div className="space-y-2 text-[13px]">
            {[
              ['À venir', 'border-ink-300 bg-card'],
              ['En cours', 'border-agent bg-card shadow-[0_0_0_4px_var(--agent-soft)]'],
              ['Fait', 'border-success bg-success'],
              ['Sans suite', 'border-ink-300 bg-ink-100'],
              ['Signalé', 'border-warning bg-warning'],
              ['Erreur', 'border-danger bg-danger'],
            ].map(([label, cls]) => (
              <div key={label} className="flex items-center gap-2.5">
                <span className={cn('size-4 rounded-full border-2', cls)} />
                {label}
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

export function Guide() {
  const [dark, setDark] = useState(false);
  useBrowserBridge('/design-system', 'Guide de style · POpilot', () => {});
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);
  return (
    <TipProvider>
      <div className="min-h-full bg-background">
        <header className="relative overflow-hidden border-b border-border bg-card">
          <div
            aria-hidden
            className="absolute -top-40 right-0 size-[520px] rounded-full bg-pilot-200/40 blur-3xl dark:bg-pilot-500/15"
          />
          <div
            aria-hidden
            className="absolute -bottom-40 left-1/3 size-[420px] rounded-full bg-violet-200/40 blur-3xl dark:bg-violet-500/10"
          />
          <div className="relative mx-auto flex max-w-[1240px] items-end justify-between gap-6 px-10 pt-10 pb-8">
            <div>
              <Logo size="lg" tagline />
              <h1 className="mt-6 font-display text-[40px] font-bold leading-[1.05] tracking-[-0.04em]">
                Guide de style
              </h1>
              <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-secondary-foreground">
                L’identité de POpilot et les composants de{' '}
                <code className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[13px]">
                  @popilot/ui
                </code>
                , que toutes les apps de la démo emploient. Tout ce qui est ici se clique.
              </p>
            </div>
            <Button variant="secondary" onClick={() => setDark((d) => !d)}>
              {dark ? <Sun /> : <Moon />}
              {dark ? 'Thème clair' : 'Thème sombre'}
            </Button>
          </div>
        </header>
        <div className="mx-auto grid max-w-[1240px] grid-cols-[200px_minmax(0,1fr)] gap-10 px-10 py-10">
          <nav className="sticky top-6 self-start">
            <ul className="space-y-0.5 text-[13px]">
              {SECTIONS.map(([id, label]) => (
                <li key={id}>
                  <button
                    type="button"
                    onClick={() =>
                      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })
                    }
                    className="w-full rounded-lg px-2.5 py-1.5 text-left text-secondary-foreground transition-colors hover:bg-accent hover:text-foreground"
                  >
                    {label}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
          <main className="min-w-0 space-y-12">
            <Section
              id="identite"
              title="Identité"
              intro="POpilot, « Your backlog on autopilot. » Un cockpit clair : l’agent pilote, le PO décide."
            >
              <Identity />
            </Section>
            <Section
              id="couleurs"
              title="Couleurs"
              intro="Trois couleurs qui veulent dire quelque chose, puis des teintes franches pour les catégories et les outils."
            >
              <Colors />
            </Section>
            <Section
              id="typographie"
              title="Typographie"
              intro="Trois familles Google Fonts, servies par l’appli elle-même (paquets Fontsource) : aucun appel à Google."
            >
              <Typography />
            </Section>
            <Section id="surfaces" title="Rayons et ombres">
              <Surfaces />
            </Section>
            <Section
              id="boutons"
              title="Boutons"
              intro="Un seul bouton cyan par écran (ce qui lance), un seul vert (ce qui valide)."
            >
              <Buttons />
            </Section>
            <Section id="badges" title="Badges et statuts">
              <Badges />
            </Section>
            <Section id="cartes" title="Cartes et KPI">
              <Cards />
            </Section>
            <Section id="onglets" title="Onglets et tableau">
              <TabsAndTable />
            </Section>
            <Section
              id="panneaux"
              title="Panneaux latéraux"
              intro="La liste à un tiers et l’élément ouvert à deux tiers, puis un sous-élément à côté (1/5, 2/5, 2/5). Le panneau mesure sa propre largeur : au milieu, le troisième niveau passe par-dessus ; en étroit, chaque niveau prend toute la place, avec « ← »."
            >
              <div className="space-y-6">
                <PeekDemo
                  width={1160}
                  height={400}
                  scale={0.79}
                  label="Large, 1 160 px (réduit ici) : 1/5, 2/5, 2/5. Cliquez un groupe, un élément, ×."
                />
                <div className="flex flex-wrap items-start gap-6">
                  <PeekDemo
                    width={720}
                    height={340}
                    label="Moyen, 720 px : le niveau 2 passe par-dessus, avec « ← »"
                  />
                  <PeekDemo
                    width={340}
                    height={340}
                    label="Étroit, 340 px : un niveau à la fois"
                    start={1}
                  />
                </div>
              </div>
            </Section>
            <Section
              id="diff"
              title="Avant / après, expliqué"
              intro="Chaque changement proposé par l’agent : l’ancien, le nouveau, pourquoi, et ses sources. Une valeur courte en deux cases, un texte en mots barrés et ajoutés."
            >
              <div className="max-w-3xl">
                <DiffView title="JAL-160 · ce que l’agent change" changes={JAL_160_CHANGES} />
              </div>
            </Section>
            <Section id="validation" title="Validation et commentaires">
              <Validation />
            </Section>
            <Section id="retours" title="Toasts et états vides">
              <Feedback />
            </Section>
            <Section
              id="graphiques"
              title="Graphiques"
              intro="Chart.js 4.6 (canvas, seuls les types utilisés sont chargés). La méthode de la compétence dataviz : la forme d’abord, la couleur selon son rôle, des traits fins, un survol par défaut, des textes jamais colorés."
            >
              <Charts />
            </Section>
            <Section id="direct" title="Temps réel" intro="La frise du tableau de bord de l’agent.">
              <LiveDemo />
            </Section>
          </main>
        </div>
      </div>
      <Toaster />
    </TipProvider>
  );
}
