import { execFile } from "child_process";
import path from "path";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

export type RunFile = (
  file: string,
  args: readonly string[],
  options: { cwd: string; timeout: number; windowsHide: boolean; encoding: "utf8" },
) => Promise<unknown>;

export class UploadPublishedStats {
  constructor(
    private readonly root: string,
    private readonly script: string,
    private readonly extra: { db?: string; pengu?: string; readOnly?: boolean } = {},
    private readonly run: RunFile = execFileAsync,
  ) {}

  async execute(): Promise<void> {
    const published = path.join(this.root, "published");
    const publish = [this.script, "publish", "--out", published];
    if (this.extra.db) publish.push("--db", this.extra.db);
    if (this.extra.pengu) publish.push("--pengu", this.extra.pengu);
    if (this.extra.readOnly) publish.push("--read-only");
    await this.command(process.execPath, publish);
    const deploy = wranglerDeploy();
    await this.command(deploy.file, deploy.args);
  }

  private async command(file: string, args: readonly string[]): Promise<void> {
    try {
      await this.run(file, args, {
        cwd: this.root,
        timeout: 180_000,
        windowsHide: true,
        encoding: "utf8",
      });
    } catch (error) {
      const err = error as NodeJS.ErrnoException & { stderr?: string; stdout?: string; killed?: boolean; signal?: NodeJS.Signals | number };
      if (err.code === "ENOENT") {
        throw new Error(file === process.execPath
          ? "통계를 올리려면 Node.js가 필요합니다."
          : "통계를 올리려면 npx가 필요합니다.");
      }
      if (err.killed || err.signal === "SIGTERM") {
        throw new Error(file === process.execPath
          ? "통계 JSON을 3분 안에 만들지 못했습니다."
          : "Cloudflare 배포가 3분 안에 끝나지 못했습니다.");
      }
      const detail = String(err.stderr || err.stdout || "").trim();
      const last = detail.split(/\r?\n/).filter(Boolean).at(-1);
      throw new Error(last && !last.startsWith("Command failed:")
        ? last
        : "통계를 Cloudflare에 올리지 못했습니다.");
    }
  }
}

export function wranglerDeploy(): { file: string; args: string[] } {
  const deploy =
    "npx --yes wrangler pages deploy published --project-name pengu-stats --commit-dirty=true";
  if (process.platform === "win32") {
    return { file: process.env.ComSpec || "cmd.exe", args: ["/d", "/s", "/c", deploy] };
  }
  return { file: "npx", args: ["--yes", "wrangler", "pages", "deploy", "published", "--project-name", "pengu-stats", "--commit-dirty=true"] };
}
