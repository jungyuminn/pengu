import { cp, mkdir, readdir, readFile, writeFile } from "fs/promises";
import path from "path";

const CACHE_HEADERS =
  "/*\n  Cache-Control: public, max-age=300\n  Access-Control-Allow-Origin: *\n";

export async function writeChampionBundle(championsDir: string, outFile: string): Promise<void> {
  const names = await readdir(championsDir);
  const bundle: Record<string, unknown> = {};
  await Promise.all(names.map(async (name) => {
    const match = /^(\d+)\.json$/.exec(name);
    if (!match) return;
    bundle[match[1]] = JSON.parse(await readFile(path.join(championsDir, name), "utf8"));
  }));
  await mkdir(path.dirname(outFile), { recursive: true });
  await writeFile(outFile, JSON.stringify(bundle));
}

export async function copyPublishedStats(fromDir: string, toDir: string): Promise<void> {
  await mkdir(toDir, { recursive: true });
  await cp(path.join(fromDir, "stats.json"), path.join(toDir, "stats.json"));
  await writeChampionBundle(path.join(fromDir, "champions"), path.join(toDir, "champions.json"));
  await copyIfExists(path.join(fromDir, "patches.json"), path.join(toDir, "patches.json"));
  await copyIfExists(path.join(fromDir, "p"), path.join(toDir, "p"), true);
  await writeFile(path.join(toDir, "_headers"), CACHE_HEADERS);
}

async function copyIfExists(from: string, to: string, recursive = false): Promise<void> {
  try {
    await cp(from, to, recursive ? { recursive: true } : {});
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
}
