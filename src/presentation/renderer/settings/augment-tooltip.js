const tip = document.createElement("div");
tip.className = "aug-tip";
document.body.append(tip);

const STAT_LINE = /^.+\s[\d.]+%?$/;
let hideTimer = 0;
let activeHost = null;

document.addEventListener("pointerover", (event) => {
  const host = hostOf(event.target);
  if (!host) return;
  const title = host.getAttribute("data-tip-title");
  const text = host.getAttribute("data-tip");
  if (!title && !text) return;
  window.clearTimeout(hideTimer);
  activeHost = host;
  fillTip(host, title, text, host.getAttribute("data-tip-kind"));
  placeTip(event);
  if (tip.classList.contains("open")) return;
  if (prefersReducedMotion()) {
    tip.classList.add("open");
    return;
  }
  void tip.offsetWidth;
  tip.classList.add("open");
});

document.addEventListener("pointermove", (event) => {
  if (!tip.classList.contains("open") && !activeHost) return;
  if (!hostOf(event.target)) return;
  placeTip(event);
});

document.addEventListener("pointerout", (event) => {
  const host = hostOf(event.target);
  if (!host || host.contains(event.relatedTarget)) return;
  hideTip();
});

function hostOf(target) {
  return target instanceof Element ? target.closest("[data-tip], [data-tip-title]") : null;
}

function fillTip(host, title, text, kind) {
  tip.replaceChildren();
  if (kind) tip.dataset.kind = kind;
  else delete tip.dataset.kind;
  if (kind === "item") {
    fillItemTip(host, title, text);
    return;
  }
  if (kind === "augment") {
    fillAugmentTip(host, title, text);
    return;
  }
  tip.textContent = text || title || "";
}

function fillAugmentTip(host, title, text) {
  appendTipHead(host, title);
  if (text && text !== title) {
    const body = document.createElement("span");
    body.textContent = text;
    tip.append(body);
  }
}

function fillItemTip(host, title, text) {
  const gold = Number(host.getAttribute("data-tip-gold"));
  const goldText = Number.isFinite(gold) && gold > 0 ? `${Math.round(gold).toLocaleString("en-US")} 골드` : "";
  appendTipHead(host, title, goldText);

  const parsed = splitItemTipBody(text && text !== title ? text : "");
  if (parsed.stats.length) {
    const list = document.createElement("ul");
    list.className = "item-tip-stats";
    for (const line of parsed.stats) {
      const item = document.createElement("li");
      item.textContent = line;
      list.append(item);
    }
    tip.append(list);
  }
  for (const section of parsed.sections) {
    const wrap = document.createElement("div");
    wrap.className = "item-tip-passive";
    if (section.heading) {
      const heading = document.createElement("b");
      heading.textContent = section.heading;
      wrap.append(heading);
    }
    if (section.body) {
      const body = document.createElement("span");
      body.textContent = section.body;
      wrap.append(body);
    }
    tip.append(wrap);
  }
}

function appendTipHead(host, title, goldText = "") {
  const head = document.createElement("div");
  head.className = "item-tip-head";
  const src = host.getAttribute("data-tip-icon") || host.querySelector("img")?.getAttribute("src");
  if (src) {
    const img = document.createElement("img");
    img.src = src;
    img.alt = "";
    head.append(img);
  }
  const meta = document.createElement("div");
  meta.className = "item-tip-meta";
  if (title) {
    const name = document.createElement("strong");
    name.textContent = title;
    meta.append(name);
  }
  if (goldText) {
    const cost = document.createElement("em");
    cost.className = "item-tip-gold";
    cost.textContent = goldText;
    meta.append(cost);
  }
  if (meta.childNodes.length) head.append(meta);
  if (head.childNodes.length) tip.append(head);
}

function splitItemTipBody(text) {
  const blocks = String(text ?? "")
    .trim()
    .split(/\n{2,}/)
    .filter(Boolean);
  if (!blocks.length) return { stats: [], sections: [] };
  const firstLines = splitLines(blocks[0]);
  const stats = firstLines.length && firstLines.every(isStatLine) ? firstLines : [];
  const rest = stats.length ? blocks.slice(1) : blocks;
  return {
    stats,
    sections: rest.map(parseSection).filter((row) => row.heading || row.body),
  };
}

function parseSection(block) {
  const lines = block.split("\n");
  const first = (lines[0] ?? "").trim();
  if (lines.length > 1 && isPassiveName(first)) {
    return { heading: first, body: lines.slice(1).join("\n").trim() };
  }
  return { heading: null, body: block.trim() };
}

function isStatLine(line) {
  return STAT_LINE.test(line) && line.length <= 48 && !/[.!?]$/.test(line);
}

function isPassiveName(line) {
  return line.length > 0 && line.length <= 24 && !STAT_LINE.test(line) && !/[.!?]$/.test(line);
}

function splitLines(value) {
  return String(value)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

function hideTip() {
  activeHost = null;
  if (prefersReducedMotion()) {
    tip.classList.remove("open");
    return;
  }
  tip.classList.remove("open");
  window.clearTimeout(hideTimer);
  hideTimer = window.setTimeout(() => {
    if (!activeHost) tip.style.left = "";
  }, 180);
}

function placeTip(event) {
  const pad = 12;
  const x = event.clientX + 14;
  const y = event.clientY + 18;
  const width = tip.offsetWidth;
  const height = tip.offsetHeight;
  tip.style.left = `${Math.min(x, window.innerWidth - width - pad)}px`;
  tip.style.top = `${Math.min(y, window.innerHeight - height - pad)}px`;
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
