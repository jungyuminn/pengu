import type { ChampSelectSpellWriter } from "../../application/apply-champ-select-spells";
import { readLockfile, type Lockfile } from "./lockfile";
import { lcuRequest } from "./request";

const SESSION = "/lol-champ-select/v1/session";
const PATH = "/lol-champ-select/v1/session/my-selection";
const TIMEOUT_MS = 4_000;

interface ChampSelectPlayer {
  cellId?: number;
  spell1Id?: number;
  spell2Id?: number;
  selectedSkinId?: number;
  wardSkinId?: number;
}

interface ChampSelectLive {
  localPlayerCellId?: number;
  myTeam?: ChampSelectPlayer[];
}

export class LcuChampSelectSpells implements ChampSelectSpellWriter {
  constructor(
    private readonly send: typeof lcuRequest = lcuRequest,
    private readonly lock: () => Promise<Lockfile | null> = readLockfile,
  ) {}

  async setSpells(spell1Id: number, spell2Id: number): Promise<boolean> {
    const lockfile = await this.lock();
    if (!lockfile) return false;
    try {
      const me = await this.localPlayer(lockfile);
      if (sameSpells(me, spell1Id, spell2Id)) return true;
      await this.send(lockfile, PATH, {
        method: "PATCH",
        timeoutMs: TIMEOUT_MS,
        body: selectionBody(spell1Id, spell2Id, me),
      });
      const next = await this.localPlayer(lockfile);
      if (!spellIdsOf(next)) return true;
      return sameSpells(next, spell1Id, spell2Id);
    } catch {
      return false;
    }
  }

  private async localPlayer(lockfile: Lockfile): Promise<ChampSelectPlayer | undefined> {
    const session = await this.send<ChampSelectLive>(lockfile, SESSION, { timeoutMs: TIMEOUT_MS });
    return session?.myTeam?.find((player) => player.cellId === session.localPlayerCellId);
  }
}

function selectionBody(spell1Id: number, spell2Id: number, me: ChampSelectPlayer | undefined) {
  return {
    spell1Id,
    spell2Id,
    ...(typeof me?.selectedSkinId === "number" ? { selectedSkinId: me.selectedSkinId } : {}),
    ...(typeof me?.wardSkinId === "number" ? { wardSkinId: me.wardSkinId } : {}),
  };
}

function spellIdsOf(player: ChampSelectPlayer | undefined): [number, number] | null {
  const left = Number(player?.spell1Id);
  const right = Number(player?.spell2Id);
  if (!Number.isFinite(left) || left <= 0 || !Number.isFinite(right) || right <= 0) return null;
  return [left, right];
}

function sameSpells(player: ChampSelectPlayer | undefined, spell1Id: number, spell2Id: number): boolean {
  const ids = spellIdsOf(player);
  if (!ids) return false;
  return (ids[0] === spell1Id && ids[1] === spell2Id) || (ids[0] === spell2Id && ids[1] === spell1Id);
}
