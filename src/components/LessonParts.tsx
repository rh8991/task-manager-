import { useState } from "react";
import { ALLERGENS, SAFETY, cleanAllergens, cleanSafety, summarizeLesson } from "@/lib/allergens";
import { GRADES, LESSON_STATUS, LESSON_TONE, LOCATION, PLACE, STAGES, cleanPlaces, gradeLabel, newItemId } from "@/lib/lessons";
import { LESSON_LOCATIONS, PLACES, type Lesson, type LessonItem, type LessonLocation, type LessonStatus, type Place } from "@/lib/types";

// ---------------------------------------------------------------- read-only bits

export function LessonStatusBadge({ status }: { status: LessonStatus }) {
  return <span className={`badge ${LESSON_TONE[status]}`}>{LESSON_STATUS[status]}</span>;
}

type SafetyFields = Pick<Lesson, "equipment" | "allergens" | "allergenOther" | "noKnownAllergens" | "safety">;

/** "⚠ מכיל מזון", allergens and hazardous items of a lesson. Shown everywhere a lesson appears. */
export function SafetyTags({ lesson, showNone }: { lesson: SafetyFields; showNone?: boolean }) {
  const s = summarizeLesson(lesson);
  if (!s.food && !s.allergens.length && !s.hazardous.length) {
    return showNone ? <span className="muted small">אין אלרגנים או חומרים מסוכנים</span> : null;
  }
  return (
    <span className="row" style={{ gap: ".3rem" }}>
      {s.food && <span className="badge amber wrap">⚠ מכיל מזון</span>}
      {s.allergens.length > 0 && <span className="badge red wrap">אלרגנים: {s.allergens.join(", ")}</span>}
      {s.missingInfo && <span className="badge red wrap">חסר מידע על אלרגנים</span>}
      {s.hazardous.length > 0 && <span className="badge gray wrap" title={s.hazardous.join(", ")}>☢ חומרים מסוכנים ({s.hazardous.length})</span>}
    </span>
  );
}

// ---------------------------------------------------------------- equipment editor

const emptyItem = (name = "", quantity = ""): LessonItem => ({ id: newItemId(), name, quantity, food: false, hazardous: false, toOrder: false });

/** Parses pasted lines "item, quantity" (or tab-separated, or just the item name). */
export function parseItemLines(text: string): LessonItem[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.replace(/^[\s•\-–*o❖●]+/, "").trim())
    .filter(Boolean)
    .map((l) => {
      const [name, qty = ""] = l.split(/\t|,(?=[^,]*$)/).map((p) => p.trim());
      return emptyItem(name.slice(0, 200), qty.slice(0, 50));
    });
}

/**
 * The lesson's equipment list: item, quantity, and three checkboxes. Kept in state and sent as
 * a hidden JSON field "equipment". Re-mount (key) to reset.
 */
export function EquipmentEditor({ initial }: { initial: LessonItem[] }) {
  const [items, setItems] = useState<LessonItem[]>(initial);
  const [paste, setPaste] = useState("");
  const set = (id: string, patch: Partial<LessonItem>) => setItems((xs) => xs.map((x) => (x.id === id ? { ...x, ...patch } : x)));

  return (
    <div>
      <input type="hidden" name="equipment" value={JSON.stringify(items)} />
      {items.length === 0 && <p className="muted small">עוד אין פריטים ברשימת הציוד.</p>}
      <div className="equip-list">
        {items.map((it, idx) => (
          <div key={it.id} className="equip-row">
            <span className="muted small">{idx + 1}.</span>
            <input aria-label="פריט" placeholder="פריט (למשל: מי חמצן 30%)" value={it.name} maxLength={200} onChange={(e) => set(it.id, { name: e.target.value })} style={{ flex: "2 1 180px" }} />
            <input aria-label="כמות" placeholder="כמות" value={it.quantity} maxLength={50} onChange={(e) => set(it.id, { quantity: e.target.value })} style={{ flex: "0 1 90px" }} />
            <label className="check small"><input type="checkbox" checked={it.food} onChange={(e) => set(it.id, { food: e.target.checked })} /> מזון</label>
            <label className="check small"><input type="checkbox" checked={it.hazardous} onChange={(e) => set(it.id, { hazardous: e.target.checked })} /> מסוכן</label>
            <label className="check small"><input type="checkbox" checked={it.toOrder} onChange={(e) => set(it.id, { toOrder: e.target.checked })} /> צריך להזמין</label>
            <button type="button" className="btn ghost sm" aria-label="הסרת פריט" onClick={() => setItems((xs) => xs.filter((x) => x.id !== it.id))}>✕</button>
          </div>
        ))}
      </div>
      <div className="row" style={{ marginTop: ".5rem" }}>
        <button type="button" className="btn ghost sm" onClick={() => setItems((xs) => [...xs, emptyItem()])}>+ הוספת פריט</button>
      </div>
      <details style={{ marginTop: ".5rem" }}>
        <summary className="small">הדבקת רשימה (שורה לכל פריט: "פריט, כמות")</summary>
        <textarea
          aria-label="הדבקת רשימת ציוד"
          value={paste}
          onChange={(e) => setPaste(e.target.value)}
          rows={5}
          dir="auto"
          placeholder={"מי חמצן 30%, 20 מ\"ל\nסבון נוזלי\nמלח KI, חצי כפית"}
        />
        <button
          type="button"
          className="btn secondary sm"
          style={{ marginTop: ".4rem" }}
          onClick={() => {
            const added = parseItemLines(paste);
            if (added.length) setItems((xs) => [...xs, ...added]);
            setPaste("");
          }}
        >
          הוספת הפריטים לרשימה
        </button>
      </details>
    </div>
  );
}

// ---------------------------------------------------------------- allergens & safety

/**
 * Allergens and safety of the whole lesson, as plain form fields:
 * "allergens" (checkboxes), "allergenOther", "noKnownAllergens", "safety" (checkboxes).
 */
export function AllergenSafetyFields({ lesson }: { lesson: SafetyFields }) {
  const s = summarizeLesson(lesson);
  return (
    <div className="stack" style={{ gap: ".6rem" }}>
      <fieldset className="grade-picker">
        <legend className="small">אלרגנים במערך</legend>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))", gap: ".2rem .8rem" }}>
          {Object.entries(ALLERGENS).map(([k, v]) => (
            <label key={k} className="check small"><input type="checkbox" name="allergens" value={k} defaultChecked={lesson.allergens.includes(k)} /> {v}</label>
          ))}
        </div>
        <div className="row" style={{ marginTop: ".4rem" }}>
          <input name="allergenOther" aria-label="אלרגן אחר" placeholder="אלרגן אחר (לא חובה)" defaultValue={lesson.allergenOther ?? ""} maxLength={100} style={{ maxWidth: 220 }} />
          <label className="check small"><input type="checkbox" name="noKnownAllergens" defaultChecked={lesson.noKnownAllergens} /> אין אלרגנים ידועים</label>
        </div>
        {s.missingInfo && <div className="danger-text small" style={{ marginTop: ".3rem" }}>יש מזון ברשימת הציוד: לסמן אלרגנים או "אין אלרגנים ידועים".</div>}
      </fieldset>
      <fieldset className="grade-picker">
        <legend className="small">בטיחות</legend>
        <div className="row" style={{ gap: ".25rem 1rem" }}>
          {Object.entries(SAFETY).map(([k, v]) => (
            <label key={k} className="check small"><input type="checkbox" name="safety" value={k} defaultChecked={lesson.safety.includes(k)} /> {v}</label>
          ))}
        </div>
        {s.needsSafety && <div className="small" style={{ marginTop: ".3rem", color: "var(--amber-fg)" }}>יש פריטים מסוכנים ברשימה ({s.hazardous.join(", ")}). מומלץ לסמן דרישות בטיחות.</div>}
      </fieldset>
    </div>
  );
}

/** Reads the fields of AllergenSafetyFields. */
export function readAllergenSafety(fd: FormData) {
  const allergens = cleanAllergens(fd.getAll("allergens").map(String));
  const allergenOther = String(fd.get("allergenOther") ?? "").trim().slice(0, 100) || null;
  return {
    allergens,
    allergenOther,
    // Marking allergens means there *are* known allergens.
    noKnownAllergens: fd.get("noKnownAllergens") === "on" && !allergens.length && !allergenOther,
    safety: cleanSafety(fd.getAll("safety").map(String)),
  };
}

/** Reads the hidden JSON fields written by the editors above. */
export function readJsonField<T>(fd: FormData, name: string): T[] {
  const v = fd.get(name);
  if (typeof v !== "string" || !v) return [];
  try {
    const x = JSON.parse(v);
    return Array.isArray(x) ? (x as T[]) : [];
  } catch {
    return [];
  }
}

/** Cleans editor rows before saving. */
export function cleanItems(items: LessonItem[]): LessonItem[] {
  return items
    .filter((i) => i.name.trim() || i.quantity.trim())
    .map((i) => ({
      id: i.id,
      name: i.name.trim().slice(0, 200),
      quantity: (i.quantity ?? "").trim().slice(0, 50),
      food: !!i.food,
      hazardous: !!i.hazardous,
      toOrder: !!i.toOrder,
    }));
}

// ---------------------------------------------------------------- ages & place

/**
 * Who the lesson is for. Elementary: pick the grades (א–ו). Middle school / high school: the whole
 * stage. Sends checkboxes named "grades" (read with fd.getAll("grades")).
 */
export function GradePicker({ initial }: { initial: number[] }) {
  const [grades, setGrades] = useState<number[]>(initial);
  const toggle = (gs: number[], on: boolean) =>
    setGrades((cur) => (on ? [...new Set([...cur, ...gs])] : cur.filter((g) => !gs.includes(g))).sort((a, b) => a - b));
  const [elem, middle, high] = STAGES;
  const all = (gs: number[]) => gs.every((g) => grades.includes(g));
  return (
    <fieldset className="grade-picker">
      <legend className="small">לאיזה גיל?</legend>
      {grades.map((g) => <input key={g} type="hidden" name="grades" value={g} />)}
      <div className="row" style={{ gap: ".3rem .9rem" }}>
        <span className="small" style={{ fontWeight: 600 }}>{elem.label}:</span>
        {elem.grades.map((g) => (
          <label key={g} className="check small">
            <input type="checkbox" aria-label={`כיתה ${GRADES[g - 1]}`} checked={grades.includes(g)} onChange={(e) => toggle([g], e.target.checked)} />
            {GRADES[g - 1]}
          </label>
        ))}
      </div>
      <div className="row" style={{ gap: ".3rem 1.2rem", marginTop: ".3rem" }}>
        {[middle, high].map((s) => (
          <label key={s.key} className="check small">
            <input type="checkbox" checked={all(s.grades)} onChange={(e) => toggle(s.grades, e.target.checked)} /> {s.label}
          </label>
        ))}
      </div>
      <div className="muted small" style={{ marginTop: ".25rem" }}>{gradeLabel(grades)}</div>
    </fieldset>
  );
}

/** Where the lesson takes place: checkboxes named "locations" (one or more). */
export function LocationPicker({ initial = [] }: { initial?: LessonLocation[] }) {
  return (
    <fieldset className="grade-picker">
      <legend className="small">איפה המערך מתקיים?</legend>
      <div className="row" style={{ gap: ".3rem 1.1rem" }}>
        {LESSON_LOCATIONS.map((l) => (
          <label key={l} className="check small"><input type="checkbox" name="locations" value={l} defaultChecked={initial.includes(l)} /> {LOCATION[l]}</label>
        ))}
      </div>
    </fieldset>
  );
}

/** Science Park / Science Museum checkboxes named "places", for park and museum tasks. */
export function PlacePicker({ initial = [] }: { initial?: Place[] }) {
  return (
    <div className="row" style={{ gap: ".3rem 1.1rem" }}>
      {PLACES.map((p) => (
        <label key={p} className="check small"><input type="checkbox" name="places" value={p} defaultChecked={initial.includes(p)} /> {PLACE[p]}</label>
      ))}
    </div>
  );
}

/** "פארק המדע" / "מוזיאון המדע" tags of a task. */
export function PlaceTags({ places }: { places?: Place[] }) {
  const ps = cleanPlaces(places ?? []);
  if (!ps.length) return null;
  return <>{ps.map((p) => <span key={p} className={`badge ${p === "PARK" ? "green" : "purple"}`} style={{ marginInlineEnd: 4 }}>{PLACE[p]}</span>)}</>;
}

/** Tabs "all / labs / park / museum" for lesson lists, with counts. */
export function LocationTabs({ value, onChange, lessons }: { value: string; onChange: (v: string) => void; lessons: Pick<Lesson, "locations">[] }) {
  return (
    <div className="tabs" style={{ marginBottom: ".6rem" }}>
      <button type="button" className={`btn ${!value ? "" : "ghost"}`} onClick={() => onChange("")}>הכול ({lessons.length})</button>
      {LESSON_LOCATIONS.map((x) => (
        <button key={x} type="button" className={`btn ${value === x ? "" : "ghost"}`} onClick={() => onChange(x)}>
          {LOCATION[x]} ({lessons.filter((l) => l.locations.includes(x)).length})
        </button>
      ))}
    </div>
  );
}
