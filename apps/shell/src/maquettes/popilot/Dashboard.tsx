/**
 * The agent's dashboard, during a live test: the cockpit (where the six arrivals stand in the
 * pipeline), the key figures, the live feed of what each agent did, and the instruments (rhythm,
 * cost by step, arrivals by channel, LLMOps).
 */
import {
  AreaChart,
  Badge,
  BarChart,
  Button,
  Card,
  CardContent,
  CardHeader,
  cn,
  DonutChart,
  formatUsd,
  IconChip,
  KeyValues,
  Kpi,
  LiveTimeline,
  PageHeader,
  Progress,
  Tabs,
  TabsList,
  TabsTrigger,
  toast,
} from '@popilot/ui';
import { channel } from '@popilot/ui/tools';
import {
  Activity,
  Check,
  Coins,
  Cpu,
  Inbox,
  ListChecks,
  LoaderCircle,
  MessageSquareQuote,
  Play,
  Radio,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { ARRIVALS_BY_CHANNEL, COST_BY_STEP, PIPELINE, RUNS, THROUGHPUT } from './data.ts';

function Cockpit() {
  return (
    <Card variant="cockpit" className="overflow-hidden">
      {/* The display's glow and its faint grid. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_90%_at_100%_0%,oklch(0.635_0.228_355/0.32),transparent_60%),radial-gradient(40%_70%_at_0%_100%,oklch(0.55_0.2_285/0.25),transparent_60%)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:linear-gradient(white_1px,transparent_1px),linear-gradient(90deg,white_1px,transparent_1px)] [background-size:28px_28px] [mask-image:linear-gradient(180deg,black,transparent_85%)]"
      />
      <div className="relative px-6 pt-5 pb-5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 py-1 pr-3 pl-2 text-[12px] font-semibold ring-1 ring-white/15 ring-inset">
            <Radio className="size-3.5 text-pilot-300" />
            Test en direct
          </span>
          <span className="text-[13px] text-white/70">
            Lancé à 14:31 · 6 éléments arrivent dans Support, Mail et Retours clients
          </span>
          <div className="ml-auto flex min-w-60 items-center gap-3">
            <span className="font-mono text-[12px] text-white/60 tabular-nums">00:58</span>
            <Progress
              value={4}
              max={6}
              className="h-1.5 flex-1 bg-white/12"
              label="Avancement du test"
            />
            <span className="text-[12.5px] font-semibold tabular-nums">4 sur 6</span>
          </div>
        </div>

        <ol className="mt-5 grid grid-cols-7 gap-2">
          {PIPELINE.map((s, i) => (
            <li key={s.label} className="relative">
              {i < PIPELINE.length - 1 ? (
                <span
                  aria-hidden
                  className={cn(
                    'absolute top-[19px] left-[calc(50%+26px)] h-[2px] w-[calc(100%-44px)] rounded-full',
                    s.state === 'done'
                      ? 'bg-[linear-gradient(90deg,#3ddc97,#3ddc97aa)]'
                      : s.state === 'running'
                        ? 'bg-[linear-gradient(90deg,var(--color-pilot-400),transparent)] bg-[length:200%_100%] animate-shimmer'
                        : 'bg-white/12',
                  )}
                />
              ) : null}
              <div className="flex flex-col items-center text-center">
                <span
                  className={cn(
                    'relative inline-flex size-10 items-center justify-center rounded-2xl font-display text-[19px] font-semibold tabular-nums',
                    s.state === 'done' && 'bg-white/10 text-white ring-1 ring-white/15 ring-inset',
                    s.state === 'running' &&
                      'bg-pilot-500 text-white shadow-[0_0_0_5px_oklch(0.635_0.228_355/0.25),0_8px_24px_-6px_var(--color-pilot-500)]',
                    s.state === 'pending' &&
                      'bg-white/[0.04] text-white/45 ring-1 ring-white/10 ring-inset',
                  )}
                >
                  {s.value}
                  {s.state === 'done' ? (
                    <span className="absolute -right-1 -bottom-1 inline-flex size-4 items-center justify-center rounded-full bg-[#3ddc97] text-ink-950 ring-2 ring-ink-950">
                      <Check className="size-2.5" strokeWidth={3.5} />
                    </span>
                  ) : null}
                </span>
                <span
                  className={cn(
                    'mt-2 text-[12.5px] font-semibold',
                    s.state === 'pending' ? 'text-white/50' : 'text-white',
                  )}
                >
                  {s.label}
                </span>
                <span className="mt-0.5 text-[11.5px] leading-snug text-white/50">{s.note}</span>
              </div>
            </li>
          ))}
        </ol>

        <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-white/[0.06] px-3.5 py-2.5 ring-1 ring-white/10 ring-inset">
          <LoaderCircle className="size-4 animate-spin text-pilot-300" />
          <span className="text-[13px]">
            <span className="font-semibold">Brouillon de réponse</span>
            <span className="text-white/65">
              {' '}
              · Ticket #48281 · Navéo Logistique : pour Julien Roche, son AM
            </span>
          </span>
          <span className="ml-auto inline-flex items-center gap-1.5 text-[12px] text-white/55">
            <ShieldCheck className="size-3.5 text-[#3ddc97]" />
            Appels réels, plafond de 20 $ par jour
          </span>
        </div>
      </div>
    </Card>
  );
}

export function Dashboard({ go }: { go: (path: string) => void }) {
  const channelSlices = ARRIVALS_BY_CHANNEL.map((a) => ({
    label: a.label,
    value: a.value,
    color: channel(a.id).color,
  }));
  return (
    <div className="pp-scroll min-h-0 flex-1 overflow-y-auto">
      <PageHeader
        eyebrow={
          <>
            <span className="size-1.5 rounded-full bg-success" />
            Vendredi 27 novembre · 14:32
          </>
        }
        title="Bonjour Camille"
        description={
          <>
            L’agent a lu 24 retours aujourd’hui.{' '}
            <button
              type="button"
              onClick={() => go('/a-valider')}
              className="font-semibold text-agent-ink underline decoration-agent-line underline-offset-[3px] hover:decoration-agent"
            >
              17 éléments attendent votre feu vert
            </button>
            .
          </>
        }
        actions={
          <>
            <Button
              variant="secondary"
              onClick={() =>
                toast.success('Démo réinitialisée', {
                  description: 'Tout revient à l’état d’avant le test.',
                })
              }
            >
              <RotateCcw />
              Réinitialiser
            </Button>
            <Button variant="primary" size="md">
              <Play className="fill-current" />
              Lancer un test en direct
            </Button>
          </>
        }
      />
      <div className="space-y-5 px-8 pb-10">
        <Cockpit />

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

        <div className="grid grid-cols-12 gap-5">
          <Card className="col-span-7 self-start">
            <CardHeader
              icon={<IconChip icon={Activity} hue="pilot" size="sm" />}
              title="En direct"
              description="Chaque arrivée, étape par étape"
              actions={
                <Tabs defaultValue="tout">
                  <TabsList>
                    <TabsTrigger value="tout" count={4}>
                      Tout
                    </TabsTrigger>
                    <TabsTrigger value="demandes">Avec demande</TabsTrigger>
                    <TabsTrigger value="rien">Sans suite</TabsTrigger>
                  </TabsList>
                </Tabs>
              }
            />
            <CardContent>
              <LiveTimeline runs={RUNS} />
            </CardContent>
          </Card>

          <div className="col-span-5 space-y-5">
            <Card>
              <CardHeader
                title="Rythme de l’agent"
                description="Éléments lus par heure, aujourd’hui"
                actions={
                  <Badge tone="success" size="sm">
                    0 erreur
                  </Badge>
                }
              />
              <CardContent className="pb-4">
                <AreaChart
                  label="Éléments lus par heure aujourd’hui"
                  labels={THROUGHPUT.labels}
                  series={[{ label: 'Éléments lus', values: THROUGHPUT.values }]}
                  height={150}
                />
              </CardContent>
            </Card>
            <Card>
              <CardHeader
                title="Coût par étape"
                description="Aujourd’hui, en dollars ; l’enrichissement est du code"
              />
              <CardContent className="pb-4">
                <BarChart
                  label="Coût par étape aujourd’hui"
                  labels={COST_BY_STEP.labels}
                  series={[{ label: 'Coût', values: COST_BY_STEP.values }]}
                  format={(v) => formatUsd(v)}
                  horizontal
                  height={190}
                />
              </CardContent>
            </Card>
            <Card>
              <CardHeader title="Arrivées par canal" description="Les 7 derniers jours" />
              <CardContent>
                <DonutChart
                  label="Arrivées par canal sur 7 jours"
                  slices={channelSlices}
                  center="47"
                  centerLabel="retours"
                />
              </CardContent>
            </Card>
            <Card>
              <CardHeader
                icon={<IconChip icon={Cpu} hue="ink" size="sm" />}
                title="LLMOps"
                description="Les appels au modèle, contrôlés"
              />
              <CardContent>
                <KeyValues
                  items={[
                    { label: 'Modèles', value: 'Haiku 86 % des appels · Opus 14 %' },
                    { label: 'Latence', value: 'médiane 1,1 s · 95 % sous 3,8 s' },
                    { label: 'Cache', value: '64 % des jetons d’entrée' },
                    {
                      label: 'Contrôles',
                      value: '23 citations sur 23 exactes · 1 consigne cachée ignorée',
                    },
                    {
                      label: 'Plafonds',
                      value: '0,42 $ sur 20 $ par jour · 2,10 $ sur 50 $ par semaine',
                    },
                  ]}
                />
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
