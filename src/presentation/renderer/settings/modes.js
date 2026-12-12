function currentMode() {
  return document.documentElement.classList.contains("arena-on") ? "arena" : "mayhem";
}

function setMode(mode, goHome = true) {
  const arena = mode === "arena";
  document.documentElement.classList.toggle("arena-on", arena);
  for (const item of document.querySelectorAll("[data-mode]")) {
    item.classList.toggle("is-on", item.dataset.mode === mode);
  }
  try {
    localStorage.setItem("pengu-mode", arena ? "arena" : "mayhem");
  } catch {
    // storage may be blocked
  }
  if (!arena && goHome) document.querySelector("#homeBtn")?.click();
  const onHome = typeof selectedId === "undefined" || (selectedId == null && selectedMatchId == null);
  if (onHome) {
    if (typeof paintedHomeKey !== "undefined") paintedHomeKey = "";
    if (typeof paintedArenaHomeKey !== "undefined") paintedArenaHomeKey = "";
    if (typeof latestState !== "undefined" && typeof paintHomeIfChanged === "function") {
      paintHomeIfChanged(latestState);
    }
  }
}

function bindModes() {
  setMode(currentMode(), false);
  for (const item of document.querySelectorAll("[data-mode]")) {
    item.addEventListener("click", () => setMode(item.dataset.mode));
  }
}

bindModes();
