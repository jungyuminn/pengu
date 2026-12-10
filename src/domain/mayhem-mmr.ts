// A local win/loss estimate for Mayhem, not Riot's matchmaking rating.
const MU = 25;
const INITIAL_VARIANCE = (25 / 3) ** 2;
const BETA_SQUARED = (25 / 6) ** 2;
const TAU_SQUARED = (25 / 300) ** 2;
const SIDE = 5, PLAYERS = 2 * SIDE;

export interface MmrPlayer {
  participant: number;
  team: number;
  win: number; // A decisive result is exactly 0 or 1.
  account: string | null;
}

export interface MmrRating { score: number; games: number; wins: number }
export interface MmrSkill { mu: number; variance: number; games: number; wins: number }

export function ratingFromSkill(skill: MmrSkill): MmrRating {
  return { score: Math.round(1500 + 40 * (skill.mu - MU)), games: skill.games, wins: skill.wins };
}

// Validate the whole match before looking up or creating ANY rating. Put winners first.
function orderPlayers(players: readonly MmrPlayer[], refs: string[]): boolean {
  if (players.length !== PLAYERS) return false;
  const first = players[0];
  const winningTeam = first.win === 1 ? first.team : (first.team === 100 ? 200 : 100);
  const accounts = new Set<string>(), participants = new Set<number>();
  let winners = 0, losers = 0;
  for (const { participant, team, win, account } of players) {
    if ((team !== 100 && team !== 200) || win !== Number(team === winningTeam)) return false;
    if (!Number.isSafeInteger(participant) || participant <= 0 || participants.has(participant)) return false;
    if (typeof account !== "string" || !account.length || account.trim() !== account || accounts.has(account)) return false;
    participants.add(participant);
    accounts.add(account);
    if (win === 1) {
      if (winners === SIDE) return false;
      refs[winners++] = account;
    } else {
      if (losers === SIDE) return false;
      refs[SIDE + losers++] = account;
    }
  }
  return true;
}

// Truncated normal moments for a win with no draw margin: v = φ(t)/Φ(t), w = v(v+t).
function winMoments(t: number): [number, number] {
  if (t < -3) {
    // Laplace continued fraction for an upset: neither underflow Φ(t) nor subtract
    // two nearly equal numbers to get v+t.
    const x = -t;
    let remainder = 0;
    for (let k = 24; k > 0; k--) remainder = k / (x + remainder);
    const v = x + remainder;
    return [v, v * remainder];
  }
  const exp = Math.exp(-t * t / 2);
  const u = 1 / (1 + 0.3275911 * Math.abs(t) / Math.SQRT2);
  const tail = exp / 2 * u * (0.254829592 + u * (-0.284496736 +
    u * (1.421413741 + u * (-1.453152027 + u * 1.061405429))));
  const v = exp / Math.sqrt(2 * Math.PI) / (t < 0 ? tail : 1 - tail);
  return [v, v * (v + t)];
}

function rateGame(map: Map<string, MmrSkill>, refs: readonly string[], team: MmrSkill[]): void {
  let difference = 0, c2 = PLAYERS * BETA_SQUARED;
  for (let i = 0; i < PLAYERS; i++) {
    let skill = map.get(refs[i]);
    if (!skill) {
      skill = { mu: MU, variance: INITIAL_VARIANCE, games: 0, wins: 0 };
      map.set(refs[i], skill);
    }
    team[i] = skill;
    skill.variance += TAU_SQUARED;
    difference += (i < SIDE ? skill.mu : -skill.mu);
    c2 += skill.variance;
  }
  // Both teams' updates use only pre-match means and variances.
  const c = Math.sqrt(c2);
  const [v, w] = winMoments(difference / c);
  for (let i = 0; i < PLAYERS; i++) {
    const skill = team[i], won = i < SIDE;
    skill.mu += (won ? 1 : -1) * skill.variance / c * v;
    skill.variance *= 1 - skill.variance / c2 * w;
    skill.games++;
    if (won) skill.wins++;
  }
}

/** Applies complete matches oldest first onto saved posteriors. Returns how many games counted. */
export function applyMayhemMmr(skills: Map<string, MmrSkill>, matches: Iterable<readonly MmrPlayer[]>): number {
  const refs: string[] = [], team: MmrSkill[] = [];
  let applied = 0;
  for (const players of matches) {
    if (!orderPlayers(players, refs)) continue;
    rateGame(skills, refs, team);
    applied++;
  }
  return applied;
}

/** Turns posteriors into public scores in place to avoid a second multi-million-key map. */
export function freezeMmrRatings(skills: Map<string, MmrSkill>): Map<string, MmrRating> {
  const result: Map<string, MmrSkill | MmrRating> = skills;
  for (const [ref, skill] of skills) result.set(ref, ratingFromSkill(skill));
  return result as Map<string, MmrRating>;
}

/** Replays complete matches oldest first, keeping one posterior per identified account. */
export function replayMayhemMmr(matches: Iterable<readonly MmrPlayer[]>): Map<string, MmrRating> {
  const skills = new Map<string, MmrSkill>();
  applyMayhemMmr(skills, matches);
  return freezeMmrRatings(skills);
}
