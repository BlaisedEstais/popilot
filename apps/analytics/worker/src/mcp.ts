/**
 * The analytics' MCP (`/analytics/mcp` at the gateway): the usage of a feature week by week, of an
 * account, the product metrics, the funnels, a simple retention. Read only.
 */
import { type McpServerInfo, McpToolError, mcpTool } from '@popilot/worker-kit/mcp';
import { analytics } from '@popilot/world-data/analytics';
import { backoffice } from '@popilot/world-data/backoffice';
import { z } from 'zod';
import {
  accountUsage,
  featureDetail,
  featureList,
  funnelWithRates,
  overview,
  retention,
} from './views.ts';

export function analyticsMcp(): McpServerInfo {
  return {
    name: 'analytics',
    version: '1.0.0',
    instructions:
      'Les analytics produit de Jalon (analytics.app, données fictives et déterministes au vendredi 27/11/2026 à 9 h ; toute la base, environ 1 060 comptes) : usage par fonction et par semaine (la dernière semaine est partielle), indicateurs (temps d’ouverture du Gantt par taille de planning, reconnexions Android, réponses 429 de l’API…), entonnoirs, rétention simple, usage d’un compte sur 30 jours. ' +
      'Recopie les chiffres tels qu’ils sont donnés et dis quand la semaine est partielle.',
    tools: [
      mcpTool({
        name: 'overview',
        title: 'Vue d’ensemble',
        description:
          'La dernière semaine complète : les fonctions les plus utilisées, les plus fortes variations, les indicateurs qui ont doublé ou baissé de moitié.',
        input: z.object({}),
        readOnly: true,
        run: () => overview(analytics),
      }),
      mcpTool({
        name: 'list_features',
        title: 'Fonctions',
        description:
          'Les 15 fonctions suivies, avec leurs comptes et utilisateurs actifs de la dernière semaine complète et leur variation contre les quatre semaines d’avant.',
        input: z.object({}),
        readOnly: true,
        run: () => featureList(analytics).map(({ series: _s, ...f }) => f),
      }),
      mcpTool({
        name: 'feature_usage',
        title: 'Usage d’une fonction',
        description:
          'Une fonction semaine par semaine (comptes actifs, utilisateurs actifs, événements), avec ses indicateurs et entonnoirs (le Gantt : temps d’ouverture, rendus interrompus, entonnoir d’ouverture).',
        input: z.object({
          feature: z
            .string()
            .describe(
              'kanban, liste, gantt, temps, charge, rapports, mobile, invites, slack, import, export, api, recherche, notifications, ia',
            ),
        }),
        readOnly: true,
        run: ({ feature }) => {
          const d = featureDetail(analytics, feature);
          if (!d) throw new McpToolError(`Aucune fonction « ${feature} ».`);
          return d;
        },
      }),
      mcpTool({
        name: 'account_usage',
        title: 'Usage d’un compte',
        description:
          'Pour un compte (ACC-001…), la part de ses utilisateurs actifs qui ont utilisé chaque fonction sur 30 jours, comparée à toute la base, et ce que son plan inclut.',
        input: z.object({ accountId: z.string() }),
        readOnly: true,
        run: ({ accountId }) => {
          const u = accountUsage(analytics, backoffice, accountId);
          if (!u) throw new McpToolError(`Aucun compte « ${accountId} ».`);
          return u;
        },
      }),
      mcpTool({
        name: 'get_metrics',
        title: 'Indicateurs',
        description: 'Les indicateurs produit, semaine par semaine (un seul si `key` est donné).',
        input: z.object({ key: z.string().optional() }),
        readOnly: true,
        run: ({ key }) => {
          if (key === undefined) return analytics.metrics;
          const m = analytics.metrics.find((x) => x.key === key);
          if (!m) throw new McpToolError(`Aucun indicateur « ${key} ».`);
          return m;
        },
      }),
      mcpTool({
        name: 'get_funnels',
        title: 'Entonnoirs',
        description:
          'Les entonnoirs (activation, ouverture du Gantt avant et après la v2, essai vers abonnement), avec le taux de chaque étape.',
        input: z.object({ id: z.string().optional() }),
        readOnly: true,
        run: ({ id }) => {
          const list = analytics.funnels.filter((f) => id === undefined || f.id === id);
          if (list.length === 0) throw new McpToolError(`Aucun entonnoir « ${id} ».`);
          return list.map(funnelWithRates);
        },
      }),
      mcpTool({
        name: 'get_retention',
        title: 'Rétention simple',
        description:
          'Pour chaque fonction, ses comptes actifs semaine après semaine en indice de la première semaine (100).',
        input: z.object({}),
        readOnly: true,
        run: () => retention(analytics),
      }),
    ],
  };
}
