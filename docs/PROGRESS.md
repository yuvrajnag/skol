# SchoolChapter — Autonomous Build Progress

> Recent hardening & completion work (Tasks 1–4) is committed **locally on `main`** (earlier Parts A–E were pushed to `origin/main` at `a04a052`). Nothing paid, nothing published to app stores.

## 1. Done

### Hardening & Brief Completion (Tasks 1–4 — TDD-First)

1. **Task 1 — Strict Dev Gating & Zero Default Passwords Outside Dev (Committed locally: `a7f19c6`):**
   - `POST /auth/dev-login`, `/dev/*`, `/demo/people`, and fixed OTP (`123456` / `devOtpCode`) are **OFF by default** unless `ALLOW_DEV=true`.
   - Even when `ALLOW_DEV=true`, dev routes only accept requests from `localhost` (`127.0.0.1` / `::1`) OR requests carrying a timing-safe matching `x-dev-secret` header matching `DEV_ACCESS_SECRET` from `.env` (for LAN phone testing).
   - `createInitialAuthState()` NEVER seeds default passwords (`Staff@2027`, `Jai@2027`, `Diya@2027`) or trusted devices outside dev.
   - Failing test written first and verified passing in `apps/api/src/__tests__/dev-gating.test.ts`.

2. **Task 2 — Permission Enforcement on Every Read & Write by ID (Committed locally: `a7f19c6`):**
   - Added `apps/api/src/routePermissions.ts` (`assertCanAccessSectionOrBranch`, `assertCanAccessStudentLesson`) and enforced strict org/branch/section/student ownership checks on every ID-addressed route: uploaded files (`GET /extended/files/:fileId`, `POST /extended/files/upload`), fee receipts (`GET /family/receipts/:id/download` — blocks students and wrong parents), report cards, weekly timetables (`GET /timetable/week?sectionId=...`), homework toggle/submissions, calendar responses, photo album removal requests, study resources, Student 360°, and Employee 360°.
   - Failing test written first (verified 7A parent previously opened 7B file, now strictly blocked with `403`) in `apps/api/src/__tests__/permissions-by-id.test.ts`.

3. **Task 3 — Real Relational Prisma Tables, Atomic Transactions & Real PostgreSQL Test (Committed locally: `5737b9f`):**
   - Deleted the single JSON blob `SchoolStateSnapshot` table from `apps/api/prisma/schema.prisma` and replaced it with **46 normalized relational PostgreSQL tables** across all domain, module, extended, auth, uploaded file, push token, and account deletion entities.
   - Rewrote `apps/api/src/prismaStore.ts` to read/write all relational tables inside awaited atomic `prisma.$transaction(..., { timeout: 30_000 })` calls and throw `PersistenceError` on failure.
   - Converted every store mutation across `store.ts`, `server.ts`, `authRoutes.ts`, `moduleRoutes.ts`, `extendedRoutes.ts`, and `adminRoutes.ts` to `await` persistence **before** mutating in-memory state; failed writes return HTTP `500 PERSISTENCE_FAILED` cleanly without corrupting server state.
   - Tested end-to-end against a **real PostgreSQL 19.0 instance** (`embedded-postgres` with UTF-8/C locale) in `apps/api/src/__tests__/postgres-relational.test.ts`: verified zero `SchoolStateSnapshot` table, verified rows directly via `PrismaClient` (`Student`, `AuthSession`, `UploadedFile`), verified restart hydration from PostgreSQL, and verified HTTP `500` + zero in-memory drift on write failure.

4. **Task 4 — Completed Non-`Later` `Missing` & `Partly built` Items from `docs/BRIEF_AUDIT.md` (Committed locally):**
   - **Self-Service "Register a School" Wizard:** `POST /auth/register-school` + `"Register school"` tab in `apps/staff/src/app/index.tsx` creating isolated `Organisation`, `Branch`, `AcademicYear`, starter `Grade`/`Section`, and Owner session.
   - **Multi-Context Workspace Switch:** `GET /auth/me` (`availableContexts`) + `POST /auth/switch-context` + `ProfileSheet` switch button via `AppContext.switchWorkspace` (enforces `403` for single-context accounts).
   - **Parallel Employee 360° Drill-Down:** `GET /leadership/employees/:personId` (branch-scoped) + `apps/staff/src/app/leadership/employee/[personId].tsx`, linked from Leadership People & Tools Staff Directory.
   - **Non-Teaching Staff Dedicated Workspace ("My Day"):** `'support'` role in `@schoolchapter/domain`, `GET /employee/my-day`, `apps/staff/src/app/employee/index.tsx` (shift check-in/out, leave, private payslips, zero student data).
   - **Digital Homework Submissions (Student + Teacher):** Student Study tab `"Submit work"` sheet + Teacher Classes tab submissions review (`Verify` / `Return for fix`).
   - **Fee Reversals & Expense Recording UI:** `POST /staff/fees/receipts/:receiptId/reverse` (preserves original receipt, reopens balance, logs audit event) + `"Record expense"` & `"Reverse receipt"` bottom sheets on Office Fees and Leadership Money tabs.
   - **Academic-Year Rollover Execution:** `POST /extended/rollover/execute` (creates next academic year, promotes/carries forward active students preserving historical attendance/marks/receipts) + confirmation sheet in Tools Admin tab.
   - **Printable HTML / Save PDF for Receipts & Report Cards:** Server returns `htmlContent` on receipt & report-card downloads; Parent & Student viewers expose `"Print / Save PDF"` alongside `"Share / Save file"`.
   - **Desktop-Wide Management Split-Pane Layout:** `Screen.tsx` & `TabBar.tsx` automatically render a 236px left navigation rail + `maxWidth: 1080` wide workspace on screens `≥ 960px` while keeping compact mobile layout `< 960px`.
   - Updated `docs/BRIEF_AUDIT.md` honestly (**38 Built**, **3 Partly built**, **2 Missing** including 1 `Later` item and 1 cloud-infra item).

### Earlier Foundation (Parts A–E — Pushed to `origin/main` at `a04a052`)
- **Part A:** Exam completeness gate (`400 INCOMPLETE_MARK_SHEET`), server IST timestamps, `DatePickerField`, 100% EN/TE parity & `screen-i18n-guard.test.ts`, isolated 40-student test section.
- **Part B:** Signature `BookmarkHeader`, 3-column Teacher Register seat grid, `AttendanceRing`, `ProgressBarLine`, `MoneyComparisonBar`, Parent Today's Classes ribbon, Student tick rows, haptics & reduced motion.
- **Part C:** Real `scrypt` passwords, Bearer tokens in `expo-secure-store`, 5-try lockout, DPDP under-18 parental consent gate, Privacy Policy & Account Deletion request, rejected spoofed `x-actor-*` headers.
- **Part D:** School Setup CRUD, Timetable Editor with 409 clash detection, CSV Import commit, Calendar Events & File/Photo uploads, Exam & Fee builders, Mon–Sat Week Timetable, Monthly Attendance History.
- **Part E:** Branded Family & Staff app icons/splash, `eas.json` profiles, `docs/RELEASE_CHECKLIST.md`, 52 EN/TE/Large-Font mobile QA screenshots.

---

## 2. Verified How

- **Full `npm run verify`** across all 5 workspaces (`@schoolchapter/domain`, `@schoolchapter/ui`, `@schoolchapter/api`, `@schoolchapter/family`, `@schoolchapter/staff`):
  - `typecheck`: **0 errors** across all 5 workspaces.
  - `lint`: **0 errors, 0 warnings** across all 5 workspaces.
  - `test`: **69/69 automated tests passing**:
    - `@schoolchapter/domain`: 6 test files, **34 tests passed**.
    - `@schoolchapter/api`: 8 test files, **19 tests passed** — including `dev-gating.test.ts`, `permissions-by-id.test.ts`, `postgres-relational.test.ts` (**running against real PostgreSQL 19.0**), `task4-brief-completion.test.ts`, `auth.test.ts`, `part-d.test.ts`, `api.test.ts`, and `screen-i18n-guard.test.ts`.
    - `@schoolchapter/family`: 1 suite, **3 tests passed**.
    - `@schoolchapter/staff`: 6 suites, **13 tests passed** — including `i18n-and-part-a.test.ts` (verifying 100% Telugu parity across all new Task 4 keys), `task4-ui.test.tsx`, `part-d-setup.test.tsx`, `teacher-flow.test.tsx`, `office-and-leadership.test.tsx`, and `design-system.test.tsx`.
- **Prisma schema & client:** `npx prisma validate` and `npx prisma generate` succeeded with Prisma v6.19.3 (46 relational tables, zero `SchoolStateSnapshot`), and `prisma db push --force-reset` executed cleanly against real PostgreSQL 19.0 inside `postgres-relational.test.ts`.

---

## 3. What Could NOT Be Tested (Honest Gaps)

- **Physical low-cost Android phone (360 dp, Android 11–14, real slow 3G/offline):** No physical Android device or `adb` emulator is attached to this machine; mobile UI, offline draft/retry, and responsive desktop (`≥ 960px`) layouts were verified via Jest/React Native Testing Library and headless Chrome viewports, not a physical handset.
- **Live Cloud PostgreSQL Hosting (Mumbai `ap-south-1` RDS / Supabase) & Backup/Restore Drills:** Relational Prisma persistence was tested end-to-end against a real local PostgreSQL 19.0 server (`embedded-postgres`), NOT yet against a provisioned cloud RDS/Supabase instance in `ap-south-1` with automated backup restore drills.
- **Live Push Notifications (FCM / Expo Push):** `POST /auth/push-token` persists tokens to PostgreSQL, but live push delivery requires Firebase project credentials + an EAS `development` build installed on a physical phone.
- **Live Paid SMS OTP (India TRAI DLT — MSG91 / Fast2SMS) & Meta WhatsApp Cloud API:** Intentionally NOT connected so zero money is spent without explicit approval; Parent OTP and WhatsApp reminders remain in dev-gated / simulator mode.
- **Cloud Object Storage (AWS S3 / Cloudflare R2 Mumbai) & ClamAV Malware Scanning:** Uploaded files are persisted in the PostgreSQL `UploadedFile` table (≤ 5 MB limit), not yet backed by S3/R2 + antivirus scanning infrastructure.
- **Online Payment Gateway (UPI / Razorpay):** Marked **Later** in `BRIEF.md §8` and not built.
- **Human Native Telugu Speaker Review:** Automated tests verify 100% key parity and Telugu Unicode script presence across `packages/ui/src/i18n/te.ts`, but phrasing has not yet been reviewed by a native Telugu educator/parent (`// REVIEW(te)`).

---

## 4. Next Steps When Ready

1. **Push local commits** (`a7f19c6`, `5737b9f`, and the Task 4 commit) to `origin/main` when you give the go-ahead.
2. **Provision Mumbai (`ap-south-1`) PostgreSQL + Object Storage** and set `DATABASE_URL` & `ALLOW_DEV=false` in production `.env`.
3. **Approve TRAI DLT + SMS/WhatsApp provider** (MSG91 or Fast2SMS) before enabling real OTP / WhatsApp sends.
4. **Build EAS `development` APK** and test on a physical low-cost Android phone for live push notifications, offline register sync, and large-font legibility.
