# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A Hebrew, right-to-left task manager for a science program: one manager and ~30 instructors (מדריכים). It is a static React SPA (Vite, `HashRouter`) on GitHub Pages that talks straight to Firebase (Firestore + Auth) on the free Spark plan. **There is no backend server.** The only server-side code is the mailer job (`scripts/mailer.ts`), which GitHub Actions runs every 10 minutes with the Admin SDK.

All UI text and emails are in Hebrew. Code, comments and docs (except `docs/STATUS.md`, which is in Hebrew) are in English.

## Commands

On Windows PowerShell, use `npm.cmd` instead of `npm` if script execution is blocked.

```bash
npm run typecheck        # tsc --noEmit
npm test                 # unit tests (vitest run tests/unit)
npx vitest run tests/unit/schedule.test.ts      # one test file
npx vitest run tests/unit/lessons.test.ts -t "name"  # one test by name
npm run test:rules       # firestore.rules tests on the Firestore emulator (needs Java 21)
npm run build            # typecheck + vite build
npm run demo             # all-in-one local demo: emulators + seed + site + mailer every minute
npm run demo:email       # same, but sends real email via SMTP, only to EMAIL_ALLOW (.env.smtp.local)
```

Running the parts separately during development:
```bash
npm run emulators        # Firestore + Auth emulators (project demo-task-manager)
npm run seed             # demo data into the emulator
npm run mailer:emulator  # syncs admins from ADMIN_EMAILS + processes the outbox once
npm run dev:emulator     # site at http://localhost:5173 (uses .env.emulator → VITE_USE_EMULATORS=true)
```
Demo logins: manager `manager@example.com` / `manager123`. For an instructor, enter `dana@example.com`, click "send link", then the demo sign-in button.

CI (`.github/workflows/ci.yml`) runs typecheck, unit tests, rules tests and build. Firebase CLI commands go through `scripts/firebase.cjs`, which puts a Java 21+ first on PATH because many Windows machines also have an old Java 8. Stop the demo with Ctrl+C. Closing the window leaves the emulator holding port 8080.

## Architecture

**Security lives in `firestore.rules`.** The client writes to Firestore directly, so every permission is enforced there:
- Manager = Firebase Auth user with an `admins/{uid}` doc. Only the mailer writes `admins`, syncing it from the `ADMIN_EMAILS` secret.
- Instructor = verified email with an active `members/{email}` doc pointing to a `workerId`. Instructors read all lessons and worker names, but only their own tasks. They can change only whitelisted fields (for example status and comment on their tasks, and equipment, allergens, safety and status on lessons they own). They cannot delete anything and cannot read teams, equipment, meetings or settings.
- Any change to what instructors write in `src/lib/workerActions.ts` / `workerLessonActions.ts` must match the rules (`hasOnly([...])` key lists, `affectedKeys()`), and `tests/rules/firestore.rules.test.ts` should cover it.

**Write paths.** Manager writes are in `src/lib/actions.ts` and `lessonActions.ts`. Instructor writes are in `workerActions.ts` and `workerLessonActions.ts`. Writes are Firestore `writeBatch`es that also append history (`taskUpdates`, `lessonSubmissions`) and queue emails.

**Email goes through an outbox.** The app never sends email. It adds `outbox` docs (`type`, `status: "pending"`), and `scripts/mailer.ts` claims them (pending → sending → sent/failed) and sends them over SMTP (Brevo) with nodemailer. The mailer also sends the weekly report and due-date reminders (`src/lib/schedule.ts`, Israel time via `dates.ts`) and handles `loginRequests`. Those exist because Firebase's free plan sends only 5 sign-in emails a day, so the mailer makes the sign-in links with the Admin SDK instead. Emails arrive about 10–15 minutes after they are queued. `src/lib/email-templates.ts`, `lesson-emails.ts`, `report.ts`, `schedule.ts`, `dates.ts`, `labels.ts` and `types.ts` are **shared by the app and the mailer**, so keep them free of browser and React imports.

**Data reads.** `src/lib/data.ts` provides `useCollection` / `useDoc` hooks built on `onSnapshot`. Collections are small, so pages subscribe to whole collections and filter in the browser. `queries.ts` holds the shared filters (open tasks, active equipment) that keep reads under the free quota of 50k a day. `types.ts` defines every Firestore document shape. Dates are `"YYYY-MM-DD"` strings and timestamps are epoch milliseconds.

**Files.** Lesson files are stored in Firestore itself (there is no Cloud Storage on Spark), split into `lessonFiles/{id}/chunks/{n}` (`fileStore.ts`, `files.ts`). The mailer rebuilds them to send as attachments and keeps the bytes only for the 3 newest files of each lesson.

**Routes** (`src/App.tsx`): `#/admin/*` is the manager area (`AdminLayout`, `src/pages/admin/`). `#/me`, `#/lessons`, `#/lesson/:id`, `#/task/:id` and `#/allergens` are the instructor area (`StaffLayout`). Imports use the `@/` alias for `src/`.

## Domain rules (recent decisions)

- The system manages **tasks**. A task belongs to a lesson (`lessonId`), to Science Park and/or Science Museum (`places`), or to neither (general). **Lessons have no place.**
- There are no departments: all workers are instructors. Other teams (lab, maintenance, operations) get no tasks. The manager works with them through equipment orders and meetings only.
- Old documents may still carry legacy fields (`teamId`, per-item allergens, lesson parts). The code ignores them or converts them on read and save, so don't rely on them.
- `README.md` partly describes an older design (a worker token-link page, projects, a public dashboard). Trust the code and the newest entries in `docs/STATUS.md` over it. `docs/SETUP.md` covers production setup (Firebase project, GitHub secrets and variables, Pages).
