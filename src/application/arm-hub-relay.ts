import { repeatAfter, type RepeatClock } from "./repeat-after";

export const HUB_RELAY_INTERVAL_MS = 60 * 60 * 1000;

export function armHubRelay(
  relay: { flush(): Promise<void> },
  signal: AbortSignal,
  intervalMs = HUB_RELAY_INTERVAL_MS,
  clock?: RepeatClock,
): void {
  void relay.flush();
  repeatAfter(intervalMs, () => relay.flush(), signal, () => undefined, clock);
}
