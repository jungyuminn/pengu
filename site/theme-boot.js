(() => {
  try {
    const saved = localStorage.getItem("pengu-theme");
    const systemLight = window.matchMedia("(prefers-color-scheme: light)").matches;
    const theme = saved === "light" || saved === "dark"
      ? saved
      : saved === "system"
        ? systemLight ? "light" : "dark"
        : "dark";
    document.documentElement.dataset.theme = theme;
  } catch {
    document.documentElement.dataset.theme = "dark";
  }
})();
