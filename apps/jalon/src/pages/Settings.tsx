/**
 * The organisation's settings (`settings.json`), as Jalon shows them: what is set, and what does
 * not exist yet (« Pas encore disponible », with the help text when the product gives one). The
 * gaps are those the customers ask for (SSO, audit log, finish-to-finish links, recurring tasks…).
 */
import { Badge, Card, PageHeader, Tabs, TabsContent, TabsList, TabsTrigger } from '@popilot/ui';
import { Check, Clock } from 'lucide-react';
import type { ReactNode } from 'react';
import { useJalon } from '../App.tsx';

export function Soon({ children = 'Pas encore disponible' }: { children?: ReactNode }) {
  return (
    <Badge tone="neutral" size="sm" icon={Clock}>
      {children}
    </Badge>
  );
}

export function Yes({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <Check className="size-3.5 text-success" />
      {children}
    </span>
  );
}

export function Rows({ rows }: { rows: { label: string; value: ReactNode; help?: string }[] }) {
  return (
    <Card className="divide-y divide-border">
      {rows.map((r) => (
        <div
          key={r.label}
          className="grid grid-cols-[260px_1fr] items-start gap-6 px-5 py-3.5 text-[13.5px]"
        >
          <span className="font-medium">{r.label}</span>
          <div>
            <div className="text-secondary-foreground">{r.value}</div>
            {r.help ? <p className="mt-1 text-[12.5px] text-muted-foreground">{r.help}</p> : null}
          </div>
        </div>
      ))}
    </Card>
  );
}

const na = (v: unknown) => v === 'not_available';

export function SettingsPage() {
  const { data } = useJalon();
  const s = data.settings;
  const org = data.organization;
  return (
    <div className="pp-scroll min-h-0 flex-1 overflow-y-auto">
      <PageHeader
        eyebrow={org.name}
        title="Réglages"
        description="Les réglages de l’organisation, valables pour tous ses projets."
      />
      <div className="max-w-5xl px-8 pb-24">
        <Tabs defaultValue="general">
          <TabsList variant="underline">
            <TabsTrigger value="general">Général</TabsTrigger>
            <TabsTrigger value="planning">Planning et tâches</TabsTrigger>
            <TabsTrigger value="notifications">Notifications</TabsTrigger>
            <TabsTrigger value="charge">Charge et temps</TabsTrigger>
            <TabsTrigger value="mobile">Mobile, fichiers, recherche</TabsTrigger>
          </TabsList>
          <TabsContent value="general">
            <Rows
              rows={[
                { label: 'Nom de l’organisation', value: org.name },
                { label: 'Fuseau horaire et langue', value: `${org.timezone} · ${org.locale}` },
                { label: 'Jours travaillés', value: org.workingCalendar.days.join(', ') },
                { label: 'Heures par jour', value: `${org.workingCalendar.hoursPerDay} h` },
                {
                  label: 'Jours fériés et fermetures',
                  value: na(org.workingCalendar.publicHolidays) ? <Soon /> : 'Oui',
                  help: 'Le planning ne connaît ni les jours fériés ni les fermetures de l’entreprise : décalez les tâches à la main.',
                },
                {
                  label: 'Versions',
                  value: `Kanban ${org.versions.kanban} · Gantt ${org.versions.gantt} · appli mobile ${org.versions.mobileMinimum} au moins`,
                },
              ]}
            />
          </TabsContent>
          <TabsContent value="planning">
            <Rows
              rows={[
                {
                  label: 'Moteur du planning',
                  value: (
                    <Yes>
                      Gantt {s.gantt.engine} (version {s.gantt.version})
                    </Yes>
                  ),
                  help: 'L’ancien Gantt n’est plus accessible depuis le 17/11.',
                },
                {
                  label: 'Types de liens',
                  value: <Yes>Fin-début</Yes>,
                  help: 'Début-début, fin-fin et délais entre tâches : pas encore disponibles.',
                },
                { label: 'Délais (lags)', value: na(s.gantt.lags) ? <Soon /> : 'Oui' },
                { label: 'Chemin critique', value: na(s.gantt.criticalPath) ? <Soon /> : 'Oui' },
                {
                  label: 'Export PDF du planning',
                  value: na(s.gantt.pdfExport) ? <Soon /> : 'Oui',
                  help: 'Impression depuis le navigateur.',
                },
                { label: 'Tâches récurrentes', value: na(s.tasks.recurring) ? <Soon /> : 'Oui' },
                {
                  label: 'Modèles de projet',
                  value: na(s.tasks.projectTemplates) ? <Soon /> : 'Oui',
                  help: 'Dupliquez un projet existant (le « projet type »), puis recalez les dates.',
                },
                {
                  label: 'Déplacer une tâche entre projets',
                  value: s.tasks.moveBetweenProjects ? <Yes>Oui</Yes> : 'Non',
                },
                { label: 'Dupliquer, archiver un projet', value: <Yes>Oui</Yes> },
              ]}
            />
          </TabsContent>
          <TabsContent value="notifications">
            <Rows
              rows={[
                { label: 'Canaux', value: s.notifications.channels.join(', ') },
                {
                  label: 'Réglables par type d’événement',
                  value: s.notifications.perEventType.join(', '),
                },
                {
                  label: 'Réglables par projet',
                  value: na(s.notifications.perProject) ? <Soon /> : 'Oui',
                },
                {
                  label: 'Résumé quotidien',
                  value: na(s.notifications.dailyDigest) ? <Soon /> : 'Oui',
                },
              ]}
            />
          </TabsContent>
          <TabsContent value="charge">
            <Rows
              rows={[
                { label: 'Capacité de la vue Charge', value: s.workload.capacity },
                { label: 'Absences', value: na(s.workload.absences) ? <Soon /> : 'Oui' },
                { label: 'Temps partiels', value: na(s.workload.partTime) ? <Soon /> : 'Oui' },
                { label: 'Export des temps', value: <Yes>CSV, une ligne par saisie</Yes> },
                {
                  label: 'Regroupement par client',
                  value: na(s.timeTracking.groupByClient) ? <Soon /> : 'Oui',
                },
                { label: 'Taux horaires', value: na(s.timeTracking.rates) ? <Soon /> : 'Oui' },
              ]}
            />
          </TabsContent>
          <TabsContent value="mobile">
            <Rows
              rows={[
                { label: 'Version minimale de l’appli', value: s.mobile.minimumVersion },
                { label: 'Mode hors connexion', value: na(s.mobile.offline) ? <Soon /> : 'Oui' },
                {
                  label: 'Compression des photos',
                  value: s.mobile.photoCompression ? <Yes>Oui</Yes> : 'Non',
                },
                { label: 'Taille maximale d’un fichier', value: `${s.files.maxFileSizeMB} Mo` },
                { label: 'Stockage total', value: `${s.files.totalStorageGB} Go` },
                { label: 'La recherche porte sur', value: s.search.scope.join(', ') },
                {
                  label: 'Recherche dans les commentaires',
                  value: na(s.search.comments) ? <Soon /> : 'Oui',
                },
                {
                  label: 'Recherche dans les pièces jointes',
                  value: na(s.search.attachments) ? <Soon /> : 'Oui',
                },
              ]}
            />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
