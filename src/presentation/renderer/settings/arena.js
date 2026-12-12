let paintedArenaKey = "";
let paintedArenaHomeKey = "";

function paintArena(state) {
  const pane = document.querySelector("#arenaPane");
  if (!pane) return;
  const arena = state?.arena ?? {};
  const key = arenaHistoryKey(state);
  if (key && key === paintedArenaKey && pane.querySelector("[data-arena-root]")) return;
  paintedArenaKey = key;
  const connected = Boolean(state?.leagueConnected);
  const root = pane.querySelector("[data-arena-root]");
  const account = `${arena.account?.gameName ?? ""}#${arena.account?.tagLine ?? ""}`;
  if (root && root.dataset.account === account && typeof syncKeyedRows === "function") {
    patchArenaRoot(root, arena, connected);
    return;
  }
  pane.innerHTML = `<div class="me" data-arena-root data-account="${escapeHtml(account)}">${arenaHistoryHtml(arena, connected)}</div>`;
}

function patchArenaRoot(root, arena, connected) {
  const copy = root.querySelector(".me-copy");
  if (copy) {
    const stats = copy.querySelector(".me-stats");
    const html = arenaStatsHtml(arena);
    if (html) {
      const node = typeof htmlToNode === "function" ? htmlToNode(html) : null;
      if (node && stats) stats.replaceWith(node);
      else if (node) copy.appendChild(node);
    } else stats?.remove();
  }
  syncArenaStreak(root, arena.matches);
  if (arena.games) root.querySelector(".empty")?.remove();
  if (connected || arena.games) root.querySelector(".note")?.remove();
  if (!arena.matches?.length) {
    root.querySelector(".match-list")?.remove();
    return;
  }
  const list = typeof ensureList === "function" ? ensureList(root, ".match-list", "match-list") : root.querySelector(".match-list");
  if (!list) return;
  syncKeyedRows(list, arena.matches, arenaMatchRow, {
    attr: "matchId",
    stampOf: arenaStamp,
  });
}

function syncArenaStreak(root, matches) {
  const head = root.querySelector(".me-head");
  if (!head) return;
  if (!matches?.length) {
    head.querySelector(".streak")?.remove();
    return;
  }
  const streak =
    typeof ensureList === "function" ? ensureList(head, ".streak", "streak") : head.querySelector(".streak");
  if (!streak) return;
  streak.setAttribute("aria-label", "최근 아레나");
  syncKeyedRows(streak, matches.slice(0, 20), arenaStreakMark, {
    attr: "matchId",
    selector: ".streak-mark",
    enterClass: "streak-in",
    stampOf: (row) => `${row.gameId}:${row.placement}:${row.first ? 1 : 0}`,
  });
}

function arenaStamp(row) {
  return [
    row.gameId,
    row.placement,
    row.kills,
    row.deaths,
    row.assists,
    row.augments?.length ?? 0,
  ].join(":");
}

function paintArenaHome(state) {
  const pane = document.querySelector("#championDetail");
  if (!pane) return;
  const arena = state?.arena ?? {};
  const key = arenaHomeKey(state);
  const first = !pane.querySelector("[data-arena-home]");
  if (key && key === paintedArenaHomeKey && pane.querySelector("[data-arena-home]")) return;
  paintedArenaHomeKey = key;
  pane.innerHTML = `<div class="home arena-home" data-home-root data-arena-home>${arenaHomeHtml(arena)}</div>`;
  if (!first) restartAnim(pane.querySelector("[data-arena-home]"), "detail-enter");
}

function arenaHistoryKey(state) {
  const arena = state?.arena ?? {};
  const last = arena.matches?.[0];
  return [
    arena.account?.gameName,
    arena.games,
    arena.totalWins,
    last?.gameId,
    last?.placement,
    last?.augments?.length,
    state?.leagueConnected ? 1 : 0,
  ].join("|");
}

function arenaHomeKey(state) {
  const arena = state?.arena ?? {};
  return [arena.totalWins, arena.ownedChampions, arena.champions?.length].join("|");
}

function arenaHistoryHtml(arena, connected) {
  const title = arena.account?.gameName
    ? `${arena.account.gameName}${arena.account.tagLine ? `#${arena.account.tagLine}` : ""}`
    : "내 아레나";
  const games = Number(arena.games) || 0;
  const note =
    connected || games ? "" : `<p class="note">롤에 로그인하면 최근 아레나를 가져옵니다.</p>`;
  const empty = games
    ? ""
    : `<p class="empty">${connected ? "최근 아레나 전적이 없습니다." : "롤이 꺼져 있으면 전적을 새로 가져올 수 없습니다."}</p>`;
  return `
    <header class="me-head">
      <div class="me-id">
        ${typeof profileMark === "function" ? profileMark(arena.account?.iconUrl, title) : ""}
        <div class="me-copy">
          <h2>${escapeHtml(title)}</h2>
          ${arenaStatsHtml(arena)}
        </div>
      </div>
      ${arenaStreakHtml(arena.matches)}
      ${note}
    </header>
    ${empty}
    ${arena.matches?.length ? `<div class="match-list">${arena.matches.map(arenaMatchRow).join("")}</div>` : ""}
  `;
}

function arenaStatsHtml(arena) {
  const games = Number(arena.games) || 0;
  const wins = Number(arena.totalWins) || 0;
  if (!games && !wins) return "";
  const kda = arena.kda ? ` · KDA ${typeof kdaRatioHtml === "function" ? kdaRatioHtml(arena.kda) : escapeHtml(arena.kda)}` : "";
  return `<div class="me-stats"><p class="me-meta">${games}전 ${wins}우승${kda}</p></div>`;
}

function arenaStreakHtml(matches) {
  if (!matches?.length) return "";
  return `<div class="streak" aria-label="최근 아레나">${matches.slice(0, 20).map(arenaStreakMark).join("")}</div>`;
}

function arenaStreakMark(row, index) {
  const first = Boolean(row.first);
  return `<button type="button" class="streak-mark ${first ? "win" : "loss"}" style="--i:${index}" data-match-id="${Number(row.gameId) || 0}" data-id="${Number(row.championId) || 0}" data-stamp="${Number(row.gameId) || 0}:${Number(row.placement) || 0}:${first ? 1 : 0}" title="${first ? "1등" : `${Number(row.placement) || "?"}등`}"><span>${first ? "1" : Number(row.placement) || ""}</span></button>`;
}

function arenaMatchRow(row, index) {
  const name = escapeHtml(row.championName || `#${row.championId}`);
  const first = Boolean(row.first);
  const place = Number(row.placement) || 0;
  const kda = typeof kdaRatioHtml === "function" ? kdaRatioHtml(row.kda) : escapeHtml(row.kda || "");
  const augs = (row.augments ?? [])
    .map((item) => (typeof matchAugment === "function" ? matchAugment(item) : typeof icon === "function" ? icon(item.iconUrl, item.name, true) : ""))
    .filter(Boolean)
    .join("");
  const champ = (typeof icon === "function" && icon(row.championIconUrl, row.championName, true)) || `<span class="champ-slot" aria-hidden="true"></span>`;
  return `<button type="button" class="match-row ${first ? "win" : "loss"}${augs ? " has-augs" : ""}" style="--i:${index}" data-match-id="${Number(row.gameId) || 0}" data-id="${Number(row.championId) || 0}" data-stamp="${arenaStamp(row)}">
    <span class="row-hit">
      <span class="match-bar" aria-hidden="true"></span>
      ${champ}
      <span class="who">
        <span class="name"><span class="name-text">${name}</span></span>
        <span class="kda">${Number(row.kills) || 0}/${Number(row.deaths) || 0}/${Number(row.assists) || 0}${kda}</span>
      </span>
      <span class="result">${place ? `${place}등` : "아레나"}</span>
      ${augs ? `<span class="match-augs">${augs}</span>` : ""}
    </span>
  </button>`;
}

function arenaHomeHtml(arena) {
  const total = Number(arena.totalWins) || 0;
  const owned = Number(arena.ownedChampions) || 0;
  const champs = arena.champions ?? [];
  const roster = champs.length;
  return `
    <header class="home-head">
      <p class="home-patch">아레나 우승</p>
      <h1>${roster ? `${owned}/${roster}챔피언` : "우승 도감"}</h1>
      <p class="arena-home-meta">${total ? `${total}회 1등` : "1등한 챔피언이 여기 켜집니다."}</p>
    </header>
    ${roster ? `<div class="arena-grid">${champs.map(arenaCard).join("")}</div>` : `<p class="empty">챔피언 목록을 아직 받지 못했습니다.</p>`}
  `;
}

function arenaCard(row) {
  const wins = Number(row.wins) || 0;
  const name = escapeHtml(row.name || `#${row.id}`);
  const mark = wins > 1 ? `<span class="wins">${wins}</span>` : "";
  return `<button type="button" class="arena-card${wins ? " is-won" : " is-empty"}" data-id="${Number(row.id) || 0}" title="${name}${wins ? ` ${wins}승` : ""}">
    ${typeof icon === "function" ? icon(row.iconUrl, row.name, true) : ""}
    ${mark}
  </button>`;
}

window.pengu?.onState?.(paintArena);
window.addEventListener("DOMContentLoaded", async () => {
  paintArena(await window.pengu.getState());
});
