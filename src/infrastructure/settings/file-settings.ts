import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";
import type { AppSettings, SettingsStore } from "../../application/ports";
import { asThemeMode } from "../../domain/theme";

const DEFAULTS: AppSettings = {
  overlayEnabled: true,
  overlayScale: 1,
  theme: "dark",
};

export class FileSettingsStore implements SettingsStore {
  constructor(private readonly filePath: string) {}

  async read(): Promise<AppSettings> {
    try {
      const raw = await readFile(this.filePath, "utf8");
      const parsed = JSON.parse(raw) as Partial<AppSettings>;
      return {
        overlayEnabled: parsed.overlayEnabled ?? DEFAULTS.overlayEnabled,
        overlayScale: typeof parsed.overlayScale === "number" ? parsed.overlayScale : DEFAULTS.overlayScale,
        theme: asThemeMode(parsed.theme),
        statsUrl: typeof parsed.statsUrl === "string" ? parsed.statsUrl : undefined,
        statsToken: typeof parsed.statsToken === "string" ? parsed.statsToken : undefined,
      };
    } catch {
      return { ...DEFAULTS };
    }
  }

  async write(settings: AppSettings): Promise<void> {
    await mkdir(path.dirname(this.filePath), { recursive: true });
    await writeFile(this.filePath, JSON.stringify(settings, null, 2), "utf8");
  }
}
