export const GRADES = ["S", "A", "B", "C", "D"] as const;

export type Grade = (typeof GRADES)[number];

export function tierNumber(grade: Grade): 1 | 2 | 3 | 4 | 5 {
  if (grade === "S") return 1;
  if (grade === "A") return 2;
  if (grade === "B") return 3;
  if (grade === "C") return 4;
  return 5;
}

export function gradeFromAramggTier(tier: number | string | null | undefined): Grade | null {
  if (tier === null || tier === undefined || tier === "") {
    return null;
  }

  if (typeof tier === "number") {
    if (tier <= 1) return "S";
    if (tier === 2) return "A";
    if (tier === 3) return "B";
    if (tier === 4) return "C";
    return "D";
  }

  const normalized = String(tier).trim().toUpperCase();
  if (normalized === "S+" || normalized === "S" || normalized === "T1") return "S";
  if (normalized === "A" || normalized === "T2") return "A";
  if (normalized === "B" || normalized === "T3") return "B";
  if (normalized === "C" || normalized === "T4") return "C";
  if (normalized === "D" || normalized === "T5") return "D";
  return null;
}

export function gradeAdvice(grade: Grade | null | undefined): string {
  if (grade === "S") return "성능과 인기가 모두 좋아요";
  if (grade === "A") return "안정적으로 자주 골라요";
  if (grade === "B") return "상황에 따라 선택해요";
  if (grade === "C") return "이 챔피언에겐 잘 맞지 않아요";
  if (grade === "D") return "이 챔피언에겐 거의 안 맞아요";
  return "";
}

export const GRADE_SIGMA_S = 1.5;
export const GRADE_SIGMA_A = 0.5;

export function gradeFromScoreSigma(z: number): Grade {
  if (z >= GRADE_SIGMA_S) return "S";
  if (z >= GRADE_SIGMA_A) return "A";
  if (z >= -GRADE_SIGMA_A) return "B";
  if (z >= -GRADE_SIGMA_S) return "C";
  return "D";
}
