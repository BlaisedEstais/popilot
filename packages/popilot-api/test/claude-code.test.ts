import { describe, expect, it } from 'vitest';
import {
  CLAUDE_PLAN_API_USD_PER_MONTH,
  claudeCodeEur,
  EUR_PER_API_USD,
} from '../src/claude-code.ts';

describe('the cost of a ticket via Claude Code (Blaise, 25/11)', () => {
  it('is the API-equivalent dollars at the plan’s rate: 180 € HT for 1 920 $ a week', () => {
    expect(CLAUDE_PLAN_API_USD_PER_MONTH).toBeCloseTo(8320, 6);
    expect(EUR_PER_API_USD).toBeCloseTo(0.0216, 4);
    // The example of the brief: 43,50 $ of API ≈ 0,94 € on the plan.
    expect(claudeCodeEur(43.5)).toBeCloseTo(0.94, 2);
    expect(claudeCodeEur(0)).toBe(0);
  });
});
