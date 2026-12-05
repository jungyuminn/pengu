const warmed = new Map();

function preloadIcon(url) {
  if (!url || warmed.has(url)) return warmed.get(url);
  const image = new Image();
  image.src = url;
  warmed.set(url, image);
  return image;
}

function preloadIcons(urls) {
  for (const url of urls) preloadIcon(url);
}

document.addEventListener(
  "load",
  (event) => {
    const image = event.target;
    if (!(image instanceof HTMLImageElement)) return;
    if (!image.classList.contains("icon-wait")) return;
    image.classList.remove("icon-wait");
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    image.classList.remove("icon-pop");
    void image.offsetWidth;
    image.classList.add("icon-pop");
  },
  true,
);

document.addEventListener(
  "error",
  (event) => {
    const image = event.target;
    if (!(image instanceof HTMLImageElement)) return;
    const next = fallbackAugmentIcon(image.src, image.dataset.iconTried);
    if (!next) return;
    image.dataset.iconTried = next.tried;
    image.src = next.url;
  },
  true,
);

function fallbackAugmentIcon(src, tried) {
  if (!src) return null;
  if (tried !== "kiwi" && src.includes("/cherry/augments/icons/")) {
    return { tried: "kiwi", url: src.replace("/cherry/", "/kiwi/") };
  }
  return null;
}

function collectIconUrls(detail) {
  return [
    detail?.iconUrl,
    ...(detail?.augments ?? []).map((row) => row.iconUrl),
    ...(detail?.startingItems ?? []).map((row) => row.iconUrl),
    ...(detail?.coreItems ?? []).map((row) => row.iconUrl),
    ...(detail?.itemBuilds ?? []).flatMap(build => [build.items, build.options, build.armorOptions, build.mrOptions]
      .flatMap(items => (items ?? []).map(row => row.iconUrl))),
    ...(detail?.summoners ?? []).map((row) => row.iconUrl),
    ...(detail?.skills ?? []).map((row) => row.iconUrl),
    ...(detail?.trios ?? []).flatMap((trio) => (trio.icons ?? []).map((row) => row.iconUrl)),
  ].filter(Boolean);
}
