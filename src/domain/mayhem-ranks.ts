export const MASTER_FLOOR = 2100;
export const CHALLENGER_SIZE = 300;
export const GRANDMASTER_SIZE = 1000;

export interface MmrApex {
  challenger: number;
  grandmaster: number;
}

const divisions = ["IV", "III", "II", "I"] as const;
const bands = [
  ["아이언", 1050, 1200], ["브론즈", 1200, 1350], ["실버", 1350, 1500], ["골드", 1500, 1650],
  ["플래티넘", 1650, 1800], ["에메랄드", 1800, 1950], ["다이아몬드", 1950, 2100],
] as const;

function withDivision(name: string, score: number, min: number, max: number): string {
  const clamped = Math.min(max - 1, Math.max(min, score));
  return `${name} ${divisions[Math.min(3, Math.floor((clamped - min) / (max - min) * 4))]}`;
}

export function tierForScore(score: number, apex?: MmrApex | null): string {
  if (apex) {
    if (score >= apex.challenger) return "챌린저";
    if (score >= apex.grandmaster) return "그랜드마스터";
    if (score >= MASTER_FLOOR) return "마스터";
  } else if (score >= 2400) return "챌린저";
  else if (score >= 2250) return "그랜드마스터";
  else if (score >= MASTER_FLOOR) return "마스터";
  for (let i = bands.length - 1; i >= 1; i--) {
    if (score >= bands[i][1]) return withDivision(bands[i][0], score, bands[i][1], bands[i][2]);
  }
  return withDivision("아이언", score, bands[0][1], bands[0][2]);
}
