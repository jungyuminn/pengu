import { InvalidSample, samplePatch, type MatchSample, type SamplePlayer } from "../domain/collection-match";
import { observedRiotId } from "../domain/mmr-aliases";
import { profileIconId } from "../domain/profile-icon";

export function parseMatchSample(raw: unknown): MatchSample {
  if (!raw || typeof raw !== "object") throw new InvalidSample("game-shape");
  const row = raw as Record<string, unknown>;
  if (!Array.isArray(row.players)) throw new InvalidSample("player-count");
  const sample: MatchSample = {
    platform: typeof row.platform === "string" ? row.platform : "",
    gameId: Number(row.gameId),
    version: typeof row.version === "string" ? row.version : "",
    queueId: Number(row.queueId),
    mode: typeof row.mode === "string" ? row.mode : "",
    players: row.players.map(parsePlayer),
  };
  samplePatch(sample, sample.gameId);
  return sample;
}

function parsePlayer(raw: unknown): SamplePlayer {
  if (!raw || typeof raw !== "object") throw new InvalidSample("participant");
  const row = raw as Record<string, unknown>;
  const riotId = observedRiotId(row.riotId);
  const icon = profileIconId(row.profileIconId);
  return {
    participantId: Number(row.participantId),
    teamId: Number(row.teamId),
    championId: Number(row.championId),
    win: row.win === true,
    account: typeof row.account === "string" && row.account ? row.account : null,
    ...(riotId ? { riotId } : {}),
    ...(icon != null ? { profileIconId: icon } : {}),
    augments: slotList(row.augments, 6, "augment-slot"),
    items: slotList(row.items, 7, "item-slot"),
    spells: slotList(row.spells, 2, "spell-slot"),
  };
}

function slotList(raw: unknown, length: number, reason: string): (number | null)[] {
  if (!Array.isArray(raw) || raw.length !== length) throw new InvalidSample(reason);
  return raw.map((value) => {
    if (value === null) return null;
    const id = Number(value);
    if (!Number.isSafeInteger(id) || id <= 0) throw new InvalidSample(reason);
    return id;
  });
}
