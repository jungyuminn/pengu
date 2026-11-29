export interface MatchImporter {
  importNewMatches(sourceFile: string): { added: number; skipped: number };
}

export function mergeCollectedMatches(dest: MatchImporter, sourceFile: string) {
  return dest.importNewMatches(sourceFile);
}
