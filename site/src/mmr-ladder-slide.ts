export function reducedLadderMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function resetLadderSlide(view: HTMLElement, live: HTMLOListElement): void {
  view.querySelectorAll(".mmr-ladder.is-outgoing").forEach((node) => node.remove());
  live.classList.remove("is-incoming");
  live.style.transform = "";
  live.removeAttribute("aria-busy");
  view.classList.remove("is-sliding");
  view.style.height = "";
}

export function slideLadderPage(
  view: HTMLElement,
  live: HTMLOListElement,
  dir: 1 | -1,
  paintIncoming: () => void,
): { stop: () => void } {
  const height = live.offsetHeight;
  const fromScroll = live.scrollTop;
  resetLadderSlide(view, live);
  const outgoing = live.cloneNode(true) as HTMLOListElement;
  outgoing.removeAttribute("id");
  outgoing.removeAttribute("aria-busy");
  outgoing.classList.add("is-outgoing");
  outgoing.setAttribute("aria-hidden", "true");
  view.insertBefore(outgoing, live);
  outgoing.scrollTop = fromScroll;
  view.style.height = `${height}px`;
  paintIncoming();
  live.scrollTop = 0;
  live.classList.add("is-incoming");
  live.setAttribute("aria-busy", "true");
  live.style.transform = `translateX(${dir * 100}%)`;
  outgoing.style.transform = "translateX(0)";
  view.getBoundingClientRect();
  let done = false;
  const finish = (event?: TransitionEvent) => {
    if (event && (event.target !== live || event.propertyName !== "transform")) return;
    if (done) return;
    done = true;
    live.removeEventListener("transitionend", finish);
    window.clearTimeout(timer);
    window.cancelAnimationFrame(frame);
    outgoing.remove();
    live.classList.remove("is-incoming");
    live.style.transform = "";
    live.removeAttribute("aria-busy");
    view.classList.remove("is-sliding");
    view.style.height = "";
  };
  live.addEventListener("transitionend", finish);
  const timer = window.setTimeout(() => finish(), 520);
  const frame = requestAnimationFrame(() => {
    view.classList.add("is-sliding");
    live.style.transform = "translateX(0)";
    outgoing.style.transform = `translateX(${dir * -100}%)`;
  });
  return {
    stop() {
      if (done) return;
      done = true;
      live.removeEventListener("transitionend", finish);
      window.clearTimeout(timer);
      window.cancelAnimationFrame(frame);
      outgoing.remove();
      live.classList.remove("is-incoming");
      live.style.transform = "";
      live.removeAttribute("aria-busy");
      view.classList.remove("is-sliding");
      view.style.height = "";
    },
  };
}
