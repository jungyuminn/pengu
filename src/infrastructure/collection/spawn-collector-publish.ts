import { execFile } from "child_process";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

export class SpawnCollectorPublish {
  constructor(
    private readonly script: string,
    private readonly userData: string,
    private readonly after: () => void = () => undefined,
  ) {}

  async execute(): Promise<void> {
    try {
      await execFileAsync("node", [this.script, "publish", "--pengu", this.userData], {
        timeout: 120_000,
        windowsHide: true,
        encoding: "utf8",
      });
    } catch (error) {
      const err = error as NodeJS.ErrnoException & { stderr?: string };
      if (err.code === "ENOENT") throw new Error("로컬 통계를 적용하려면 Node.js가 필요합니다.");
      const detail = String(err.stderr || err.message || "").trim();
      throw new Error(detail.split(/\r?\n/).filter(Boolean).at(-1) || "로컬 수집 통계를 적용하지 못했습니다.");
    }
    this.after();
  }
}
