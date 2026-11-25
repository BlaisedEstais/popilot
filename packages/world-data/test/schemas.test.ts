/**
 * Every tool's file parses with its zod schema (the modules parse at import: a broken file fails
 * here), with the expected volumes.
 */
import { describe, expect, it } from 'vitest';
import { analytics } from '../src/analytics.ts';
import { backoffice } from '../src/backoffice.ts';
import { feedback } from '../src/feedback.ts';
import { inbox, isInMailbox } from '../src/inbox.ts';
import { jalon } from '../src/jalon.ts';
import { popilot } from '../src/popilot.ts';
import { scenarios } from '../src/scenarios.ts';
import { support } from '../src/support.ts';
import { truth } from '../src/truth.ts';

describe('schémas et volumes de l’état « avant »', () => {
  it('back-office', () => {
    expect(backoffice.accounts).toHaveLength(53);
    expect(backoffice.prospects).toHaveLength(5);
    expect(backoffice.notes).toHaveLength(11);
    expect(backoffice.staff.length).toBeGreaterThanOrEqual(12);
    expect(backoffice.settings).toHaveLength(52);
    expect(backoffice.logs.length).toBeGreaterThanOrEqual(30);
  });

  it('support : les 55 tickets de la V1 et un ticket plus ancien', () => {
    expect(support.tickets.filter((t) => t.inFeedbackWindow)).toHaveLength(55);
    expect(support.tickets.filter((t) => !t.inFeedbackWindow).map((t) => t.id)).toEqual(['48096']);
    expect(support.agents.length).toBeGreaterThanOrEqual(3);
  });

  it('boîte mail : les 35 mails de la V1, leurs transferts et le bruit', () => {
    expect(inbox.messages.filter((m) => /^mail-0\d\d$/.test(m.id))).toHaveLength(35);
    expect(inbox.messages.filter((m) => m.deliveredVia === 'attached')).toHaveLength(8);
    expect(inbox.messages.filter(isInMailbox).length).toBe(inbox.messages.length - 8);
  });

  it('retours clients', () => {
    expect(feedback.comments).toHaveLength(34);
    expect(feedback.npsResponses).toHaveLength(24);
    expect(feedback.npsCampaigns).toHaveLength(3);
    expect(feedback.formResponses.length).toBeGreaterThan(0);
    expect(feedback.mentions.length).toBeGreaterThan(0);
  });

  it('Jalon, analytics', () => {
    expect(jalon.projects.length).toBeGreaterThanOrEqual(5);
    expect(jalon.tasks.length).toBeGreaterThanOrEqual(40);
    expect(analytics.weeks).toHaveLength(11);
    expect(analytics.usage).toHaveLength(analytics.weeks.length * analytics.features.length);
    expect(analytics.funnels.length).toBeGreaterThanOrEqual(3);
  });

  it('POpilot', () => {
    expect(popilot.requests).toHaveLength(126);
    expect(popilot.groups).toHaveLength(21);
    expect(popilot.tickets).toHaveLength(37);
    expect(
      popilot.tickets
        .filter((t) => t.story)
        .map((t) => t.id)
        .sort(),
    ).toEqual(['JAL-134', 'JAL-145', 'JAL-157', 'JAL-164']);
    expect(popilot.state.pendingUpdates).toEqual([]);
  });

  it('scénarios et vérité terrain', () => {
    expect(scenarios.map((s) => [s.id, s.arrivals.length])).toEqual([
      ['S1', 6],
      ['S2', 13],
      ['S3', 6],
    ]);
    expect(truth.scenarios.scenarios.map((s) => s.scenarioId)).toEqual(['S1', 'S2', 'S3']);
    expect(truth.avant.requests).toHaveLength(126);
  });
});
