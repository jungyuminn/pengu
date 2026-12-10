/** Riot tooltips leave @Var@ holes and in-game “this round” trackers. */
export function cleanAugmentDescription(text: string): string {
  let out = String(text)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&")
    .replace(/%i:[a-z0-9]+%/gi, "")
    .replace(/\{\{[^}]+\}\}/g, "");
  out = out.replace(/\n(?:이 라운드|이번 라운드)[\s\S]*$/g, "");
  out = out.replace(/@[^\s@]+@%?/g, "");
  out = tidyKoreanHoles(out);
  return out
    .replace(/\s의\s/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/ +/g, " ")
    .trim();
}

function tidyKoreanHoles(text: string): string {
  return text
    .replace(/해당 수치의\s*만큼/g, "그만큼")
    .replace(/입힌 피해량의\s*만큼/g, "입힌 피해량에 비례해")
    .replace(/([가-힣]+(?:력|량|치|나|화|도|율)?)의\s+만큼/g, "$1에 비례해")
    .replace(/대상 최대 체력의\s+에 해당하는/g, "대상 최대 체력에 비례하는")
    .replace(/최대 체력의\s+에 해당하는/g, "최대 체력에 비례하는")
    .replace(/현재 체력의\s+를/g, "현재 체력을")
    .replace(/현재 체력의\s+에/g, "현재 체력에")
    .replace(/최대 체력의\s*%?를/g, "최대 체력을")
    .replace(/최대 체력의\s*%?에/g, "최대 체력에")
    .replace(/체력이\s*%?\s*아래로 떨어지면/g, "체력이 낮아지면")
    .replace(/\(\s*재사용 대기시간\s*초(?:\s*또는 사망 시 초기화)?\s*\)/g, "")
    .replace(/스킬 사용당\s*초의/g, "스킬 사용당")
    .replace(/대상마다\s*초의/g, "대상마다")
    .replace(/또는\s*초마다/g, "또는 주기적으로")
    .replace(/자동 사용\s*초마다/g, "주기적으로")
    .replace(/(?<![0-9.])초마다/g, "주기적으로")
    .replace(/(?<![0-9.])초 동안/g, "잠시 동안")
    .replace(/(?<![0-9.])초의 재사용/g, "재사용")
    .replace(/최대\s+의\s+/g, "최대 ")
    .replace(/(?<![0-9.])회 중첩되어\s+까지/g, "중첩되어")
    .replace(/(?<![0-9.])회 중첩/g, "중첩")
    .replace(/(?<![0-9.])회 적용/g, "적용")
    .replace(/(?<![0-9.])회 입히/g, "입히")
    .replace(/\s의\s+고정 피해/g, " 고정 피해")
    .replace(/(?<![0-9.])%\s*/g, "")
    .replace(/만큼 증가합니다/g, "증가합니다")
    .replace(/만큼 체력을/g, "체력을")
    .replace(/중첩되어\s+감소합니다/g, "중첩되어 감소합니다");
}
