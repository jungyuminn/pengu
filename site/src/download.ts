export type DownloadOs = "windows" | "mac";

type Pack = { url: string; label: string };

const IDS = { windows: "downloadWin", mac: "downloadMac" } as const;

export function downloadOsFromUserAgent(ua: string): DownloadOs {
  const text = ua.toLowerCase();
  if (/\b(iphone|ipad|ipod|macintosh|mac os)\b/.test(text) && !/windows/.test(text)) return "mac";
  return "windows";
}

export function downloadOsFromHints(hints: { platform?: string; userAgent: string }): DownloadOs {
  const platform = hints.platform?.toLowerCase() ?? "";
  if (platform.includes("mac") || platform === "ios") return "mac";
  if (platform.includes("win")) return "windows";
  return downloadOsFromUserAgent(hints.userAgent);
}

export function bindDownloads(packs: { windows: Pack; mac: Pack }): void {
  setupHref("downloadWin", packs.windows);
  setupHref("downloadMac", packs.mac);
  paint(
    downloadOsFromHints({
      platform: platformHint(),
      userAgent: navigator.userAgent,
    }),
  );
}

function platformHint(): string | undefined {
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  return nav.userAgentData?.platform;
}

function setupHref(id: "downloadWin" | "downloadMac", pack: Pack): void {
  const download = document.querySelector(`#${id}`);
  if (!(download instanceof HTMLAnchorElement)) return;
  if (!pack.url) {
    download.removeAttribute("href");
    download.setAttribute("aria-disabled", "true");
    download.classList.add("is-off");
  } else {
    download.href = pack.url;
    download.removeAttribute("aria-disabled");
    download.classList.remove("is-off");
  }
}

function paint(os: DownloadOs): void {
  for (const key of ["windows", "mac"] as const) {
    const el = document.querySelector(`#${IDS[key]}`);
    if (!(el instanceof HTMLElement)) continue;
    el.hidden = key !== os;
  }
}
