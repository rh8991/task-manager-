import { useState } from "react";
import { UserError } from "@/lib/actions";
import { cleanPlaces, taskBelongs, type Belongs } from "@/lib/lessons";
import type { Lesson, Place, Task, WithId } from "@/lib/types";
import { PlacePicker } from "./LessonParts";

/**
 * What a task belongs to: Science Park and/or Science Museum, a lesson, or neither (general).
 * Park / museum tasks (videos for exhibits, exhibit texts…) are not related to lessons.
 * Sends "belongs" (PLACE / LESSON / GENERAL), "places" checkboxes and "lessonId".
 */

export function TaskBelongsPicker({ task, lessons }: { task?: Pick<Task, "lessonId" | "places">; lessons: WithId<Lesson>[] }) {
  const [belongs, setBelongs] = useState<Belongs>(task ? taskBelongs(task) : "PLACE");
  const opt = (v: Belongs, label: string) => (
    <label className="check small"><input type="radio" name="belongs" value={v} checked={belongs === v} onChange={() => setBelongs(v)} /> {label}</label>
  );
  return (
    <fieldset className="grade-picker">
      <legend className="small">שייכות</legend>
      <div className="row" style={{ gap: ".3rem 1.1rem" }}>
        {opt("PLACE", "פארק / מוזיאון")}
        {opt("LESSON", "מערך")}
        {opt("GENERAL", "כללית")}
      </div>
      <div style={{ marginTop: ".4rem" }}>
        {belongs === "PLACE" && <PlacePicker initial={task?.places ?? []} />}
        {belongs === "LESSON" && (
          <select name="lessonId" aria-label="מערך" defaultValue={task?.lessonId ?? ""} required style={{ maxWidth: 320 }}>
            <option value="">— לבחור מערך —</option>
            {lessons.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
          </select>
        )}
      </div>
    </fieldset>
  );
}

/** Reads TaskBelongsPicker's fields. */
export function readTaskBelongs(fd: FormData): { lessonId: string | null; places: Place[] } {
  const belongs = String(fd.get("belongs") ?? "GENERAL");
  if (belongs === "LESSON") {
    const lessonId = String(fd.get("lessonId") ?? "").trim();
    if (!lessonId) throw new UserError("יש לבחור מערך");
    return { lessonId, places: [] };
  }
  if (belongs === "PLACE") {
    const places = cleanPlaces(fd.getAll("places"));
    if (!places.length) throw new UserError("יש לסמן פארק המדע ו/או מוזיאון המדע");
    return { lessonId: null, places };
  }
  return { lessonId: null, places: [] };
}
