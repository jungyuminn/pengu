import { execSync } from "child_process";
import { app, globalShortcut, ipcMain } from "electron";

if (process.platform === "win32") {
  try {
    execSync("chcp 65001", { stdio: "ignore", windowsHide: true });
  } catch {
    /* ignore */
  }
}
import { dataRefreshLabel } from "../../application/data-refresh-label";
import { localStatsLabel } from "../../application/sync-progress";
import { resolveOverlay } from "../../application/resolve-overlay";
import { asThemeMode, windowBackground } from "../../domain/theme";
import type { OverlayView } from "../../domain/augment";
import { championTiers } from "../../application/champion-tiers";
import { buildArenaFeed } from "../../application/arena-feed";
import { buildHomeFeed, hydrateHomeMatch } from "../../application/home-feed";
import { matchStatsFit, type MatchFitPlayer } from "../../application/match-stats-fit";
import { CatchPersonalHistory } from "../../application/catch-personal-history";
import { personalHistoryMark } from "../../application/personal-history-mark";
import { playingChampionId } from "../../application/playing-champion";
import { inActiveMatch, leftActiveMatch } from "../../domain/match-session";
import { overlayLaneFor, type OverlayLane } from "../../domain/overlay-lane";
import { DEFAULT_PUBLISHED_STATS_URL } from "../../application/published-stats-url";
import { createComposition } from "./composition";
import { emptyOverlay, type UiState } from "./app-state";
import { registerWindowChrome } from "./window-chrome";
import { createSplashWindow, revealMainWindow, waitUntilReady } from "./splash";
import { OverlayHost } from "./overlay-host";
import { createSettingsWindow } from "./windows";
import {
  bindSettingsHideOnClose,
  createAppTray,
  destroyAppTray,
  showSettingsWindow,
  watchAppQuit,
} from "./app-tray";

app.setName("PenguGG");
app.setAppUserModelId("PenguGG");
app.commandLine.appendSwitch("enable-transparent-visuals");
app.commandLine.appendSwitch("enable-logging");

let overlayTimer: NodeJS.Timeout | undefined;
let lastMessage = "";
let stopScreen: (() => void) | undefined;
let settingsWindowRef: ReturnType<typeof createSettingsWindow> | undefined;

watchAppQuit();

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (settingsWindowRef) showSettingsWindow(settingsWindowRef);
  });
  void app.whenReady().then(async () => {
  const startedAt = Date.now();
  const splash = createSplashWindow();
  registerWindowChrome();
  const services = createComposition(app.getPath("userData"), DEFAULT_PUBLISHED_STATS_URL);
  stopScreen = () => services.screen.stop();
  void services.screen.warm();
  void services.augmentIcons.fetch();
  void services.augmentDescriptions.fetch();
  void services.itemIcons.fetch();
  void services.spellIcons.fetch();
  void services.gearNames.fetch();
  const bootSettings = await services.settings.read();
  const settingsWindow = createSettingsWindow(bootSettings.theme);
  settingsWindowRef = settingsWindow;
  bindSettingsHideOnClose(settingsWindow);
  const overlay = new OverlayHost();
  const settingsReady = waitUntilReady(settingsWindow);
  void overlay.ready();

  const pushState = async (message?: string): Promise<UiState> => {
    if (message !== undefined) lastMessage = message;
    const [settings, snapshot, session, profile, arenaProfile, augmentIcons, augmentTexts] = await Promise.all([
      services.settings.read(),
      services.cache.read(),
      services.league.readSession(),
      services.mayhemStore.readActive(),
      services.arenaStore.readActive(),
      services.augmentIcons.fetch(),
      services.augmentDescriptions.fetch(),
    ]);
    const feed = buildHomeFeed(snapshot, profile, augmentIcons, augmentTexts);
    const account = feed.account;
    const state: UiState = {
      settings,
      snapshot,
      overlay: emptyOverlay(),
      leagueConnected: Boolean(session),
      message: lastMessage,
      tiers: championTiers(snapshot?.champions ?? []),
      home: { ...feed, mmr: services.profileMmr.peek(account) ?? null },
      arena: buildArenaFeed(
        arenaProfile,
        snapshot?.champions ?? [],
        snapshot?.augments ?? [],
        augmentIcons,
        augmentTexts,
      ),
    };
    settingsWindow.webContents.send("pengu:state", state);
    if (account && services.profileMmr.needsRefresh(account)) {
      void services.profileMmr.refresh(account).then((changed) => {
        if (changed && !settingsWindow.isDestroyed()) void pushState();
      });
    }
    return state;
  };

  const pullMayhem = async (forceDeep = false): Promise<void> => {
    try {
      await services.syncMayhem.execute(forceDeep);
    } catch {
      return;
    }
  };

  const pullArena = async (forceDeep = false): Promise<void> => {
    try {
      await services.syncArena.execute(forceDeep);
    } catch {
      return;
    }
  };

  const refreshMayhem = async (forceDeep = false): Promise<void> => {
    await Promise.all([pullMayhem(forceDeep), pullArena(forceDeep)]);
    await pushState();
  };

  const historyMark = async (): Promise<string> => {
    const [mayhem, arena] = await Promise.all([
      services.mayhemStore.readActive(),
      services.arenaStore.readActive(),
    ]);
    return personalHistoryMark(mayhem, arena);
  };

  let catchLane: OverlayLane = "none";
  const catchHistory = new CatchPersonalHistory({
    mark: historyMark,
    pull: async () => {
      if (catchLane === "arena") await pullArena(false);
      else await pullMayhem(false);
    },
    onChanged: async () => {
      await pushState();
    },
  });

  const showOverlay = (view: OverlayView, enabled: boolean, force = false): Promise<void> =>
    overlay.show(view, enabled, force);

  const tick = async (): Promise<void> => {
    const settings = await services.settings.read();
    if (!settings.overlayEnabled) {
      await showOverlay(emptyOverlay(), false);
      await services.overlayCycle.syncChampSelectSpells();
      return;
    }
    await services.overlayWindowMode.ensure();
    const { view } = await services.overlayCycle.tick();
    await showOverlay(view, true);
  };

  let lastPlayingId: number | null | undefined;
  const pushPlayingChampion = async (): Promise<void> => {
    if (settingsWindow.isDestroyed()) return;
    const session = await services.league.readSession();
    const live =
      !session || session.phase === "InProgress" || session.phase === "GameStart"
        ? await services.liveGame.read()
        : null;
    const snapshot = await services.cache.read();
    const id = playingChampionId(session, live, snapshot?.champions ?? []);
    if (id === lastPlayingId) return;
    lastPlayingId = id;
    settingsWindow.webContents.send("pengu:playing", id);
  };

  const say = (message: string): void => {
    lastMessage = message;
    if (!settingsWindow.isDestroyed()) {
      settingsWindow.webContents.send("pengu:message", message);
    }
  };

  const runSync = async (deepMayhem = false): Promise<UiState> => {
    say(localStatsLabel());
    const published = services.publishLocal.execute().then(async () => {
      services.overlayCycle.forgetBuilds();
      return services.cache.read();
    });
    const history = Promise.all([pullMayhem(deepMayhem), pullArena(deepMayhem)]);
    const [snapshot] = await Promise.all([published, history]);
    if (!snapshot || snapshot.source !== "local") {
      return pushState("로컬 수집 통계를 적용하지 못했습니다.");
    }
    return pushState(dataRefreshLabel(snapshot.syncedAt, snapshot.patch, snapshot.games));
  };

  let syncGate = Promise.resolve();
  const requestSync = (deepMayhem = false): Promise<UiState> => {
    const started = syncGate.then(async () => {
      try {
        return await runSync(deepMayhem);
      } catch (error) {
        return pushState(error instanceof Error ? error.message : "통계 동기화에 실패했습니다.");
      }
    });
    syncGate = started.then(() => undefined, () => undefined);
    return started;
  };

  ipcMain.handle("pengu:get-state", () => pushState());
  ipcMain.handle("pengu:toggle-overlay", async (_event, overlayEnabled: boolean) => {
    const current = await services.settings.read();
    await services.settings.write({ ...current, overlayEnabled });
    if (!overlayEnabled) await showOverlay(emptyOverlay(), false);
    else await services.overlayWindowMode.ensure();
    return pushState(overlayEnabled ? "증강 오버레이를 켰습니다." : "증강 오버레이를 껐습니다.");
  });
  ipcMain.handle("pengu:set-theme", async (_event, theme: string) => {
    const current = await services.settings.read();
    const next = asThemeMode(theme);
    await services.settings.write({ ...current, theme: next });
    settingsWindow.setBackgroundColor(windowBackground(next));
    return pushState();
  });
  ipcMain.handle("pengu:champion-detail", async (_event, championId: number) => {
    return services.loadChampionDetail.execute(Number(championId));
  });
  ipcMain.handle("pengu:match", async (_event, gameId: number) => {
    const id = Number(gameId);
    const profile = await services.mayhemStore.readActive();
    const raw = profile?.matches.find((row) => row.gameId === id);
    if (!profile || !raw) return null;
    const [snapshot, augmentIcons, augmentTexts, itemIcons, spellIcons, gear] = await Promise.all([
      services.cache.read(),
      services.augmentIcons.fetch(),
      services.augmentDescriptions.fetch(),
      services.itemIcons.fetch(),
      services.spellIcons.fetch(),
      services.gearNames.fetch(),
    ]);
    return hydrateHomeMatch(
      raw,
      profile,
      snapshot,
      augmentIcons,
      augmentTexts,
      itemIcons,
      spellIcons,
      gear.itemById,
      gear.itemTextById,
      gear.itemGoldById,
    );
  });
  ipcMain.handle("pengu:match-fits", async (_event, players: MatchFitPlayer[]) => {
    const rows = Array.isArray(players) ? players : [];
    const ids = [...new Set(rows.map((row) => Number(row.championId)).filter((id) => id > 0))];
    const details = new Map(
      await Promise.all(
        ids.map(async (id) => [id, await services.loadChampionDetail.execute(id)] as const),
      ),
    );
    return matchStatsFit(rows, details);
  });
  ipcMain.handle("pengu:preview", async () => {
    const snapshot = await services.cache.read();
    const samples = snapshot?.augments.slice(0, 3).map((item) => item.names.ko) ?? [
      "벌이다!!!",
      "유레카",
      "탱크 엔진",
    ];
    const sampleChampion = snapshot?.champions[0]
      ? { name: snapshot.champions[0].names.ko, grade: snapshot.champions[0].grade }
      : { name: "탐 켄치", grade: "S" as const };
    const view = resolveOverlay(snapshot, sampleChampion, samples);
    await showOverlay(
      {
        ...view,
        visible: true,
        champion: view.champion ?? sampleChampion,
        cards: view.cards.length
          ? view.cards
          : samples.map((query, slot) => ({
              slot,
              query,
              augment: null,
              catalogRank: null,
              catalogTotal: null,
              advice: null,
            })),
      },
      true,
      true,
    );
    setTimeout(() => {
      void tick();
    }, 4000);
    return pushState("테스트 증강 오버레이를 4초 동안 띄웁니다.");
  });

  const boundToggle = globalShortcut.register("CommandOrControl+Shift+P", async () => {
    const current = await services.settings.read();
    await services.settings.write({ ...current, overlayEnabled: !current.overlayEnabled });
    await pushState();
  });
  if (!boundToggle) {
    lastMessage = "Ctrl+Shift+P 단축키를 등록하지 못했습니다.";
  }

  const bootSync = requestSync();
  await settingsReady;
  await pushState();
  await revealMainWindow(splash, settingsWindow, startedAt);
  createAppTray(settingsWindow);
  await bootSync;

  let homeTicks = 0;
  let tickBusy = false;
  let lastPhase: string | null | undefined;
  let lastPlayLane: OverlayLane = "none";
  void pushPlayingChampion();
  overlayTimer = setInterval(() => {
    if (tickBusy) return;
    tickBusy = true;
    void (async () => {
      try {
        await tick();
        homeTicks += 1;
        if (homeTicks % 3 === 1) await pushPlayingChampion();
        const session = await services.league.readSession();
        const phase = session?.phase ?? "None";
        if (inActiveMatch(phase)) {
          catchHistory.cancel();
          lastPlayLane = overlayLaneFor(session?.queueId, session?.gameMode);
        } else if (leftActiveMatch(lastPhase, phase) && lastPlayLane !== "none") {
          catchLane = lastPlayLane;
          void catchHistory.arm();
        }
        lastPhase = phase;
        if (homeTicks % 250 !== 0 || inActiveMatch(phase) || catchHistory.running) return;
        void refreshMayhem(false);
      } finally {
        tickBusy = false;
      }
    })();
  }, 120);
  });
}

app.on("will-quit", () => {
  globalShortcut.unregisterAll();
  stopScreen?.();
  destroyAppTray();
  if (overlayTimer) clearInterval(overlayTimer);
});

