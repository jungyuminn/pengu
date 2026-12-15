import { displayRank, displayRange, t } from "./copy.js";
import { localeTag, onLocaleChange } from "./locale.js";
import { fetchMmrIndex, findMmr } from "./mmr-data.js";
import {
  challengerPageCount, challengerPageForRank, fetchChallenger, fillRankMark, paintChallenger, paintChallengerPager,
  type ChallengerRow,
} from "./mmr-ladder.js";
import { reducedLadderMotion, resetLadderSlide, slideLadderPage } from "./mmr-ladder-slide.js";
import { awaitMmrLookup } from "./mmr-poll.js";
import { createMmrSearch, type MmrState } from "./mmr-search.js";
import {
  isMmrSeason, latestMmrSeason, majorTier, mmrTiers, mmrTitle, normalizeRiotId, profileIconUrl,
  tierForScore, type MmrApex,
} from "./mmr.js";

export function bindMmrPage() {
  const season = document.querySelector<HTMLSelectElement>("#mmrSeason")!;
  const title = document.querySelector<HTMLElement>("#mmrTitle")!;
  const form = document.querySelector<HTMLFormElement>("#mmrForm")!;
  const input = document.querySelector<HTMLInputElement>("#mmrId")!;
  const status = document.querySelector<HTMLElement>("#mmrStatus")!;
  const retry = document.querySelector<HTMLButtonElement>("#mmrRetry")!;
  const result = document.querySelector<HTMLElement>("#mmrResult")!;
  const legend = document.querySelector<HTMLElement>("#mmrLegend")!;
  const ladder = document.querySelector<HTMLOListElement>("#mmrChallenger")!;
  const ladderView = document.querySelector<HTMLElement>("#mmrLadderView")!;
  const ladderTitle = document.querySelector<HTMLElement>("#mmrChallengerTitle")!;
  const pager = document.querySelector<HTMLElement>("#mmrPager")!;
  const tierRows = mmrTiers.map(() => {
    const row = document.createElement("div");
    row.append(document.createElement("dt"), document.createElement("dd"));
    return row;
  });
  legend.replaceChildren(...tierRows);
  let apex: MmrApex | undefined;
  let board: ChallengerRow[] | null = null;
  let lookedUp: string | null = null;
  let ladderPage = 1;
  let paintedPage = 0;
  let slide: { stop: () => void } | undefined;
  let boardLoad: AbortController | null = null;
  let hideResult: number | undefined;
  let lastState: MmrState = { kind: "loading-index" };

  function numbers(): Intl.NumberFormat {
    return new Intl.NumberFormat(localeTag());
  }

  function paintLegend(): void {
    mmrTiers.forEach((tier, index) => {
      const label = tierRows[index].querySelector("dt");
      const value = tierRows[index].querySelector("dd");
      if (label) fillRankMark(label, tier.name);
      if (value) value.textContent = displayRange(tier.range);
    });
  }

  function fillSummonerIcon(id?: number): void {
    const img = result.querySelector<HTMLImageElement>("#mmrIcon")!;
    const url = profileIconUrl(id);
    img.onerror = null;
    img.removeAttribute("src");
    img.hidden = !url;
    if (!url) return;
    img.onerror = () => { img.hidden = true; };
    img.src = url;
  }

  function stopLadderSwap(): void {
    slide?.stop();
    slide = undefined;
    resetLadderSlide(ladderView, ladder);
  }

  function showLadder(page: number): void {
    paintChallenger(ladder, ladderTitle, board, lookedUp, page);
    ladder.scrollTop = 0;
    paintedPage = board ? page : 0;
  }

  function highlightLadder(): void {
    const key = lookedUp ? normalizeRiotId(lookedUp) : null;
    ladder.querySelectorAll(":scope > li").forEach((item) => {
      const button = item.querySelector(":scope > button");
      item.classList.toggle(
        "mmr-current",
        Boolean(key && button instanceof HTMLButtonElement && normalizeRiotId(button.value) === key),
      );
    });
  }

  function swapLadder(from: number, to: number): void {
    slide?.stop();
    paintedPage = to;
    slide = slideLadderPage(ladderView, ladder, to > from ? 1 : -1, () => {
      paintChallenger(ladder, ladderTitle, board, lookedUp, to);
    });
  }

  function renderLadder(follow = false, animate = false): void {
    if (follow && board && lookedUp) {
      const key = normalizeRiotId(lookedUp);
      const hit = board.find(row => row.id && normalizeRiotId(row.id) === key);
      if (hit) ladderPage = challengerPageForRank(hit.rank);
    }
    if (board) {
      const pages = challengerPageCount(board.length);
      ladderPage = Math.min(Math.max(1, ladderPage), pages);
      paintChallengerPager(pager, ladderPage, pages);
      const from = paintedPage;
      if (animate && from >= 1 && from !== ladderPage && !reducedLadderMotion()) {
        swapLadder(from, ladderPage);
        return;
      }
      if (animate && from === ladderPage && from >= 1) {
        highlightLadder();
        return;
      }
      stopLadderSwap();
      showLadder(ladderPage);
      return;
    }
    stopLadderSwap();
    paintChallenger(ladder, ladderTitle, board, lookedUp, 1);
    paintChallengerPager(pager, 1, 0);
    paintedPage = 0;
  }

  function setResultOpen(open: boolean, refresh = false): void {
    window.clearTimeout(hideResult);
    if (!open) {
      result.classList.remove("is-open", "is-refresh");
      if (reducedLadderMotion() || result.hidden) {
        result.hidden = true;
        return;
      }
      hideResult = window.setTimeout(() => {
        if (!result.classList.contains("is-open")) result.hidden = true;
      }, 420);
      return;
    }
    const wasOpen = result.classList.contains("is-open");
    result.hidden = false;
    if (!wasOpen) {
      void result.offsetWidth;
      result.classList.add("is-open");
      return;
    }
    if (!refresh || reducedLadderMotion()) return;
    result.classList.remove("is-refresh");
    void result.offsetWidth;
    result.classList.add("is-refresh");
  }

  function show(state: MmrState, relocalize = false): void {
    lastState = state;
    form.classList.toggle("is-busy", state.kind === "searching");
    form.setAttribute("aria-busy", String(state.kind === "searching"));
    if (state.kind !== "found" && state.kind !== "searching") setResultOpen(false);
    retry.hidden = state.kind !== "error" && state.kind !== "unavailable" && state.kind !== "pending";
    input.setAttribute("aria-invalid", String(state.kind === "invalid"));
    if (state.kind === "invalid") input.setAttribute("aria-describedby", "mmrStatus");
    else input.removeAttribute("aria-describedby");
    if (state.kind !== "searching") {
      tierRows.forEach((row) => row.classList.remove("mmr-current"));
    }
    const number = numbers();
    switch (state.kind) {
      case "loading-index":
        status.textContent = t("mmr.loading");
        break;
      case "ready":
        status.textContent = "";
        break;
      case "invalid":
        status.textContent = t("mmr.invalid");
        if (!relocalize) input.focus();
        break;
      case "empty":
        status.textContent = t("mmr.empty");
        break;
      case "searching":
        status.textContent = t("mmr.searching", { id: state.id });
        break;
      case "missing":
        status.textContent = t("mmr.missing", { id: state.id });
        break;
      case "pending":
        status.textContent = t("mmr.pending", { id: state.id });
        break;
      case "unavailable":
        status.textContent = t("mmr.unavailable");
        break;
      case "error":
        status.textContent = state.id ? t("mmr.errorNamed", { id: state.id }) : t("mmr.error");
        break;
      case "found": {
        const { score, games, wins } = state.record;
        const tier = tierForScore(score, apex);
        const shownTier = displayRank(tier);
        const losses = games - wins;
        status.textContent = t("mmr.found", {
          id: state.id,
          score: number.format(score),
          tier: shownTier,
          wins,
          losses,
        });
        fillSummonerIcon(state.record.profileIconId);
        result.querySelector("#mmrPlayer")!.textContent = state.id;
        result.querySelector("#mmrScore")!.textContent = t("mmr.points", { n: number.format(score) });
        fillRankMark(result.querySelector("#mmrTier")!, tier);
        result.querySelector("#mmrRecord")!.textContent = t("mmr.record", {
          wins: number.format(wins),
          losses: number.format(losses),
        });
        result.querySelector<HTMLElement>("#mmrCaution")!.hidden = games >= 10;
        const major = majorTier(tier);
        tierRows[mmrTiers.findIndex((entry) => entry.name === major)].classList.add("mmr-current");
        lookedUp = state.id;
        renderLadder(true, !relocalize);
        setResultOpen(true, !relocalize);
        break;
      }
    }
    status.classList.toggle("mmr-sr-only", state.kind === "found" || state.kind === "searching");
  }

  const search = createMmrSearch(fetchMmrIndex, findMmr, awaitMmrLookup, show, (index) => {
    apex = index.apex;
    boardLoad?.abort();
    const load = boardLoad = new AbortController();
    board = null;
    ladderPage = 1;
    renderLadder();
    void fetchChallenger(index, load.signal).then((rows) => {
      if (load.signal.aborted) return;
      board = rows;
      renderLadder(true);
    }).catch(() => {
      if (!load.signal.aborted) {
        board = [];
        renderLadder();
      }
    });
  });
  season.value = String(latestMmrSeason);
  title.textContent = mmrTitle(latestMmrSeason);
  paintLegend();
  season.addEventListener("change", () => {
    const next = Number(season.value);
    if (!isMmrSeason(next)) return;
    title.textContent = mmrTitle(next);
    void search.selectSeason(next);
  });
  input.addEventListener("input", () => { void search.edit(); });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void search.submit(input.value);
  });
  retry.addEventListener("click", () => {
    input.focus();
    void search.retry();
  });
  ladder.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const row = target.closest("button");
    if (!(row instanceof HTMLButtonElement) || !row.value) return;
    row.classList.remove("is-bounce");
    void row.offsetWidth;
    row.classList.add("is-bounce");
    input.value = row.value;
    void search.submit(row.value);
  });
  pager.addEventListener("click", (event) => {
    const button = event.target;
    if (!(button instanceof HTMLButtonElement) || !button.dataset.page) return;
    const next = Number(button.dataset.page);
    if (!Number.isInteger(next)) return;
    ladderPage = next;
    renderLadder(false, true);
  });
  onLocaleChange(() => {
    const next = Number(season.value);
    if (isMmrSeason(next)) title.textContent = mmrTitle(next);
    paintLegend();
    show(lastState, true);
    if (lastState.kind !== "found") renderLadder();
  });
  return search;
}
