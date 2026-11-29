import { spawn } from "child_process";

export function showDesktopAlert(title: string, body: string) {
  if (process.platform !== "win32") return;
  const script = `
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Media.SystemSounds]::Exclamation.Play()
$n = New-Object System.Windows.Forms.NotifyIcon
$n.Icon = [System.Drawing.SystemIcons]::Error
$n.Visible = $true
$n.BalloonTipIcon = 'Error'
$n.BalloonTipTitle = ${psQuote(title)}
$n.BalloonTipText = ${psQuote(body.slice(0, 240))}
$n.ShowBalloonTip(10000)
Start-Sleep -Seconds 10
$n.Dispose()
`;
  const child = spawn("powershell.exe", [
    "-NoProfile",
    "-WindowStyle",
    "Hidden",
    "-EncodedCommand",
    Buffer.from(script, "utf16le").toString("base64"),
  ], { detached: true, stdio: "ignore", windowsHide: true });
  child.unref();
}

function psQuote(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}
