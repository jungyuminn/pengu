import { existsSync, readFileSync } from "fs";
import path from "path";

export class BundledSkillOrders {
  constructor(private readonly filePath = defaultOrdersPath()) {}

  orders(): Map<number, string> {
    return loadOrders(this.filePath);
  }
}

function defaultOrdersPath(): string {
  const bundled = path.join(__dirname, "../../../assets/skill-orders.json");
  if (existsSync(bundled)) return bundled;
  return path.join(process.cwd(), "assets/skill-orders.json");
}

function loadOrders(file: string): Map<number, string> {
  try {
    const parsed = JSON.parse(readFileSync(file, "utf8")) as Record<string, string>;
    const map = new Map<number, string>();
    for (const [key, value] of Object.entries(parsed ?? {})) {
      const id = Number(key);
      const order = String(value ?? "").trim();
      if (!Number.isFinite(id) || id <= 0 || !order) continue;
      map.set(id, order);
    }
    return map;
  } catch {
    return new Map();
  }
}
