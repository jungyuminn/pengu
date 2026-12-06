import { t } from "./copy.js";

export function upcomingNotice(kind: string | null | undefined): string | null {
  return kind === "arena" ? t("soon.arena") : null;
}

export function showSoon(notice: string): void {
  const dialog = document.querySelector("#modeSoon");
  if (!(dialog instanceof HTMLDialogElement)) return;
  const title = dialog.querySelector("#modeSoonTitle");
  if (title) title.textContent = notice;
  document.querySelector("#modeMenu")?.classList.add("is-soon");
  dialog.showModal();
}

export function bindSoonDialog(): void {
  const dialog = document.querySelector("#modeSoon");
  if (!(dialog instanceof HTMLDialogElement)) return;
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("close", () => {
    document.querySelector("#modeMenu")?.classList.remove("is-soon");
  });
}
