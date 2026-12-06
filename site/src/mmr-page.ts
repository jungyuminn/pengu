import { displayRank, displayRange, t } from "./copy.js";
import { syncedLabel } from "./format.js";
import { localeTag, onLocaleChange } from "./locale.js";
import { fetchMmrIndex, findMmr, type MmrIndex } from "./mmr-data.js";
import { fetchChallenger, paintChallenger, type ChallengerRow } from "./mmr-challenger.js";
import { awaitMmrLookup } from "./mmr-poll.js";
import { createMmrSearch, type MmrState } from "./mmr-search.js";
import { isMmrSeason, latestMmrSeason, majorTier, mmrTiers, mmrTitle, tierForScore, type MmrApex } from "./mmr.js";

export function bindMmrPage() {
  const season = document.querySelector<HTMLSelectElement>("#mmrSeason")!;
  const title = document.querySelector<HTMLElement>("#mmrTitle")!;
  const form = document.querySelector<HTMLFormElement>("#mmrForm")!;
  const input = document.querySelector<HTMLInputElement>("#mmrId")!;
  const status = document.querySelector<HTMLElement>("#mmrStatus")!;
  const retry = document.querySelector<HTMLButtonElement>("#mmrRetry")!;
  const result = document.querySelector<HTMLElement>("#mmrResult")!;
  const legend = document.querySelector<HTMLElement>("#mmrLegend")!;
  const meta = document.querySelector<HTMLElement>("#mmrMeta")!;
  const ladder = document.querySelector<HTMLOListElement>("#mmrChallenger")!;
  const ladderTitle = document.querySelector<HTMLElement>("#mmrChallengerTitle")!;
  const tierRows = mmrTiers.map(() => {
    const row = document.createElement("div");
    row.append(document.createElement("dt"), document.createElement("dd"));
    return row;
  });
  legend.replaceChildren(...tierRows);
  let apex: MmrApex | undefined;
  let board: ChallengerRow[] | null = null;
  let lookedUp: string | null = null;
  let boardLoad: AbortController | null = null;
  let lastIndex: MmrIndex | null = null;
  let lastState: MmrState = { kind: "loading-index" };

  function numbers(): Intl.NumberFormat {
    return new Intl.NumberFormat(localeTag());
  }

  function paintLegend(): void {
    mmrTiers.forEach((tier, index) => {
      const label = tierRows[index].querySelector("dt");
      const value = tierRows[index].querySelector("dd");
      if (label) label.textContent = displayRank(tier.name);
      if (value) value.textContent = displayRange(tier.range);
    });
  }

  function paintMeta(index: MmrIndex): void {
    const number = numbers();
    meta.textContent = [
      index.ratedPlayers == null ? "" : t("mmr.metaPlayers", { n: number.format(index.ratedPlayers) }),
      index.games == null ? "" : t("mmr.metaGames", { n: number.format(index.games) }),
      syncedLabel(index.updatedAt),
    ].filter(Boolean).join(" · ");
  }

  function show(state: MmrState, relocalize = false): void {
    lastState = state;
    result.hidden = state.kind !== "found";
    retry.hidden = state.kind !== "error" && state.kind !== "unavailable" && state.kind !== "pending";
    input.setAttribute("aria-invalid", String(state.kind === "invalid"));
    input.setAttribute("aria-describedby", state.kind === "invalid" ? "mmrHint mmrStatus" : "mmrHint");
    tierRows.forEach((row) => row.classList.remove("mmr-current"));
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
        result.querySelector("#mmrPlayer")!.textContent = state.id;
        result.querySelector("#mmrScore")!.textContent = t("mmr.points", { n: number.format(score) });
        result.querySelector("#mmrTier")!.textContent = shownTier;
        result.querySelector("#mmrRecord")!.textContent = t("mmr.record", {
          wins: number.format(wins),
          losses: number.format(losses),
        });
        result.querySelector("#mmrGames")!.textContent = t("mmr.games", { n: number.format(games) });
        result.querySelector<HTMLElement>("#mmrCaution")!.hidden = games >= 10;
        const major = majorTier(tier);
        tierRows[mmrTiers.findIndex((entry) => entry.name === major)].classList.add("mmr-current");
        lookedUp = state.id;
        paintChallenger(ladder, ladderTitle, board, lookedUp);
        break;
      }
    }
    status.classList.toggle("mmr-sr-only", state.kind === "found");
  }

  const search = createMmrSearch(fetchMmrIndex, findMmr, awaitMmrLookup, show, (index) => {
    lastIndex = index;
    apex = index.apex;
    paintMeta(index);
    boardLoad?.abort();
    const load = boardLoad = new AbortController();
    board = null;
    paintChallenger(ladder, ladderTitle, null);
    void fetchChallenger(index, load.signal).then((rows) => {
      if (load.signal.aborted) return;
      board = rows;
      paintChallenger(ladder, ladderTitle, rows, lookedUp);
    }).catch(() => {
      if (!load.signal.aborted) paintChallenger(ladder, ladderTitle, []);
    });
  });
  season.value = String(latestMmrSeason);
  title.textContent = mmrTitle(latestMmrSeason);
  paintLegend();
  season.addEventListener("change", () => {
    const next = Number(season.value);
    if (!isMmrSeason(next)) return;
    title.textContent = mmrTitle(next);
    meta.textContent = "";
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
    const row = event.target;
    if (!(row instanceof HTMLButtonElement) || !row.value) return;
    input.value = row.value;
    void search.submit(row.value);
  });
  onLocaleChange(() => {
    const next = Number(season.value);
    if (isMmrSeason(next)) title.textContent = mmrTitle(next);
    paintLegend();
    if (lastIndex) paintMeta(lastIndex);
    show(lastState, true);
    if (lastState.kind !== "found") paintChallenger(ladder, ladderTitle, board, lookedUp);
  });
  return search;
}
