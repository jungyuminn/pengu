export const GRADES = ["S", "A", "B", "C", "D"] as const;

export type Grade = (typeof GRADES)[number];

export function tierNumber(grade: Grade): 1 | 2 | 3 | 4 | 5 {
  if (grade === "S") return 1;
  if (grade === "A") return 2;
  if (grade === "B") return 3;
  if (grade === "C") return 4;
  return 5;
}

export function gradeAdvice(grade: Grade | null | undefined): string {
  if (grade === "S") return "성능과 인기가 모두 좋아요";
  if (grade === "A") return "안정적으로 자주 골라요";
  if (grade === "B") return "상황에 따라 선택해요";
  if (grade === "C") return "이 챔피언에겐 잘 맞지 않아요";
  if (grade === "D") return "이 챔피언에겐 거의 안 맞아요";
  return "";
}

export const GRADE_TOP_S = 0.06;
export const GRADE_TOP_A = 0.3;
export const GRADE_TOP_B = 0.72;
export const GRADE_TOP_C = 0.96;

export function gradeFromTopShare(share: number): Grade {
  if (share < GRADE_TOP_S) return "S";
  if (share < GRADE_TOP_A) return "A";
  if (share < GRADE_TOP_B) return "B";
  if (share < GRADE_TOP_C) return "C";
  return "D";
}

export function gradeFromScoreSigma(z: number): Grade {
  if (z >= 1.5) return "S";
  if (z >= 0.5) return "A";
  if (z >= -0.5) return "B";
  if (z >= -1.5) return "C";
  return "D";
}
