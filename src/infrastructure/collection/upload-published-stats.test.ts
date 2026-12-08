import path from "path";
import { describe, expect, it } from "vitest";
import { UploadPublishedStats, wranglerDeploy } from "./upload-published-stats";

describe("UploadPublishedStats", () => {
  it("publishes then deploys from the project root", async () => {
    const ran: Array<{ file: string; args: readonly string[] }> = [];
    const upload = new UploadPublishedStats(
      "C:/pengu",
      "C:/pengu/dist/collector/index.js",
      { db: "C:/data/matches.sqlite" },
      async (file, args, options) => {
        ran.push({ file, args });
        expect(options.cwd).toBe("C:/pengu");
      },
    );
    await upload.execute();
    expect(ran).toEqual([
      {
        file: process.execPath,
        args: [
          "C:/pengu/dist/collector/index.js",
          "publish",
          "--out",
          path.join("C:/pengu", "published"),
          "--db",
          "C:/data/matches.sqlite",
        ],
      },
      wranglerDeploy(),
    ]);
  });

  it("says the publish timed out instead of dumping the command line", async () => {
    const upload = new UploadPublishedStats(
      "C:/pengu",
      "C:/pengu/dist/collector/index.js",
      { db: "C:/data/matches.sqlite", readOnly: true },
      async () => {
        throw Object.assign(new Error("Command failed: node publish"), { killed: true, signal: "SIGTERM" });
      },
    );
    await expect(upload.execute()).rejects.toThrow("통계 JSON을 3분 안에 만들지 못했습니다.");
  });

  it("opens the live collection database read-only when asked", async () => {
    const ran: Array<{ file: string; args: readonly string[] }> = [];
    const upload = new UploadPublishedStats(
      "C:/pengu",
      "C:/pengu/dist/collector/index.js",
      { db: "C:/data/matches.sqlite", readOnly: true },
      async (file, args) => {
        ran.push({ file, args });
      },
    );
    await upload.execute();
    expect(ran[0]?.args).toContain("--read-only");
  });
});
