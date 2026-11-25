/**
 * Administration: members and their roles, the fixed roles and what each may do (no custom role
 * yet), security (no SSO nor audit log yet), integrations, API tokens, billing. The section lives
 * in the path (`/admin/droits`), so that a link can open it.
 */
import {
  Avatar,
  Badge,
  Button,
  Card,
  Mono,
  PageHeader,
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
  toast,
} from '@popilot/ui';
import { Check, FileDown, KeyRound, Lock, Minus, Plug, ShieldAlert, UserPlus } from 'lucide-react';
import { useJalon } from '../App.tsx';
import { downloadCsv } from '../lib/csv.ts';
import { ROLE, shortDate } from '../lib/labels.ts';
import { pageWorld } from '../lib/world.ts';
import { Rows, Soon, Yes } from './Settings.tsx';

const SECTIONS = ['membres', 'droits', 'securite', 'integrations', 'api', 'facturation'] as const;
type Section = (typeof SECTIONS)[number];

const LOGIN = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Paris',
});

export function AdminPage() {
  const { data, path, go } = useJalon();
  const asked = path.split('/')[2] as Section | undefined;
  const section: Section = asked && SECTIONS.includes(asked) ? asked : 'membres';
  const s = data.settings;
  const world = pageWorld();
  const roles = ['owner', 'admin', 'member', 'guest'] as const;
  return (
    <div className="pp-scroll min-h-0 flex-1 overflow-y-auto">
      <PageHeader
        eyebrow={data.organization.name}
        title="Administration"
        description="Membres, droits, sécurité et intégrations de l’organisation."
      />
      <div className="max-w-6xl px-8 pb-24">
        <Tabs value={section} onValueChange={(v) => go(`/admin/${v}`)}>
          <TabsList variant="underline">
            <TabsTrigger value="membres" count={data.members.length}>
              Membres
            </TabsTrigger>
            <TabsTrigger value="droits">Rôles et droits</TabsTrigger>
            <TabsTrigger value="securite">Sécurité</TabsTrigger>
            <TabsTrigger value="integrations">Intégrations</TabsTrigger>
            <TabsTrigger value="api">API</TabsTrigger>
            <TabsTrigger value="facturation">Facturation</TabsTrigger>
          </TabsList>

          <TabsContent value="membres">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-[13px] text-muted-foreground">
                {data.members.filter((m) => m.role !== 'guest').length} membres et{' '}
                {data.members.filter((m) => m.role === 'guest').length} invités ·{' '}
                {data.organization.seats} sièges · liens d’invitation valables{' '}
                {s.invitations.linkValidityDays} jours
              </p>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    downloadCsv(
                      'jalon-membres.csv',
                      s.security.memberExport.columns,
                      data.members.map((m) => [
                        m.name,
                        m.email,
                        ROLE[m.role],
                        'actif',
                        m.lastLoginAt.slice(0, 16).replace('T', ' '),
                      ]),
                    )
                  }
                >
                  <FileDown />
                  Exporter (CSV)
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() =>
                    toast.info('Invitation', {
                      description: 'Démo : l’envoi d’invitations est désactivé.',
                    })
                  }
                >
                  <UserPlus />
                  Inviter
                </Button>
              </div>
            </div>
            <TableFrame>
              <Table>
                <THead>
                  <tr>
                    <Th>Nom</Th>
                    <Th>Rôle</Th>
                    <Th>Équipe</Th>
                    <Th>Dernière connexion</Th>
                  </tr>
                </THead>
                <TBody>
                  {data.members.map((m) => (
                    <Tr key={m.id}>
                      <Td>
                        <div className="flex items-center gap-2.5">
                          <Avatar name={m.name} size="sm" />
                          <div className="leading-tight">
                            <div className="font-medium">{m.name}</div>
                            <div className="text-[12px] text-muted-foreground">{m.email}</div>
                          </div>
                        </div>
                      </Td>
                      <Td>
                        <Badge
                          tone={
                            m.role === 'owner'
                              ? 'ink'
                              : m.role === 'admin'
                                ? 'info'
                                : m.role === 'guest'
                                  ? 'warning'
                                  : 'neutral'
                          }
                          size="sm"
                        >
                          {ROLE[m.role]}
                        </Badge>
                      </Td>
                      <Td className="text-secondary-foreground">{m.team ?? m.title}</Td>
                      <Td className="text-secondary-foreground tabular-nums">
                        {LOGIN.format(new Date(m.lastLoginAt))}
                      </Td>
                    </Tr>
                  ))}
                </TBody>
              </Table>
            </TableFrame>
          </TabsContent>

          <TabsContent value="droits">
            <div className="mb-4 grid grid-cols-4 gap-3">
              {s.roles.map((r) => (
                <Card key={r.id} className="p-4">
                  <p className="font-display text-[15px] font-semibold">{r.label}</p>
                  <p className="mt-1 text-[12.5px] leading-snug text-muted-foreground">
                    {r.description}
                  </p>
                </Card>
              ))}
            </div>
            <TableFrame>
              <Table>
                <THead>
                  <tr>
                    <Th>Droit</Th>
                    {roles.map((r) => (
                      <Th key={r} className="text-center">
                        {ROLE[r]}
                      </Th>
                    ))}
                  </tr>
                </THead>
                <TBody>
                  {s.permissions.map((p) => (
                    <Tr key={p.key}>
                      <Td className="font-medium">{p.label}</Td>
                      {roles.map((r) => (
                        <Td key={r} className="text-center">
                          {p[r] ? (
                            <Check className="mx-auto size-4 text-success" aria-label="oui" />
                          ) : (
                            <Minus className="mx-auto size-4 text-ink-300" aria-label="non" />
                          )}
                        </Td>
                      ))}
                    </Tr>
                  ))}
                </TBody>
              </Table>
            </TableFrame>
            <Card
              className="mt-4 flex items-start gap-3 bg-muted/60 p-4 text-[13px]"
              variant="flat"
            >
              <Lock className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <p className="text-secondary-foreground">
                <span className="font-semibold text-foreground">
                  Rôles personnalisés : pas encore disponibles.
                </span>{' '}
                Les quatre rôles sont fixes : on ne peut pas, par exemple, réserver la modification
                du planning aux administrateurs. Un invité voit tout le projet où il est invité,
                temps passés et liste des membres compris.
              </p>
            </Card>
          </TabsContent>

          <TabsContent value="securite">
            <Rows
              rows={[
                {
                  label: 'Connexion unique (SSO SAML)',
                  value: <Soon />,
                  help: s.security.sso.helpText,
                },
                {
                  label: 'Double authentification',
                  value:
                    s.security.twoFactor === 'required' ? <Yes>Obligatoire</Yes> : 'Facultative',
                },
                {
                  label: 'Mot de passe',
                  value: `${s.security.passwordMinLength} caractères au moins`,
                },
                { label: 'Durée des sessions', value: `${s.security.sessionDays} jours` },
                { label: 'Journal d’audit', value: <Soon />, help: s.security.auditLog.helpText },
                {
                  label: 'Corbeille',
                  value: <Soon />,
                  help: 'Une tâche supprimée l’est tout de suite ; le support peut la restaurer depuis la sauvegarde de la nuit.',
                },
                {
                  label: 'Export des membres',
                  value: <Yes>CSV : {s.security.memberExport.columns.join(', ')}</Yes>,
                },
              ]}
            />
            <Card className="mt-4 flex items-center gap-3 border-warning-line bg-warning-soft/50 p-4 text-[13px]">
              <ShieldAlert className="size-4 text-warning-ink" />
              Les grands comptes demandent le SSO et le journal d’audit : votre interlocuteur Jalon
              vous tiendra informé.
            </Card>
          </TabsContent>

          <TabsContent value="integrations">
            <div className="grid grid-cols-2 gap-4">
              {s.integrations.map((i) => (
                <Card key={i.id} className="flex items-start gap-3.5 p-5">
                  <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-ink-100 text-ink-700">
                    <Plug className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="font-semibold">{i.name}</p>
                      {i.status === 'connected' ? (
                        <Badge tone="success" size="sm">
                          Connecté
                        </Badge>
                      ) : (
                        <Badge tone="outline" size="sm">
                          Disponible
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1 text-[12.5px] leading-snug text-muted-foreground">
                      {i.detail}
                    </p>
                    <p className="mt-1.5 text-[12px] text-muted-foreground">
                      Depuis le {shortDate(i.since)}
                    </p>
                  </div>
                </Card>
              ))}
              <Card className="flex items-start gap-3.5 p-5" variant="muted">
                <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-card text-ink-400">
                  <Plug className="size-5" />
                </span>
                <div>
                  <p className="font-semibold text-muted-foreground">Microsoft Teams, webhooks</p>
                  <p className="mt-1 text-[12.5px] text-muted-foreground">
                    Pas encore disponibles.
                  </p>
                </div>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="api">
            <Rows
              rows={[
                {
                  label: 'Limite',
                  value: `${s.api.rateLimitPerMinute} requêtes par minute`,
                  help: 'Au-delà, l’API répond 429 : espacez les appels.',
                },
                { label: 'Validité des jetons', value: `${s.api.tokenValidityMonths} mois` },
                { label: 'Webhooks', value: <Soon /> },
              ]}
            />
            <TableFrame className="mt-4">
              <Table>
                <THead>
                  <tr>
                    <Th>Jeton</Th>
                    <Th>Créé le</Th>
                    <Th>Expire le</Th>
                  </tr>
                </THead>
                <TBody>
                  {s.api.tokens.map((t) => (
                    <Tr key={t.id}>
                      <Td>
                        <span className="inline-flex items-center gap-2">
                          <KeyRound className="size-4 text-muted-foreground" />
                          {t.name} <Mono>{t.id}</Mono>
                        </span>
                      </Td>
                      <Td className="tabular-nums">{shortDate(t.createdAt)}</Td>
                      <Td className="tabular-nums">{shortDate(t.expiresAt)}</Td>
                    </Tr>
                  ))}
                </TBody>
              </Table>
            </TableFrame>
          </TabsContent>

          <TabsContent value="facturation">
            <Rows
              rows={[
                { label: 'Plan', value: <Badge tone="ink">Enterprise</Badge> },
                { label: 'Sièges', value: String(s.billing.seats) },
                { label: 'Facturée', value: s.billing.billed ? 'Oui' : 'Non' },
                { label: 'Note', value: s.billing.note },
              ]}
            />
          </TabsContent>
        </Tabs>
        {world ? (
          <p className="mt-8 font-mono text-[11.5px] text-muted-foreground" data-testid="world">
            Monde de démo {world.world} · {world.label}
          </p>
        ) : null}
      </div>
    </div>
  );
}
