# SchoolChapter — Pre-Release & Google Play Checklist (Part E)

> **Status:** Ready for real-device QA, external provider credentials, and human Telugu copy review. Nothing has been published or billed.

---

## 1. Google Play Data Safety Form — Prepared Answers

| Play Console Question | Prepared Answer |
|---|---|
| Does your app collect or share any of the required user data types? | **Yes** — minimal school identity & educational records only. |
| Is all user data collected encrypted in transit? | **Yes** (HTTPS / TLS 1.2+ required in production). |
| Do you provide a way for users to request that their data be deleted? | **Yes** — in-app via **Profile → Request account deletion** (`POST /auth/deletion-request`) and via the school office contact listed in **Help**. |
| Data collected — **Personal info** | Name, Mobile phone number (parents/staff), School Admission ID (students). Used strictly for **App functionality & Account management**. Not shared with third parties; not used for advertising. |
| Data collected — **Educational / School records** | Attendance, class diary, homework completion, published exam marks, fee ledger & receipts, calendar RSVPs. |
| Data **NOT** collected | Aadhaar / Government IDs, Religion, Caste, Biometrics, Precise/Approximate GPS Location, Contacts list, Call logs, Advertising ID, Financial bank/card numbers. |
| Advertising / Analytics SDKs | **None.** Zero ad SDKs, zero third-party behavioral tracking SDKs. |
| Target audience & Families policy | **Children & Families (Under-18 students)** — Family app requires verified parental consent (`PARENTAL_CONSENT_REQUIRED`) before any under-18 student signs in. |

---

## 2. India DPDP Act (2023 & 2025 Rules) Review Checklist

- [x] **Verifiable Parental Consent Gate:** Under-18 student sign-in (`POST /auth/student/login`) is blocked with HTTP `403 PARENTAL_CONSENT_REQUIRED` until a linked guardian explicitly accepts consent during sign-in.
- [x] **Data Minimization:** Schema and UI never ask for Aadhaar, caste, religion, biometrics, or live GPS location.
- [x] **Purpose Limitation & Isolation:** Server enforces organisation, branch, section, and guardian-link boundaries on every endpoint using Bearer tokens (spoofed `x-actor-*` headers return HTTP `403 REJECTED_ACTOR_HEADERS`).
- [x] **Session Hygiene:** `expo-secure-store` on native devices; 5-try brute-force lockout (HTTP `423`); **Sign out on all devices** (`POST /auth/logout-all`) revokes all active tokens immediately.
- [x] **Data Principal Rights:** In-app Privacy Policy (`ProfileSheet` & `Help`) + logged **Account Deletion Request** (`POST /auth/deletion-request`).
- [x] **Data Residency:** PostgreSQL configuration targets **Mumbai (`ap-south-1`, `Asia/Kolkata`)** (`apps/api/.env.example`).
- [ ] **Human Legal Sign-Off (Needed before live school data):** Have a qualified legal adviser review the school-as-Data-Fiduciary / SchoolChapter-as-Data-Processor DPA before onboarding paying schools.

---

## 3. Low-Cost Android & Slow/Offline Network Device Test Plan

Test on a physical budget Android phone (e.g. **360 dp wide**, Android 11–14, 3–4 GB RAM):

1. **Install Development Builds (required for push notifications — do NOT test remote push on Expo Go):**
   ```bash
   cd apps/family && eas build --profile development --platform android
   cd apps/staff  && eas build --profile development --platform android
   ```
2. **Large Font Accessibility Check (`fontScale` 1.3× and 1.5×):**
   - Set Android *Settings → Display → Font size* to **Largest**.
   - Verify no clipped text, overlapping tabs, or unreachable buttons on:
     - Family Sign-In, Parent Home (with Absence Alert), Student Home
     - Staff Sign-In, Teacher Register (3-column seat grid), Office To Call, Principal Overview, School Setup
   - Verify both **English** and **Telugu** scripts render with Noto Sans / Noto Sans Telugu cleanly.
3. **Offline & Slow 3G Attendance Check:**
   - Open Teacher Register for Class 7A, switch phone to **Airplane Mode**.
   - Mark students and confirm — verify draft saves on device and `Not sent yet` banner appears with `Try again`.
   - Disable Airplane Mode → tap `Try again` → verify single confirmed submission (idempotent, no duplicate absence alert).
4. **Session & Lockout Check:**
   - Sign in on two devices, tap **Sign out on all devices** on Device A, confirm Device B returns to sign-in on next action.
   - Enter wrong password 5 times, confirm 15-minute lockout (`423`).

---

## 4. India DLT & SMS OTP Provider Decision (Pending User Approval — Paid)

Currently, `OTP_DELIVERY_MODE=dev_fake` returns `123456` in development and never sends paid SMS. Before going live with real parents/staff, choose and approve ONE provider:

| Provider | Typical India DLT Cost | Notes |
|---|---|---|
| **MSG91** | ~₹0.15–₹0.22 / OTP SMS | Widely used for Indian schools, strong DLT template tooling & delivery reports. |
| **Fast2SMS** | ~₹0.15–₹0.25 / DLT OTP SMS | Fast onboarding, simple REST API for small-to-medium volume. |

**Prerequisites needed from you before enabling live SMS:**
1. TRAI DLT Entity ID (registered on Jio TrueConnect / Airtel / Vilpower — ~₹5,900 govt/operator registration).
2. Approved DLT Sender Header (e.g. `SCHCHP`) & OTP template ID.
3. Chosen provider API key set in production `.env` (`OTP_DELIVERY_MODE=live`).

---

## 5. Production Infrastructure Checklist (Mumbai `ap-south-1`)

- [ ] Provision managed PostgreSQL in **Mumbai (`ap-south-1`)** (AWS RDS / Neon Mumbai / Supabase Mumbai / Render Singapore-Mumbai).
- [ ] Run `npx prisma migrate deploy` in `apps/api` against production `DATABASE_URL`.
- [ ] Set `NODE_ENV=production` (automatically disables `/auth/dev-login` and `/dev/*` routes).
- [ ] Provision private object storage (S3 Mumbai / Cloudflare R2) with signed short-lived URLs for study files & photo albums.
- [ ] Configure Firebase Cloud Messaging (`google-services.json`) + Expo Push credentials for real device notifications.
- [ ] Complete native Telugu speaker review of every `// REVIEW(te)` line in `packages/ui/src/i18n/te.ts`.
