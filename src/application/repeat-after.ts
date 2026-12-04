export type RepeatClock = {
  schedule: (work: () => void, ms: number) => unknown;
  cancel: (id: unknown) => void;
};

const defaultClock: RepeatClock = {
  schedule: setTimeout,
  cancel: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
};

export function repeatAfter(
  intervalMs: number,
  work: () => Promise<void>,
  signal: AbortSignal,
  onError: (error: unknown) => void = () => undefined,
  clock: RepeatClock = defaultClock,
): void {
  let handle: unknown;
  let busy = false;
  const arm = () => {
    if (signal.aborted) return;
    handle = clock.schedule(() => {
      void tick();
    }, intervalMs);
  };
  const tick = async () => {
    if (signal.aborted) return;
    if (busy) {
      arm();
      return;
    }
    busy = true;
    try {
      await work();
    } catch (error) {
      onError(error);
    } finally {
      busy = false;
      arm();
    }
  };
  if (signal.aborted) return;
  signal.addEventListener("abort", () => clock.cancel(handle), { once: true });
  arm();
}
