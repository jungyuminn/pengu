import { readFile } from "fs/promises";
import { parseCollectorMailConfig } from "../../application/collector-mail-config";
import { sendCollectorMail } from "./smtp-alert";
import { showDesktopAlert } from "./windows-alert";

export async function loadCollectorMail(file: string) {
  let raw: string;
  try {
    raw = await readFile(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
  return parseCollectorMailConfig(JSON.parse(raw) as unknown);
}

export async function notifyCollectorStop(file: string, message: string) {
  try {
    const config = await loadCollectorMail(file);
    if (config) {
      await sendCollectorMail(config, "Pengu 수집기", message);
      return;
    }
  } catch {
    console.error("알림 메일을 보내지 못했습니다.");
  }
  showDesktopAlert("Pengu 수집기", message);
}
