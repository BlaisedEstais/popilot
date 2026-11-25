/** The recent logs (incidents, Gantt, mobile, API, data, releases…), filtered. */
import { Badge } from '@popilot/ui';
import { useState } from 'react';
import { useApi } from '../lib/api.ts';
import { LOG_LEVEL, stamp } from '../lib/format.ts';
import { linkProps } from '../lib/router.ts';
import type { LogRow } from '../lib/types.ts';
import { Grid, Loading, PageTitle, Panel, Select } from './parts.tsx';

const CATEGORIES = [
  'incident',
  'gantt',
  'mobile',
  'api',
  'data',
  'admin',
  'email',
  'billing',
  'export',
  'release',
];

export function LogsPage({ go }: { go: (p: string) => void }) {
  const [category, setCategory] = useState('');
  const [level, setLevel] = useState('');
  const params = new URLSearchParams({
    ...(category ? { category } : {}),
    ...(level ? { level } : {}),
  });
  const { data } = useApi<{ logs: LogRow[] }>(`logs?${params}`);
  return (
    <div>
      <PageTitle
        title="Journaux"
        sub={data ? `${data.logs.length} lignes` : undefined}
        actions={
          <>
            <Select
              label="Catégorie"
              value={category}
              onChange={setCategory}
              options={[['', 'toutes'], ...CATEGORIES.map((c) => [c, c] as [string, string])]}
            />
            <Select
              label="Niveau"
              value={level}
              onChange={setLevel}
              options={[
                ['', 'tous'],
                ['error', 'error'],
                ['warning', 'warning'],
                ['info', 'info'],
              ]}
            />
          </>
        }
      />
      <div className="px-5 pb-5">
        <Panel title="Journaux récents">
          {!data ? (
            <Loading />
          ) : (
            <Grid head={['Date', 'Compte', 'Catégorie', 'Niveau', 'Message', 'Projet', 'Lié à']}>
              {data.logs.map((l) => (
                <tr key={l.id}>
                  <td className="whitespace-nowrap tabular-nums">{stamp(l.at)}</td>
                  <td>
                    {l.accountId ? (
                      <a {...linkProps(go, `/comptes/${l.accountId}`)} className="underline">
                        {l.accountName}
                      </a>
                    ) : (
                      <span className="text-muted-foreground">tous</span>
                    )}
                  </td>
                  <td>{l.category}</td>
                  <td>
                    <Badge tone={LOG_LEVEL[l.level] ?? 'neutral'} size="sm">
                      {l.level}
                    </Badge>
                  </td>
                  <td>
                    {l.message}
                    {l.count ? (
                      <>
                        {' '}
                        <span className="ml-1 inline-block whitespace-nowrap rounded-sm bg-muted px-1.5 text-[11px] tabular-nums text-muted-foreground">
                          {l.count}&nbsp;fois
                        </span>
                      </>
                    ) : null}
                  </td>
                  <td className="font-mono text-[11.5px]">{l.projectId ?? '—'}</td>
                  <td className="font-mono text-[11.5px] text-muted-foreground">
                    {l.related ?? '—'}
                  </td>
                </tr>
              ))}
            </Grid>
          )}
        </Panel>
      </div>
    </div>
  );
}
