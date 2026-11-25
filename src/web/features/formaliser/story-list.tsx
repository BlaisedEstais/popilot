/** The stories written so far: status, points, item of origin, INVEST and readiness at a glance. */

import { plural } from '@popilot/core/scoring/format.ts';
import { isReady } from '@popilot/core/stories/assess.ts';
import type { UserStory } from '@popilot/core/story.ts';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatDateTime } from '@/lib/format';
import { STATUS_LABELS } from './labels.ts';

export function StatusBadge({ status }: { status: UserStory['status'] }) {
  const variant =
    status === 'accepted'
      ? 'default'
      : status === 'sketch' || status === 'reviewed'
        ? 'outline'
        : 'secondary';
  return <Badge variant={variant}>{STATUS_LABELS[status]}</Badge>;
}

/** The table of stories. */
export function StoryList({ stories }: { stories: UserStory[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Stories ({stories.length})</CardTitle>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Story</TableHead>
              <TableHead>Item</TableHead>
              <TableHead>Statut</TableHead>
              <TableHead className="text-right">Points</TableHead>
              <TableHead>INVEST</TableHead>
              <TableHead>Affinage</TableHead>
              <TableHead>Modifiée</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {stories.map((s) => {
              const invest = s.invest.filter((c) => c.ok).length;
              const ready = isReady(s.definitionOfReady);
              return (
                <TableRow key={s.id}>
                  <TableCell className="max-w-md whitespace-normal">
                    <Link to={`/stories?story=${s.id}`} className="font-medium hover:underline">
                      <span className="mr-1.5 font-mono text-xs text-muted-foreground">{s.id}</span>
                      {s.title}
                    </Link>
                    {s.parentId ? (
                      <span className="block text-xs text-muted-foreground">
                        découpée de {s.parentId}
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell className="font-mono text-xs">{s.itemId}</TableCell>
                  <TableCell>
                    <StatusBadge status={s.status} />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{s.estimation.points}</TableCell>
                  <TableCell className="tabular-nums">
                    {s.status === 'sketch' ? '—' : `${invest} / 6`}
                  </TableCell>
                  <TableCell>
                    {s.status === 'sketch' ? (
                      <span className="text-muted-foreground">à rédiger</span>
                    ) : ready ? (
                      'prête'
                    ) : (
                      plural(
                        s.definitionOfReady.filter((r) => !r.ok).length,
                        'point à discuter',
                        'points à discuter',
                      )
                    )}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                    {formatDateTime(s.updatedAt)}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
