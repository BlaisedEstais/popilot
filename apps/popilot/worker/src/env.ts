/**
 * The bindings of POpilot's Worker (`popilot-agent`), as `wrangler.jsonc` declares them.
 */
import type { AgentWorld } from './agent-world.ts';
import type { CostGuard } from './cost-guard.ts';

export interface Env {
  /** The single cost guard of the demo. */
  readonly COST_GUARD: DurableObjectNamespace<CostGuard>;
  /** POpilot's state, one object per world and generation. */
  readonly AGENT_WORLD: DurableObjectNamespace<AgentWorld>;
  /** The tools POpilot reads like real integrations (their API, never their database). */
  readonly JALON: Fetcher;
  readonly SUPPORT: Fetcher;
  readonly INBOX: Fetcher;
  readonly FEEDBACK: Fetcher;
  readonly BACKOFFICE: Fetcher;
  readonly ANALYTICS: Fetcher;
  /** Caps in dollars (only lower than Blaise's: `capsFromVars`). */
  readonly COST_DAY_USD?: string;
  readonly COST_WEEK_USD?: string;
  readonly COST_WARN_RATIO?: string;
  /** Who sends the guard's mails (mailer.ts): `gmail` once its secrets are put, else none. */
  readonly MAIL?: string;
  /** Secrets of the Gmail sender, put by `node scripts/v2/mail-gmail.ts <address>` (never in the repository). */
  readonly ALERT_MAIL_TO?: string;
  readonly GMAIL_CLIENT_ID?: string;
  readonly GMAIL_CLIENT_SECRET?: string;
  readonly GMAIL_REFRESH_TOKEN?: string;
  /**
   * The Worker's static files: the front of POpilot, and the private files of the V1 (`_replay/`,
   * `_v1/`), composed by `scripts/v2/popilot-assets.ts`, never served to a browser.
   */
  readonly ASSETS?: Fetcher;
  /** Model keys (secrets of this Worker only, `scripts/v2/secrets.ts`; `.dev.vars` locally). */
  readonly ANTHROPIC_API_KEY?: string;
  readonly OPENAI_API_KEY?: string;
  /** Monthly cap of the OpenAI backup, in dollars (30 by default, as in the V1). */
  readonly OPENAI_MONTHLY_CAP_USD?: string;
  /** SHA-256 of the access codes, separated by commas (secret, `scripts/v2/access-code.ts`). */
  readonly ACCESS_CODES_SHA256?: string;
  /** HMAC key of the access cookie (secret). */
  readonly ACCESS_COOKIE_SECRET?: string;
  /** Ten tries of the access code a minute per address. */
  readonly ACCESS_LIMIT?: RateLimit;
  /** `record`: the model's answers kept for the replay (local `wrangler dev` only, with ALLOW_RECORD). */
  readonly LLM_MODE?: string;
  /** `1` in `.dev.vars` only: recording allowed. */
  readonly ALLOW_RECORD?: string;
  /** `sim`: the orchestration uses the tools' fakes even when the tools are deployed (tests, smoke). */
  readonly TOOLS_MODE?: string;
}
