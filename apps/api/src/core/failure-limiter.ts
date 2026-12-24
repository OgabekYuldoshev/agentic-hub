interface Window {
  failures: number;
  endsAt: number;
}

/**
 * Counts failures per key in a fixed window. In memory, so each API instance counts on its own: move it to Postgres or
 * Redis before running several instances.
 */
export class FailureLimiter {
  readonly #limit: number;
  readonly #windowMs: number;
  readonly #windows = new Map<string, Window>();

  constructor(limit: number, windowMs: number) {
    this.#limit = limit;
    this.#windowMs = windowMs;
  }

  blocked(key: string): boolean {
    return (this.#current(key)?.failures ?? 0) >= this.#limit;
  }

  failed(key: string): void {
    const current = this.#current(key);
    if (current) current.failures += 1;
    else {
      this.#sweep();
      this.#windows.set(key, { failures: 1, endsAt: Date.now() + this.#windowMs });
    }
  }

  reset(key: string): void {
    this.#windows.delete(key);
  }

  #current(key: string): Window | undefined {
    const window = this.#windows.get(key);
    if (window && window.endsAt <= Date.now()) {
      this.#windows.delete(key);
      return undefined;
    }
    return window;
  }

  /** Keeps memory bounded when somebody tries many different keys. */
  #sweep(): void {
    if (this.#windows.size < 10_000) return;
    const now = Date.now();
    for (const [key, window] of this.#windows) if (window.endsAt <= now) this.#windows.delete(key);
  }
}
