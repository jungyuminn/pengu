(() => {
  try {
    const locale = localStorage.getItem("pengu-locale") === "en" ? "en" : "ko";
    document.documentElement.lang = locale;
    document.documentElement.dataset.locale = locale;
  } catch {
    document.documentElement.lang = "ko";
    document.documentElement.dataset.locale = "ko";
  }
})();
