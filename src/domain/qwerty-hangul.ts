const CHO: Record<string, number> = {
  r: 0,
  R: 1,
  s: 2,
  e: 3,
  E: 4,
  f: 5,
  a: 6,
  q: 7,
  Q: 8,
  t: 9,
  T: 10,
  d: 11,
  w: 12,
  W: 13,
  c: 14,
  z: 15,
  x: 16,
  v: 17,
  g: 18,
};

const JUNG: Record<string, number> = {
  k: 0,
  o: 1,
  i: 2,
  O: 3,
  j: 4,
  p: 5,
  u: 6,
  P: 7,
  h: 8,
  hk: 9,
  ho: 10,
  hl: 11,
  y: 12,
  n: 13,
  nj: 14,
  np: 15,
  nl: 16,
  b: 17,
  m: 18,
  ml: 19,
  l: 20,
};

const JONG: Record<string, number> = {
  r: 1,
  R: 2,
  rt: 3,
  s: 4,
  sw: 5,
  sg: 6,
  e: 7,
  f: 8,
  fr: 9,
  fa: 10,
  fq: 11,
  ft: 12,
  fx: 13,
  fv: 14,
  fg: 15,
  a: 16,
  q: 17,
  qt: 18,
  t: 19,
  T: 20,
  d: 21,
  w: 22,
  c: 23,
  z: 24,
  x: 25,
  v: 26,
  g: 27,
};

const CHO_TEXT = ["ㄱ", "ㄲ", "ㄴ", "ㄷ", "ㄸ", "ㄹ", "ㅁ", "ㅂ", "ㅃ", "ㅅ", "ㅆ", "ㅇ", "ㅈ", "ㅉ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"];
const JUNG_TEXT = ["ㅏ", "ㅐ", "ㅑ", "ㅒ", "ㅓ", "ㅔ", "ㅕ", "ㅖ", "ㅗ", "ㅘ", "ㅙ", "ㅚ", "ㅛ", "ㅜ", "ㅝ", "ㅞ", "ㅟ", "ㅠ", "ㅡ", "ㅢ", "ㅣ"];

export function qwertyToHangul(raw: string): string {
  const keys = latinKeys(raw);
  if (!keys) return "";
  const out: string[] = [];
  let cho: number | null = null;
  let jung: number | null = null;
  let jungKey = "";
  let jong: number | null = null;
  let jongKey = "";

  const flush = () => {
    if (cho != null && jung != null) {
      out.push(String.fromCharCode(0xac00 + cho * 588 + jung * 28 + (jong ?? 0)));
    } else if (cho != null) {
      out.push(CHO_TEXT[cho] ?? "");
    } else if (jung != null) {
      out.push(JUNG_TEXT[jung] ?? "");
    }
    cho = null;
    jung = null;
    jungKey = "";
    jong = null;
    jongKey = "";
  };

  for (const key of keys) {
    const asCho = CHO[key];
    const asJung = JUNG[key];

    if (cho != null && jung != null && jong != null) {
      const nextJong = JONG[jongKey + key];
      if (nextJong != null) {
        jong = nextJong;
        jongKey += key;
        continue;
      }
      if (asJung != null) {
        const tail = jongKey.slice(-1);
        const head = jongKey.slice(0, -1);
        jong = head ? (JONG[head] ?? null) : null;
        jongKey = head;
        const nextCho = CHO[tail];
        flush();
        cho = nextCho ?? null;
        jung = asJung;
        jungKey = key;
        continue;
      }
      flush();
    }

    if (cho != null && jung != null && jong == null) {
      const nextJung = JUNG[jungKey + key];
      if (nextJung != null) {
        jung = nextJung;
        jungKey += key;
        continue;
      }
      if (asCho != null && JONG[key] != null) {
        jong = JONG[key] ?? null;
        jongKey = key;
        continue;
      }
      flush();
    }

    if (cho != null && jung == null) {
      if (asJung != null) {
        jung = asJung;
        jungKey = key;
        continue;
      }
      flush();
    }

    if (asCho != null) {
      cho = asCho;
      continue;
    }
    if (asJung != null) {
      jung = asJung;
      jungKey = key;
      flush();
    }
  }
  flush();
  return out.join("");
}

export function qwertyChoseong(raw: string): string {
  const keys = latinKeys(raw);
  if (!keys) return "";
  let out = "";
  for (const key of keys) {
    if (JUNG[key] != null) continue;
    const idx = CHO[key];
    if (idx == null) return "";
    out += CHO_TEXT[idx] ?? "";
  }
  return out;
}

function latinKeys(raw: string): string[] | null {
  const keys = [...raw.normalize("NFKC")].filter((ch) => ch !== " " && ch !== "\t");
  if (!keys.length || keys.some((ch) => !/[A-Za-z]/.test(ch))) return null;
  return keys;
}
