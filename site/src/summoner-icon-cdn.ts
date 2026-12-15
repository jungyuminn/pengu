import { ddragonCdn } from "./stats.js";

function ddragonIcon(id: number): string {
  return `${ddragonCdn("")}/img/profileicon/${id}.png`;
}

function rewrite(img: HTMLImageElement): void {
  const src = img.getAttribute("src") ?? "";
  const id = /(?:profile-icon|profileicon)\/(\d+)/i.exec(src)?.[1];
  if (!id) return;
  const next = ddragonIcon(Number(id));
  if (src !== next) img.src = next;
}

function scan(root: ParentNode): void {
  root.querySelectorAll("img.mmr-ladder-icon, #mmrIcon").forEach((node) => {
    if (node instanceof HTMLImageElement) rewrite(node);
  });
}

export function bindSummonerIconCdn(): void {
  scan(document);
  new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === "attributes" && record.target instanceof HTMLImageElement) {
        rewrite(record.target);
      }
      record.addedNodes.forEach((node) => {
        if (node instanceof HTMLImageElement) rewrite(node);
        else if (node instanceof Element) scan(node);
      });
    }
  }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["src"] });
}
