export interface ItemTextSource {
  description?: string;
  plaintext?: string;
  stats?: Record<string, number>;
}

export interface ItemTipSection {
  heading: string | null;
  body: string;
}

export interface ItemTipBody {
  stats: string[];
  sections: ItemTipSection[];
}

const STAT_LABELS: Array<[string, string, "flat" | "percent"]> = [
  ["FlatPhysicalDamageMod", "공격력", "flat"],
  ["FlatMagicDamageMod", "주문력", "flat"],
  ["FlatHPPoolMod", "체력", "flat"],
  ["FlatMPPoolMod", "마나", "flat"],
  ["FlatArmorMod", "방어력", "flat"],
  ["FlatSpellBlockMod", "마법 저항력", "flat"],
  ["FlatMovementSpeedMod", "이동 속도", "flat"],
  ["PercentMovementSpeedMod", "이동 속도", "percent"],
  ["PercentAttackSpeedMod", "공격 속도", "percent"],
  ["FlatCritChanceMod", "치명타 확률", "percent"],
  ["PercentLifeStealMod", "생명력 흡수", "percent"],
  ["FlatHPRegenMod", "체력 재생", "flat"],
];

const STAT_LINE = /^.+\s[\d.]+%?$/;
const EFFECT_TAG = /<(passive|active|unique)\b[^>]*>([\s\S]*?)<\/\1>/gi;

export function formatItemText(row: ItemTextSource): string {
  const parsed = parseItemTooltip(row);
  const stats = parsed.stats.join("\n");
  const effects = parsed.sections
    .map((section) => [section.heading, section.body].filter(Boolean).join("\n"))
    .filter(Boolean)
    .join("\n\n");
  return [stats, effects].filter(Boolean).join("\n\n");
}

export function parseItemTooltip(row: ItemTextSource): ItemTipBody {
  const html = row.description ?? "";
  const statsHtml = html.match(/<stats\b[^>]*>([\s\S]*?)<\/stats>/i)?.[1] ?? "";
  const fromHtml = splitLines(stripItemHtml(statsHtml.replace(/<br\s*\/?>/gi, "\n")));
  const stats = fromHtml.length ? fromHtml : splitLines(formatStatLines(row.stats));
  const rest = html.replace(/<stats\b[^>]*>[\s\S]*?<\/stats>/i, "");
  const sections = splitNamedEffects(rest);
  if (!sections.length && !(row.description ?? "").trim()) {
    const fallback = (row.plaintext ?? "").trim();
    if (fallback) return { stats, sections: [{ heading: null, body: fallback }] };
  }
  return { stats, sections };
}

export function splitItemTipBody(text: string): ItemTipBody {
  const blocks = text.trim().split(/\n{2,}/).filter(Boolean);
  if (!blocks.length) return { stats: [], sections: [] };
  const firstLines = splitLines(blocks[0] ?? "");
  const stats = firstLines.length && firstLines.every(isStatLine) ? firstLines : [];
  const rest = stats.length ? blocks.slice(1) : blocks;
  return { stats, sections: rest.map(parseSection).filter((row) => row.heading || row.body) };
}

export function formatItemGold(amount: number | null | undefined, suffix: string): string {
  if (amount == null || !Number.isFinite(amount) || amount <= 0) return "";
  return `${Math.round(amount).toLocaleString("en-US")} ${suffix}`.trim();
}

export function stripItemHtml(value: string): string {
  return decodeEntities(
    value
      .replace(/<\/stats>/gi, "\n\n")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/p>/gi, "\n")
      .replace(/<li\b[^>]*>/gi, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/\n{3,}/g, "\n\n")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n[ \t]+/g, "\n"),
  ).trim();
}

function splitNamedEffects(html: string): ItemTipSection[] {
  const source = html.replace(/<\/?mainText>/gi, "");
  const headings: Array<{ index: number; end: number; heading: string }> = [];
  EFFECT_TAG.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = EFFECT_TAG.exec(source))) {
    const prefix = source.slice(0, match.index);
    const afterLastBr = prefix.split(/<br\s*\/?>/i).pop() ?? prefix;
    if (stripItemHtml(afterLastBr)) continue;
    headings.push({
      index: match.index,
      end: EFFECT_TAG.lastIndex,
      heading: stripItemHtml(match[2] ?? ""),
    });
  }
  if (!headings.length) {
    const body = stripItemHtml(source);
    return body ? [{ heading: null, body }] : [];
  }
  const sections: ItemTipSection[] = [];
  const lead = stripItemHtml(source.slice(0, headings[0]?.index ?? 0));
  if (lead) sections.push({ heading: null, body: lead });
  for (let i = 0; i < headings.length; i++) {
    const row = headings[i];
    if (!row) continue;
    const end = headings[i + 1]?.index ?? source.length;
    sections.push({ heading: row.heading || null, body: stripItemHtml(source.slice(row.end, end)) });
  }
  return sections;
}

function parseSection(block: string): ItemTipSection {
  const lines = block.split("\n");
  const first = lines[0]?.trim() ?? "";
  if (lines.length > 1 && isPassiveName(first)) {
    return { heading: first, body: lines.slice(1).join("\n").trim() };
  }
  return { heading: null, body: block.trim() };
}

function isStatLine(line: string): boolean {
  return STAT_LINE.test(line) && line.length <= 48 && !/[.!?]$/.test(line);
}

function isPassiveName(line: string): boolean {
  return line.length > 0 && line.length <= 24 && !STAT_LINE.test(line) && !/[.!?]$/.test(line);
}

function splitLines(value: string): string[] {
  return value.split("\n").map((line) => line.trim()).filter(Boolean);
}

function formatStatLines(stats: Record<string, number> | undefined): string {
  if (!stats) return "";
  return STAT_LABELS.flatMap(([key, label, kind]) => {
    const value = stats[key];
    if (!Number.isFinite(value) || value === 0) return [];
    return [`${label} ${kind === "percent" ? percent(value) : String(value)}`];
  }).join("\n");
}

function percent(value: number): string {
  const amount = Math.abs(value) <= 1 ? value * 100 : value;
  const shown = Number.isInteger(amount) ? String(amount) : amount.toFixed(1).replace(/\.0$/, "");
  return `${shown}%`;
}

function decodeEntities(value: string): string {
  return value
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}
