/** Every change of a setting, for an account or for all of them. */
import { useApi } from '../lib/api.ts';
import { stamp } from '../lib/format.ts';
import { linkProps } from '../lib/router.ts';
import type { SettingsChange } from '../lib/types.ts';
import { Grid, Loading, PageTitle, Panel } from './parts.tsx';

export function SettingsHistoryPage({ go }: { go: (p: string) => void }) {
  const { data } = useApi<{ history: SettingsChange[] }>('settings-history');
  return (
    <div>
      <PageTitle
        title="Historique des réglages"
        sub="Qui a changé quoi, quand et pourquoi (comptes et réglages globaux)."
      />
      <div className="px-5 pb-5">
        <Panel title="Changements">
          {!data ? (
            <Loading />
          ) : (
            <Grid
              head={['Date', 'Compte', 'Réglage', 'Avant', 'Après', 'Par', 'Pourquoi', 'Lié à']}
            >
              {data.history.map((c) => (
                <tr key={c.id}>
                  <td className="whitespace-nowrap tabular-nums">{stamp(c.at)}</td>
                  <td>
                    {c.accountId ? (
                      <a {...linkProps(go, `/comptes/${c.accountId}`)} className="underline">
                        {c.accountId}
                      </a>
                    ) : (
                      <span className="text-muted-foreground">tous</span>
                    )}
                  </td>
                  <td className="font-mono text-[11.5px]">{c.key}</td>
                  <td className="text-muted-foreground">{c.before}</td>
                  <td className="font-semibold">{c.after}</td>
                  <td className="text-[12px]">{c.changedBy}</td>
                  <td className="max-w-[320px] text-[12px] text-secondary-foreground">
                    {c.reason}
                  </td>
                  <td className="font-mono text-[11.5px] text-muted-foreground">
                    {c.related ?? '—'}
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
