export interface CollectorMailConfig {
  host: string;
  port: number;
  user: string;
  pass: string;
  to: string;
  from: string;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function smtpPreset(email: string): { host: string; port: number } | null {
  const domain = email.split("@")[1]?.toLowerCase() ?? "";
  if (domain === "gmail.com" || domain === "googlemail.com") return { host: "smtp.gmail.com", port: 587 };
  if (domain === "naver.com") return { host: "smtp.naver.com", port: 587 };
  if (domain === "outlook.com" || domain === "hotmail.com" || domain === "live.com") {
    return { host: "smtp.office365.com", port: 587 };
  }
  return null;
}

export function parseCollectorMailConfig(raw: unknown): CollectorMailConfig {
  if (!raw || typeof raw !== "object") throw new Error("알림 메일 설정이 올바르지 않습니다.");
  const row = raw as Record<string, unknown>;
  const to = String(row.to ?? "").trim();
  const user = String(row.user ?? to).trim();
  const from = String(row.from ?? user).trim();
  const pass = String(row.pass ?? row.password ?? row.appPassword ?? "").replace(/\s+/g, "");
  if (!EMAIL.test(to) || !EMAIL.test(user) || !EMAIL.test(from)) {
    throw new Error("알림 메일 주소가 올바르지 않습니다.");
  }
  if (pass.length < 8) throw new Error("알림 메일 앱 비밀번호를 넣어 주세요.");
  const preset = smtpPreset(user);
  const host = String(row.host ?? preset?.host ?? "").trim();
  const port = Number(row.port ?? preset?.port ?? 0);
  if (!host || !Number.isSafeInteger(port) || port <= 0) {
    throw new Error("알림 메일 서버를 알 수 없습니다. host를 넣어 주세요.");
  }
  return { host, port, user, pass, to, from };
}
