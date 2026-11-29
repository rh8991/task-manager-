import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { useCollection } from "@/lib/data";
import { formatDate, formatDateTime, todayLocal } from "@/lib/dates";
import { submitBlocker } from "@/lib/allergens";
import { formatSize, MAX_FILE_SIZE } from "@/lib/files";
import { INSTRUCTOR_STATUSES, LESSON_KIND, LESSON_STATUS, SUBJECT, gradeLabel, isLessonLate, withLessonDefaults } from "@/lib/lessons";
import { askManager, saveMyLesson, setMyLessonStatus, submitMyLesson, type Who } from "@/lib/workerLessonActions";
import { optStr, str } from "@/lib/formdata";
import type { Lesson, LessonItem, LessonStatus, LessonSubmission, WithId } from "@/lib/types";
import { ActForm } from "./ActForm";
import { SubmitButton } from "./SubmitButton";
import { errorText, useAct, useFlash } from "./Flash";
import { ReviewList } from "./Reviews";
import { Modal } from "./Modal";
import { AllergenSafetyFields, EquipmentEditor, LessonStatusBadge, SafetyTags, cleanItems, readAllergenSafety, readJsonField } from "./LessonParts";

/** "המערכים שלי" on the instructor's page. */
export function MyLessons({ who }: { who: Who }) {
  const lessons = useCollection<Lesson>("lessons", { where: ["ownerIds", "array-contains", who.workerId] });
  const list = lessons.data
    .map((l) => withLessonDefaults(l))
    .filter((l) => l.status !== "ARCHIVED")
    .sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"));
  return (
    <section style={{ marginBottom: "1.25rem" }}>
      <h1>המערכים שלי ({list.length})</h1>
      {lessons.loading && <p className="muted">טוען…</p>}
      {!lessons.loading && !list.length && (
        <div className="card empty">
          עוד לא שויכת למערך. אפשר לראות את כל המערכים ב<Link to="/lessons">לוח המערכים</Link>.
        </div>
      )}
      <div className="task-list">
        {list.map((l) => <MyLesson key={l.id} lesson={l} who={who} />)}
      </div>
    </section>
  );
}

type Panel = "edit" | "submit" | "ask";

function MyLesson({ lesson: l, who }: { lesson: WithId<Lesson>; who: Who }) {
  const act = useAct();
  const { show } = useFlash();
  const [progress, setProgress] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const subs = useCollection<LessonSubmission>("lessonSubmissions", { where: ["lessonId", "==", l.id] });
  const history = [...subs.data].sort((a, b) => b.submittedAt - a.submittedAt);
  const last = history[0];
  const late = isLessonLate(l, todayLocal());
  const editable = !["APPROVED", "ACTIVE", "ARCHIVED"].includes(l.status);
  const blocker = submitBlocker(l);
  const toOrder = l.equipment.filter((i) => i.toOrder).length;
  const toggle = (p: Panel) => setPanel((cur) => (cur === p ? null : p));

  const onStatus = act(async (status: LessonStatus) => {
    await setMyLessonStatus(l, status);
  }, "הסטטוס עודכן");

  const onSave = act(async (fd: FormData) => {
    await saveMyLesson(who, l, {
      equipment: cleanItems(readJsonField<LessonItem>(fd, "equipment")),
      ...readAllergenSafety(fd),
    });
    setPanel(null);
  }, "המערך נשמר");

  const onAsk = act(async (fd: FormData) => {
    await askManager(who, l, str(fd, "topic"), optStr(fd, "notes"));
    setPanel(null);
  }, "הבקשה נשלחה למנהל");

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const file = fd.get("file");
    if (!(file instanceof File) || !file.size) return show("יש לבחור את קובץ המערך", true);
    try {
      setProgress("מעלה את הקובץ…");
      await submitMyLesson(
        who,
        l,
        file,
        { done: optStr(fd, "done"), next: optStr(fd, "next"), blockers: optStr(fd, "blockers") },
        (d, t) => setProgress(`מעלה את הקובץ… ${Math.round((d / t) * 100)}%`),
      );
      form.reset();
      setPanel(null);
      show("המערך נשלח לבדיקה. הקובץ ודוח הסטטוס יגיעו למנהל במייל תוך כ-10–15 דקות.");
    } catch (err) {
      show(errorText(err), true);
    } finally {
      setProgress(null);
    }
  }

  const lastLine = !last
    ? null
    : last.decision === "APPROVED"
      ? "✓ אושר"
      : last.decision === "CHANGES_REQUESTED"
        ? "הוחזר עם הערות"
        : last.emailStatus === "sent"
          ? "✓ הגיע למנהל, ממתין להחלטה"
          : last.emailStatus === "failed"
            ? "שליחת המייל נכשלה – המנהל רואה את זה במערכת"
            : "בדרך למנהל";

  const tab = (p: Panel, label: string) => (
    <button type="button" className={`btn sm ${panel === p ? "" : "secondary"}`} aria-expanded={panel === p} onClick={() => toggle(p)}>
      {label}
    </button>
  );

  return (
    <div className={`task-item my-lesson${late ? " overdue" : ""}`}>
      <div className="spread">
        <Link to={`/lesson/${l.id}`} className="task-link"><strong>{l.title}</strong></Link>
        <LessonStatusBadge status={l.status} />
      </div>
      <div className="muted small">
        {gradeLabel(l.grades)} · {SUBJECT[l.subject]} · {LESSON_KIND[l.kind]}
      </div>
      <div className="small">
        יעד סופי: <strong className={late ? "danger-text" : ""}>{formatDate(l.dueDate) || "לא נקבע"}{late && " (באיחור)"}</strong>
        {" · "}ציוד: {l.equipment.length} פריטים{toOrder > 0 && ` (${toOrder} להזמין)`}
        {last && <> · גרסה {last.version}: {lastLine}</>}
      </div>
      <div style={{ margin: ".3rem 0" }}><SafetyTags lesson={l} /></div>
      <ReviewList reviews={l.reviews} compact />

      {l.status === "CHANGES_REQUESTED" && l.managerNotes && (
        <div className="flash error" style={{ margin: ".5rem 0" }}>
          <div className="small">הערות מהמנהל:</div>
          <div className="pre">{l.managerNotes}</div>
        </div>
      )}
      {editable && blocker && <div className="danger-text small" style={{ margin: ".3rem 0" }}>{blocker}</div>}

      <div className="spread my-lesson-actions">
        <div className="row" style={{ gap: ".35rem" }}>
          {editable && tab("edit", "ציוד ואלרגנים")}
          {editable && tab("submit", "שליחה לבדיקה")}
          {tab("ask", "בקשה למנהל")}
        </div>
        {editable && (
          <div className="row" style={{ gap: ".25rem" }} role="group" aria-label="סטטוס">
            {INSTRUCTOR_STATUSES.map((st) => (
              <button key={st} type="button" className={`btn sm ${l.status === st ? "" : "ghost"}`} disabled={l.status === st} onClick={() => onStatus(st)}>
                {LESSON_STATUS[st]}
              </button>
            ))}
          </div>
        )}
      </div>

      <Modal open={panel === "edit" && editable} onClose={() => setPanel(null)} title={`ציוד ואלרגנים – ${l.title}`}>
        <ActForm action={onSave} keepValues className="stack" key={l.updatedAt}>
          <h3 style={{ margin: 0 }}>רשימת ציוד</h3>
          <p className="muted small" style={{ margin: 0 }}>מה שצריך לקנות – מסמנים "צריך להזמין", והמנהל מזמין מול המעבדה.</p>
          <EquipmentEditor initial={l.equipment} />
          <h3 style={{ margin: ".5rem 0 0" }}>אלרגנים ובטיחות</h3>
          <AllergenSafetyFields lesson={l} />
          <div className="row modal-foot">
            <SubmitButton>שמירה</SubmitButton>
            <button type="button" className="btn ghost sm" onClick={() => setPanel(null)}>ביטול</button>
          </div>
        </ActForm>
      </Modal>

      {panel === "submit" && editable && (
        <div className="my-lesson-panel">
          <form onSubmit={onSubmit} className="stack">
            <label>
              קובץ המערך (PDF, Word או PowerPoint, עד {formatSize(MAX_FILE_SIZE)})
              <input type="file" name="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.odt,.odp" />
            </label>
            <label>מה הושלם<textarea name="done" maxLength={2000} placeholder="למשל: כל ההדגמות כתובות, רשימת הציוד מעודכנת" /></label>
            <label>מה נשאר<textarea name="next" maxLength={2000} placeholder="למשל: לכתוב את התחרות, הרצה ניסיונית" /></label>
            <label>חסמים / מה צריך מהמנהל<textarea name="blockers" maxLength={2000} placeholder="למשל: צריך פגישה עם המעבדה על מי חמצן" /></label>
            <div className="row">
              <button type="submit" className="btn" disabled={!!progress || !!blocker}>{progress ?? "שליחה לבדיקה"}</button>
              <span className="muted small">הקובץ ודוח הסטטוס נשלחים במייל למנהל, והסטטוס מתעדכן ל"נשלח לבדיקה".</span>
            </div>
          </form>
        </div>
      )}

      {panel === "ask" && (
        <div className="my-lesson-panel">
          <ActForm action={onAsk} className="stack">
            <input name="topic" required maxLength={200} aria-label="במה צריך עזרה" placeholder="למשל: צריך פגישה עם המעבדה על החומרים המסוכנים" />
            <textarea name="notes" maxLength={2000} aria-label="פרטים" placeholder="פרטים (לא חובה)" />
            <div className="row">
              <SubmitButton className="btn secondary sm">שליחה למנהל</SubmitButton>
              <button type="button" className="btn ghost sm" onClick={() => setPanel(null)}>ביטול</button>
            </div>
          </ActForm>
        </div>
      )}
    </div>
  );
}
