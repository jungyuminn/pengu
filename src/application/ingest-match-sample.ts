import { samplePatch, type MatchSample } from "../domain/collection-match";
import { parseMatchSample } from "./parse-match-sample";

export interface MatchIngestStore {
  addMatch(sample: MatchSample, patch: string): boolean;
}

export function ingestMatchSample(store: MatchIngestStore, raw: unknown): "added" | "duplicate" {
  const sample = parseMatchSample(raw);
  return store.addMatch(sample, samplePatch(sample, sample.gameId)) ? "added" : "duplicate";
}
