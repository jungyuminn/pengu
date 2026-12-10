import { execFile } from "child_process";
import path from "path";
import { promisify } from "util";
import type { RunFile } from "./upload-published-stats";

const execFileAsync = promisify(execFile);
const MMR_BUILD_MS = 60 * 60 * 1000;
const DEPLOY_MS = 180_000;
const ACTIVATE_MS = 60_000;

export class UploadPublishedMmr {
  private busy = false;

  constructor(
    private readonly root: string,
    private readonly script: string,
    private readonly dbFile: string,
    private readonly run: RunFile = execFileAsync,
  ) {}

  async execute(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      await this.command(
        process.execPath,
        ["--max-old-space-size=3072", this.script, this.dbFile],
        MMR_BUILD_MS,
        this.root,
        "MMR을 한 시간 안에 만들지 못했습니다.",
        "MMR을 만들려면 Node.js가 필요합니다.",
      );
      await this.command(
        process.execPath,
        [path.join(this.root, "scripts", "build-site.js"), "--release"],
        DEPLOY_MS,
        this.root,
        "사이트 빌드가 3분 안에 끝나지 못했습니다.",
        "MMR을 올리려면 Node.js가 필요합니다.",
      );
      const deploy = wranglerSiteDeploy();
      await this.command(
        deploy.file,
        deploy.args,
        DEPLOY_MS,
        path.join(this.root, "site"),
        "Cloudflare 배포가 3분 안에 끝나지 못했습니다.",
        "MMR을 올리려면 npx가 필요합니다.",
      );
      await this.command(
        process.execPath,
        [path.join(this.root, "scripts", "activate-mmr-generation.js")],
        ACTIVATE_MS,
        this.root,
        "MMR 조회기 전환이 끝나지 못했습니다.",
        "MMR을 올리려면 Node.js가 필요합니다.",
      );
    } finally {
      this.busy = false;
    }
  }

  private async command(
    file: string,
    args: readonly string[],
    timeout: number,
    cwd: string,
    timeoutMessage: string,
    missingMessage: string,
  ): Promise<void> {
    try {
      await this.run(file, args, {
        cwd,
        timeout,
        windowsHide: true,
        encoding: "utf8",
      });
    } catch (error) {
      const err = error as NodeJS.ErrnoException & { stderr?: string; stdout?: string; killed?: boolean; signal?: NodeJS.Signals | number };
      if (err.code === "ENOENT") throw new Error(missingMessage);
      if (err.killed || err.signal === "SIGTERM") throw new Error(timeoutMessage);
      const detail = String(err.stderr || err.stdout || "").trim();
      const last = detail.split(/\r?\n/).filter(Boolean).at(-1);
      throw new Error(last && !last.startsWith("Command failed:")
        ? last
        : "MMR을 Cloudflare에 올리지 못했습니다.");
    }
  }
}

export function wranglerSiteDeploy(): { file: string; args: string[] } {
  const deploy =
    "npx --yes wrangler pages deploy dist --project-name pengu-site --commit-dirty=true";
  if (process.platform === "win32") {
    return { file: process.env.ComSpec || "cmd.exe", args: ["/d", "/s", "/c", deploy] };
  }
  return { file: "npx", args: ["--yes", "wrangler", "pages", "deploy", "dist", "--project-name", "pengu-site", "--commit-dirty=true"] };
}
