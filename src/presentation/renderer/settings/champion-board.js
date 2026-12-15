const tierList = document.querySelector("#tierList");
const detailPane = document.querySelector("#championDetail");
const search = document.querySelector("#championSearch");

const RARITY_COLUMNS = [
  ["silver", "실버"],
  ["gold", "골드"],
  ["prismatic", "프리즘"],
];

let selectedId = null;
let paintedDetailId = null;
let latestTiers = [];
let latestState = { home: {}, leagueConnected: false };
let paintedAt = "";
let paintedListKey = "";
let paintedHomeKey = "";
let requestSeq = 0;
let followedChampionId = null;

function paintBoard(state) {
  latestState = keepHydratedMatches(state, latestState);
  latestTiers = latestState.tiers ?? [];
  const nextList = listKey(latestTiers);
  if (nextList !== paintedListKey) {
    paintedListKey = nextList;
    renderList();
  }
  const stamp = state.snapshot?.syncedAt ?? "";
  if (stamp !== paintedAt) {
    paintedAt = stamp;
    if (stamp && selectedId != null) void openChampion(selectedId, false, true);
  }
  paintMeIfChanged(state);
  if (selectedMatchId != null) paintMatchIfChanged(state, selectedMatchId);
  else if (selectedId == null) paintHomeIfChanged(state);
}

function keepHydratedMatches(next, prev) {
  const prevRows = prev?.home?.matches;
  const nextRows = next?.home?.matches;
  if (!next?.home || !nextRows?.length || !prevRows?.length) return next;
  next.home.matches = nextRows.map((row) => {
    const old = prevRows.find((item) => item.gameId === row.gameId);
    if (old?.players?.length && !row.players?.length) {
      return { ...row, players: old.players };
    }
    return row;
  });
  return next;
}

function listKey(tiers) {
  return (tiers ?? [])
    .flatMap((group) => group.champions ?? [])
    .map((item) => `${item.id}:${item.grade}`)
    .join(",");
}

let listSwapSeq = 0;

function renderList(fromSearch) {
  const query = search.value;
  const existing = tierList.querySelectorAll(".champ-row");
  if (fromSearch && existing.length) {
    filterRows(query);
    return;
  }
  const html = latestTiers
    .flatMap((group) => group.champions)
    .map((item, index) => championRow(item, index + 1))
    .join("");
  const listWrap = document.querySelector(".list-wrap");
  const scroll = listWrap?.scrollTop ?? 0;
  const hadRows = existing.length > 0;
  const seq = ++listSwapSeq;
  const paint = () => {
    if (seq !== listSwapSeq) return;
    tierList.classList.remove("list-out", "list-in");
    tierList.innerHTML = html;
    filterRows(query);
    if (listWrap) listWrap.scrollTop = scroll;
    if (!hadRows || prefersReducedMotion()) return;
    restartAnim(tierList, "list-in");
  };
  if (!hadRows || prefersReducedMotion()) {
    paint();
    return;
  }
  restartAnim(tierList, "list-out");
  window.setTimeout(paint, 180);
}

function filterRows(query) {
  const revealed = [];
  for (const row of tierList.querySelectorAll(".champ-row")) {
    const show = rowMatches(row, query);
    const wasHidden = row.hidden;
    row.hidden = !show;
    row.classList.remove("row-in");
    if (show && wasHidden) revealed.push(row);
  }
  if (!query || revealed.length > 12) return;
  for (const row of revealed) row.classList.add("row-in");
}

function rowMatches(row, query) {
  if (!query) return true;
  const item = findChampion(Number(row.dataset.id));
  if (item) return championMatches(item, query);
  return matchesSearch(row.dataset.search || "", query);
}

function championMatches(item, query) {
  const haystack =
    item.searchText || [item.names?.ko, item.names?.en, item.key, choseong(item.names?.ko || "")].filter(Boolean).join("|");
  return matchesSearch(haystack, query);
}

function matchesSearch(searchText, query) {
  const needles = searchNeedles(query);
  if (!needles.length) return true;
  const tokens = String(searchText ?? "")
    .split("|")
    .map((token) => normalize(token))
    .filter(Boolean);
  return needles.some((needle) => matchTokens(tokens, needle));
}

function searchNeedles(query) {
  const found = new Set();
  const primary = normalize(query);
  if (primary) found.add(primary);
  const hangul = typeof qwertyToHangul === "function" ? qwertyToHangul(query) : "";
  if (hangul) found.add(normalize(hangul));
  const cho = typeof qwertyChoseong === "function" ? qwertyChoseong(query) : "";
  if (cho) found.add(normalize(cho));
  return [...found];
}

function matchTokens(tokens, needle) {
  if (isChoseongOnly(needle)) {
    return tokens.some((token) => isChoseongOnly(token) && token.includes(needle));
  }
  if (needle.length <= 2) {
    return tokens.some((token) => token.startsWith(needle));
  }
  return tokens.some((token) => token.includes(needle));
}

function isChoseongOnly(value) {
  if (!value) return false;
  for (const char of value) {
    const code = char.charCodeAt(0);
    const compat = code >= 0x3131 && code <= 0x314e;
    const lead = code >= 0x1100 && code <= 0x1112;
    if (!compat && !lead) return false;
  }
  return true;
}

function championRow(item, rank) {
  const active = item.id === selectedId ? " active" : "";
  return `<button type="button" class="champ-row${active}" data-id="${item.id}" data-search="${escapeHtml(item.searchText || "")}">
    <span class="rank">${rank}</span>
    <span class="champ-col">
      ${icon(item.iconUrl, item.names.ko, true)}
      <span class="name">${escapeHtml(item.names.ko)}</span>
    </span>
    ${gradeLetter(item.grade)}
  </button>`;
}

function showHome() {
  selectedId = null;
  selectedMatchId = null;
  paintedDetailId = null;
  paintedHomeKey = "";
  resetMatchPaint();
  highlight();
  highlightMatch();
  paintMeIfChanged(latestState);
  paintHomeIfChanged(latestState);
}

function paintHomeIfChanged(state) {
  const key = homeKey(state);
  if (key && key === paintedHomeKey && detailPane.querySelector("[data-home-root]")) return;
  paintedHomeKey = key;
  paintHome(state);
}

function homeKey(state) {
  if (document.documentElement.classList.contains("arena-on")) {
    const arena = state?.arena ?? {};
    return ["arena", arena.totalWins, arena.ownedChampions, arena.champions?.length].join("|");
  }
  const home = state?.home ?? {};
  return [state?.snapshot?.syncedAt, home.patch, home.patchLabel, home.sampleGames, home.metaChampions?.[0]?.id, home.metaAugments?.[0]?.id].join("|");
}

function openMatch(gameId) {
  if (selectedMatchId === gameId && document.querySelector("[data-match-root]")) {
    showHome();
    return;
  }
  selectedId = null;
  selectedMatchId = gameId;
  paintedDetailId = null;
  paintedHomeKey = "";
  highlight();
  highlightMatch(true);
  paintMatchIfChanged(latestState, gameId);
}

function followPlayingChampion(id) {
  const next = Number(id) > 0 ? Number(id) : null;
  if (next === followedChampionId) return;
  followedChampionId = next;
  if (!next || selectedId === next) return;
  void openChampion(next, false);
}

async function openChampion(id, toggleHome = true, force = false) {
  if (toggleHome && selectedId === id) {
    showHome();
    return;
  }
  if (!toggleHome && selectedId === id && !force) return;
  const seq = ++requestSeq;
  selectedId = id;
  selectedMatchId = null;
  resetMatchPaint();
  highlight();
  highlightMatch();
  const preview = findChampion(id);
  if (preview) paintDetail(fromList(preview), true);

  try {
    const detail = preferListIcon(await window.pengu.championDetail(id), preview);
    if (seq !== requestSeq) return;
    preloadIcons(collectIconUrls(detail));
    paintDetail(detail, false);
  } catch (error) {
    if (seq !== requestSeq) return;
    const message = error instanceof Error ? error.message : "불러오지 못했습니다.";
    if (preview) {
      paintDetail(fromList(preview), false, message);
    } else {
      detailPane.innerHTML = `<p class="empty">${escapeHtml(message)}</p>`;
    }
  }
}

function paintDetail(detail, loading, error) {
  const first = !detailPane.querySelector("[data-detail-root]");
  const switched = paintedDetailId != null && paintedDetailId !== selectedId;
  ensureDetailShell();
  const root = detailPane.querySelector("[data-detail-root]");
  const image = detailPane.querySelector(".hero-icon");
  setHeroIcon(image, detail.iconUrl, detail.name);
  detailPane.querySelector("h1").textContent = detail.name;
  const tier = detailPane.querySelector("[data-hero-tier]");
  if (tier) tier.innerHTML = gradeLetter(detail.grade);
  const meta = detailPane.querySelector("[data-hero-meta]");
  const body = detailPane.querySelector("[data-detail-body]");
  if (loading) {
    if (first || switched) {
      meta.replaceChildren();
      body.replaceChildren();
    }
  } else {
    meta.innerHTML = heroMetaHtml(detail);
    body.innerHTML = `${bodyHtml(detail)}${
      error ? `<p class="empty">${escapeHtml(error)}</p>` : ""
    }`;
    restartAnim(body, "body-in");
  }
  if (first) restartAnim(root, "detail-enter");
  else if (switched) restartAnim(detailPane.querySelector(".hero"), "hero-switch");
  paintedDetailId = selectedId;
}

function restartAnim(node, className) {
  if (!node) return;
  node.classList.remove("detail-enter", "hero-switch", "body-in", "row-in", "list-in", "list-out");
  void node.offsetWidth;
  node.classList.add(className);
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function ensureDetailShell() {
  if (detailPane.querySelector("[data-detail-root]")) return;
  detailPane.innerHTML = `
    <div data-detail-root>
      <div class="hero">
        <div class="hero-portrait">
          <img class="hero-icon" alt="" decoding="sync" />
          <span data-hero-tier></span>
        </div>
        <div>
          <h1></h1>
          <div class="hero-meta" data-hero-meta></div>
        </div>
      </div>
      <div data-detail-body></div>
    </div>
  `;
}

function setHeroIcon(image, url, name) {
  image.alt = name || "";
  if (!url) {
    image.removeAttribute("src");
    image.hidden = true;
    image.classList.remove("icon-wait", "icon-pop");
    return;
  }
  image.hidden = false;
  const cached = preloadIcon(url);
  if (image.getAttribute("src") === url) return;
  image.classList.remove("icon-pop");
  if (cached.complete && cached.naturalWidth) image.classList.remove("icon-wait");
  else image.classList.add("icon-wait");
  image.src = url;
}

function preferListIcon(detail, preview) {
  if (!preview?.iconUrl) return detail;
  return { ...detail, iconUrl: preview.iconUrl };
}

function highlight() {
  for (const row of tierList.querySelectorAll(".champ-row")) {
    row.classList.toggle("active", Number(row.dataset.id) === selectedId);
  }
}

function findChampion(id) {
  for (const group of latestTiers) {
    const hit = group.champions.find((item) => item.id === id);
    if (hit) return hit;
  }
  return null;
}

function fromList(item) {
  return {
    id: item.id,
    name: item.names.ko,
    title: item.title || "",
    iconUrl: item.iconUrl,
    roles: [],
    grade: item.grade,
    winRate: item.winRate,
    pickRate: item.pickRate,
    score: item.score ?? null,
    patch: "",
    augments: [],
    skillOrder: "",
    startingItems: [],
    coreItems: [],
    summoners: [],
    trios: [],
  };
}

function heroMetaHtml(detail) {
  const spells = (detail.summoners ?? [])
    .map((item) => icon(item.iconUrl, item.name))
    .filter(Boolean)
    .join("");
  const spellRow = spells ? `<span class="hero-spells">${spells}</span>` : "";
  return `${skillOrderHtml(detail)}${spellRow}`;
}

function skillOrderHtml(detail) {
  const keys = String(detail.skillOrder ?? "")
    .split(/\s*>\s*/)
    .map((key) => key.trim())
    .filter(Boolean);
  if (!keys.length) return "";
  const byKey = new Map((detail.skills ?? []).map((skill) => [String(skill.key).toUpperCase(), skill]));
  const arrow = `<span class="skill-arrow" aria-hidden="true"></span>`;
  return `<span class="hero-skill">${keys.map((key) => skillIconHtml(key, byKey.get(key.toUpperCase()))).join(arrow)}</span>`;
}

function skillIconHtml(key, skill) {
  const label = escapeHtml(key.toUpperCase());
  const img = icon(skill?.iconUrl, skill?.name || key);
  return `<span class="skill-icon">${img}<span class="skill-key">${label}</span></span>`;
}

function championRank(id) {
  const index = latestTiers.flatMap((group) => group.champions).findIndex((item) => item.id === id);
  return index >= 0 ? index + 1 : null;
}

function bodyHtml(detail) {
  const rank = championRank(detail.id);
  return `
    <dl class="stats">
      ${stat("순위", rank == null ? "-" : `${rank}위`)}
      ${stat("승률", pct(detail.winRate))}
      ${stat("픽률", pct(detail.pickRate, 2))}
      ${stat("표본", pickSample(detail))}
    </dl>
    ${augmentSections(detail)}
    ${itemBuildSections(detail)}
  `;
}

function itemBuildSections(detail) {
  const builds = (detail.itemBuilds ?? []).filter((row) => row.items?.length || Number.isFinite(row.winRate));
  if (builds.length) {
    const list = builds.map((build) => {
      const named = build.items.find((item) => item.id === build.id) || build.items[0];
      const title = (build.label === "AD 평타" ? "AD" : build.label) || (builds.length > 1 ? named?.name : "코어 아이템") || "코어 아이템";
      const rates = Number.isFinite(build.pickRate) && Number.isFinite(build.winRate)
        ? `<span class="build-rates"><span>승률 <b class="wr-${wrTone(build.winRate)}">${pct(build.winRate, 2)}</b></span><span>픽률 ${pct(build.pickRate, 2)}</span></span>`
        : "";
      const body = build.items.length
        ? `<div class="build-items">${build.items.map(buildIcon).join("")}</div>`
        : `<p class="build-empty">관측된 5~6템 조합 없음</p>`;
      return `<article class="build-block"><header class="build-head"><span class="build-label">${escapeHtml(title)}</span>${rates}</header>${body}</article>`;
    }).join("");
    return `<section class="section"><h2>아이템 빌드</h2><div class="build-panel">${list}</div></section>`;
  }
  return iconSection("코어 아이템", detail.coreItems);
}

function iconSection(title, items, note = "") {
  if (!items?.length && !note) return "";
  return `<section class="section"><h2>${escapeHtml(title)}</h2>${note ? `<small>${escapeHtml(note)}</small>` : ""}<div class="icons">${items.map(iconCard).join("")}</div></section>`;
}

function augmentSections(detail) {
  if (!detail.augments?.length) return "";
  return `<section class="section">
    <div class="rarity-grid">
      ${RARITY_COLUMNS.map(([rarity, title]) => {
        const rows = detail.augments
          .filter((row) => row.rarity === rarity)
          .slice()
          .sort(compareAugmentRows)
          .slice(0, 10);
        return `<div class="rarity-col ${rarity}">
          <h2>${title}</h2>
          <div class="aug-list">${rows.length ? rows.map(augmentRow).join("") : `<p class="empty">-</p>`}</div>
        </div>`;
      }).join("")}
    </div>
  </section>`;
}

function compareAugmentRows(left, right) {
  const scores = (right.score ?? Number.NEGATIVE_INFINITY) - (left.score ?? Number.NEGATIVE_INFINITY);
  if (scores !== 0) return scores;
  const wins = (right.winRate ?? Number.NEGATIVE_INFINITY) - (left.winRate ?? Number.NEGATIVE_INFINITY);
  if (wins !== 0) return wins;
  return (right.pickRate ?? Number.NEGATIVE_INFINITY) - (left.pickRate ?? Number.NEGATIVE_INFINITY);
}

function augmentRow(row) {
  return `<div class="aug-row"${namedHoverAttrs("augment", row)}>
    ${icon(row.iconUrl, row.name)}
    <span class="name">${escapeHtml(row.name)}</span>
    <span class="rates"><span>승률 ${pct(row.winRate)}</span><span>픽률 ${pct(row.pickRate, 2)}</span></span>
    ${gradeLetter(row.grade)}
  </div>`;
}

function wrTone(value) {
  if (value == null || !Number.isFinite(Number(value))) return "mid";
  if (value >= 52) return "high";
  if (value < 50) return "low";
  return "mid";
}

function buildIcon(item) {
  return `<div class="build-item"${namedHoverAttrs("item", item)}>${icon(item.iconUrl, item.name)}</div>`;
}

function iconCard(item) {
  return `<div class="icon-card"${namedHoverAttrs("item", item)}>${icon(item.iconUrl, item.name)}<span>${escapeHtml(item.name)}</span></div>`;
}

function pickSample(detail) {
  const games = latestState.snapshot?.games;
  const champ = latestState.snapshot?.champions?.find((row) => row.id === detail.id);
  const sample = typeof detail.sample === "number" ? detail.sample : champ?.sample;
  const n =
    typeof sample === "number" && Number.isFinite(sample) && sample >= 0
      ? Math.trunc(sample)
      : detail.pickRate == null || games == null || games <= 0
        ? null
        : Math.round((detail.pickRate / 100) * games);
  if (n == null || !Number.isFinite(n) || n < 0) return "-";
  return n.toLocaleString("ko-KR");
}

function stat(label, value) {
  return `<div class="stat"><dt>${label}</dt><dd>${value}</dd></div>`;
}

function icon(url, name, lazy = false) {
  if (!url) return "";
  const loading = lazy ? ' loading="lazy"' : "";
  return `<img src="${escapeHtml(url)}" alt="${escapeHtml(name)}" decoding="async"${loading} />`;
}

function pct(value, digits = 1) {
  return value == null ? "-" : `${Number(value).toFixed(digits)}%`;
}


const CHOSEONG = ["ㄱ", "ㄲ", "ㄴ", "ㄷ", "ㄸ", "ㄹ", "ㅁ", "ㅂ", "ㅃ", "ㅅ", "ㅆ", "ㅇ", "ㅈ", "ㅉ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"];
const LEADING_JAMO = "ᄀᄁᄂᄃᄄᄅᄆᄇᄈᄉᄊᄋᄌᄍᄎᄏᄐᄑᄒ";
const TRAILING_JAMO = "ᆨᆩᆪᆫᆬᆭᆮᆯᆰᆱᆲᆳᆴᆵᆶᆷᆸᆹᆺᆻᆼᆽᆾᆿᇀᇁᇂ";
const TRAILING_COMPAT = ["ㄱ", "ㄲ", "ㄳ", "ㄴ", "ㄵ", "ㄶ", "ㄷ", "ㄹ", "ㄺ", "ㄻ", "ㄼ", "ㄽ", "ㄾ", "ㄿ", "ㅀ", "ㅁ", "ㅂ", "ㅄ", "ㅅ", "ㅆ", "ㅇ", "ㅈ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"];

function choseong(value) {
  let result = "";
  for (const char of String(value ?? "")) {
    const lead = LEADING_JAMO.indexOf(char);
    if (lead >= 0) {
      result += CHOSEONG[lead];
      continue;
    }
    const code = char.charCodeAt(0) - 0xac00;
    if (code >= 0 && code <= 11171) {
      result += CHOSEONG[Math.floor(code / 588)] ?? "";
      continue;
    }
    const compat = toCompatJamo(char);
    if (CHOSEONG.includes(compat)) result += compat;
  }
  return result;
}

function toCompatJamo(value) {
  let result = "";
  for (const char of value) {
    const lead = LEADING_JAMO.indexOf(char);
    if (lead >= 0) {
      result += CHOSEONG[lead] ?? char;
      continue;
    }
    const trail = TRAILING_JAMO.indexOf(char);
    result += trail >= 0 ? (TRAILING_COMPAT[trail] ?? char) : char;
  }
  return result;
}

const JAMO_CLUSTERS = {
  ㄲ: "ㄱㄱ",
  ㄳ: "ㄱㅅ",
  ㄵ: "ㄴㅈ",
  ㄶ: "ㄴㅎ",
  ㄸ: "ㄷㄷ",
  ㄺ: "ㄹㄱ",
  ㄻ: "ㄹㅁ",
  ㄼ: "ㄹㅂ",
  ㄽ: "ㄹㅅ",
  ㄾ: "ㄹㅌ",
  ㄿ: "ㄹㅍ",
  ㅀ: "ㄹㅎ",
  ㅃ: "ㅂㅂ",
  ㅄ: "ㅂㅅ",
  ㅆ: "ㅅㅅ",
  ㅉ: "ㅈㅈ",
};

function expandJamoClusters(value) {
  return [...value].map((char) => JAMO_CLUSTERS[char] ?? char).join("");
}

function normalize(value) {
  return expandJamoClusters(toCompatJamo(String(value ?? "").normalize("NFKC").toLowerCase())).replace(
    /[\s"'`~!@#$%^&*()[\]{};:,.<>/?\\|_+=-]+/g,
    "",
  );
}

function tipAttr(text) {
  if (!text) return "";
  return ` data-tip="${escapeHtml(text).replace(/\n/g, "&#10;")}"`;
}

function itemHoverAttrs(item) {
  return namedHoverAttrs("item", item);
}

function namedHoverAttrs(kind, item) {
  const name = String(item?.name ?? "").trim();
  const description = String(item?.description ?? "").trim();
  if (!name && !description) return "";
  const parts = [`data-tip-kind="${kind}"`];
  if (name) parts.push(`data-tip-title="${escapeHtml(name)}"`);
  if (kind === "item") {
    const gold = Number(item?.gold);
    if (Number.isFinite(gold) && gold > 0) parts.push(`data-tip-gold="${Math.round(gold)}"`);
  }
  if (item?.iconUrl) parts.push(`data-tip-icon="${escapeHtml(item.iconUrl)}"`);
  parts.push(tipAttr(description || name).trim());
  return ` ${parts.join(" ")}`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

tierList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-id]");
  if (!button) return;
  void openChampion(Number(button.dataset.id));
});

detailPane.addEventListener("click", (event) => {
  const button = event.target.closest("[data-id]");
  if (!button) return;
  if (!detailPane.querySelector("[data-home-root], [data-match-root]")) return;
  void openChampion(Number(button.dataset.id));
});

document.querySelector("#mePane")?.addEventListener("click", (event) => {
  const match = event.target.closest("[data-game-id]");
  if (match) {
    openMatch(Number(match.dataset.gameId));
    return;
  }
  const button = event.target.closest("[data-id]");
  if (!button) return;
  void openChampion(Number(button.dataset.id));
});

document.querySelector("#homeBtn")?.addEventListener("click", () => {
  showHome();
});

search.addEventListener("input", () => renderList(true));

window.addEventListener("DOMContentLoaded", async () => {
  paintBoard(await window.pengu.getState());
  window.pengu.onState(paintBoard);
  window.pengu.onPlaying?.(followPlayingChampion);
});
