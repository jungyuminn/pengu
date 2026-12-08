import { mkdir, mkdtemp, readFile, rm, writeFile } from "fs/promises";
import { tmpdir } from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import { copyPublishedStats } from "./copy-published-stats";

const dirs: string[] = [];
afterEach(async () => {
  for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true });
});

describe("copyPublishedStats", () => {
  it("copies stats.json and champion details", async () => {
    const from = await mkdtemp(path.join(tmpdir(), "pengu-from-"));
    const to = await mkdtemp(path.join(tmpdir(), "pengu-to-"));
    dirs.push(from, to);
    await mkdir(path.join(from, "champions"), { recursive: true });
    await mkdir(path.join(from, "p", "16.22"), { recursive: true });
    await writeFile(path.join(from, "stats.json"), "{\"patch\":\"16.23\"}", "utf8");
    await writeFile(path.join(from, "champions", "1.json"), "{\"detail\":{\"id\":1}}", "utf8");
    await writeFile(path.join(from, "patches.json"), "{\"current\":\"16.23\"}", "utf8");
    await writeFile(path.join(from, "p", "16.22", "stats.json"), "{\"patch\":\"16.22\"}", "utf8");
    await copyPublishedStats(from, path.join(to, "published"));
    expect(await readFile(path.join(to, "published", "stats.json"), "utf8")).toContain("16.23");
    expect(JSON.parse(await readFile(path.join(to, "published", "champions.json"), "utf8"))["1"]).toEqual({
      detail: { id: 1 },
    });
    expect(await readFile(path.join(to, "published", "patches.json"), "utf8")).toContain("16.23");
    expect(await readFile(path.join(to, "published", "p", "16.22", "stats.json"), "utf8")).toContain("16.22");
    expect(await readFile(path.join(to, "published", "_headers"), "utf8")).toContain(
      "Access-Control-Allow-Origin: *",
    );
  });
});
