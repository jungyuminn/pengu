const LEAVE_MS = 400;

export function bindOverlayDemo(): void {
  const root = document.querySelector(".downloads");
  if (!(root instanceof HTMLElement)) return;

  let leaveTimer = 0;

  const open = () => {
    window.clearTimeout(leaveTimer);
    root.classList.remove("is-leaving");
    root.classList.add("is-demo");
  };

  const close = () => {
    if (!root.classList.contains("is-demo") || root.classList.contains("is-leaving")) return;
    root.classList.add("is-leaving");
    window.clearTimeout(leaveTimer);
    leaveTimer = window.setTimeout(() => {
      root.classList.remove("is-demo", "is-leaving");
    }, LEAVE_MS);
  };

  root.addEventListener("mouseenter", open);
  root.addEventListener("mouseleave", close);
  root.addEventListener("focusin", open);
  root.addEventListener("focusout", (event) => {
    if (!root.contains(event.relatedTarget as Node | null)) close();
  });
}
