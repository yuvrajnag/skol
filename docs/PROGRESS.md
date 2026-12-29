# SchoolChapter — Implementation Progress

Last updated: 2026-12-29

## Locked Decisions & Constraints
- Autonomous execution of Parts A → E in order; local git commits after each feature (no push).
- Server rejects `x-actor-*` headers in Part C (replaced with server-verified sessions); server-generated IST timestamps (`Asia/Kolkata`).
- Parental consent recorded before an under-18 student signs in.
- Fake OTP in development (no paid SMS provider added without user approval).
- Mumbai region (`ap-south-1` / `asia-south1`) targeted for cloud/DB deployment docs & config.
- Development build configured for push notifications (no Expo Go remote push dependency).

---

## Done & Verified

### Part A — Fix what is wrong *(Complete)*
- [x] **A1: Block half-entered exam publishing + exam sheets list + server IST timestamps + short date formatter + isolate 40-student class**
  - *Verified how:* `packages/domain` unit tests (`IncompleteMarkSheetError` blocks 2/6 publish and lists all 4 missing students; allows publish once all 6 have marks or `absent`; `formatShortSchoolDate` → `"15 Jul"` / `"15 జూలై"`; `formatIstTime` → IST `HH:mm`), `apps/api` HTTP tests (400 `INCOMPLETE_MARK_SHEET` + missing names, 200 after completion, server IST timestamp on punch, `store.reset()` defaults to 22 students).
- [x] **A2–A4: 100% EN/TE translations + hard-coded text guard test + DatePickerField + real exam selector + human-readable labels/dates + single persistent bottom bar per role + Staff Help + save error+retry everywhere**
  - *Verified how:* `apps/api/src/__tests__/screen-i18n-guard.test.ts` scans every `.tsx` screen in `apps/family` and `apps/staff` and passes with 0 hard-coded UI strings; `apps/staff/__tests__/i18n-and-part-a.test.ts` verifies 100% EN/TE key parity, Telugu translations, Staff Help free of child/family copy, and human-readable label/date formatting; `apps/family/__tests__/family-flow.test.tsx` verifies Parent Absence Alert flow + save-error Retry recovery; `apps/api/src/__tests__/api.test.ts` verifies full E2E Anita absent → 5-min dispatch → S. Rao sees alert & acknowledges → Office To Call updates → Diya remains absent.

---

### Part B — Redesign *(Complete)*
- [x] **B1–B2: Signature SVG Bookmark Header, Editorial Hierarchy, Screen Redesigns, SVG Empty States & Haptics**
  - *Details:* Installed `react-native-svg` and `expo-haptics`; built `BookmarkHeader` (`#C2410C` → `#9A3412` SVG gradient with bookmark notch, white text, home screens only), `BookmarkLogoMark`, `AttendanceRing`, `ProgressBarLine`, `MoneyComparisonBar`, `ActionCard` (soft-shadow raised card reserved for the thing to act on), `DividerRow` (plain hairline-divided lists without box borders around everything), `EmptyIllustration` (original two-tone `#1C1917` + `#FF6A00` line drawings), reduced-motion-aware `BottomSheet`, `SeatTile` scale animation, and `SentTick` + light/success haptics on save.
  - *Redesigned screens:* Family Sign-In, Staff Sign-In, Parent Home (bookmark hero, horizontal Today's classes ribbon with "Now" marker, Needs Action divider list, single "More" list), Student Home (bookmark hero, Tonight's homework large tick rows, Pack My Bag tick rows), Teacher Home, Teacher Register (3-column seat grid with initials, first name, roll number, colour+icon+word status, 4 large choices sheet, live counter beside bottom primary button), Office Home (call waiting count hero + raised top call card), Principal/Owner Overview (attendance ring hero, per-class/branch progress bars, money collected vs money due bar).
  - *Verified how:* `npm run verify` (typecheck + lint + all tests including hard-coded text guard & EN/TE parity).

---

### Part C — Real Accounts & PostgreSQL Database *(Complete)*
- [x] **C1–C3: Reject `x-actor-*` headers, Real Bearer Auth, Scrypt Hashing, Lockout, Secure Storage, Sign-Out All Devices, Parental Consent Gate, Fake Dev OTP & Prisma PostgreSQL Schema**
  - *Details:* Server strictly rejects `x-actor-*` / `x-org-id` headers (HTTP 403 `REJECTED_ACTOR_HEADERS`). Implemented scrypt password hashing (`N=16384`, random salt, `timingSafeEqual`), 5-try brute-force lockout (15 min, HTTP 423), SHA-256 hashed Bearer session tokens stored in `expo-secure-store`, **Sign out on all devices**, **Change password**, **Privacy policy**, and **Account deletion request**. Implemented all 3 real sign-in flows: Student (`schoolCode` + `admissionId` + password, forced temp password change, office reset, and DPDP under-18 parental consent gate), Parent (mobile + fake dev OTP + first-sign-in parental consent), and Staff (office invitation + mobile/password + new-device OTP). Demo quick-pickers are compiled out when `!__DEV__` and call `/auth/dev-login` (disabled in `NODE_ENV=production`). Expanded `apps/api/prisma/schema.prisma` for full PostgreSQL deployment (validated & Prisma Client generated) with `PrismaPostgresAdapter`, `docker-compose.yml`, and `.env.example` targeting Mumbai (`ap-south-1` / `Asia/Kolkata`).
  - *Verified how:* `apps/api/src/__tests__/auth.test.ts` (3 end-to-end suites covering header rejection, under-18 parental consent gate, parent OTP + consent, student temp password + forced change + office reset, staff new-device OTP, office invitations, 5-attempt lockout, and sign-out all devices), `npx prisma validate && npx prisma generate`, and full `npm run verify`.

---

## In Progress
- [ ] **Part D:** Missing screens (Setup CRUD, Bulk CSV Import commit + error list, Timetable editor + week view, Exam & Fee builders, Calendar event creation & Study Library file upload/viewer, Monthly attendance history, Receipt & Report Card downloads, Push notifications dev-build setup, updated `BRIEF.md` audit table).
- [ ] **Part E:** Pre-release hardening (app icon & splash, EAS config, Play Data Safety & DPDP parental consent checklist, offline/slow-network verification, full English + Telugu screenshots of every screen).

---

## Not Verified Yet / Needs From User
- **Live PostgreSQL database:** Docker daemon is not running and local `psql` is not installed on this machine; Part C will provide full Prisma schema, migrations, Postgres repository implementation, and local dev fallback until PostgreSQL is started (`docker compose up -d` or Mumbai hosted Neon/Supabase `DATABASE_URL`).
- **Real physical Android phone testing:** Requires user's low-cost Android device / `adb` connection (`adb` not installed on this machine) for live Expo Go / dev-build testing and real FCM push delivery.
- **India DLT + SMS OTP provider:** Requires user's DLT Principal Entity registration (₹5,900/yr) and provider approval (Fast2SMS or MSG91) before sending live OTP SMS.
- **EAS / Play Console credentials:** Signed `.aab` release builds and Play Store submission require user's Expo/EAS account, keystore, and Google Play Console account.
- **Native Telugu review:** All Telugu strings are marked `REVIEW(te)` and should be reviewed by a native Telugu speaker before school pilot.
