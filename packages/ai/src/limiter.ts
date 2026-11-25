/**
 * A concurrency limit for model calls (`LLM_CONCURRENCY`, 4 by default): beyond it, calls wait
 * their turn in order. Protects the rate limits of the providers and the 2-core Mac.
 */

/** Runs functions with at most `max` of them at the same time. */
export interface Limiter {
  /** Runs `fn` when a slot is free. */
  run<T>(fn: () => Promise<T>): Promise<T>;
  /** Calls running now. */
  readonly active: number;
  /** Calls waiting for a slot. */
  readonly waiting: number;
}

/** Creates a limiter. A slot freed is handed to the first waiting call, so the limit is never passed. */
export function createLimiter(max: number): Limiter {
  if (!Number.isInteger(max) || max < 1) throw new Error(`Limite de concurrence invalide : ${max}`);
  let active = 0;
  const queue: Array<() => void> = [];
  const release = () => {
    const waiter = queue.shift();
    if (waiter) waiter();
    else active -= 1;
  };
  return {
    get active() {
      return active;
    },
    get waiting() {
      return queue.length;
    },
    async run<T>(fn: () => Promise<T>): Promise<T> {
      if (active < max) active += 1;
      else await new Promise<void>((resolve) => queue.push(resolve));
      try {
        return await fn();
      } finally {
        release();
      }
    },
  };
}
