/** Time spent: the entries of the last weeks, by person and project, and the CSV export. */
import {
  Avatar,
  BarChart,
  Button,
  Card,
  CardContent,
  CardHeader,
  Mono,
  PageHeader,
  Table,
  TableFrame,
  TBody,
  Td,
  THead,
  Th,
  Tr,
} from '@popilot/ui';
import { FileDown } from 'lucide-react';
import { useJalon } from '../App.tsx';
import { downloadCsv } from '../lib/csv.ts';
import { memberById, projectColor, shortDate } from '../lib/labels.ts';

export function TimePage() {
  const { data } = useJalon();
  const entries = [...data.timeEntries].sort((a, b) =>
    a.date < b.date ? 1 : a.date > b.date ? -1 : a.id < b.id ? 1 : -1,
  );
  const total = entries.reduce((s, e) => s + e.hours, 0);
  const projects = data.projects.filter((p) => entries.some((e) => e.projectId === p.id));
  const byProject = projects.map((p) =>
    entries.filter((e) => e.projectId === p.id).reduce((s, e) => s + e.hours, 0),
  );
  const taskTitle = (id: string) => data.tasks.find((t) => t.id === id)?.title ?? id;
  return (
    <div className="pp-scroll min-h-0 flex-1 overflow-y-auto">
      <PageHeader
        eyebrow="Saisies de l’équipe"
        title="Temps passés"
        description={`${total} h saisies depuis le ${shortDate(entries[entries.length - 1]?.date ?? data.today)}, ${entries.length} saisies.`}
        actions={
          <Button
            variant="secondary"
            onClick={() =>
              downloadCsv(
                'jalon-temps.csv',
                ['date', 'personne', 'projet', 'tâche', 'heures', 'note'],
                entries.map((e) => [
                  e.date,
                  memberById(data.members, e.userId)?.name ?? e.userId,
                  data.projects.find((p) => p.id === e.projectId)?.name ?? e.projectId,
                  taskTitle(e.taskId),
                  String(e.hours).replace('.', ','),
                  e.note ?? '',
                ]),
              )
            }
          >
            <FileDown />
            Exporter en CSV
          </Button>
        }
      />
      <div className="grid grid-cols-12 gap-5 px-8 pb-24">
        <div className="col-span-12 xl:col-span-8">
          <TableFrame className="max-h-[640px]">
            <Table>
              <THead>
                <tr>
                  <Th>Date</Th>
                  <Th>Personne</Th>
                  <Th>Tâche</Th>
                  <Th numeric>Heures</Th>
                </tr>
              </THead>
              <TBody>
                {entries.map((e) => {
                  const who = memberById(data.members, e.userId);
                  return (
                    <Tr key={e.id}>
                      <Td className="whitespace-nowrap tabular-nums">{shortDate(e.date)}</Td>
                      <Td>
                        <span className="inline-flex items-center gap-2 whitespace-nowrap">
                          <Avatar name={who?.name ?? e.userId} size="xs" />
                          {who?.name}
                        </span>
                      </Td>
                      <Td>
                        <div className="flex items-center gap-2">
                          <span
                            className="size-2 shrink-0 rounded-[3px]"
                            style={{ backgroundColor: projectColor(e.projectId) }}
                          />
                          <span className="truncate">{taskTitle(e.taskId)}</span>
                        </div>
                        {e.note ? (
                          <p className="text-[12px] text-muted-foreground">{e.note}</p>
                        ) : (
                          <Mono>{e.taskId}</Mono>
                        )}
                      </Td>
                      <Td numeric className="font-semibold">
                        {String(e.hours).replace('.', ',')} h
                      </Td>
                    </Tr>
                  );
                })}
              </TBody>
            </Table>
          </TableFrame>
        </div>
        <div className="col-span-12 space-y-5 xl:col-span-4">
          <Card>
            <CardHeader title="Heures par projet" description="Sur toute la période" />
            <CardContent className="pb-4">
              <BarChart
                label="Heures par projet"
                labels={projects.map((p) => p.name.split(' - ')[0] ?? p.name)}
                series={[{ label: 'Heures', values: byProject, color: '#1baf7a' }]}
                horizontal
                height={220}
                format={(v) => `${v} h`}
              />
            </CardContent>
          </Card>
          <Card className="p-4 text-[12.5px] text-muted-foreground">
            Export CSV : une ligne par saisie, séparateur point-virgule, encodage UTF-8. Le
            regroupement par client et les taux horaires ne sont pas encore disponibles.
          </Card>
        </div>
      </div>
    </div>
  );
}
