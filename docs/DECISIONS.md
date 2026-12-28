# Daybook — Engineering & Product Decisions

This log records Milestone 1 decisions, reconciliations between the build prompt and `BRIEF.md`, and small implementation choices.

## 2026-12-28 — Milestone 1 Baseline

1. **Source of truth reconciliation (`build prompt` vs `BRIEF.md`):**
   - **Technology & build order:** Build prompt wins. Expo (React Native) + TypeScript strict mode + Expo Router monorepo (`packages/domain`, `apps/mobile`), starting with Milestone 1 on-device connected attendance before Milestone 2 backend.
   - **Product behaviour:** `BRIEF.md` wins where more specific:
     - Guardians can **Acknowledge**, **Request a callback**, or **Report an error** on an absence notice (none of which alters attendance directly).
     - Before dispatching a queued absence notice after the 5-minute correction window, the domain rule rechecks both the student's current attendance status and whether the guardian's `GuardianLink` is still active.
     - Register carries an integer `version` field to support optimistic concurrency and prevent silently overwriting a newer confirmed register during offline sync.
     - Notice text uses the Lakeview School wording drafts from `BRIEF.md` §9 (with Telugu translations marked for native-speaker review).
2. **Package manager & monorepo layout:** Using npm workspaces (`packages/*`, `apps/*`) with Node 22 and Expo's automatic SDK 52+ monorepo Metro resolution.
3. **Expo Router paths:** Real route folders (`app/teacher/`, `app/guardian/`, `app/office/`, `app/leadership/`) instead of Expo Router `(groups)` so workspace index screens have distinct paths and never collide at `/`.
4. **Dual-role demo persona:** **R. Das** is both Madhapur Office coordinator and verified guardian of **Jai Das** (Madhapur 7B, admission ID `00072`), matching `BRIEF.md` §3 and enabling live staff↔family context switching in Milestone 1.
5. **Incomplete registers:** Submitting a partial register saves with `status: 'incomplete'`, displays its marked and unmarked counts, and is visible to Office and leadership as incomplete, but queues **no** guardian absence notices until the full register is submitted (`status: 'submitted'`).
6. **Follow-up visibility on acknowledgement:** When a guardian acknowledges an absence notice, the Office follow-up task updates to `acknowledged` and remains visible until Office explicitly closes it.
7. **Sign-out & context switching:** Signing out or switching between staff and family contexts clears all in-memory private screen state, while preserving the local demo store on-device (resettable explicitly via the `__DEV__`-only "Reset demo data" action).
8. **Privacy enforcement in schemas:** `StudentSchema` uses Zod `.strict()` and excludes Aadhaar, religion, caste, biometrics, location, and medical fields.
9. **Running on Android in Milestone 1:** Expo Go for Milestone 1 verification on a real Android device; standalone Android App Bundle (AAB) targeting Google Play's required Android API level (API 36) is planned for Milestone 5.
10. **40-student & Telugu layout verification:** Automated tests cover functional flows and key parity; a manual phone checklist covers the 60-second 40-student completion target and Telugu large-font visual inspection on real hardware.
