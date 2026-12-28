# SchoolChapter — Engineering & Product Decisions

This log records Milestone 1 decisions, reconciliations between the build prompt and `BRIEF.md`, and architectural updates.

## 2026-12-28 — Change of Direction: SchoolChapter & SchoolChapter Staff

1. **Final app names & two-app split:**
   - **SchoolChapter** (`apps/family`, placeholder Android package `app.schoolchapter.family`) — for students and parents/guardians.
   - **SchoolChapter Staff** (`apps/staff`, placeholder Android package `app.schoolchapter.staff`) — for teachers, office staff, principals, and school owners.
   - Replaces the single `apps/mobile` app and removes all `Daybook` / `SkolX` / `Skoly` references. Workspace packages use the `@schoolchapter/*` scope (`@schoolchapter/domain`, `@schoolchapter/ui`, `@schoolchapter/api`, `@schoolchapter/family`, `@schoolchapter/staff`). Final Android package IDs will be confirmed before any Play Store upload.
   - A staff member who is also a parent (e.g. R. Das) installs both apps; the in-app staff/family context switch is removed.
   - Both apps place Expo Router routes under `src/app/` (matching `AGENTS.md`, copied into both apps) and never show school figures before sign-in.
2. **Shared local API server in Milestone 1 (`apps/api`):**
   - Two separate apps on a phone cannot share on-device `AsyncStorage`, so Milestone 1 adds a small TypeScript HTTP server (`apps/api`) running `@schoolchapter/domain` rules and saving to a git-ignored JSON file (`apps/api/.data/store.json`).
   - Enforces domain permission checks and runs the 5-minute queued-notice timer on the server.
   - Teacher register drafts remain local on the phone; when the server is unreachable, the app shows **"Not sent yet"**.
   - Strictly for development with fictional data — real PostgreSQL/Prisma and authentication arrive in Milestone 2.
3. **Design system (`packages/ui` — white & orange):**
   - Calm, spacious, white-and-orange aesthetic: `#FFFFFF` background, `#1C1917` ink, `#57534E` muted text, `#EFEBE8` dividers, `#FF6A00` brand accent/icons (never white text on `#FF6A00`), `#C2410C` primary action buttons with white text, `#FFF3EA` soft orange highlight.
   - Status tokens (always paired with word + icon): Present (`#15703A` / `#E7F5EC`), Late (`#7A5B00` / `#FFF6D1`), Absent (`#B3261E` / `#FBEAE8`), Leave (`#2E5AA8` / `#E8F0FC`).
   - Golden-ratio spacing scale: `8, 13, 21, 34, 55` (plus `4` for tiny gaps); screen sides `21`, between groups `34`, inside a group `13`.
   - Typography: **Plus Jakarta Sans** (English) + **Noto Sans Telugu** (Telugu); sizes `14` (small labels only), `16` (body), `21` (heading), `26` (title), `42` (one big number).
   - Shape & ergonomics: corners `13`, bottom sheets `21`, main bottom button `55` high full width, every touch target ≥ `48`.
4. **Domain rules & Milestone 1 bug fixes (Step 1):**
   - **Re-marked absence:** Correcting `absent` → `late` (correction notice sent) → `absent` again creates a new `absence` notice linked to the earlier notice chain and reopens/creates the office follow-up.
   - **Stale call list:** Correcting an absent child to `present`, `late`, or `approved_leave` after a notice was sent auto-resolves the office follow-up with `"Corrected to <status>"` — *unless* the guardian requested a callback (`callback_requested`) or reported an error (`error_reported`), in which case the follow-up remains open with the correction note attached.
   - **Unique notice IDs:** Every notice receives a unique ID (never reusing a cancelled notice's ID when re-marked absent).
   - **Student role:** Added read-only `student` role (`context: 'family'`) linked via `Student.personId` (seeded for Jai Das `00072` and Diya Rao `00071`). Students can view only their own attendance status, never see guardian notices, and cannot acknowledge.
5. **Preserved product & privacy rules:**
   - `BRIEF.md` (kept outside the public repo and never committed) continues to govern product behaviour.
   - Privacy: minimal student records (`.strict()` schema forbidding Aadhaar, religion, caste, biometrics, location, medical fields), no tracking SDKs, no secrets or real data in git.
   - Incomplete registers show marked/unmarked counts and remain visible to Office, while queuing no guardian notices until fully submitted.
   - Attendance rate = `(present + late) ÷ (present + late + absent)`, dash (`—`) when zero marked, group rate computed from raw totals.
