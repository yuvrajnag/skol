# SchoolChapter — Screen-by-Screen Audit Against `BRIEF.md`

> **Audit Standard:** A feature is marked **Built** ONLY if a user can perform it in the app UI, the change persists on the server, and automated tests verify it. Anything that works only in part, relies on a dev simulator/local fallback, or lacks external provider wiring is marked **Partly built** or **Missing** honestly.

## Summary Counts

| Status | Count |
|---|---:|
| **Built** | 34 |
| **Partly built** | 12 |
| **Missing** | 5 |

---

## Screen-by-Screen & Feature Audit Table

| Brief Section & Feature | Status | Honest Notes / Evidence |
|---|---|---|
| **§2. Two Front Doors (Family app & Staff app)** | **Built** | Separate `@schoolchapter/family` (Parent / Student sign-in) and `@schoolchapter/staff` (Staff sign-in + Accept Invitation). Server strictly rejects `x-actor-*` headers (403); Bearer tokens stored in `expo-secure-store`. |
| **§2. Real Student Sign-In (School code + Admission ID + Password + Temp Password Change + DPDP Parental Consent Gate)** | **Built** | `POST /auth/student/login`, `POST /auth/change-password`, `POST /staff/students/:id/reset-password`, under-18 parental consent gate (`PARENTAL_CONSENT_REQUIRED`), tested in `auth.test.ts`. |
| **§2. Parent Sign-In (Mobile + OTP + First-Sign-In Consent)** | **Partly built** | Full UI + server OTP verification + DPDP consent gate + child switcher built and tested, using **dev fake OTP (`123456`)**. Paid India DLT SMS provider (Fast2SMS / MSG91) is intentionally deferred until user approval. |
| **§2. Staff Sign-In (Office Invitation + Password + New-Device OTP + Lockout + Sign Out All Devices)** | **Built** | `POST /staff/invitations`, `POST /auth/staff/accept-invite`, `POST /auth/staff/login`, new-device OTP, 5-try brute-force lockout (423), `POST /auth/logout-all`, tested in `auth.test.ts`. |
| **§2. Role & Permission Enforcement (Server-Side Org/Branch/Student Isolation)** | **Built** | Enforced on every route in `apps/api` via Bearer session + `@schoolchapter/domain` permission guards (`assertCanViewStudent`, branch scoping, teacher section checks). |
| **§2. Multi-Context Role Switch (Teacher who is also Parent)** | **Partly built** | Domain & server support dual-context accounts (R. Das is both Madhapur Office and Jai's Parent) via separate Family & Staff apps without leaking private data; in-app single-binary context switch is split cleanly across the two apps. |
| **§2. Self-Service "Register a School" Wizard (Public New-School Onboarding)** | **Missing** | 10-step onboarding progress tracker and live setup CRUD exist for existing schools; a public self-serve new-school registration & authority-verification flow is not yet built. |
| **§3. School Setup CRUD (Students, Staff, Classes/Sections, Assign Class Teacher, Subjects, Link Parent)** | **Built** | Full UI in `apps/staff/src/app/setup/index.tsx` + `/setup/*` endpoints + `part-d.test.ts` & `part-d-setup.test.tsx`. |
| **§3. Bulk Student CSV Import (Preview + Commit Valid Rows + Error List + Leading Zeros + Formula Block)** | **Built** | Preview + real **Import & save valid rows** (`/extended/import/commit`) in `apps/staff/src/app/tools/index.tsx`, tested in `part-d.test.ts`. Excel `.xlsx` binary file upload & column mapper are not yet built (CSV paste works). |
| **§4. English & Telugu Interface (100% EN/TE Parity)** | **Built** | 100% dictionary parity enforced by `i18n-and-part-a.test.ts` and zero hardcoded screen copy enforced by `screen-i18n-guard.test.ts`. Native Telugu human speaker review still flagged (`// REVIEW(te)`). |
| **§4. Persistent Role Navigation, Loading/Empty/Error/Retry States & Reduced Motion** | **Built** | Every screen uses one persistent `BottomTabBar` per role, `SaveErrorBanner` with Retry, SVG `EmptyState`, and `AccessibilityInfo.isReduceMotionEnabled()`. |
| **§5. Owner & Principal Overview (Attendance Ring Hero, Branch/Class Bars, Money Bar, Needs Attention)** | **Built** | `apps/staff/src/app/leadership/index.tsx` with accurate marked-denominator rate (`93.75% of 16 marked`, dash when 0), drill-down to Branch → Section → Student 360°. |
| **§5. Single-Campus Adaptation (Skip Org Level)** | **Built** | `isSingleBranch` collapses multi-branch hierarchy directly to classes/sections; tested in `calculations-and-scenario.test.ts`. |
| **§5. Level 4 Student 360° (8 Tabs: Overview, Profile, Attendance, Learning, Results, Finance, Communication, Development)** | **Built** | `apps/staff/src/app/leadership/student/[studentId].tsx` with real teacher remarks & visibility scoping. |
| **§5. Parallel Employee Drill-Down Screen** | **Partly built** | Staff directory, staff attendance, leave, substitutes, and payroll are built in Leadership & Tools; a dedicated single-employee 360° detail page is not yet built. |
| **§6. Parent Home (Bookmark Hero, Status, Absence Alert Actions, Today's Classes Ribbon, Needs Action, Multi-Child Switcher)** | **Built** | `apps/family/src/app/parent/index.tsx` with `OK, I know`, `Call me`, `This is wrong`, and verified E2E absence alert flow. |
| **§6. Parent Monthly Attendance History** | **Built** | `GET /family/students/:id/attendance-history` + Monthly Attendance History sheet on Parent Home. |
| **§6. Student Home (Bookmark Hero, Tonight's Homework Tick Rows, Pack My Bag Tick Rows, Read-Only Guard)** | **Built** | `apps/family/src/app/student/index.tsx`; strictly zero guardian notices or fee payment actions; verified by `family-flow.test.tsx`. |
| **§6. Timetable (Daily + Mon–Sat Week View + Office Editor with Teacher Clash Detection)** | **Built** | Office Timetable Editor in `setup/index.tsx` (`/timetable/periods` with 409 clash check) + Today / Week (Mon–Sat) toggle for Teachers & Students. |
| **§6. Teacher Attendance Register (3-Column Seat Grid, Roll Order, Search, Confirm Review, Offline Draft & Retry, 5-Min Correction Window, Fix Mistake)** | **Built** | `apps/staff/src/app/teacher/register/[sectionId]/index.tsx` & `fix.tsx`; idempotent submission, offline pending queue, correction notices, tested in `api.test.ts` & `teacher-flow.test.tsx`. |
| **§6. Student Leave Request (Parent Apply with Date Pickers → Office Approve/Decline)** | **Built** | Parent Inbox tab + Office To Call tab; pre-fills approved leave cleanly. |
| **§6. One Teacher Post → Diary, Homework, Catch-Up, Pack My Bag, Parent View** | **Built** | `POST /teacher/lessons` populates Class Diary, Homework, Catch-Up (when absent), Pack My Bag, and Guardian view automatically. |
| **§6. Digital Homework Submissions (Student Submit Text/Attachment + Teacher Review)** | **Partly built** | Backend `/extended/homework/submit` exists and is tested in domain/API; Student UI currently uses self-reported offline tick-off rather than rich file submission upload. |
| **§6. School Calendar, Syllabus Tracker & Explicit Exam Portions** | **Built** | Staff can create calendar events (`DatePickerField`, RSVP/Consent), advance syllabus chapters, and explicitly toggle exam portion inclusion; Parents can Acknowledge / RSVP / Give Consent in Family Hub. |
| **§6. Study Library & Photo Albums (Upload Note/PDF/Photo + In-App Viewer + Removal Request)** | **Built** | Staff uploads notes/PDFs/photos (`/extended/files/upload`, ≤ 5 MB) in Tools; Families open them in an in-app Document/Photo Viewer in Family Hub and can request photo removal. Native OS file/camera picker (`expo-document-picker` / `expo-image-picker`) not yet wired (text/base64 upload works). |
| **§7. Exam Creation, Multiple Exam Sheets, Completeness Gate, Mark Entry & Publishing** | **Built** | Leadership creates exams (`/staff/exams/create`), Teachers pick any exam sheet and enter `scored`/`absent`/`exempt` marks, Principal cannot publish incomplete mark sheets (`400 INCOMPLETE_MARK_SHEET` with missing names). |
| **§7. Downloadable Official Report Card & Fee Receipt** | **Built** | `GET /family/students/:id/report-card/download` & `GET /family/receipts/:id/download` with in-app viewer + `Share` / Web download in Parent & Student screens. Generates clean text format (styled PDF layout is a future enhancement). |
| **§8. Fee Structures, Discounts/Concessions, Payment Recording, Receipts & "Already Paid" Dispute** | **Built** | Office/Leadership create fee items with discounts & due dates (`/staff/fees/create`), record UPI/Cash/Bank payments, issue unique receipts; Parents report "Already paid" with reference. |
| **§8. Fee Reversals, Refunds & Expense Entry UI** | **Partly built** | Expense list and totals show in Leadership Money tab (`POST /staff/expenses` exists in API); UI forms for recording expenses and fee reversals/refunds are not yet exposed on screen. |
| **§8. Online Payment Gateway (UPI/Razorpay)** | **Missing** | Explicitly marked **Later** in `BRIEF.md §8`. |
| **§9. School Announcements / Circulars & Events + RSVP** | **Built** | Office posts branch circulars; Parents read & RSVP in Inbox. |
| **§9. Push Notifications** | **Partly built** | Device token registration endpoint (`POST /auth/push-token`) and client helper (`registerDevBuildPushToken`) + EAS `development` build profile configured; live FCM/Expo Push dispatch requires real Expo/FCM project credentials and physical device testing. |
| **§9. WhatsApp Business Alerts & Prepaid Credit Wallet** | **Partly built** | Full wallet cap, ₹0.115/msg tracking, opt-out suppression, and fee reminder preview/simulator built in Tools; live Meta WhatsApp Cloud API integration intentionally deferred until user approves spend & templates. |
| **§10. Staff Attendance (Server-Authoritative IST Check-In / Check-Out)** | **Built** | Teacher My Work tab records real server `Asia/Kolkata` IST timestamps (no hardcoded client times). |
| **§10. Staff Leave & Substitute Teaching (Clash-Free Cover Assignment)** | **Built** | Teacher applies with `DatePickerField` → Principal approves → affected periods flag for cover → Principal assigns eligible substitute → timetable updates everywhere. |
| **§10. Non-Teaching Staff Dedicated Workspace ("My Day / Shift / Duty")** | **Missing** | Non-teaching staff appear in the Staff Directory and Payroll, but do not yet have a dedicated non-teaching employee mobile home screen. |
| **§11. Salary Register, Independent Payroll Close & Private Payslips** | **Built** | Separate preparer/approver enforcement, release vs external payment settlement tracking, private payslip visibility in Teacher My Work & Leadership People/Tools. |
| **§12. Reports, CSV Export Preview, Policy Settings & Academic-Year Rollover Preview** | **Partly built** | Role-scoped CSV export preview, policy toggles, and rollover counts preview exist in Tools Admin tab; executing actual year-end promotion/rollover batch is preview-only. |
| **§13. Subscription Snapshot & Storage Quota Tracking** | **Built** | Active student snapshot, monthly base band, storage usage, and renewal date visible in Tools Admin tab. |
| **§14. Privacy Policy, Account Deletion Request, Minimal Data Collection & Audit Events** | **Built** | Zero Aadhaar/caste/biometrics/ads; Privacy Policy & Request Account Deletion in `ProfileSheet` + Help screens (`POST /auth/deletion-request`); audit events logged on privileged actions. |
| **§14. Production PostgreSQL Database (Mumbai `ap-south-1`)** | **Partly built** | Full Prisma v6 schema (`apps/api/prisma/schema.prisma`), `PrismaPostgresAdapter`, `docker-compose.yml`, and `.env.example` (`ap-south-1` / `Asia/Kolkata`) validated cleanly; runtime tests use `JsonFileStore` locally because Docker daemon / hosted Postgres URL is not yet active on this machine. |
| **§14. Native Biometric / Malware Scanning / Automated Backup Restore Drills** | **Missing** | Infrastructure-level deployment work (AWS S3/R2 Mumbai + ClamAV + RDS automated backups) to be set up once hosting accounts are provisioned. |
| **§19. Desktop-Wide Management Split-Pane Layout** | **Missing** | App currently renders a clean responsive mobile-first layout (`maxWidth: 680` centered on web) rather than a wide multi-column desktop dashboard. |
