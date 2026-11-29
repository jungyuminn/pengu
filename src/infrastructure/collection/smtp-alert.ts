import net from "net";
import tls from "tls";
import type { CollectorMailConfig } from "../../application/collector-mail-config";

export async function sendCollectorMail(config: CollectorMailConfig, subject: string, text: string) {
  const session = await SmtpSession.connect(config.host, config.port);
  try {
    await session.expect(220);
    await session.command(`EHLO pengu`, 250);
    if (config.port !== 465) {
      await session.command("STARTTLS", 220);
      await session.upgrade(config.host);
      await session.command(`EHLO pengu`, 250);
    }
    await session.command("AUTH LOGIN", 334);
    await session.command(Buffer.from(config.user).toString("base64"), 334);
    await session.command(Buffer.from(config.pass).toString("base64"), 235);
    await session.command(`MAIL FROM:<${config.from}>`, 250);
    await session.command(`RCPT TO:<${config.to}>`, 250);
    await session.command("DATA", 354);
    await session.command(
      [
        `From: ${config.from}`,
        `To: ${config.to}`,
        `Subject: =?UTF-8?B?${Buffer.from(subject).toString("base64")}?=`,
        "MIME-Version: 1.0",
        "Content-Type: text/plain; charset=UTF-8",
        "Content-Transfer-Encoding: base64",
        "",
        Buffer.from(text, "utf8").toString("base64"),
        ".",
      ].join("\r\n"),
      250,
    );
    await session.command("QUIT", 221);
  } finally {
    session.close();
  }
}

class SmtpSession {
  private buffer = "";
  private socket: net.Socket;

  private constructor(socket: net.Socket) {
    this.socket = socket;
    this.bind(socket);
  }

  static connect(host: string, port: number): Promise<SmtpSession> {
    const secure = port === 465;
    return new Promise((resolve, reject) => {
      const socket = secure
        ? tls.connect({ host, port, servername: host })
        : net.connect({ host, port });
      const session = new SmtpSession(socket);
      socket.setTimeout(20_000);
      socket.once(secure ? "secureConnect" : "connect", () => resolve(session));
      socket.once("timeout", () => reject(new Error("메일 서버 응답이 없습니다.")));
      socket.once("error", reject);
    });
  }

  async upgrade(host: string) {
    const secure = tls.connect({ socket: this.socket, host, servername: host });
    await new Promise<void>((resolve, reject) => {
      secure.setTimeout(20_000);
      secure.once("secureConnect", () => resolve());
      secure.once("timeout", () => reject(new Error("메일 서버 응답이 없습니다.")));
      secure.once("error", reject);
    });
    this.socket.removeAllListeners("data");
    this.bind(secure);
  }

  async command(line: string, code: number) {
    this.socket.write(line.endsWith("\r\n") ? line : `${line}\r\n`);
    await this.expect(code);
  }

  expect(code: number): Promise<void> {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.socket.off("data", check);
        reject(new Error("메일 서버 응답이 없습니다."));
      }, 20_000);
      const check = () => {
        const reply = this.takeReply();
        if (!reply) return;
        clearTimeout(timeout);
        this.socket.off("data", check);
        if (!reply.startsWith(`${code} `)) reject(new Error("메일 서버가 요청을 거절했습니다."));
        else resolve();
      };
      this.socket.on("data", check);
      check();
    });
  }

  close() {
    this.socket.destroy();
  }

  private bind(socket: net.Socket) {
    this.socket = socket;
    this.socket.setEncoding("utf8");
    this.socket.on("data", (chunk: string) => {
      this.buffer += chunk;
    });
  }

  private takeReply(): string | null {
    const lines: string[] = [];
    while (this.buffer.includes("\r\n")) {
      const at = this.buffer.indexOf("\r\n");
      const line = this.buffer.slice(0, at);
      this.buffer = this.buffer.slice(at + 2);
      lines.push(line);
      if (/^\d{3} /.test(line)) return line;
    }
    this.buffer = lines.map((line) => `${line}\r\n`).join("") + this.buffer;
    return null;
  }
}
