import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";
import type { ArenaHistoryStore } from "../../application/ports";
import type { ArenaProfile } from "../../domain/arena";

interface ActivePointer {
  puuid?: string;
}

export class FileArenaWinsStore implements ArenaHistoryStore {
  private active: ArenaProfile | null | undefined;

  constructor(private readonly directory: string) {}

  async readActive(): Promise<ArenaProfile | null> {
    if (this.active !== undefined) return this.active;
    const pointer = await this.readPointer();
    this.active = pointer ? await this.read(pointer) : null;
    return this.active;
  }

  async read(puuid: string): Promise<ArenaProfile | null> {
    if (!puuid) return null;
    try {
      const parsed = JSON.parse(await readFile(this.filePath(puuid), "utf8")) as ArenaProfile;
      if (!parsed?.puuid || !Array.isArray(parsed.wins)) return null;
      return {
        ...parsed,
        seen: Array.isArray(parsed.seen) ? parsed.seen : [],
        matches: Array.isArray(parsed.matches) ? parsed.matches : undefined,
      };
    } catch {
      return null;
    }
  }

  async write(profile: ArenaProfile): Promise<void> {
    this.active = profile;
    await mkdir(this.directory, { recursive: true });
    await writeFile(this.filePath(profile.puuid), JSON.stringify(profile), "utf8");
    await writeFile(this.pointerPath(), JSON.stringify({ puuid: profile.puuid } satisfies ActivePointer), "utf8");
  }

  private async readPointer(): Promise<string | null> {
    try {
      const parsed = JSON.parse(await readFile(this.pointerPath(), "utf8")) as ActivePointer;
      return parsed.puuid || null;
    } catch {
      return null;
    }
  }

  private filePath(puuid: string): string {
    return path.join(this.directory, `${puuid}.json`);
  }

  private pointerPath(): string {
    return path.join(this.directory, "active.json");
  }
}
