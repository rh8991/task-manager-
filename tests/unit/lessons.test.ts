import { describe, expect, it } from "vitest";
import { allergenCheck, allergenNames, submitBlocker, summarizeLesson } from "@/lib/allergens";
import { fileProblem, joinBytes, splitBytes } from "@/lib/files";
import { gradeLabel, isLessonLate, lessonStages, locationLabel, matchesPlace, placeLabel, taskBelongs, withLessonDefaults } from "@/lib/lessons";
import { lessonSubmittedEmail, statusReportRows } from "@/lib/lesson-emails";
import type { Lesson, LessonItem } from "@/lib/types";

const item = (over: Partial<LessonItem>): LessonItem => ({
  id: Math.random().toString(36).slice(2),
  name: "x",
  quantity: "1",
  food: false,
  hazardous: false,
  toOrder: false,
  ...over,
});
const base = { allergens: [] as string[], allergenOther: null, noKnownAllergens: false, safety: [] as string[] };

describe("lesson safety summary", () => {
  const energy = {
    ...base,
    equipment: [item({ name: "מי חמצן 30%", hazardous: true }), item({ name: "מגנזיום", hazardous: true }), item({ name: "בלונים" })],
    allergens: ["LATEX"],
  };

  it("collects food, allergens and hazardous items", () => {
    const s = summarizeLesson(energy);
    expect(s.hazardous).toEqual(["מי חמצן 30%", "מגנזיום"]);
    expect(s.allergens).toEqual(["לטקס"]);
    expect(s.food).toBe(false);
    expect(s.needsSafety).toBe(true);
    expect(summarizeLesson({ ...energy, safety: ["GOGGLES"] }).needsSafety).toBe(false);
  });

  it("names include the free-text allergen, in a fixed order", () => {
    expect(allergenNames({ allergens: ["MILK", "GLUTEN", "NOPE"], allergenOther: " קיווי " })).toEqual(["גלוטן / חיטה", "חלב", "קיווי"]);
  });

  it("blocks submitting food without allergen info", () => {
    const flour = [item({ name: "קמח", food: true })];
    expect(submitBlocker({ ...base, equipment: flour })).toContain("מזון");
    expect(submitBlocker({ ...base, equipment: flour, noKnownAllergens: true })).toBeNull();
    expect(submitBlocker({ ...base, equipment: flour, allergens: ["GLUTEN"] })).toBeNull();
    expect(submitBlocker({ ...base, equipment: flour, allergenOther: "קיווי" })).toBeNull();
    expect(submitBlocker({ ...base, equipment: [item({ name: "מגנזיום" })] })).toBeNull();
  });

  it("allergy check splits lessons into contains / unknown / safe", () => {
    const kitchen = { ...base, equipment: [item({ name: "חמאת בוטנים", food: true })], allergens: ["PEANUTS", "MILK"] };
    const unknown = { ...base, equipment: [item({ name: "עוגיות", food: true })] };
    const r = allergenCheck([energy, kitchen, unknown], ["PEANUTS", "LATEX"]);
    expect(r.contains.map((c) => c.allergens)).toEqual([["LATEX"], ["PEANUTS"]]);
    expect(r.unknown).toEqual([unknown]);
    expect(r.safe).toHaveLength(0);
    expect(allergenCheck([energy, kitchen], ["SESAME"]).safe).toHaveLength(2);
  });

  it("older lessons: per-item allergens and hazards become lesson-level", () => {
    const old = withLessonDefaults(({
      activities: [{ id: "a", kind: "DEMO", title: "הר געש" }],
      equipment: [
        { id: "1", name: "קמח", quantity: "1", food: true, allergens: ["GLUTEN"], hazards: [], for: "PER_GROUP", notes: "x" },
        { id: "2", name: "קיווי", quantity: "1", food: true, allergens: ["OTHER"], allergenOther: "קיווי" },
        { id: "3", name: "מי חמצן", quantity: "1", hazards: ["CORROSIVE"] },
      ],
    } as unknown) as Partial<Lesson>);
    expect(old.allergens).toEqual(["GLUTEN"]);
    expect(old.allergenOther).toBe("קיווי");
    expect(old.noKnownAllergens).toBe(false);
    expect(old.equipment[2]).toEqual({ id: "3", name: "מי חמצן", quantity: "1", food: false, hazardous: true, toOrder: false });
    const confirmed = withLessonDefaults({ equipment: [{ id: "1", name: "מלח", quantity: "", food: true, noKnownAllergens: true }] } as unknown as Partial<Lesson>);
    expect(confirmed.noKnownAllergens).toBe(true);
    expect(withLessonDefaults({ allergens: ["MILK"], noKnownAllergens: false }).allergens).toEqual(["MILK"]);
  });
});

describe("files", () => {
  it("split and join give back the same bytes", () => {
    const data = new Uint8Array(2_500_001).map((_, i) => (i * 31) % 256);
    const parts = splitBytes(data, 900 * 1024);
    expect(parts).toHaveLength(3);
    expect(joinBytes(parts)).toEqual(data);
  });

  it("checks type and size", () => {
    expect(fileProblem("מערך.pdf", 1000)).toBeNull();
    expect(fileProblem("מערך.PPTX", 1000)).toBeNull();
    expect(fileProblem("virus.exe", 1000)).toContain("לא נתמך");
    expect(fileProblem("big.pdf", 9 * 1024 * 1024)).toContain("גדול מדי");
  });
});

describe("lesson helpers", () => {
  it("age labels by school stage", () => {
    expect(gradeLabel([3, 4])).toBe("יסודי (ג–ד)");
    expect(gradeLabel([1, 2, 3, 4, 5, 6])).toBe("יסודי (א–ו)");
    expect(gradeLabel([2, 5])).toBe("יסודי (ב, ה)");
    expect(gradeLabel([7, 8, 9])).toBe("חטיבת ביניים");
    expect(gradeLabel([7, 8, 9, 10, 11, 12])).toBe('חט"ב + תיכון');
    expect(gradeLabel([6, 7, 8, 9])).toBe('יסודי (ו) + חט"ב');
    expect(gradeLabel([])).toBe("גיל לא נקבע");
    expect(lessonStages([4, 10, 11, 12])).toEqual(["ELEMENTARY", "HIGH"]);
  });
  it("old lessons with a grade range are converted", () => {
    expect(withLessonDefaults({ gradeFrom: 7, gradeTo: 9 }).grades).toEqual([7, 8, 9]);
    expect(withLessonDefaults({ grades: [9, 3, 3, 40] }).grades).toEqual([3, 9]);
  });
  it("late only while still being worked on", () => {
    expect(isLessonLate({ status: "IN_PROGRESS", dueDate: "2026-11-01" }, "2026-11-16")).toBe(true);
    expect(isLessonLate({ status: "APPROVED", dueDate: "2026-11-01" }, "2026-11-16")).toBe(false);
  });
});

describe("status report sent with the lesson file", () => {
  const lesson = withLessonDefaults({
    title: "המרות אנרגיה", status: "IN_PROGRESS", location: "PARK_LAB", grades: [7, 8, 9], dueDate: "2026-11-30",
    reviews: [
      { id: "a", date: "2026-11-10", note: "טיוטה", done: true, doneAt: 1 },
      { id: "b", date: "2026-11-25", note: "הרצה", done: false, doneAt: null },
    ],
    equipment: [item({ name: "מגנזיום", quantity: "2", toOrder: true }), item({ name: "בלונים" })],
  });
  it("lists deadline, review progress, items to order and what the instructor wrote", () => {
    const rows = Object.fromEntries(statusReportRows(lesson, { done: "כל ההדגמות", next: "התחרות", blockers: null }, "2026-11-22"));
    expect(rows["תאריך יעד סופי"]).toBe("30/11/2026 (עוד 8 ימים)");
    expect(rows["ביקורות"]).toBe("1 מתוך 2 בוצעו · הבאה: 25/11/2026 – הרצה");
    expect(rows["רשימת ציוד"]).toBe("2 פריטים · צריך להזמין: מגנזיום (2)");
    expect(rows["מקום וגיל"]).toBe("פארק המדע · חטיבת ביניים");
    expect(rows["מה הושלם"]).toBe("כל ההדגמות");
    expect(rows["חסמים / צריך מהמנהל"]).toBeUndefined();
    expect(Object.fromEntries(statusReportRows(lesson, null, "2026-12-03"))["תאריך יעד סופי"]).toContain("באיחור של 3 ימים");
  });
  it("email shows the report, escapes HTML and mentions the attachment", () => {
    const e = lessonSubmittedEmail({
      lesson, ownerNames: ["דנה"], submittedBy: "דנה", version: 2, fileName: "מערך.pdf", note: null,
      report: { done: "<script>x</script>", next: null, blockers: "צריך פגישה עם המעבדה" }, today: "2026-11-22", url: "https://x/#/admin/lessons/1",
    });
    expect(e.subject).toBe("מערך לבדיקה: המרות אנרגיה (גרסה 2)");
    expect(e.html).toContain("דוח סטטוס");
    expect(e.html).toContain("צריך פגישה עם המעבדה");
    expect(e.html).not.toContain("<script>x</script>");
    expect(e.html).toContain("מערך.pdf");
    expect(e.text).toContain("- מה הושלם: <script>x</script>");
  });
});

describe("places: lessons vs. park / museum tasks", () => {
  it("lessons can take place in several places; old single places are converted", () => {
    expect(withLessonDefaults({ location: "PARK_LAB" }).locations).toEqual(["PARK"]);
    expect(withLessonDefaults({ location: "MUSEUM" }).locations).toEqual(["MUSEUM"]);
    expect(withLessonDefaults({ location: "OTHER" }).locations).toEqual([]);
    expect(withLessonDefaults({ locations: ["MUSEUM", "LABS", "X" as never] }).locations).toEqual(["LABS", "MUSEUM"]);
    expect(locationLabel(["PARK", "LABS"])).toBe("מעבדות + פארק המדע");
    expect(locationLabel([])).toBe("מקום לא נקבע");
  });
  it("a task belongs to a lesson, to the park and/or museum, or is general", () => {
    const park = { lessonId: null, places: ["PARK" as const] };
    const both = { lessonId: null, places: ["MUSEUM" as const, "PARK" as const] };
    const lesson = { lessonId: "L1", places: [] };
    const general = { lessonId: null };
    expect([park, both, lesson, general].map(taskBelongs)).toEqual(["PLACE", "PLACE", "LESSON", "GENERAL"]);
    expect(placeLabel(both.places)).toBe("פארק המדע + מוזיאון המדע");
    const all = [park, both, lesson, general];
    expect(all.filter((t) => matchesPlace(t, "PARK"))).toEqual([park, both]);
    expect(all.filter((t) => matchesPlace(t, "MUSEUM"))).toEqual([both]);
    expect(all.filter((t) => matchesPlace(t, "LESSONS"))).toEqual([lesson]);
    expect(all.filter((t) => matchesPlace(t, "GENERAL"))).toEqual([general]);
    expect(all.filter((t) => matchesPlace(t, ""))).toHaveLength(4);
  });
});
