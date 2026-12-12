import path from "path";
import { OverlayCycle } from "../../application/overlay-cycle";
import { EnsureOverlayWindowMode } from "../../application/ensure-overlay-window-mode";
import { ApplyChampionSelectSpells } from "../../application/apply-champ-select-spells";
import { ChampionOverlayBuilds } from "../../application/champion-overlay-builds";
import { ChampionSpellPairs } from "../../application/champion-spell-pairs";
import { LoadChampionDetail } from "../../application/load-champion-detail";
import { LookupProfileMmr } from "../../application/lookup-profile-mmr";
import { PolishedChampionIconCache } from "../../application/polished-champion-icon-cache";
import { PreferLocalAugmentIcons } from "../../application/prefer-local-augment-icons";
import { DEFAULT_PUBLISHED_MMR_URL } from "../../application/published-mmr-url";
import { SyncArenaWins } from "../../application/sync-arena-wins";
import { SyncMayhemHistory } from "../../application/sync-mayhem-history";
import { BundledChampionIcons } from "../../infrastructure/champions/bundled-icons";
import { BundledAugmentDescriptions } from "../../infrastructure/augments/bundled-descriptions";
import { BundledAugmentIcons } from "../../infrastructure/augments/bundled-icons";
import { LiveCdragonAugmentIcons } from "../../infrastructure/cdragon/live-augment-icons";
import { BundledSkillIcons } from "../../infrastructure/skills/bundled-icons";
import { BundledItemIcons } from "../../infrastructure/items/bundled-icons";
import { BundledSpellIcons } from "../../infrastructure/spells/bundled-icons";
import { DDragonGearNames } from "../../infrastructure/ddragon/gear-names";
import { FileChampionDetailCache } from "../../infrastructure/cache/champion-detail-cache";
import { FileArenaWinsStore } from "../../infrastructure/cache/arena-wins-cache";
import { FileMayhemHistoryStore } from "../../infrastructure/cache/mayhem-history-cache";
import { FileStatsCache } from "../../infrastructure/cache/file-cache";
import { LcuChampSelectSpells } from "../../infrastructure/lcu/champ-select-spells";
import { LcuLeagueReader } from "../../infrastructure/lcu/client";
import { LcuArenaHistory } from "../../infrastructure/lcu/arena-history";
import { LcuMayhemHistory } from "../../infrastructure/lcu/mayhem-history";
import { LiveClientReader } from "../../infrastructure/live-client/client";
import { OcrScreenReader } from "../../infrastructure/ocr/screen-reader";
import { FileSettingsStore } from "../../infrastructure/settings/file-settings";
import { CombinedLeagueWindowModeStore } from "../../infrastructure/league/window-mode-store";
import { SpawnCollectorPublish } from "../../infrastructure/collection/spawn-collector-publish";
import { HttpPublishedMmr } from "../../infrastructure/mmr/published-mmr-http";
import { createHuntLogger } from "./hunt-log";
import { PreferRemoteStats } from "./prefer-remote-stats";

export function createComposition(userData: string, remoteStatsUrl?: string) {
  const championPortraits = new BundledChampionIcons();
  const fileCache = new FileStatsCache(path.join(userData, "stats.json"));
  const cache = new PolishedChampionIconCache(fileCache, championPortraits);
  const championDetails = new FileChampionDetailCache(path.join(userData, "champions"));
  const mayhemStore = new FileMayhemHistoryStore(path.join(userData, "mayhem"));
  const syncMayhem = new SyncMayhemHistory(new LcuMayhemHistory(), mayhemStore);
  const arenaStore = new FileArenaWinsStore(path.join(userData, "arena"));
  const syncArena = new SyncArenaWins(new LcuArenaHistory(), arenaStore);
  const settings = new FileSettingsStore(path.join(userData, "settings.json"));
  const league = new LcuLeagueReader();
  const huntLog = createHuntLogger(userData);
  const screen = new OcrScreenReader(path.join(userData, "ocr-models"));
  const liveGame = new LiveClientReader();
  const gearNames = new DDragonGearNames();
  const augmentIcons = new PreferLocalAugmentIcons(new BundledAugmentIcons(), new LiveCdragonAugmentIcons());
  const augmentDescriptions = new BundledAugmentDescriptions();
  const skillIcons = new BundledSkillIcons();
  const spellIcons = new BundledSpellIcons();
  const itemIcons = new BundledItemIcons();
  const loadChampionDetail = new LoadChampionDetail(
    championDetails,
    cache,
    gearNames,
    augmentIcons,
    skillIcons,
    spellIcons,
    itemIcons,
    augmentDescriptions,
  );

  return {
    cache,
    settings,
    league,
    mayhemStore,
    syncMayhem,
    arenaStore,
    syncArena,
    screen,
    overlayCycle: new OverlayCycle(
      cache,
      league,
      screen,
      liveGame,
      new ChampionOverlayBuilds(loadChampionDetail),
      huntLog,
      new ApplyChampionSelectSpells(new ChampionSpellPairs(loadChampionDetail), new LcuChampSelectSpells()),
    ),
    overlayWindowMode: new EnsureOverlayWindowMode(new CombinedLeagueWindowModeStore(), huntLog),
    liveGame,
    gearNames,
    augmentIcons,
    augmentDescriptions,
    itemIcons,
    spellIcons,
    loadChampionDetail,
    profileMmr: new LookupProfileMmr(new HttpPublishedMmr(DEFAULT_PUBLISHED_MMR_URL)),
    publishLocal: new PreferRemoteStats(
      settings,
      new SpawnCollectorPublish(
        path.join(__dirname, "../../collector/index.js"),
        userData,
        () => {
          fileCache.invalidate();
          championDetails.forget();
        },
      ),
      fileCache,
      championDetails,
      () => {
        fileCache.invalidate();
        championDetails.forget();
      },
      remoteStatsUrl,
    ),
  };
}
