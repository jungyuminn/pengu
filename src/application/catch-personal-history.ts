const RETRY_MS = 4000;
const GIVE_UP_MS = 90_000;

export interface PersonalHistoryCatchPorts {
  mark(): Promise<string>;
  pull(): Promise<void>;
  onChanged(): Promise<void>;
}

export class CatchPersonalHistory {
  private control: AbortController | null = null;
  private pending: Promise<void> | null = null;

  constructor(
    private readonly ports: PersonalHistoryCatchPorts,
    private readonly retryMs = RETRY_MS,
    private readonly giveUpMs = GIVE_UP_MS,
    private readonly now: () => number = Date.now,
    private readonly wait: (ms: number, signal: AbortSignal) => Promise<void> = waitAbortable,
  ) {}

  get running(): boolean {
    return this.pending != null;
  }

  cancel(): void {
    this.control?.abort();
    this.control = null;
  }

  arm(): Promise<void> {
    this.cancel();
    const control = new AbortController();
    this.control = control;
    const run = this.loop(control.signal).finally(() => {
      if (this.control === control) this.control = null;
      if (this.pending === run) this.pending = null;
    });
    this.pending = run;
    return run;
  }

  private async loop(signal: AbortSignal): Promise<void> {
    const until = this.now() + this.giveUpMs;
    const before = await this.ports.mark();
    while (!signal.aborted) {
      if (this.now() >= until) return;
      try {
        await this.ports.pull();
      } catch {
        // LCU is often empty for a while after a match. Try again until the window ends.
      }
      if (signal.aborted) return;
      const after = await this.ports.mark();
      if (after !== before) {
        await this.ports.onChanged();
        return;
      }
      await this.wait(this.retryMs, signal);
    }
  }
}

export async function waitAbortable(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted || ms <= 0) return;
  await new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
  });
}
