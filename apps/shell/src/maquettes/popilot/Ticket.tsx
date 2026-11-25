/**
 * A ticket (Formaliser): the user story, its acceptance criteria in Gherkin with their sources,
 * the split into versions with each one's estimated Claude cost (from delivered tickets), the context (the
 * accounts behind it), and on the right why it ranks where it does, with its noted justification.
 */
import {
  AgentBadge,
  Avatar,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CommentThread,
  cn,
  formatUsd,
  IconChip,
  Mono,
  PageHeader,
  PlanBadge,
  PriorityBadge,
  Progress,
  ShellLink,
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
  Tr,
  Why,
} from '@popilot/ui';
import {
  BookOpenCheck,
  Bug,
  ChevronRight,
  Clock,
  Coins,
  Copy,
  Layers,
  ListChecks,
  Scale,
  Scissors,
  Sparkles,
  Target,
  UsersRound,
  Wrench,
} from 'lucide-react';
import { GROUP_COMMENTS, TICKET } from './data.ts';

const KEYWORD: Record<string, string> = {
  'Étant donné': 'text-violet-600 dark:text-violet-300',
  Quand: 'text-info-ink',
  Alors: 'text-success-ink',
  Et: 'text-muted-foreground',
};

function Gherkin() {
  return (
    <div className="space-y-3">
      {TICKET.scenarios.map((s) => (
        <div
          key={s.title}
          className={cn(
            'rounded-xl border p-3.5',
            s.isNew ? 'border-agent-line bg-agent-soft/40' : 'border-border bg-card',
          )}
        >
          <div className="flex flex-wrap items-center gap-2">
            <Badge size="sm" tone={s.tag === 'Nominal' ? 'teal' : 'warning'}>
              {s.tag}
            </Badge>
            <span className="text-[13.5px] font-semibold">{s.title}</span>
            {s.isNew ? <AgentBadge size="sm">Ajouté aujourd’hui</AgentBadge> : null}
            <span className="ml-auto flex flex-wrap gap-1">
              {s.sources.map((src) => (
                <span
                  key={src}
                  className="rounded-md border border-border bg-muted px-1.5 py-px font-mono text-[10.5px] text-secondary-foreground"
                >
                  {src}
                </span>
              ))}
            </span>
          </div>
          <div className="mt-2.5 space-y-1 font-mono text-[12.5px] leading-relaxed">
            {s.lines.map(([kw, text]) => (
              <div key={`${kw}-${text}`} className="flex gap-2">
                <span
                  className={cn(
                    'w-[88px] shrink-0 text-right font-semibold',
                    KEYWORD[kw ?? ''] ?? '',
                  )}
                >
                  {kw}
                </span>
                <span className="text-foreground">{text}</span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function Versions() {
  const total = TICKET.versions.reduce((s, v) => s + v.cost, 0);
  return (
    <div className="grid grid-cols-2 gap-3">
      {TICKET.versions.map((v, i) => (
        <div
          key={v.name}
          className={cn(
            'relative overflow-hidden rounded-xl border p-4',
            i === 0
              ? 'border-pilot-200 bg-[linear-gradient(160deg,var(--color-pilot-50),var(--card)_55%)]'
              : 'border-border bg-card',
          )}
        >
          <div className="flex items-center gap-2">
            <span
              className={cn(
                'inline-flex h-6 items-center rounded-md px-2 font-display text-[13px] font-bold',
                i === 0 ? 'bg-pilot-600 text-white' : 'bg-ink-800 text-white',
              )}
            >
              {v.name}
            </span>
            <span className="text-[14px] font-semibold">{v.title}</span>
          </div>
          <p className="mt-2 text-[13px] leading-snug text-secondary-foreground">{v.body}</p>
          <div className="mt-3.5 flex items-end justify-between gap-2">
            <div>
              <div className="font-display text-[22px] font-semibold leading-none tabular-nums">
                {v.points}{' '}
                <span className="text-[13px] font-medium text-muted-foreground">points</span>
              </div>
              <div className="mt-1 text-[12px] text-muted-foreground">{v.state}</div>
            </div>
            <div className="text-right">
              <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
                Coût Claude
              </div>
              <div className="font-display text-[18px] font-semibold tabular-nums text-agent-ink">
                {formatUsd(v.cost)}
              </div>
            </div>
          </div>
        </div>
      ))}
      <p className="col-span-2 text-[12px] text-muted-foreground">
        Estimé au réel sur les tickets livrés de même taille : {formatUsd(total)} pour les deux
        versions.
      </p>
    </div>
  );
}

function Score() {
  return (
    <Card>
      <CardHeader
        icon={<IconChip icon={Scale} hue="blue" size="sm" />}
        title="Priorisation"
        description="Score pondéré, preset « Équilibré »"
      />
      <CardContent>
        <div className="flex items-end gap-3">
          <span className="font-display text-[44px] font-semibold leading-none tracking-[-0.04em] tabular-nums">
            82
          </span>
          <div className="pb-1">
            <div className="text-[13px] font-semibold">sur 100</div>
            <div className="text-[12px] text-muted-foreground">1er sur 32 · RICE : 2e</div>
          </div>
          <PriorityBadge value="must" className="mb-1.5 ml-auto" />
        </div>
        <div className="mt-4 space-y-2.5">
          {TICKET.criteria.map((c) => (
            <div
              key={c.label}
              className="grid grid-cols-[84px_1fr_36px] items-center gap-2.5 text-[12.5px]"
            >
              <span className="text-secondary-foreground">{c.label}</span>
              <Progress value={c.value} max={20} tone="ink" />
              <span className="text-right font-medium tabular-nums">{c.value}/20</span>
            </div>
          ))}
        </div>
        <Why
          sources={
            <>
              <Mono>#48262</Mono>
              <Mono>mail-031</Mono>
              <Mono>note-11</Mono>
            </>
          }
        >
          Must parce que 11 retours en 7 jours bloquent 2 comptes Enterprise, et que le
          renouvellement de Solvane (117 504 €) attend un correctif daté. La faisabilité reste
          moyenne : le moteur du Gantt v2 est récent.
        </Why>
      </CardContent>
    </Card>
  );
}

export function TicketPage({ go }: { go: (p: string) => void }) {
  return (
    <div className="pp-scroll min-h-0 flex-1 overflow-y-auto">
      <PageHeader
        eyebrow={
          <>
            <button
              type="button"
              onClick={() => go('/tickets/JAL-160')}
              className="hover:text-foreground"
            >
              Tickets
            </button>
            <ChevronRight className="size-3.5" />
            <span>Formaliser</span>
            <ChevronRight className="size-3.5" />
            <Mono className="text-[12px]">JAL-160</Mono>
          </>
        }
        title={TICKET.title}
        actions={
          <>
            <Button variant="secondary">
              <Copy />
              Copier pour Claude Code
            </Button>
            <Button variant="validate">
              <ListChecks />
              Valider la mise à jour
            </Button>
          </>
        }
      >
        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          <Badge tone="danger" icon={Bug}>
            Bug
          </Badge>
          <PriorityBadge value="must" trend="up" />
          <Badge tone="info" icon={Target}>
            Court terme · cycle d’hiver
          </Badge>
          <Badge tone="success" icon={BookOpenCheck}>
            V1 prête pour le sprint
          </Badge>
          <AgentBadge>Mis à jour par l’agent à 14:31</AgentBadge>
          <span className="ml-1 inline-flex items-center gap-1.5 text-[12.5px] text-muted-foreground">
            <Layers className="size-3.5" />
            Groupe{' '}
            <button
              type="button"
              onClick={() => go('/a-valider/regression-gantt-v2')}
              className="font-medium text-agent-ink underline decoration-agent-line underline-offset-[3px]"
            >
              Régression du Gantt v2
            </button>
          </span>
        </div>
      </PageHeader>

      <div className="grid grid-cols-12 gap-5 px-8 pb-10">
        <div className="col-span-8 space-y-5">
          <Card className="overflow-hidden">
            <div className="relative overflow-hidden bg-[linear-gradient(135deg,var(--color-ink-950),var(--color-ink-800))] px-6 py-5 text-white">
              <div
                aria-hidden
                className="absolute -top-16 -right-10 size-52 rounded-full bg-pilot-500/30 blur-3xl"
              />
              <div className="relative text-[11px] font-semibold uppercase tracking-[0.08em] text-white/55">
                User story
              </div>
              <p className="relative mt-2 font-display text-[19px] leading-snug font-medium tracking-[-0.01em] text-white/90">
                En tant que{' '}
                <span className="text-white underline decoration-pilot-400 decoration-2 underline-offset-4">
                  {TICKET.story.as}
                </span>
                , je veux{' '}
                <span className="text-white underline decoration-pilot-400 decoration-2 underline-offset-4">
                  {TICKET.story.want}
                </span>
                , afin de{' '}
                <span className="text-white underline decoration-pilot-400 decoration-2 underline-offset-4">
                  {TICKET.story.so}
                </span>
                .
              </p>
            </div>
            <Tabs defaultValue="criteres" className="gap-0">
              <div className="px-6">
                <TabsList variant="underline">
                  <TabsTrigger value="criteres" count={3}>
                    Critères d’acceptation
                  </TabsTrigger>
                  <TabsTrigger value="technique">Détails techniques</TabsTrigger>
                  <TabsTrigger value="historique" count={4}>
                    Historique
                  </TabsTrigger>
                </TabsList>
              </div>
              <TabsContent value="criteres" className="px-6 pt-4 pb-6">
                <Gherkin />
              </TabsContent>
              <TabsContent value="technique" className="px-6 pt-4 pb-6">
                <ul className="pp-prose list-disc pl-5 text-[14px]">
                  <li>
                    Rendu virtualisé : seules les barres de la période visible sont dessinées.
                  </li>
                  <li>Chargement des tâches par lots de 500, la frise d’abord.</li>
                  <li>JAL-150 (dette du moteur PDF) n’est pas un prérequis.</li>
                </ul>
              </TabsContent>
              <TabsContent value="historique" className="px-6 pt-4 pb-6">
                <p className="text-[13px] text-muted-foreground">
                  Quatre mises à jour depuis le 17 novembre.
                </p>
              </TabsContent>
            </Tabs>
          </Card>

          <Card>
            <CardHeader
              icon={<IconChip icon={Scissors} hue="pilot" size="sm" />}
              title="Découpage"
              description="Deux versions livrables chacune, la V1 d’abord"
            />
            <CardContent>
              <Versions />
            </CardContent>
          </Card>

          <Card>
            <CardHeader
              icon={<IconChip icon={UsersRound} hue="violet" size="sm" />}
              title="Contexte"
              description="15 demandes de 9 comptes, 299 472 € d’ARR concerné"
              actions={
                <ShellLink url="admin.jalon.app/comptes?ticket=JAL-160" showTool>
                  Back-office
                </ShellLink>
              }
            />
            <CardContent className="px-0 pb-0">
              <TableFrame className="rounded-none border-x-0 border-b-0 shadow-none">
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
                    </tr>
                  </THead>
                  <TBody>
                    {TICKET.accounts.map((a) => (
                      <Tr key={a.name}>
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
                      </Tr>
                    ))}
                  </TBody>
                </Table>
              </TableFrame>
            </CardContent>
          </Card>

          <Card>
            <CardHeader
              title="Commentaires"
              description="Un commentaire devient une suite, sans bloquer la validation"
            />
            <CardContent>
              <CommentThread comments={GROUP_COMMENTS} />
            </CardContent>
          </Card>
        </div>

        <div className="col-span-4 space-y-5">
          <Score />
          <Card>
            <CardHeader
              icon={<IconChip icon={Coins} hue="amber" size="sm" />}
              title="Coût Claude estimé"
            />
            <CardContent>
              <div className="flex items-baseline gap-2">
                <span className="font-display text-[30px] font-semibold tracking-[-0.03em] tabular-nums">
                  5,20 $
                </span>
                <span className="text-[12.5px] text-muted-foreground">V1 + V2</span>
              </div>
              <p className="mt-1 text-[12.5px] leading-snug text-muted-foreground">
                Sur 6 tickets livrés de 5 à 8 points : médiane 1,70 $, de 0,90 $ à 3,60 $.
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader icon={<IconChip icon={Clock} hue="sky" size="sm" />} title="Horizon" />
            <CardContent className="space-y-2 text-[13px]">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Court terme</span>
                <span className="font-medium">cycle d’hiver, du 30/11 au 08/01</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Capacité</span>
                <span className="font-medium">8 points sur 64</span>
              </div>
              <Progress value={8} max={64} tone="agent" className="mt-1" />
            </CardContent>
          </Card>
          <Card>
            <CardHeader
              icon={<IconChip icon={Wrench} hue="ink" size="sm" />}
              title="Pour l’équipe"
            />
            <CardContent className="space-y-2.5 text-[13px]">
              <div className="flex items-center gap-2">
                <Avatar name="Hugo Lemaire" size="sm" />
                <span>Hugo Lemaire, lead front</span>
              </div>
              <div className="flex items-center gap-2">
                <Sparkles className="size-4 text-agent" />
                <span className="text-secondary-foreground">
                  Prêt à donner à Claude Code par le MCP
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
