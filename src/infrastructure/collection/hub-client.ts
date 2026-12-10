import { mkdir, readFile, rm, writeFile } from "fs/promises";
import path from "path";
import type { MatchSample } from "../../domain/collection-match";

export class HubMatchRelay {
  private pending: MatchSample[] = [];
  private draining = false;

  constructor(
    private readonly url: string,
    private readonly token: string,
    private readonly outbox: string,
  ) {}

  enqueue(sample: MatchSample): void {
    this.pending.push(sample);
    void this.drain();
  }

  flush(): Promise<void> {
    return this.drain();
  }

  private async drain(): Promise<void> {
    if (this.draining) return;
    this.draining = true;
    try {
      this.pending = [...await readOutbox(this.outbox), ...this.pending];
      while (this.pending.length) {
        const sample = this.pending[0];
        try {
          await postMatch(this.url, this.token, sample);
          this.pending.shift();
        } catch {
          await writeOutbox(this.outbox, this.pending);
          this.pending = [];
          return;
        }
      }
      await rm(this.outbox, { force: true });
    } finally {
      this.draining = false;
    }
  }
}

async function postMatch(url: string, token: string, sample: MatchSample): Promise<void> {
  const response = await fetch(`${url}/matches`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(sample),
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new Error(`hub ${response.status}`);
}

async function readOutbox(file: string): Promise<MatchSample[]> {
  try {
    return (await readFile(file, "utf8")).split(/\n+/).flatMap((line) => {
      if (!line.trim()) return [];
      return [JSON.parse(line) as MatchSample];
    });
  } catch {
    return [];
  }
}

async function writeOutbox(file: string, rows: MatchSample[]): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, rows.map((row) => JSON.stringify(row)).join("\n") + "\n", "utf8");
}
