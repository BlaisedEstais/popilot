/**
 * The copilot of the demo dataset: a transport of the AI SDK that answers the suggested questions
 * from the data, without any model (tools shown, text streamed word by word at a reading pace, the
 * checks part). Any other question gets an honest answer: the demo does not call a model.
 */
import type { ChatTransport, UIMessageChunk } from 'ai';
import type { CopilotMessage } from '../client.ts';
import { COPILOT_TOOL_LABEL, COPILOT_TOOL_NAMES, type CopilotOverview } from '../copilot.ts';
import type { PrioritizationView } from '../v1.ts';

interface Scripted {
  tool: { name: string; input: Record<string, unknown>; output: unknown } | null;
  text: string;
}

export interface CopilotData {
  prioritization: () => PrioritizationView;
  reviewSummary: () => string | null;
}

export const DEMO_SUGGESTIONS = [
  'Pourquoi JAL-157 est-il en tête du classement ?',
  'Qu’est-ce qui a changé depuis la validation de ce matin ?',
  'Qui attend le SSO, et pour combien ?',
  'Que se passe-t-il si je donne plus de poids à la rétention ?',
];

function scripted(question: string, data: CopilotData): Scripted {
  const q = question.toLowerCase();
  const view = data.prioritization();
  if (q.includes('jal-157')) {
    const item = view.items.find((i) => i.id === 'JAL-157');
    return {
      tool: {
        name: 'read_ticket',
        input: { id: 'JAL-157' },
        output: item
          ? {
              summary: 'JAL-157 · 4 💣 Bloquant · court terme, rang 1',
              id: item.id,
              title: item.title,
              reach: item.row.reach,
              arrEUR: item.row.arrEUR,
              moscow: item.row.moscow,
            }
          : null,
      },
      text: `**JAL-157** (le Gantt v2 sur les gros plannings) est en tête parce qu’il cumule trois choses :\n\n- **la demande** : c’est le seul besoin émergent, avec la plupart de ses retours sur les sept derniers jours ;\n- **la valeur** : deux comptes Enterprise, Groupe Ardanel et Solvane Industries, dont le renouvellement de Solvane le 31/01 attend un correctif daté ;\n- **l’urgence** : une régression sans contournement, l’ancien Gantt n’étant plus accessible.\n\nSa faisabilité est moyenne (13 points en deux versions) : sans l’urgence, il descendrait de quelques rangs. Ouvrez-le dans **Tickets** pour voir le découpage V1 / V2 et son coût Claude.`,
    };
  }
  if (q.includes('changé') || q.includes('validation')) {
    const summary = data.reviewSummary();
    return {
      tool: { name: 'list_review', input: {}, output: { summary } },
      text:
        summary ??
        'Rien depuis la validation de 9 h : aucun nouvel élément n’est arrivé dans les outils. Lancez un **test en direct** depuis le tableau de bord pour voir l’agent travailler.',
    };
  }
  if (q.includes('sso')) {
    const item = view.items.find((i) => i.id === 'JAL-134');
    return {
      tool: {
        name: 'read_group',
        input: { id: 'G-02' },
        output: item
          ? {
              summary: 'G-02 · Connexion unique SSO (SAML)',
              potentialArrEUR: item.row.potentialArrEUR,
              reach: item.row.reach,
            }
          : null,
      },
      text: `Le SSO SAML (**JAL-134**) bloque surtout des **prospects** : Mutuelle Varenne, Groupe Teknéo et la Ville de Saint-Clarens, soit ${item ? `${Math.round(item.row.potentialArrEUR).toLocaleString('fr-FR')} €` : 'plus de 300 000 €'} d’ARR potentiel. Côté clients, Keralis Assurances en fait une condition de son extension aux filiales.\n\nC’est pour cela qu’il est en Must malgré une portée faible en comptes : la priorité vient de l’objectif de croissance Enterprise, pas du RICE.`,
    };
  }
  if (q.includes('rétention') || q.includes('poids')) {
    return {
      tool: {
        name: 'read_priorities',
        input: {},
        output: { summary: 'Rétention : les besoins des comptes à risque montent' },
      },
      text: 'Avec le preset **Rétention**, la valeur et l’urgence des comptes en place pèsent plus que la demande des prospects : les sujets de comptes à risque (Gantt v2, déconnexions Android) gardent la tête, et le SSO recule de quelques rangs, car il sert surtout des prospects.\n\nRien n’est appliqué : essayez-le dans **Priorisation**, onglet « Score pondéré », et gardez-le seulement s’il vous convient.',
    };
  }
  return {
    tool: null,
    text: 'Dans ce jeu de démonstration, le copilote ne répond qu’aux questions proposées : il n’appelle aucun modèle. Branché sur POpilot, il lit les retours, les demandes et le classement avec ses outils, et le code vérifie chaque référence de sa réponse.',
  };
}

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(t);
      resolve();
    });
  });

/** What the demo's copilot reads, counted like the Worker's (`GET /api/copilot`). */
export function demoCopilotInfo(data: CopilotOverview['data']): CopilotOverview {
  return {
    tools: COPILOT_TOOL_NAMES.map((name) => ({ name, label: COPILOT_TOOL_LABEL[name] })),
    model: 'demo',
    modelLabel: 'jeu de démonstration (sans modèle)',
    data,
    liveTest: null,
  };
}

export function demoCopilotTransport(
  data: CopilotData,
  speed: number,
): ChatTransport<CopilotMessage> {
  return {
    async sendMessages({ messages, abortSignal }) {
      const last = messages.at(-1);
      const question = (last?.parts ?? []).map((p) => (p.type === 'text' ? p.text : '')).join(' ');
      const answer = scripted(question, data);
      const pace = (ms: number) => Math.max(5, Math.round(ms / speed));
      return new ReadableStream<UIMessageChunk>({
        async start(controller) {
          const push = (chunk: UIMessageChunk) => controller.enqueue(chunk);
          push({ type: 'start', messageId: `demo-${Date.now()}` });
          if (answer.tool) {
            push({ type: 'start-step' });
            push({
              type: 'tool-input-available',
              toolCallId: `call-${answer.tool.name}`,
              toolName: answer.tool.name,
              input: answer.tool.input,
            });
            await sleep(pace(700), abortSignal);
            push({
              type: 'tool-output-available',
              toolCallId: `call-${answer.tool.name}`,
              output: answer.tool.output,
            });
            push({ type: 'finish-step' });
          }
          push({ type: 'start-step' });
          push({ type: 'text-start', id: 'answer' });
          for (const word of answer.text.split(/(?<= )/)) {
            if (abortSignal?.aborted) break;
            push({ type: 'text-delta', id: 'answer', delta: word });
            await sleep(pace(28), abortSignal);
          }
          push({ type: 'text-end', id: 'answer' });
          push({
            type: 'data-checks',
            data: {
              citations: [],
              figures: { checked: 0, unknown: [] },
              quotes: { checked: 0, unfound: [] },
              attributions: { checked: 0, misattributed: [] },
              toolCalls: answer.tool ? 1 : 0,
              ok: true,
            },
          } as UIMessageChunk);
          push({ type: 'finish-step' });
          push({ type: 'finish' });
          controller.close();
        },
      });
    },
    async reconnectToStream() {
      return null;
    },
  };
}
