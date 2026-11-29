import { describe, expect, it } from "vitest";
import { parseCollectorMailConfig, smtpPreset } from "./collector-mail-config";

describe("parseCollectorMailConfig", () => {
  it("fills Gmail SMTP from the address and strips app-password spaces", () => {
    expect(smtpPreset("a@gmail.com")).toEqual({ host: "smtp.gmail.com", port: 587 });
    expect(parseCollectorMailConfig({ to: "a@gmail.com", pass: "abcd efgh ijkl mnop" })).toEqual({
      host: "smtp.gmail.com",
      port: 587,
      user: "a@gmail.com",
      pass: "abcdefghijklmnop",
      to: "a@gmail.com",
      from: "a@gmail.com",
    });
  });

  it("rejects a missing password or unknown host", () => {
    expect(() => parseCollectorMailConfig({ to: "a@gmail.com", pass: "" })).toThrow("앱 비밀번호");
    expect(() => parseCollectorMailConfig({ to: "a@example.com", pass: "abcdefgh" })).toThrow("host");
  });
});
