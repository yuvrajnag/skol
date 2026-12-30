import http, { IncomingMessage, ServerResponse } from 'node:http';
import {
  AccessDeniedError,
  AcknowledgementActionSchema,
  AttendanceStatusSchema,
  ConflictError,
  IdempotencyKeySchema,
  IncompleteMarkSheetError,
  LAKEVIEW_IDS,
  SchoolDate,
  SchoolDateSchema,
  WorkspaceContextSchema,
  assertCanEditRegister,
  assertCanManageFollowUp,
  assertCanViewBranch,
  assertCanViewOrganisationOverview,
  assertCanViewSection,
  assertCanViewStudent,
  canViewGuardianNotices,
  computeBranchAttendanceSummary,
  computeOrganisationAttendanceSummary,
  computeSectionAttendanceSummary,
  computeStudentDayAttendance,
  correctRegisterEntry,
  getAssignedSectionIdsForTeacher,
  getLinkedStudentIdsForGuardian,
  getOwnStudentIdForStudentActor,
  isSingleBranchOrganisation,
  respondToNotice,
  submitRegister,
  updateFollowUp,
} from '@schoolchapter/domain';
import { z } from 'zod';
import {
  extractBearerToken,
  hasRejectedActorHeaders,
  isDevRequestAuthorized,
  resolveSessionActor,
} from './auth';
import { handleAuthenticatedAuthRoute, handlePublicAuthRoute } from './authRoutes';
import { handlePartDRoute } from './adminRoutes';
import { handleExtendedModuleRoute } from './extendedRoutes';
import { handleSchoolModuleRoute } from './moduleRoutes';
import { PersistenceError } from './prismaStore';
import { JsonFileStore } from './store';

export interface DemoPersona {
  personId: string;
  fullName: string;
  preferredLanguage: 'en' | 'te';
  role: 'teacher' | 'office' | 'principal' | 'owner' | 'support' | 'guardian' | 'student';
  context: 'staff' | 'family';
  branchId?: string;
  subtitle: string;
}

export interface OfficeFollowUpListItem {
  id: string;
  branchId: string;
  sectionId: string;
  sectionName: string;
  studentId?: string;
  studentName?: string;
  guardianName?: string;
  registerId: string;
  noticeId?: string;
  date: SchoolDate;
  reason: string;
  status: string;
  assignedToPersonId?: string;
  assignedToName?: string;
  callOutcome?: string;
  updatedAt: string;
}

const SubmitBodySchema = z.object({
  date: SchoolDateSchema,
  statusesByStudentId: z.record(z.string(), AttendanceStatusSchema),
  idempotencyKey: IdempotencyKeySchema,
  expectedVersion: z.number().int().min(1).optional(),
});

const CorrectBodySchema = z.object({
  studentId: z.string().min(1),
  newStatus: z.enum(['present', 'late', 'absent', 'approved_leave']),
  reason: z.string().trim().min(3),
  idempotencyKey: IdempotencyKeySchema,
});

const RespondNoticeBodySchema = z.object({
  action: AcknowledgementActionSchema,
  note: z.string().trim().max(500).optional(),
  idempotencyKey: IdempotencyKeySchema,
});

const UpdateFollowUpBodySchema = z.object({
  assignedToPersonId: z.string().min(1).optional(),
  callOutcome: z.string().trim().max(500).optional(),
  close: z.boolean().optional(),
  idempotencyKey: IdempotencyKeySchema,
});

const ResetBodySchema = z.object({
  demoDate: SchoolDateSchema.optional(),
  includeFortyStudentSection: z.boolean().optional(),
});

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-dev-secret',
  });
  res.end(body);
}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  if (chunks.length === 0) return {};
  const text = Buffer.concat(chunks).toString('utf8').trim();
  if (!text) return {};
  return JSON.parse(text);
}

function getDemoPersonas(store: JsonFileStore, contextFilter: 'staff' | 'family'): DemoPersona[] {
  const ds = store.getDataset();
  const demoPersonIds: Record<'staff' | 'family', string[]> = {
    staff: [
      LAKEVIEW_IDS.personAnita,
      LAKEVIEW_IDS.personRDas,
      LAKEVIEW_IDS.personPrincipalMadhapur,
      LAKEVIEW_IDS.personOwner,
    ],
    family: [
      LAKEVIEW_IDS.personSRao,
      LAKEVIEW_IDS.personRDas,
      LAKEVIEW_IDS.personStudentJai,
      LAKEVIEW_IDS.personStudentDiya,
    ],
  };

  const results: DemoPersona[] = [];
  for (const personId of demoPersonIds[contextFilter]) {
    const person = ds.people.find((p) => p.id === personId);
    if (!person) continue;
    const grant = ds.roleGrants.find(
      (g) => g.personId === personId && g.context === contextFilter && g.active,
    );
    if (!grant) continue;

    let subtitle = '';
    if (grant.role === 'teacher') {
      const assigned = ds.teachingAssignments.find((ta) => ta.personId === personId && ta.active);
      const sec = ds.sections.find((s) => s.id === assigned?.sectionId);
      const branch = ds.branches.find((b) => b.id === grant.branchId);
      subtitle = `${branch?.name ?? ''} · Class ${sec?.name ?? ''}`.trim();
    } else if (grant.role === 'office') {
      const branch = ds.branches.find((b) => b.id === grant.branchId);
      subtitle = `Office · ${branch?.name ?? ''}`.trim();
    } else if (grant.role === 'principal') {
      const branch = ds.branches.find((b) => b.id === grant.branchId);
      subtitle = `Principal · ${branch?.name ?? ''}`.trim();
    } else if (grant.role === 'owner') {
      subtitle = 'Owner · All branches';
    } else if (grant.role === 'guardian') {
      const link = ds.guardianLinks.find((l) => l.guardianPersonId === personId && l.active);
      const student = ds.students.find((s) => s.id === link?.studentId);
      const enr = ds.enrolments.find((e) => e.studentId === student?.id && e.status === 'active');
      const sec = ds.sections.find((s) => s.id === enr?.sectionId);
      const branch = ds.branches.find((b) => b.id === enr?.branchId);
      subtitle = `${student?.fullName ?? ''} · ${branch?.name ?? ''} ${sec?.name ?? ''}`.trim();
    } else if (grant.role === 'student') {
      const student = ds.students.find((s) => s.personId === personId);
      const enr = ds.enrolments.find((e) => e.studentId === student?.id && e.status === 'active');
      const sec = ds.sections.find((s) => s.id === enr?.sectionId);
      const branch = ds.branches.find((b) => b.id === enr?.branchId);
      subtitle = `Class ${sec?.name ?? ''} · ${branch?.name ?? ''}`.trim();
    }

    results.push({
      personId: person.id,
      fullName: person.fullName,
      preferredLanguage: person.preferredLanguage,
      role: grant.role,
      context: grant.context,
      branchId: grant.branchId,
      subtitle,
    });
  }
  return results;
}

export interface ApiServerOptions {
  store: JsonFileStore;
  now?: () => string;
  enableNoticeTimer?: boolean;
  allowDev?: boolean;
  allowPublicSchoolSignup?: boolean;
  devAccessSecret?: string;
  getClientIp?: (req: IncomingMessage) => string;
}

export function createApiServer(options: ApiServerOptions): {
  server: http.Server;
  stopTimer: () => void;
} {
  const { store } = options;
  const nowFn = options.now ?? (() => new Date().toISOString());
  const allowDev = options.allowDev ?? process.env.ALLOW_DEV === 'true';
  const allowPublicSchoolSignup =
    options.allowPublicSchoolSignup ?? process.env.ALLOW_PUBLIC_SCHOOL_SIGNUP === 'true';
  const devAccessSecret = options.devAccessSecret ?? process.env.DEV_ACCESS_SECRET;
  const getClientIp = options.getClientIp ?? ((req: IncomingMessage) => req.socket.remoteAddress ?? '');

  // Automatically dispatch queued notices once their 5-minute window elapses.
  let timer: NodeJS.Timeout | null = null;
  if (options.enableNoticeTimer !== false) {
    timer = setInterval(() => {
      void store.dispatchNotices(nowFn(), false).catch((err) => {
        console.error('[SchoolChapter API] Background notice dispatch write failed:', err);
      });
    }, 15_000);
    timer.unref();
  }

  const server = http.createServer(async (req, res) => {
    if (req.method === 'OPTIONS') {
      sendJson(res, 204, {});
      return;
    }

    try {
      const host = req.headers.host ?? 'localhost';
      const url = new URL(req.url ?? '/', `http://${host}`);
      const pathname = url.pathname;
      const method = req.method ?? 'GET';

      // Opportunistically dispatch any due 5-min notices before serving reads.
      await store.dispatchNotices(nowFn(), false);

      // SECURITY: Always reject legacy trusted x-actor-* headers on every request!
      if (hasRejectedActorHeaders(req)) {
        sendJson(res, 403, {
          error: 'Trusted actor headers are rejected. Sign in with a real session token.',
          code: 'REJECTED_ACTOR_HEADERS',
        });
        return;
      }

      const devAuth = isDevRequestAuthorized({
        allowDev,
        devAccessSecret,
        clientIp: getClientIp(req),
        providedSecret:
          typeof req.headers['x-dev-secret'] === 'string' ? req.headers['x-dev-secret'] : undefined,
      });

      // Public authentication routes (Student login, Parent OTP, Staff login/OTP/invite, gated dev-login)
      if (pathname.startsWith('/auth/')) {
        const publicAuth = await handlePublicAuthRoute({
          method,
          pathname,
          store,
          now: nowFn(),
          readBody: () => readJsonBody(req),
          devAuth,
          allowPublicSchoolSignup,
        });
        if (publicAuth.handled) {
          sendJson(res, publicAuth.status ?? 200, publicAuth.payload ?? {});
          return;
        }
      }

      // Health & metadata (never exposes school figures!)
      if (method === 'GET' && pathname === '/health') {
        const state = store.getState();
        sendJson(res, 200, {
          ok: true,
          demoDate: state.demoDate,
          includeFortyStudentSection: state.includeFortyStudentSection,
          noticeWindowMinutes: 5,
        });
        return;
      }

      // Fictional demo personas list for sign-in (ONLY when ALLOW_DEV=true + localhost/secret)
      if (method === 'GET' && pathname === '/demo/people') {
        if (!devAuth.allowed) {
          sendJson(res, 403, {
            error: 'Demo personas endpoint is disabled outside local dev mode.',
            code: devAuth.code ?? 'DEV_MODE_DISABLED',
          });
          return;
        }
        const contextParam = url.searchParams.get('context');
        const parsed = WorkspaceContextSchema.safeParse(contextParam);
        if (!parsed.success) {
          sendJson(res, 400, { error: 'Expected query param context=staff|family' });
          return;
        }
        sendJson(res, 200, {
          demoDate: store.getDemoDate(),
          people: getDemoPersonas(store, parsed.data),
        });
        return;
      }

      // Development-only helpers (STRICTLY gated by ALLOW_DEV=true + localhost or x-dev-secret!)
      if (pathname.startsWith('/dev/')) {
        if (!devAuth.allowed) {
          sendJson(res, 403, {
            error:
              devAuth.code === 'DEV_MODE_DISABLED'
                ? 'Dev routes are disabled. Set ALLOW_DEV=true for local development.'
                : 'Dev routes only accept requests from localhost or with a valid x-dev-secret header.',
            code: devAuth.code ?? 'DEV_MODE_DISABLED',
          });
          return;
        }
      }

      if (method === 'POST' && pathname === '/dev/reset') {
        const raw = await readJsonBody(req);
        const body = ResetBodySchema.parse(raw);
        const nextState = await store.reset(body);
        sendJson(res, 200, {
          ok: true,
          demoDate: nextState.demoDate,
          includeFortyStudentSection: nextState.includeFortyStudentSection,
        });
        return;
      }

      if (method === 'POST' && pathname === '/dev/dispatch-notices') {
        const result = await store.dispatchNotices(nowFn(), true);
        sendJson(res, 200, { ok: true, ...result });
        return;
      }

      if (method === 'POST' && pathname === '/dev/demo-date') {
        const raw = await readJsonBody(req);
        const { demoDate } = z.object({ demoDate: SchoolDateSchema }).parse(raw);
        const nextState = await store.setDemoDate(demoDate);
        sendJson(res, 200, { ok: true, demoDate: nextState.demoDate });
        return;
      }

      // All endpoints below require a valid server-verified Bearer session token
      const bearerToken = extractBearerToken(req);
      const resolved = bearerToken
        ? resolveSessionActor(store.getAuth(), bearerToken, nowFn())
        : null;
      if (!resolved) {
        sendJson(res, 401, { error: 'Sign in required', code: 'UNAUTHORIZED' });
        return;
      }
      const { actor, session } = resolved;

      // Authenticated auth routes (me, change-password, logout, logout-all, invitations, student reset, deletion, push token)
      const authedAuth = await handleAuthenticatedAuthRoute({
        method,
        pathname,
        actor,
        sessionId: session.id,
        store,
        now: nowFn(),
        readBody: () => readJsonBody(req),
      });
      if (authedAuth.handled) {
        sendJson(res, authedAuth.status ?? 200, authedAuth.payload ?? {});
        return;
      }

      const dateParam = url.searchParams.get('date') ?? store.getDemoDate();
      const date = SchoolDateSchema.parse(dateParam);
      const ds = store.getDataset();
      const orgBranches = ds.branches.filter((b) => b.organisationId === actor.organisationId);

      // --- TEACHER ROUTES ---
      if (method === 'GET' && pathname === '/teacher/sections') {
        const sectionIds = getAssignedSectionIdsForTeacher(ds, actor, date);
        const sections = sectionIds.map((secId) => {
          const summary = computeSectionAttendanceSummary(ds, secId, date);
          const branch = orgBranches.find((b) => b.id === summary.branchId);
          return {
            ...summary,
            branchName: branch?.name ?? '',
            isSingleBranch: isSingleBranchOrganisation(orgBranches),
          };
        });
        sendJson(res, 200, { date, sections });
        return;
      }

      const teacherRegMatch = /^\/teacher\/sections\/([^/]+)\/register$/.exec(pathname);
      if (method === 'GET' && teacherRegMatch) {
        const sectionId = decodeURIComponent(teacherRegMatch[1]!);
        assertCanViewSection(ds, actor, sectionId, date);
        assertCanEditRegister(ds, actor, sectionId, date);

        const section = ds.sections.find(
          (s) => s.id === sectionId && s.organisationId === actor.organisationId,
        )!;
        const branch = orgBranches.find((b) => b.id === section.branchId);
        const grade = ds.grades.find(
          (g) => g.id === section.gradeId && g.organisationId === actor.organisationId,
        );
        const register = ds.registers.find(
          (r) =>
            r.organisationId === actor.organisationId &&
            r.sectionId === sectionId &&
            r.date === date,
        );
        const entries = register
          ? ds.registerEntries.filter(
              (e) => e.organisationId === actor.organisationId && e.registerId === register.id,
            )
          : [];
        const entryByStudent = new Map(entries.map((e) => [e.studentId, e]));

        const enrolments = ds.enrolments
          .filter(
            (e) =>
              e.organisationId === actor.organisationId &&
              e.sectionId === sectionId &&
              e.status === 'active' &&
              e.startDate <= date &&
              (!e.endDate || e.endDate >= date),
          )
          .sort((a, b) => a.rollNumber.localeCompare(b.rollNumber, 'en', { numeric: true }));

        const roster = enrolments.map((enr) => {
          const student = ds.students.find(
            (s) => s.id === enr.studentId && s.organisationId === actor.organisationId,
          )!;
          const entry = entryByStudent.get(student.id);
          return {
            student,
            rollNumber: enr.rollNumber,
            status: entry?.status ?? 'unmarked',
            entryId: entry?.id,
          };
        });

        const revisions = register
          ? ds.registerRevisions.filter(
              (r) => r.organisationId === actor.organisationId && r.registerId === register.id,
            )
          : [];

        const queuedNoticesCount = register
          ? ds.notices.filter(
              (n) =>
                n.organisationId === actor.organisationId &&
                n.registerId === register.id &&
                n.deliveryStatus === 'queued',
            ).length
          : 0;

        sendJson(res, 200, {
          section,
          branchName: branch?.name ?? '',
          gradeName: grade?.name ?? section.name,
          isSingleBranch: isSingleBranchOrganisation(orgBranches),
          date,
          register,
          roster,
          revisions,
          queuedNoticesCount,
        });
        return;
      }

      const teacherSubmitMatch = /^\/teacher\/sections\/([^/]+)\/submit$/.exec(pathname);
      if (method === 'POST' && teacherSubmitMatch) {
        const sectionId = decodeURIComponent(teacherSubmitMatch[1]!);
        const body = SubmitBodySchema.parse(await readJsonBody(req));
        const result = submitRegister(ds, actor, {
          sectionId,
          date: body.date,
          statusesByStudentId: body.statusesByStudentId,
          idempotencyKey: body.idempotencyKey,
          now: nowFn(),
          offline: false,
          expectedVersion: body.expectedVersion,
        });
        await store.updateDataset(result.dataset);
        sendJson(res, 200, {
          register: result.register,
          createdNoticesCount: result.createdNotices.length,
          wasDuplicate: result.wasDuplicate,
        });
        return;
      }

      const teacherCorrectMatch = /^\/teacher\/registers\/([^/]+)\/correct$/.exec(pathname);
      if (method === 'POST' && teacherCorrectMatch) {
        const registerId = decodeURIComponent(teacherCorrectMatch[1]!);
        const body = CorrectBodySchema.parse(await readJsonBody(req));
        const result = correctRegisterEntry(ds, actor, {
          registerId,
          studentId: body.studentId,
          newStatus: body.newStatus,
          reason: body.reason,
          idempotencyKey: body.idempotencyKey,
          now: nowFn(),
        });
        await store.updateDataset(result.dataset);
        sendJson(res, 200, {
          entry: result.entry,
          revision: result.revision,
          cancelledNoticesCount: result.cancelledNotices.length,
          correctionNoticesCount: result.correctionNotices.length,
          wasDuplicate: result.wasDuplicate,
        });
        return;
      }

      // --- GUARDIAN ROUTES ---
      if (method === 'GET' && pathname === '/guardian/day') {
        if (actor.activeContext !== 'family' || actor.activeRole !== 'guardian') {
          throw new AccessDeniedError('Only verified parents or guardians can open this view.');
        }
        const linkedIds = getLinkedStudentIdsForGuardian(ds, actor);
        const children = linkedIds
          .map((studentId) => {
            assertCanViewStudent(ds, actor, studentId, date);
            const student = ds.students.find((s) => s.id === studentId);
            const enr = ds.enrolments.find((e) => e.studentId === studentId && e.status === 'active');
            const attendance = computeStudentDayAttendance(ds, studentId, date);
            if (!student || !enr || !attendance) return null;

            const branch = ds.branches.find((b) => b.id === enr.branchId);
            const section = ds.sections.find((s) => s.id === enr.sectionId);
            const grade = ds.grades.find((g) => g.id === enr.gradeId);

            // Only show sent notices addressed to this guardian (never queued or cancelled).
            const notices = canViewGuardianNotices(ds, actor, studentId, date)
              ? ds.notices.filter(
                  (n) =>
                    n.organisationId === actor.organisationId &&
                    n.studentId === studentId &&
                    n.date === date &&
                    n.guardianPersonId === actor.personId &&
                    n.deliveryStatus === 'sent',
                )
              : [];

            const acknowledgements = ds.acknowledgements.filter(
              (a) =>
                a.organisationId === actor.organisationId &&
                a.studentId === studentId &&
                a.guardianPersonId === actor.personId &&
                notices.some((n) => n.id === a.noticeId),
            );

            return {
              student,
              branchName: branch?.name ?? '',
              sectionName: section?.name ?? '',
              gradeName: grade?.name ?? '',
              rollNumber: enr.rollNumber,
              isSingleBranch: isSingleBranchOrganisation(orgBranches),
              attendance,
              notices,
              acknowledgements,
            };
          })
          .filter((x): x is NonNullable<typeof x> => x !== null);

        sendJson(res, 200, { date, children });
        return;
      }

      const guardianRespondMatch = /^\/guardian\/notices\/([^/]+)\/respond$/.exec(pathname);
      if (method === 'POST' && guardianRespondMatch) {
        const noticeId = decodeURIComponent(guardianRespondMatch[1]!);
        const body = RespondNoticeBodySchema.parse(await readJsonBody(req));
        const result = respondToNotice(ds, actor, {
          noticeId,
          action: body.action,
          note: body.note,
          idempotencyKey: body.idempotencyKey,
          now: nowFn(),
        });
        await store.updateDataset(result.dataset);
        sendJson(res, 200, {
          acknowledgement: result.acknowledgement,
          wasDuplicate: result.wasDuplicate,
        });
        return;
      }

      // --- STUDENT ROUTE (own record ONLY, read-only, ZERO guardian notices) ---
      if (method === 'GET' && pathname === '/student/day') {
        if (actor.activeContext !== 'family' || actor.activeRole !== 'student') {
          throw new AccessDeniedError('Only a signed-in student can open this view.');
        }
        const ownStudentId = getOwnStudentIdForStudentActor(ds, actor);
        if (!ownStudentId) {
          throw new AccessDeniedError('No active student record linked to this account.');
        }
        assertCanViewStudent(ds, actor, ownStudentId, date);
        const student = ds.students.find((s) => s.id === ownStudentId)!;
        const enr = ds.enrolments.find((e) => e.studentId === ownStudentId && e.status === 'active')!;
        const attendance = computeStudentDayAttendance(ds, ownStudentId, date)!;
        const branch = ds.branches.find((b) => b.id === enr.branchId);
        const section = ds.sections.find((s) => s.id === enr.sectionId);
        const grade = ds.grades.find((g) => g.id === enr.gradeId);

        sendJson(res, 200, {
          date,
          student: {
            id: student.id,
            fullName: student.fullName,
            preferredName: student.preferredName,
            admissionId: student.admissionId,
          },
          branchName: branch?.name ?? '',
          sectionName: section?.name ?? '',
          gradeName: grade?.name ?? '',
          rollNumber: enr.rollNumber,
          isSingleBranch: isSingleBranchOrganisation(orgBranches),
          attendance,
        });
        return;
      }

      // --- OFFICE ROUTES ---
      if (method === 'GET' && pathname === '/office/follow-ups') {
        if (!actor.activeBranchId) {
          throw new AccessDeniedError('Branch office role required.');
        }
        assertCanManageFollowUp(ds, actor, actor.activeBranchId);

        const followUps: OfficeFollowUpListItem[] = ds.followUps
          .filter(
            (f) =>
              f.organisationId === actor.organisationId &&
              f.branchId === actor.activeBranchId &&
              f.date === date,
          )
          .map((f) => {
            const sec = ds.sections.find((s) => s.id === f.sectionId);
            const student = f.studentId ? ds.students.find((s) => s.id === f.studentId) : undefined;
            const link = f.studentId
              ? ds.guardianLinks.find((l) => l.studentId === f.studentId && l.active)
              : undefined;
            const guardian = link
              ? ds.people.find((p) => p.id === link.guardianPersonId)
              : undefined;
            const assignee = f.assignedToPersonId
              ? ds.people.find((p) => p.id === f.assignedToPersonId)
              : undefined;
            return {
              id: f.id,
              branchId: f.branchId,
              sectionId: f.sectionId,
              sectionName: sec?.name ?? '',
              studentId: f.studentId,
              studentName: student?.fullName,
              guardianName: guardian?.fullName,
              registerId: f.registerId,
              noticeId: f.noticeId,
              date: f.date,
              reason: f.reason,
              status: f.status,
              assignedToPersonId: f.assignedToPersonId,
              assignedToName: assignee?.fullName,
              callOutcome: f.callOutcome,
              updatedAt: f.updatedAt,
            };
          });

        const branch = ds.branches.find((b) => b.id === actor.activeBranchId);
        sendJson(res, 200, {
          date,
          branchName: branch?.name ?? '',
          followUps,
        });
        return;
      }

      const officeUpdateMatch = /^\/office\/follow-ups\/([^/]+)$/.exec(pathname);
      if (method === 'POST' && officeUpdateMatch) {
        const followUpId = decodeURIComponent(officeUpdateMatch[1]!);
        const body = UpdateFollowUpBodySchema.parse(await readJsonBody(req));
        const result = updateFollowUp(ds, actor, {
          followUpId,
          assignedToPersonId: body.assignedToPersonId,
          callOutcome: body.callOutcome,
          close: body.close,
          idempotencyKey: body.idempotencyKey,
          now: nowFn(),
        });
        await store.updateDataset(result.dataset);
        sendJson(res, 200, { followUp: result.followUp });
        return;
      }

      // --- LEADERSHIP ROUTES (Principal & Owner — read only) ---
      if (method === 'GET' && pathname === '/leadership/overview') {
        assertCanViewOrganisationOverview(ds, actor);
        const summary = computeOrganisationAttendanceSummary(ds, actor.organisationId, date);
        sendJson(res, 200, {
          summary,
          isSingleBranch: isSingleBranchOrganisation(orgBranches),
        });
        return;
      }

      const branchMatch = /^\/leadership\/branches\/([^/]+)$/.exec(pathname);
      if (method === 'GET' && branchMatch) {
        const branchId = decodeURIComponent(branchMatch[1]!);
        assertCanViewBranch(ds, actor, branchId);
        const summary = computeBranchAttendanceSummary(ds, branchId, date);
        sendJson(res, 200, {
          date,
          summary,
          isSingleBranch: isSingleBranchOrganisation(orgBranches),
        });
        return;
      }

      const sectionMatch = /^\/leadership\/sections\/([^/]+)$/.exec(pathname);
      if (method === 'GET' && sectionMatch) {
        const sectionId = decodeURIComponent(sectionMatch[1]!);
        assertCanViewSection(ds, actor, sectionId, date);
        const summary = computeSectionAttendanceSummary(ds, sectionId, date);
        const branch = ds.branches.find((b) => b.id === summary.branchId);
        const enrolments = ds.enrolments
          .filter(
            (e) =>
              e.sectionId === sectionId &&
              e.status === 'active' &&
              e.startDate <= date &&
              (!e.endDate || e.endDate >= date),
          )
          .sort((a, b) => a.rollNumber.localeCompare(b.rollNumber, 'en', { numeric: true }));

        const students = enrolments.map((enr) => {
          const student = ds.students.find((s) => s.id === enr.studentId)!;
          const attendance = computeStudentDayAttendance(ds, student.id, date);
          return {
            studentId: student.id,
            admissionId: student.admissionId,
            fullName: student.fullName,
            rollNumber: enr.rollNumber,
            status: attendance?.status ?? 'unmarked',
          };
        });

        sendJson(res, 200, {
          date,
          branchName: branch?.name ?? '',
          summary,
          students,
        });
        return;
      }

      const studentMatch = /^\/leadership\/students\/([^/]+)$/.exec(pathname);
      if (method === 'GET' && studentMatch) {
        const studentId = decodeURIComponent(studentMatch[1]!);
        assertCanViewStudent(ds, actor, studentId, date);
        const student = ds.students.find((s) => s.id === studentId)!;
        const enr = ds.enrolments.find((e) => e.studentId === studentId && e.status === 'active')!;
        const branch = ds.branches.find((b) => b.id === enr.branchId);
        const section = ds.sections.find((s) => s.id === enr.sectionId);
        const attendance = computeStudentDayAttendance(ds, studentId, date)!;
        const revisions = ds.registerRevisions.filter(
          (r) =>
            r.organisationId === actor.organisationId &&
            r.studentId === studentId &&
            r.date === date,
        );
        const notices = canViewGuardianNotices(ds, actor, studentId, date)
          ? ds.notices.filter(
              (n) =>
                n.organisationId === actor.organisationId &&
                n.studentId === studentId &&
                n.date === date,
            )
          : [];
        const followUps = ds.followUps.filter(
          (f) =>
            f.organisationId === actor.organisationId &&
            f.studentId === studentId &&
            f.date === date,
        );

        sendJson(res, 200, {
          date,
          student,
          branchName: branch?.name ?? '',
          sectionName: section?.name ?? '',
          rollNumber: enr.rollNumber,
          attendance,
          revisions,
          notices,
          followUps,
        });
        return;
      }

      // --- FULL SCHOOL MODULES (Timetable, Lessons, Homework, Fees, Exams, Staff Leave, Substitutes, Payroll) ---
      const moduleResult = await handleSchoolModuleRoute({
        method,
        pathname,
        date,
        actor,
        store,
        now: nowFn(),
        readBody: () => readJsonBody(req),
      });
      if (moduleResult.handled) {
        sendJson(res, moduleResult.status ?? 200, moduleResult.payload ?? {});
        return;
      }

      const extendedResult = await handleExtendedModuleRoute({
        method,
        pathname,
        date,
        actor,
        store,
        now: nowFn(),
        readBody: () => readJsonBody(req),
      });
      if (extendedResult.handled) {
        sendJson(res, extendedResult.status ?? 200, extendedResult.payload ?? {});
        return;
      }

      const partDResult = await handlePartDRoute({
        method,
        pathname,
        searchParams: url.searchParams,
        date,
        actor,
        store,
        now: nowFn(),
        readBody: () => readJsonBody(req),
      });
      if (partDResult.handled) {
        sendJson(res, partDResult.status ?? 200, partDResult.payload ?? {});
        return;
      }

      sendJson(res, 404, { error: 'Not found' });
    } catch (err) {
      if (err instanceof AccessDeniedError) {
        sendJson(res, 403, { error: err.message, code: err.code });
        return;
      }
      if (err instanceof IncompleteMarkSheetError) {
        sendJson(res, 400, {
          error: err.message,
          code: err.code,
          missingStudents: err.missingStudents,
        });
        return;
      }
      if (err instanceof ConflictError) {
        sendJson(res, 409, { error: err.message, code: err.code });
        return;
      }
      if (err instanceof PersistenceError) {
        sendJson(res, 500, {
          error: 'Could not save changes to database. Please try again.',
          code: 'PERSISTENCE_FAILED',
        });
        return;
      }
      if (err instanceof z.ZodError) {
        sendJson(res, 400, { error: 'Invalid input', details: err.issues });
        return;
      }
      const message = err instanceof Error ? err.message : 'Unexpected server error';
      sendJson(res, 500, { error: message });
    }
  });

  return {
    server,
    stopTimer: () => {
      if (timer) clearInterval(timer);
    },
  };
}
