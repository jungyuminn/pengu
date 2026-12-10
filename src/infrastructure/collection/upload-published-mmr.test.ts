import path from "path";
import { describe, expect, it } from "vitest";
import { UploadPublishedMmr, wranglerSiteDeploy } from "./upload-published-mmr";

describe("UploadPublishedMmr", () => {
  it("builds MMR then deploys the site without waiting on stats", async () => {
    const ran: Array<{ file: string; args: readonly string[]; cwd: string }> = [];
    const upload = new UploadPublishedMmr(
      "C:/pengu",
      "C:/pengu/dist/collector/mmr.js",
      "C:/data/matches.sqlite",
      async (file, args, options) => {
        ran.push({ file, args, cwd: options.cwd });
      },
    );
    await upload.execute();
    expect(ran).toEqual([
      {
        file: process.execPath,
        args: ["--max-old-space-size=3072", "C:/pengu/dist/collector/mmr.js", "C:/data/matches.sqlite"],
        cwd: "C:/pengu",
      },
      {
        file: process.execPath,
        args: [path.join("C:/pengu", "scripts", "build-site.js"), "--release"],
        cwd: "C:/pengu",
      },
      { ...wranglerSiteDeploy(), cwd: path.join("C:/pengu", "site") },
      {
        file: process.execPath,
        args: [path.join("C:/pengu", "scripts", "activate-mmr-generation.js")],
        cwd: "C:/pengu",
      },
    ]);
  });

  it("skips a second run while the first deploy is still in flight", async () => {
    let started = 0;
    let release: () => void = () => undefined;
    const blocked = new Promise<void>(resolve => { release = resolve; });
    const upload = new UploadPublishedMmr(
      "C:/pengu",
      "C:/pengu/dist/collector/mmr.js",
      "C:/data/matches.sqlite",
      async () => {
        started++;
        await blocked;
      },
    );
    const first = upload.execute();
    await Promise.resolve();
    await upload.execute();
    expect(started).toBe(1);
    release();
    await first;
  });
});
