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
});
