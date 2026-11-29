import type { Lesson } from "./types";

/**
 * Allergens and safety requirements of a lesson (marked once for the whole lesson).
 * Pure functions, shared by the web app and the mailer.
 */
export const ALLERGENS: Record<string, string> = {
  GLUTEN: "גלוטן / חיטה",
  PEANUTS: "בוטנים",
  TREE_NUTS: "אגוזים",
  SESAME: "שומשום",
  MILK: "חלב",
  EGGS: "ביצים",
  SOY: "סויה",
  FISH: "דגים",
  SHELLFISH: "רכיכות / סרטנים",
  MUSTARD: "חרדל",
  CELERY: "סלרי",
  SULFITES: "סולפיטים",
  LATEX: "לטקס",
};

export const SAFETY: Record<string, string> = {
  GOGGLES: "משקפי מגן",
  GLOVES: "כפפות",
  LAB_COAT: "חלוק",
  FUME_HOOD: "מנדף",
  OUTDOORS: "ביצוע בחוץ",
  EXTINGUISHER: "מטף בהישג יד",
  INSTRUCTOR_ONLY: "הדגמה ע״י המדריך בלבד",
};

type SafetyFields = Pick<Lesson, "equipment" | "allergens" | "allergenOther" | "noKnownAllergens" | "safety">;

const order = (codes: Iterable<string>, ref: Record<string, string>) =>
  [...new Set(codes)].filter((c) => c in ref).sort((a, b) => Object.keys(ref).indexOf(a) - Object.keys(ref).indexOf(b));

export const cleanAllergens = (codes: string[]) => order(codes, ALLERGENS);
export const cleanSafety = (codes: string[]) => order(codes, SAFETY);

/** Allergen names of the lesson, including the free-text one. */
export const allergenNames = (l: Pick<Lesson, "allergens" | "allergenOther">) => [
  ...cleanAllergens(l.allergens ?? []).map((a) => ALLERGENS[a]),
  ...(l.allergenOther?.trim() ? [l.allergenOther.trim()] : []),
];

/** The lesson has food, but nobody marked its allergens or confirmed there are none. */
export const missingAllergenInfo = (l: Omit<SafetyFields, "safety">) =>
  (l.equipment ?? []).some((i) => i.food) && !allergenNames(l).length && !l.noKnownAllergens;

export type LessonSafetySummary = {
  food: boolean;
  allergens: string[]; // names
  hazardous: string[]; // names of hazardous items
  missingInfo: boolean;
  /** Hazardous items but no safety requirement marked. */
  needsSafety: boolean;
};

export function summarizeLesson(l: SafetyFields): LessonSafetySummary {
  const items = l.equipment ?? [];
  const hazardous = items.filter((i) => i.hazardous).map((i) => i.name);
  return {
    food: items.some((i) => i.food),
    allergens: allergenNames(l),
    hazardous,
    missingInfo: missingAllergenInfo(l),
    needsSafety: hazardous.length > 0 && !(l.safety ?? []).length,
  };
}

/**
 * "Allergy check": which lessons contain any of the selected allergens, and which don't.
 * Lessons with food but no allergen info are listed as "unknown".
 */
export function allergenCheck<L extends Omit<SafetyFields, "safety">>(lessons: L[], selected: string[]) {
  const contains: { lesson: L; allergens: string[] }[] = [];
  const unknown: L[] = [];
  const safe: L[] = [];
  for (const lesson of lessons) {
    const hit = (lesson.allergens ?? []).filter((a) => selected.includes(a));
    if (hit.length) contains.push({ lesson, allergens: cleanAllergens(hit) });
    else if (missingAllergenInfo(lesson)) unknown.push(lesson);
    else safe.push(lesson);
  }
  return { contains, unknown, safe };
}

/** Why a lesson can't be submitted yet (null = OK). */
export function submitBlocker(l: Omit<SafetyFields, "safety">): string | null {
  return missingAllergenInfo(l) ? 'המערך כולל מזון: יש לסמן אילו אלרגנים יש בו, או "אין אלרגנים ידועים".' : null;
}
