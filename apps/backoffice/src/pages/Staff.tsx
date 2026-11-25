/** Jalon's team. */
import { useApi } from '../lib/api.ts';
import type { Employee } from '../lib/types.ts';
import { Grid, Loading, PageTitle, Panel } from './parts.tsx';

const TEAM: Record<string, string> = {
  direction: 'Direction',
  produit: 'Produit',
  customer_success: 'Customer success',
  ventes: 'Ventes',
  support: 'Support',
  finance: 'Finance',
  tech: 'Tech',
  marketing: 'Marketing',
  operations: 'Opérations',
};

export function StaffPage() {
  const { data } = useApi<{ staff: Employee[] }>('staff');
  return (
    <div>
      <PageTitle title="Équipe" sub={data ? `${data.staff.length} salariés` : undefined} />
      <div className="px-5 pb-5">
        <Panel title="Salariés">
          {!data ? (
            <Loading />
          ) : (
            <Grid head={['Id', 'Nom', 'Fonction', 'Équipe', 'E-mail']}>
              {data.staff.map((s) => (
                <tr key={s.id}>
                  <td className="font-mono text-[11.5px]">{s.id}</td>
                  <td className="font-medium">{s.name}</td>
                  <td>{s.title}</td>
                  <td>{TEAM[s.team] ?? s.team}</td>
                  <td className="font-mono text-[12px]">{s.email}</td>
                </tr>
              ))}
            </Grid>
          )}
        </Panel>
      </div>
    </div>
  );
}
