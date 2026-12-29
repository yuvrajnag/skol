# SchoolChapter — Autonomous Build Progress (Parts A–E)

> All commits are **local only** (nothing pushed to GitHub, nothing published, no money spent).

## 1. Done

### Part A — Fix What Is Wrong (Committed locally: `d5f2fdb`, `974e46b`)
- Blocked incomplete exam publishing on both server and UI (`IncompleteMarkSheetError`, HTTP 400 `INCOMPLETE_MARK_SHEET` listing missing student names).
- Server-authoritative IST (`Asia/Kolkata`) timestamps for staff check-in/out (removed all hardcoded client times).
- Replaced hardcoded dates & single-exam flows with `DatePickerField` and real multi-exam `examSheets` selection.
- Enforced 100% English/Telugu parity (`i18n-and-part-a.test.ts`), zero hardcoded screen text (`screen-i18n-guard.test.ts`), human-readable status labels (no raw enums or `YYYY-MM-DD`), persistent role bottom navigation bars, dedicated Staff Help copy (zero child/family text), and `SaveErrorBanner` retry handling on every save.
- Isolated 40-student test class (`includeFortyStudentSection` defaults to `false`).

### Part B — Visual Redesign (Committed locally: `5f971bf`)
- Signature SVG `BookmarkHeader` (`#C2410C` → `#9A3412` gradient with notched lower edge) on home screens + `BookmarkLogoMark` on Sign-In.
- 3-column Teacher Register seat grid (initials, first name, roll number, colour + icon + word status, 4-choice sheet, live counter beside bottom button).
- SVG `AttendanceRing` + per-class/branch `ProgressBarLine` + `MoneyComparisonBar` on Leadership Overview.
- Parent Home horizontal Today's Classes ribbon with `"Now"` marker, Student Home large tick rows for homework & Pack My Bag, raised `ActionCard` only for primary actions, hairline `DividerRow` lists, bespoke two-tone SVG empty states, haptics, and reduced-motion support.

### Part C — Real Accounts & PostgreSQL Database (Committed locally: `113864c`)
- Server strictly rejects spoofed `x-actor-*` / `x-org-id` headers (HTTP `403 REJECTED_ACTOR_HEADERS`).
- Real `scrypt` password hashing, 5-try brute-force lockout (HTTP `423`), SHA-256 hashed Bearer tokens stored in `expo-secure-store`, **Sign out on all devices** (`POST /auth/logout-all`).
- All 3 real sign-in flows: Student (school code + admission ID + password + temp password forced change + office reset + **DPDP parental consent gate** before under-18 sign-in), Parent (mobile + dev fake OTP `123456` + first-sign-in consent), Staff (office invite + password + new-device OTP).
- Dev quick-login disabled when `NODE_ENV=production` and compiled out when `!__DEV__`.
- Privacy Policy, School Office contact, and Account Deletion Request (`POST /auth/deletion-request`) added in `ProfileSheet` and Help screens.
- Full Prisma v6 PostgreSQL schema (`apps/api/prisma/schema.prisma`), `PrismaPostgresAdapter`, `docker-compose.yml`, and `.env.example` targeting **Mumbai (`ap-south-1`, `Asia/Kolkata`)**.

### Part D — Missing Essentials & `BRIEF.md` Audit (Committed locally: `a64572e`, `e906554`)
- **School Setup CRUD & Timetable Editor (`apps/staff/src/app/setup/index.tsx` + `/setup/*`):** Add/edit/deactivate students, reset student password, link parents, add/invite/deactivate staff, create sections, assign class teachers, add subjects, and add/delete timetable periods with 409 teacher double-booking clash detection.
- **Bulk CSV Import Commit (`POST /extended/import/commit`):** Saves valid rows and returns structured error rows for invalid/review entries.
- **Calendar Event & File/Photo Upload:** Create calendar events with RSVP/Consent toggles and upload notes/PDFs/photos (≤ 5 MB) in Staff Tools; Families open them in an in-app Document/Photo Viewer in Family Hub.
- **Exam & Fee Builders:** Create new exam sheets and fee structures with concessions/discounts & due dates from Leadership & Office screens.
- **Week Timetable (Mon–Sat), Monthly Attendance History & Downloads:** Today/Week toggle for Teachers & Students; Monthly Attendance History on Parent Home; Download/Share Official Fee Receipts & Published Report Cards.
- **Honest Screen-by-Screen Audit:** Completed in `docs/BRIEF_AUDIT.md` (34 Built, 12 Partly built, 5 Missing).

### Part E — Pre-Release Readiness & English + Telugu Screenshots (Committed locally)
- Generated bespoke branded SchoolChapter & SchoolChapter Staff PNG app icons, adaptive icons, and splash screens (`apps/family/assets/*`, `apps/staff/assets/*`).
- Configured `eas.json` (`development` dev-client for push notifications, `preview` APK, `production` Android `.aab`) and updated `app.json` (`POST_NOTIFICATIONS`, `expo-secure-store` plugin, branded splash & adaptive icons).
- Created `docs/RELEASE_CHECKLIST.md` with Google Play Data Safety answers, DPDP checklist, low-cost Android & offline device test plan, and India DLT SMS provider comparison (MSG91 vs Fast2SMS).
- Captured **52 clean mobile screenshots** (`390×844 @2x`): 24 English + 24 Telugu + 4 Large-Font QA — with real Bearer auth, verified live Parent Absence Alert in both languages, and `ProfileSheet` closed on every capture.

---

## 2. Verified How

- **`npm run verify`** across all 5 workspaces (`@schoolchapter/domain`, `@schoolchapter/ui`, `@schoolchapter/api`, `@schoolchapter/family`, `@schoolchapter/staff`):
  - `typecheck`: 0 errors.
  - `lint`: 0 errors, 0 warnings.
  - `test`: **58/58 automated tests passing** (`domain` 34, `api` 11 including `auth.test.ts`, `part-d.test.ts`, and `screen-i18n-guard.test.ts`, `family` 3, `staff` 10 including `i18n-and-part-a.test.ts` and `part-d-setup.test.tsx`).
- **Prisma schema:** `npx prisma validate` & `npx prisma generate` passed cleanly with Prisma v6.19.3.
- **Expo Web builds:** Both `apps/family` and `apps/staff` exported cleanly with Noto Sans Telugu + Plus Jakarta Sans fonts.
- **Visual QA:** Captured & visually inspected English, Telugu, and Large-Font PNG screenshots via headless Chrome at `390×844 @2x`, verifying the real Parent Absence Alert flow, 3-column Teacher Register, Principal Attendance Ring, School Setup screen, and closed `ProfileSheet`.

---

## 3. Not Verified (Honest Gaps)

- **Physical low-cost Android phone (360 dp, Android 11–14, slow 3G/offline):** No `adb` or physical Android device is attached to this machine; tested via headless mobile viewport & Jest/Vitest offline mocks only.
- **Live PostgreSQL runtime:** Docker daemon is not running locally and no cloud `DATABASE_URL` is configured yet, so runtime tests executed against the automatic `JsonFileStore` dev fallback while `PrismaPostgresAdapter` + `schema.prisma` were validated statically.
- **Live Push Notifications (FCM / Expo Push):** Requires EAS `development` build installed on a physical Android phone + Firebase project credentials.
- **Live SMS OTP & WhatsApp delivery:** Deliberately kept in free dev-fake/simulator mode so zero money is spent without approval.
- **Human native Telugu copy review:** Every Telugu string in `packages/ui/src/i18n/te.ts` is marked `// REVIEW(te)` for native speaker sign-off.

---

## 4. What Is Needed From You Next

1. **Review the English & Telugu screenshot gallery** (`all_screens_en_te_gallery.md` / zip) and confirm visual polish & Telugu phrasing.
2. **Database & Hosting (Mumbai `ap-south-1`):** Start Docker Desktop locally (`docker compose up -d`) or provide a Mumbai PostgreSQL `DATABASE_URL` to run `npx prisma migrate deploy`.
3. **Paid Messaging Approval (before going live):** Approve TRAI DLT registration + SMS provider (**MSG91** or **Fast2SMS**) for real Parent/Staff OTP, and WhatsApp Business API when ready.
4. **Expo / EAS Account + Physical Android Phone:** Run `eas build --profile development --platform android` to test real push notifications and budget-phone large-font/offline behavior.
5. **Git Push & Play Store:** All work is committed locally on `main` — tell me when you want to push or prepare Play Store uploads.
