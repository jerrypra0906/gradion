import { FastifyInstance, FastifyPluginOptions } from 'fastify';
import { z } from 'zod';
import { CONSENT_VERSIONS } from '../lib/consents.js';
import { closeAccount, reopenAccount } from '../services/accountClosure.service.js';
import { prisma } from '../lib/prisma.js';
import { logger } from '../utils/logger.js';
import { setCustomTokenLimit } from '../lib/subscription.js';
import { authenticate, requirePage, requireRole, AuthenticatedRequest } from '../middleware/auth.js';
import { EmailService } from '../services/email.service.js';
import { formatErrorMessage, getUserFacingError } from '../utils/errorResponse.js';
import { Prisma, SubscriptionPlan } from '@prisma/client';
import { listAutismCases, seedMockAutismCases } from '../services/abaAutismCase.service.js';
import {
  findMissingMasterIds,
  getMasterProgramPracticeStats,
  mergeMasterPrograms,
  setMasterProgramArchived,
  syncWeeklyPlanToMasterPrograms,
  translateMasterProgram,
  updateMasterProgram,
} from '../services/abaMasterProgram.service.js';
import { healWeekPlans } from './abaProgram.js';
import {
  ERROR_STATUSES,
  ErrorStatusFilter,
  AUDIENCES,
  Audience,
  getEngagementReport,
  getErrorReport,
  setErrorStatus,
} from '../services/analytics.service.js';
import {
  BUG_STATUSES,
  BugStatus,
  getBugReport,
  listBugReports,
  updateBugReport,
} from '../services/bugReport.service.js';
import { readPrivateObject } from '../lib/privateMedia.js';
import { UserService } from '../services/user.service.js';
import { notifyParentOfApprovedContent } from '../services/reviewNotification.service.js';
import { countTrialTokens } from '../services/abaProgramProgress.service.js';
import { sumExecutedProgramDurationSeconds } from '../services/parentLogFromAba.service.js';
import { Role } from '../types/index.js';
import {
  activeUserWhere,
  estimateAiCostUsd,
  parseAnalyticsRange,
  wibDayStart,
  wibMonthStart,
  wibYmd,
} from '../lib/analyticsRange.js';

/** Plans keep status trial/active until the owner next opens the app, so check the date too. */
const subNotEnded = (now: Date): Prisma.SubscriptionWhereInput => ({
  AND: [{ OR: [{ end_date: null }, { end_date: { gte: now } }] }],
});
const subEnded = (now: Date): Prisma.SubscriptionWhereInput => ({
  status: { in: ['trial', 'active'] },
  end_date: { lt: now },
});

export async function adminRoutes(
  fastify: FastifyInstance,
  _options: FastifyPluginOptions
) {
  const subscriptionPlanEnum = z.nativeEnum(SubscriptionPlan);

  // -----------------------------
  // ABA Master Program Library (admin only)
  // -----------------------------
  fastify.get(
    '/aba-master-programs',
    { preHandler: [authenticate, requirePage('master_programs')] },
    async (request) => {
      const q = (request.query || {}) as {
        lang?: string;
        search?: string;
        take?: string;
        skip?: string;
        status?: string;
      };
      const lang = q.lang === 'en' ? 'en' : 'id';
      const search = String(q.search || '').trim();
      const take = Math.max(1, Math.min(500, parseInt(String(q.take || '100'), 10) || 100));
      const skip = Math.max(0, parseInt(String(q.skip || '0'), 10) || 0);
      const status =
        q.status === 'curated' || q.status === 'archived' || q.status === 'all'
          ? q.status
          : 'active';

      const statusWhere: Prisma.AbaMasterProgramWhereInput =
        status === 'curated'
          ? { is_curated: true, is_archived: false, merged_into_id: null }
          : status === 'archived'
            ? { is_archived: true }
            : status === 'all'
              ? {}
              : { is_archived: false, merged_into_id: null };

      const where: Prisma.AbaMasterProgramWhereInput = {
        language: lang,
        ...statusWhere,
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: 'insensitive' } },
                { domain: { contains: search, mode: 'insensitive' } },
                { rationale: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      };

      const [rows, total] = await Promise.all([
        prisma.abaMasterProgram.findMany({
          where,
          orderBy: [{ is_curated: 'desc' }, { usage_count: 'desc' }, { updated_at: 'desc' }],
          take,
          skip,
        }),
        prisma.abaMasterProgram.count({ where }),
      ]);

      // Real usage: how many children practiced each program, how often, and
      // how independently (aggregated across every child's recorded sessions).
      const practice = await getMasterProgramPracticeStats();
      const rowsWithStats = rows.map((r) => ({
        ...r,
        practice: practice.get(r.id) ?? {
          children_assigned: 0,
          children_practiced: 0,
          executions: 0,
          trials: 0,
          score_pct: null,
          last_practiced_at: null,
        },
      }));

      return { success: true, data: { rows: rowsWithStats, total } };
    }
  );

  // Edit a master program (marks it curated and logs before/after for AI learning).
  fastify.patch(
    '/aba-master-programs/:id',
    { preHandler: [authenticate, requirePage('master_programs')] },
    async (request, reply) => {
      const user = (request as any).user!;
      const id = String((request.params as any).id || '');

      const bodySchema = z.object({
        name: z.string().trim().min(1).max(200).optional(),
        domain: z.string().trim().max(120).nullable().optional(),
        rationale: z.string().trim().max(1000).nullable().optional(),
        targets: z.array(z.string().trim().max(300)).max(20).optional(),
        recommended_trials_per_day: z.number().int().min(1).max(100).nullable().optional(),
        materials: z.array(z.string().trim().max(300)).max(20).optional(),
        demo_video_url: z.string().trim().url().max(500).nullable().or(z.literal('').transform(() => null)).optional(),
        steps: z.array(z.string().trim().max(300)).max(20).optional(),
        prompts: z.array(z.string().trim().max(300)).max(20).optional(),
        mastery_criteria: z.string().trim().max(500).nullable().optional(),
      });
      const parsed = bodySchema.safeParse(request.body || {});
      if (!parsed.success) {
        reply.code(400);
        return { success: false, error: formatErrorMessage(parsed.error, 'Invalid input') };
      }

      const result = await updateMasterProgram({ id, editorId: user.id, patch: parsed.data });
      if (!result.ok) {
        reply.code(result.code || 400);
        return { success: false, error: result.error, conflict_id: result.conflictId };
      }
      return { success: true, data: { row: result.row } };
    }
  );

  // Archive / restore a master program (archived programs are hidden from AI generation).
  fastify.post(
    '/aba-master-programs/:id/archive',
    { preHandler: [authenticate, requirePage('master_programs')] },
    async (request, reply) => {
      const id = String((request.params as any).id || '');
      const body = (request.body || {}) as { archived?: boolean };
      const archived = body.archived !== false;

      const result = await setMasterProgramArchived({ id, archived });
      if (!result.ok) {
        reply.code(result.code || 400);
        return { success: false, error: result.error, conflict_id: result.conflictId };
      }
      return { success: true, data: { row: result.row } };
    }
  );

  // Create the missing-language counterpart of a master program (AI translation).
  fastify.post(
    '/aba-master-programs/:id/translate',
    { preHandler: [authenticate, requirePage('master_programs')] },
    async (request, reply) => {
      const id = String((request.params as any).id || '');
      const body = (request.body || {}) as { to?: string };
      const to = body.to === 'en' ? 'en' : 'id';

      const result = await translateMasterProgram({ id, to });
      if (!result.ok) {
        reply.code(result.code || 400);
        return { success: false, error: result.error, conflict_id: result.conflictId };
      }
      return {
        success: true,
        data: { row: result.row, already_existed: Boolean(result.alreadyExisted) },
      };
    }
  );

  // Repair all stored weekly plans:
  // 1. Programs missing from the master library entirely get backfilled (and
  //    the plan's ids remapped to the new master ids).
  // 2. Guided-flow drift is healed so every program card is runnable — orphaned
  //    links after merges are relinked and uncovered programs get activities.
  fastify.post(
    '/aba-master-programs/repair-plans',
    { preHandler: [authenticate, requirePage('master_programs')] },
    async (_request, reply) => {
      try {
        const weeks = await prisma.childAbaProgramWeek.findMany({
          select: {
            id: true,
            plan_json: true,
            sessions: {
              select: { id: true, status: true, guided_results_json: true },
            },
          },
          orderBy: { id: 'asc' },
        });

        let mastersBackfilled = 0;
        for (const w of weeks) {
          const plan: any = w.plan_json;
          if (!plan || !Array.isArray(plan.programs) || !plan.programs.length) continue;
          const ids = plan.programs
            .map((p: any) => (p?.id != null ? String(p.id) : ''))
            .filter(Boolean);
          const missing = await findMissingMasterIds(ids);
          if (!missing.size) continue;

          const lang = plan.language === 'id' ? 'id' : 'en';
          const synced = await syncWeeklyPlanToMasterPrograms({ planJson: plan, language: lang });
          await prisma.childAbaProgramWeek.update({
            where: { id: w.id },
            data: { plan_json: synced as any },
          });
          w.plan_json = synced;
          mastersBackfilled += missing.size;
        }

        const { repaired } = await healWeekPlans(weeks);

        return {
          success: true,
          data: {
            weeks_scanned: weeks.length,
            masters_backfilled: mastersBackfilled,
            plans_repaired: repaired,
          },
        };
      } catch (error) {
        reply.code(500);
        return { success: false, error: formatErrorMessage(error, 'Repair failed') };
      }
    }
  );

  // Merge duplicate master programs into one surviving program.
  fastify.post(
    '/aba-master-programs/merge',
    { preHandler: [authenticate, requirePage('master_programs')] },
    async (request, reply) => {
      const bodySchema = z.object({
        keep_id: z.string().min(1),
        merge_ids: z.array(z.string().min(1)).min(1).max(50),
      });
      const parsed = bodySchema.safeParse(request.body || {});
      if (!parsed.success) {
        reply.code(400);
        return { success: false, error: formatErrorMessage(parsed.error, 'Invalid input') };
      }

      const result = await mergeMasterPrograms({
        keepId: parsed.data.keep_id,
        mergeIds: parsed.data.merge_ids,
      });
      if (!result.ok) {
        reply.code(result.code || 400);
        return { success: false, error: result.error, conflict_id: result.conflictId };
      }
      return { success: true, data: { row: result.row } };
    }
  );

  // -----------------------------
  // ABA Autism Cases (observation + initial programs, admin only)
  // -----------------------------
  fastify.get(
    '/aba-autism-cases',
    { preHandler: [authenticate, requirePage('autism_cases')] },
    async (request) => {
      const q = (request.query || {}) as {
        source?: string;
        lang?: string;
        search?: string;
        take?: string;
        skip?: string;
      };
      const source =
        q.source === 'mock' || q.source === 'generated' ? q.source : 'all';
      const language = q.lang === 'en' ? 'en' : q.lang === 'id' ? 'id' : undefined;
      const search = String(q.search || '').trim();
      const take = Math.max(1, Math.min(500, parseInt(String(q.take || '100'), 10) || 100));
      const skip = Math.max(0, parseInt(String(q.skip || '0'), 10) || 0);

      const data = await listAutismCases({
        source,
        language,
        search,
        take,
        skip,
      });

      return { success: true, data };
    }
  );

  fastify.post(
    '/aba-autism-cases/seed-mock',
    { preHandler: [authenticate, requirePage('autism_cases')] },
    async (_request, reply) => {
      try {
        const result = await seedMockAutismCases();
        reply.code(200);
        return { success: true, data: result };
      } catch (e: unknown) {
        reply.code(500);
        return { success: false, error: formatErrorMessage(e, 'Failed to seed mock autism cases') };
      }
    }
  );

  // -----------------------------
  // Initial Observation Template CMS (admin only)
  // -----------------------------
  const ioTemplateCreateSchema = z.object({
    key: z.string().min(3).max(120),
    version: z.number().int().min(1).optional(),
    template_json: z.unknown(),
    is_active: z.boolean().optional(),
  });

  const ioTemplateUpdateSchema = ioTemplateCreateSchema.partial();

  fastify.get(
    '/initial-observation-templates',
    { preHandler: [authenticate, requirePage('initial_observation')] },
    async () => {
      const rows = await prisma.initialObservationTemplate.findMany({
        orderBy: [{ is_active: 'desc' }, { updated_at: 'desc' }],
      });
      return { success: true, data: rows };
    }
  );

  fastify.get(
    '/initial-observation-templates/active',
    { preHandler: [authenticate, requirePage('initial_observation')] },
    async (_request, reply) => {
      const row = await prisma.initialObservationTemplate.findFirst({
        where: { is_active: true },
        orderBy: { updated_at: 'desc' },
      });
      if (!row) {
        reply.code(404);
        return { success: false, error: 'No active template found' };
      }
      return { success: true, data: row };
    }
  );

  fastify.post(
    '/initial-observation-templates',
    { preHandler: [authenticate, requirePage('initial_observation')] },
    async (request, reply) => {
      const body = ioTemplateCreateSchema.parse(request.body);
      try {
        const created = await prisma.initialObservationTemplate.create({
          data: {
            key: body.key.trim(),
            version: body.version ?? 1,
            template_json: body.template_json as any,
            is_active: body.is_active ?? false,
          },
        });

        // If setting active, deactivate others
        if (created.is_active) {
          await prisma.initialObservationTemplate.updateMany({
            where: { id: { not: created.id } },
            data: { is_active: false },
          });
        }

        reply.code(201);
        return { success: true, data: created };
      } catch (e: any) {
        reply.code(400);
        return { success: false, error: formatErrorMessage(e, 'Failed to create template') };
      }
    }
  );

  fastify.put(
    '/initial-observation-templates/:id',
    { preHandler: [authenticate, requirePage('initial_observation')] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const templateId = parseInt(id, 10);
      if (Number.isNaN(templateId)) {
        reply.code(400);
        return { success: false, error: 'Invalid template id' };
      }
      const body = ioTemplateUpdateSchema.parse(request.body);
      try {
        const updated = await prisma.initialObservationTemplate.update({
          where: { id: templateId },
          data: {
            ...(body.key !== undefined ? { key: body.key.trim() } : {}),
            ...(body.version !== undefined ? { version: body.version } : {}),
            ...(body.template_json !== undefined ? { template_json: body.template_json as any } : {}),
            ...(body.is_active !== undefined ? { is_active: body.is_active } : {}),
          },
        });

        if (body.is_active === true) {
          await prisma.initialObservationTemplate.updateMany({
            where: { id: { not: templateId } },
            data: { is_active: false },
          });
        }

        return { success: true, data: updated };
      } catch (e: any) {
        reply.code(400);
        return { success: false, error: formatErrorMessage(e, 'Failed to update template') };
      }
    }
  );

  fastify.delete(
    '/initial-observation-templates/:id',
    { preHandler: [authenticate, requirePage('initial_observation')] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const templateId = parseInt(id, 10);
      if (Number.isNaN(templateId)) {
        reply.code(400);
        return { success: false, error: 'Invalid template id' };
      }
      await prisma.initialObservationTemplate.delete({ where: { id: templateId } });
      return { success: true };
    }
  );

  // -----------------------------
  // Learning Modules CMS (admin only)
  // -----------------------------
  const learningModuleCreateSchema = z.object({
    key: z.string().min(3).max(120),
    order: z.number().int().min(1),
    is_active: z.boolean().optional(),
    required_plans: z.array(subscriptionPlanEnum).optional(),
    prerequisites: z.array(z.string().min(1).max(120)).optional(),
    youtube_url: z.string().url().optional().nullable(),
    content_json: z.unknown(),
    quiz_json: z.unknown().optional().nullable(),
  });

  const learningModuleUpdateSchema = learningModuleCreateSchema.partial();

  fastify.get(
    '/learning-modules',
    { preHandler: [authenticate, requirePage('learning_modules')] },
    async () => {
      const rows = await prisma.learningModule.findMany({
        orderBy: [{ order: 'asc' }, { updated_at: 'desc' }],
      });
      return { success: true, data: rows };
    }
  );

  fastify.get(
    '/learning-modules/:id',
    { preHandler: [authenticate, requirePage('learning_modules')] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const moduleId = parseInt(id, 10);
      if (Number.isNaN(moduleId)) {
        reply.code(400);
        return { success: false, error: 'Invalid module id' };
      }
      const row = await prisma.learningModule.findUnique({ where: { id: moduleId } });
      if (!row) {
        reply.code(404);
        return { success: false, error: 'Module not found' };
      }
      return { success: true, data: row };
    }
  );

  fastify.post(
    '/learning-modules',
    { preHandler: [authenticate, requirePage('learning_modules')] },
    async (request, reply) => {
      const body = learningModuleCreateSchema.parse(request.body);
      const created = await prisma.learningModule.create({
        data: {
          key: body.key.trim(),
          order: body.order,
          is_active: body.is_active ?? true,
          required_plans: body.required_plans ?? [],
          prerequisites: body.prerequisites ?? [],
          youtube_url: body.youtube_url ?? null,
          content_json: body.content_json as any,
          quiz_json:
            body.quiz_json === undefined
              ? undefined
              : body.quiz_json === null
              ? Prisma.DbNull
              : (body.quiz_json as any),
        },
      });
      reply.code(201);
      return { success: true, data: created };
    }
  );

  fastify.put(
    '/learning-modules/:id',
    { preHandler: [authenticate, requirePage('learning_modules')] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const moduleId = parseInt(id, 10);
      if (Number.isNaN(moduleId)) {
        reply.code(400);
        return { success: false, error: 'Invalid module id' };
      }
      const body = learningModuleUpdateSchema.parse(request.body);
      const updated = await prisma.learningModule.update({
        where: { id: moduleId },
        data: {
          ...(body.key !== undefined ? { key: body.key.trim() } : {}),
          ...(body.order !== undefined ? { order: body.order } : {}),
          ...(body.is_active !== undefined ? { is_active: body.is_active } : {}),
          ...(body.required_plans !== undefined ? { required_plans: body.required_plans } : {}),
          ...(body.prerequisites !== undefined ? { prerequisites: body.prerequisites } : {}),
          ...(body.youtube_url !== undefined ? { youtube_url: body.youtube_url ?? null } : {}),
          ...(body.content_json !== undefined ? { content_json: body.content_json as any } : {}),
          ...(body.quiz_json !== undefined
            ? {
                quiz_json:
                  body.quiz_json === null ? Prisma.DbNull : (body.quiz_json as any),
              }
            : {}),
        },
      });
      return { success: true, data: updated };
    }
  );

  fastify.delete(
    '/learning-modules/:id',
    { preHandler: [authenticate, requirePage('learning_modules')] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const moduleId = parseInt(id, 10);
      if (Number.isNaN(moduleId)) {
        reply.code(400);
        return { success: false, error: 'Invalid module id' };
      }
      await prisma.learningModule.delete({ where: { id: moduleId } });
      return { success: true };
    }
  );

  // Drill-down detail behind each analytics number (admin only).
  // Returns a generic {title, columns, rows} table so the UI stays metric-agnostic.
  fastify.get(
    '/analytics/detail',
    { preHandler: [authenticate, requirePage('analytics')] },
    async (request, reply) => {
      const q = (request.query || {}) as { metric?: string; plan?: string; status?: string };
      const metric = String(q.metric || '');
      // The drill-down honours whatever range the page is showing.
      const detailRange = parseAnalyticsRange(request.query);
      const TAKE = 200;

      const now = new Date();
      const today = wibDayStart(now);
      const thisWeek = new Date(today.getTime() - 6 * 24 * 60 * 60 * 1000);
      const thisMonth = wibMonthStart(now);
      const lastMonth = wibMonthStart(now, -1);

      const inRange = detailRange ? { gte: detailRange.from, lt: detailRange.to } : undefined;
      const rangeTitle = detailRange
        ? ` — ${wibYmd(detailRange.from)} to ${wibYmd(new Date(detailRange.to.getTime() - 1))}`
        : '';

      const ymd = (d?: Date | string | null) => (d ? wibYmd(new Date(d)) : '');

      const userCols = [
        { key: 'name', label: 'Name' },
        { key: 'email', label: 'Email' },
        { key: 'role', label: 'Role' },
        { key: 'created', label: 'Registered' },
      ];
      const userRows = (users: Array<{ name: string; email: string; role: string; created_at: Date }>) =>
        users.map((u) => ({ name: u.name, email: u.email, role: u.role, created: ymd(u.created_at) }));

      const listUsers = async (where: Prisma.UserWhereInput, title: string) => {
        const users = await prisma.user.findMany({
          where,
          orderBy: { created_at: 'desc' },
          take: TAKE,
          select: { name: true, email: true, role: true, created_at: true },
        });
        return { title, columns: userCols, rows: userRows(users) };
      };

      const logCols = [
        { key: 'date', label: 'Date' },
        { key: 'child', label: 'Child' },
        { key: 'creator', label: 'Created by' },
        { key: 'status', label: 'Status' },
      ];
      const listLogs = async (where: Prisma.ParentLogWhereInput, title: string) => {
        const logs = await prisma.parentLog.findMany({
          where,
          orderBy: { created_at: 'desc' },
          take: TAKE,
          select: {
            log_date: true,
            status: true,
            child: { select: { name: true } },
            creator: { select: { name: true } },
          },
        });
        return {
          title,
          columns: logCols,
          rows: logs.map((l) => ({
            date: ymd(l.log_date),
            child: l.child?.name ?? '—',
            creator: l.creator?.name ?? '—',
            status: l.status,
          })),
        };
      };

      const sessionCols = [
        { key: 'date', label: 'Date' },
        { key: 'child', label: 'Child' },
        { key: 'therapist', label: 'Therapist' },
        { key: 'status', label: 'Status' },
      ];
      const listSessions = async (where: Prisma.SessionWhereInput, title: string) => {
        const sessions = await prisma.session.findMany({
          where,
          orderBy: { date: 'desc' },
          take: TAKE,
          select: {
            date: true,
            status: true,
            child: { select: { name: true } },
            therapist: { select: { name: true } },
          },
        });
        return {
          title,
          columns: sessionCols,
          rows: sessions.map((s) => ({
            date: ymd(s.date),
            child: s.child?.name ?? '—',
            therapist: s.therapist?.name ?? '—',
            status: s.status ?? '—',
          })),
        };
      };

      const subCols = [
        { key: 'user', label: 'User' },
        { key: 'email', label: 'Email' },
        { key: 'plan', label: 'Plan' },
        { key: 'status', label: 'Status' },
        { key: 'since', label: 'Since' },
      ];
      const listSubs = async (where: Prisma.SubscriptionWhereInput, title: string) => {
        const subs = await prisma.subscription.findMany({
          where,
          orderBy: { created_at: 'desc' },
          take: TAKE,
          include: { user: { select: { name: true, email: true } } },
        });
        return {
          title,
          columns: subCols,
          rows: subs.map((s) => ({
            user: s.user?.name ?? '—',
            email: s.user?.email ?? '—',
            plan: s.plan_type,
            status: s.status,
            since: ymd(s.created_at),
          })),
        };
      };

      const walletCols = [
        { key: 'user', label: 'User' },
        { key: 'email', label: 'Email' },
        { key: 'usage', label: 'This period' },
        { key: 'limit', label: 'Monthly limit' },
        { key: 'pct', label: '% of limit' },
        { key: 'total', label: 'Total ever used' },
      ];
      const listWallets = async (title: string) => {
        const wallets = await prisma.aITokenWallet.findMany({
          orderBy: { current_token_usage: 'desc' },
          take: TAKE,
          include: { user: { select: { name: true, email: true } } },
        });
        const lifetime = await prisma.aITokenUsageLog.groupBy({
          by: ['user_id'],
          where: { user_id: { in: wallets.map((w) => w.user_id) } },
          _sum: { tokens: true },
        });
        const totalByUser = new Map(lifetime.map((r) => [r.user_id, r._sum.tokens ?? 0]));
        return {
          title,
          columns: walletCols,
          rows: wallets.map((w) => ({
            user: w.user?.name ?? '—',
            email: w.user?.email ?? '—',
            usage: w.current_token_usage.toLocaleString('en-US'),
            limit: w.monthly_token_limit.toLocaleString('en-US'),
            total: (totalByUser.get(w.user_id) ?? 0).toLocaleString('en-US'),
            pct:
              w.monthly_token_limit > 0
                ? `${Math.round((w.current_token_usage / w.monthly_token_limit) * 100)}%`
                : '—',
          })),
        };
      };

      const childCols = [
        { key: 'child', label: 'Child' },
        { key: 'parent', label: 'Parent' },
        { key: 'email', label: 'Parent email' },
        { key: 'active', label: 'Active' },
        { key: 'created', label: 'Created' },
      ];
      const listChildren = async (where: Prisma.ChildWhereInput, title: string) => {
        const children = await prisma.child.findMany({
          where,
          orderBy: { created_at: 'desc' },
          take: TAKE,
          include: { parent: { select: { name: true, email: true } } },
        });
        return {
          title,
          columns: childCols,
          rows: children.map((c) => ({
            child: c.name,
            parent: c.parent?.name ?? '—',
            email: c.parent?.email ?? '—',
            active: c.is_active ? 'yes' : 'no',
            created: ymd(c.created_at),
          })),
        };
      };

      // Children + their ABA practice state, for the adoption drill-downs.
      const listAbaChildren = async (
        ran: boolean,
        title: string,
        range: { from: Date; to: Date } | null
      ) => {
        const completedIn: Prisma.ChildAbaProgramSessionWhereInput = range
          ? { status: 'completed', completed_at: { gte: range.from, lt: range.to } }
          : { status: 'completed' };

        const children = await prisma.child.findMany({
          where: {
            is_active: true,
            abaProgramWeeks: ran
              ? { some: { sessions: { some: completedIn } } }
              : { none: { sessions: { some: completedIn } } },
          },
          orderBy: { created_at: 'desc' },
          take: TAKE,
          include: {
            parent: { select: { name: true, email: true } },
            abaProgramWeeks: {
              orderBy: { week_start: 'desc' },
              // Every week, so runs/score/duration cover the child's history
              // rather than just the current plan.
              include: {
                sessions: {
                  where: ran ? completedIn : { status: 'completed' },
                  orderBy: { completed_at: 'desc' },
                },
              },
            },
          },
        });

        if (!ran) {
          return {
            title,
            columns: [
              { key: 'child', label: 'Child' },
              { key: 'parent', label: 'Parent' },
              { key: 'email', label: 'Parent email' },
              { key: 'program', label: 'Has program' },
            ],
            rows: children.map((c) => {
              const latest = c.abaProgramWeeks[0];
              return {
                child: c.name,
                parent: c.parent?.name ?? '—',
                email: c.parent?.email ?? '—',
                program: latest ? `yes (${ymd(latest.week_start)})` : 'no',
              };
            }),
          };
        }

        // "Have run the program" is only useful if it says how much: how many
        // sessions each child completed, how independently they scored, and
        // how long a session actually takes them.
        const rows = children.map((c) => {
          let runs = 0;
          let independent = 0;
          let counted = 0;
          let totalSeconds = 0;
          let lastRun: Date | null = null;

          for (const week of c.abaProgramWeeks) {
            for (const session of week.sessions) {
              runs += 1;
              totalSeconds += sumExecutedProgramDurationSeconds(session, week.plan_json);
              if (session.completed_at && (!lastRun || session.completed_at > lastRun)) {
                lastRun = session.completed_at;
              }

              const guided = session.guided_results_json as { activities?: any[] } | null;
              for (const activity of Array.isArray(guided?.activities) ? guided!.activities! : []) {
                for (const set of Array.isArray(activity?.trial_sets) ? activity.trial_sets : []) {
                  const tallied = countTrialTokens(set?.trial_data);
                  independent += tallied.independent;
                  counted += tallied.counted;
                }
              }

              const notes = session.ocr_parsed_json as { rows?: any[] } | null;
              for (const row of Array.isArray(notes?.rows) ? notes!.rows! : []) {
                const tallied = countTrialTokens(row?.trial_data);
                independent += tallied.independent;
                counted += tallied.counted;
              }
            }
          }

          const avgScore = counted > 0 ? Math.round((independent / counted) * 100) : null;
          const avgMinutes = runs > 0 ? Math.round(totalSeconds / runs / 60) : 0;

          return {
            child: c.name,
            parent: c.parent?.name ?? '—',
            runs,
            avg_score: avgScore === null ? '—' : `${avgScore}%`,
            avg_duration: runs > 0 ? `${avgMinutes} min` : '—',
            last_run: lastRun ? ymd(lastRun) : '—',
          };
        });

        return {
          title,
          columns: [
            { key: 'child', label: 'Child' },
            { key: 'parent', label: 'Parent' },
            { key: 'runs', label: 'Sessions run' },
            { key: 'avg_score', label: 'Avg score' },
            { key: 'avg_duration', label: 'Avg duration' },
            { key: 'last_run', label: 'Last run' },
          ],
          // Most practice first — that is the question this list answers.
          rows: rows.sort((a, b) => Number(b.runs) - Number(a.runs)),
        };
      };

      const tokenLogCols = [
        { key: 'date', label: 'Date' },
        { key: 'user', label: 'User' },
        { key: 'child', label: 'Child' },
        { key: 'feature', label: 'Feature' },
        { key: 'tokens', label: 'Tokens' },
      ];
      const listTokenLogs = async (title: string) => {
        const rows = await prisma.aITokenUsageLog.findMany({
          where: { created_at: inRange },
          orderBy: { created_at: 'desc' },
          take: TAKE,
          include: {
            user: { select: { name: true } },
            child: { select: { name: true } },
          },
        });
        return {
          title,
          columns: tokenLogCols,
          rows: rows.map((r) => ({
            date: ymd(r.created_at),
            user: r.user?.name ?? '—',
            child: r.child?.name ?? '—',
            feature: r.feature,
            tokens: r.tokens.toLocaleString('en-US'),
          })),
        };
      };

      // Accumulated spend per user, from the ledger (never reset).
      const listTokensByUser = async (title: string) => {
        const groups = await prisma.aITokenUsageLog.groupBy({
          by: ['user_id'],
          where: { created_at: inRange },
          _sum: { tokens: true },
          _count: { _all: true },
          _max: { created_at: true },
          orderBy: { _sum: { tokens: 'desc' } },
          take: TAKE,
        });
        const users = await prisma.user.findMany({
          where: { id: { in: groups.map((g) => g.user_id) } },
          select: { id: true, name: true, email: true },
        });
        const byId = new Map(users.map((u) => [u.id, u]));
        return {
          title,
          columns: [
            { key: 'user', label: 'User' },
            { key: 'email', label: 'Email' },
            { key: 'tokens', label: 'Tokens used' },
            { key: 'uses', label: 'AI uses' },
            { key: 'last', label: 'Last used' },
          ],
          rows: groups.map((g) => ({
            user: byId.get(g.user_id)?.name ?? '—',
            email: byId.get(g.user_id)?.email ?? '—',
            tokens: (g._sum.tokens ?? 0).toLocaleString('en-US'),
            uses: g._count._all,
            last: ymd(g._max.created_at),
          })),
        };
      };

      let data: { title: string; columns: Array<{ key: string; label: string }>; rows: unknown[] } | null =
        null;

      switch (metric) {
        case 'total_users':
          data = await listUsers(
            { created_at: inRange },
            detailRange ? `New users${rangeTitle}` : 'All users'
          );
          break;
        // Growth compares calendar months, so these ignore the chosen range.
        case 'users_this_month':
          data = await listUsers({ created_at: { gte: thisMonth } }, 'Users registered this month');
          break;
        case 'users_last_month':
          data = await listUsers(
            { created_at: { gte: lastMonth, lt: thisMonth } },
            'Users registered last month'
          );
          break;
        case 'logs_this_month':
          data = await listLogs({ created_at: { gte: thisMonth } }, 'Logs this month');
          break;
        case 'daily_active_users':
          data = await listUsers(
            activeUserWhere(inRange ?? { gte: today }),
            detailRange ? `Active users${rangeTitle}` : 'Users active today'
          );
          break;
        case 'weekly_active_users':
          data = await listUsers(
            activeUserWhere(inRange ?? { gte: thisWeek }),
            detailRange ? `Active users${rangeTitle}` : 'Users active in the last 7 days'
          );
          break;
        case 'monthly_active_users':
          data = await listUsers(
            activeUserWhere(inRange ?? { gte: thisMonth }),
            detailRange ? `Active users${rangeTitle}` : 'Users active this month'
          );
          break;
        case 'total_children':
          data = await listChildren(
            { created_at: inRange },
            detailRange ? `New children${rangeTitle}` : 'All children'
          );
          break;
        case 'active_children':
          data = await listChildren({ is_active: true }, 'Active children');
          break;
        case 'recent_logs':
          data = await listLogs(
            { created_at: inRange ?? { gte: thisWeek } },
            detailRange ? `Logs${rangeTitle}` : 'Logs — last 7 days'
          );
          break;
        case 'total_logs':
          data = await listLogs({ created_at: inRange }, `Latest logs${rangeTitle}`);
          break;
        case 'recent_sessions':
          data = await listSessions(
            { date: inRange ?? { gte: thisWeek } },
            detailRange ? `Sessions${rangeTitle}` : 'Sessions — last 7 days'
          );
          break;
        case 'total_sessions':
          data = await listSessions({ date: inRange }, `Latest sessions${rangeTitle}`);
          break;
        case 'trial_subscriptions':
          data = await listSubs({ status: 'trial', ...subNotEnded(now) }, 'Trials running now');
          break;
        case 'active_paid_subscriptions':
          data = await listSubs(
            { status: 'active', plan_type: { in: ['pro', 'premium'] }, ...subNotEnded(now) },
            'Paid plans running now'
          );
          break;
        case 'subscription_breakdown': {
          const plan = String(q.plan || '');
          const status = String(q.status || '');
          data = await listSubs(
            {
              ...(plan ? { plan_type: plan as any } : {}),
              // Match the breakdown: a plan past its end date is listed as expired.
              ...(status === 'expired'
                ? { OR: [{ status: 'expired' }, { ...subEnded(now) }] }
                : status
                  ? { status: status as any, ...subNotEnded(now) }
                  : {}),
            },
            `Subscriptions — ${plan || 'all plans'} (${status || 'all statuses'})`
          );
          break;
        }
        case 'tokens_used':
          data = await listTokenLogs(`Latest AI token usage${rangeTitle}`);
          break;
        case 'tokens_by_user':
          data = await listTokensByUser(`AI tokens used per user${rangeTitle || ' — all time'}`);
          break;
        case 'token_wallets':
          data = await listWallets('AI token wallets');
          break;
        case 'aba_ran':
          data = await listAbaChildren(
            true,
            'Children who have run the weekly home program',
            detailRange
          );
          break;
        case 'aba_not_ran':
          data = await listAbaChildren(
            false,
            'Children who have not run the weekly home program yet',
            detailRange
          );
          break;
        default:
          reply.code(400);
          return { success: false, error: `Unknown metric: ${metric}` };
      }

      return { success: true, data };
    }
  );

  // Page engagement + drop-off (admin only)
  fastify.get(
    '/analytics/engagement',
    { preHandler: [authenticate, requirePage('analytics')] },
    async (request) => {
      const q = (request.query || {}) as { audience?: string };
      const audience = (AUDIENCES as readonly string[]).includes(String(q.audience))
        ? (q.audience as Audience)
        : 'customers';
      const data = await getEngagementReport(parseAnalyticsRange(request.query), audience);
      return { success: true, data };
    }
  );

  // Captured errors, grouped (admin only)
  fastify.get(
    '/analytics/errors',
    { preHandler: [authenticate, requirePage('analytics')] },
    async (request) => {
      const q = (request.query || {}) as { status?: string };
      const status: ErrorStatusFilter = (ERROR_STATUSES as readonly string[]).includes(String(q.status))
        ? (q.status as ErrorStatusFilter)
        : 'all';
      const data = await getErrorReport(parseAnalyticsRange(request.query), status);
      return { success: true, data };
    }
  );

  // Mark an error group open / closed (fixed) / ignored (admin only)
  fastify.patch(
    '/analytics/errors/:fingerprint',
    { preHandler: [authenticate, requirePage('analytics')] },
    async (request, reply) => {
      const fingerprint = String((request.params as { fingerprint: string }).fingerprint || '');
      const parsed = z
        .object({
          status: z.enum(ERROR_STATUSES),
          note: z.string().max(1000).nullable().optional(),
        })
        .safeParse(request.body);
      if (!/^[a-f0-9]{8,64}$/.test(fingerprint) || !parsed.success) {
        reply.code(400);
        return { success: false, error: 'Invalid update' };
      }
      const exists = await prisma.analyticsError.findFirst({ where: { fingerprint }, select: { id: true } });
      if (!exists) {
        reply.code(404);
        return { success: false, error: 'Error group not found' };
      }
      const updated = await setErrorStatus({
        fingerprint,
        status: parsed.data.status,
        note: parsed.data.note,
        userId: (request as AuthenticatedRequest).user?.id ?? null,
      });
      return { success: true, data: updated };
    }
  );

  // Bug reports submitted by users (admin only)
  fastify.get(
    '/bug-reports',
    { preHandler: [authenticate, requirePage('analytics')] },
    async (request) => {
      const range = parseAnalyticsRange(request.query);
      const q = (request.query || {}) as { days?: string; status?: string };
      // No range and no `days` means all time, like the rest of the page.
      const days = parseInt(String(q.days || ''), 10);
      const since = range ? range.from : days > 0 ? new Date(Date.now() - days * 86400000) : new Date(0);
      const status = (BUG_STATUSES as readonly string[]).includes(String(q.status)) ? (q.status as BugStatus) : undefined;
      const data = await listBugReports({ since, until: range?.to, status });
      return { success: true, data };
    }
  );

  fastify.get(
    '/bug-reports/:id',
    { preHandler: [authenticate, requirePage('analytics')] },
    async (request, reply) => {
      const id = parseInt((request.params as { id: string }).id, 10);
      const report = Number.isFinite(id) ? await getBugReport(id) : null;
      if (!report) {
        reply.code(404);
        return { success: false, error: 'Bug report not found' };
      }
      return { success: true, data: report };
    }
  );

  // Screenshot bytes; private storage, never a public URL.
  fastify.get(
    '/bug-reports/:id/screenshot',
    { preHandler: [authenticate, requirePage('analytics')] },
    async (request, reply) => {
      const id = parseInt((request.params as { id: string }).id, 10);
      const row = Number.isFinite(id)
        ? await prisma.bugReport.findUnique({
            where: { id },
            select: { screenshot_key: true, screenshot_backend: true, screenshot_deleted_at: true },
          })
        : null;
      if (!row?.screenshot_key || row.screenshot_deleted_at) {
        reply.code(404);
        return { success: false, error: 'No screenshot' };
      }
      try {
        const buf = await readPrivateObject(row.screenshot_key, row.screenshot_backend || 'local');
        const ext = row.screenshot_key.split('.').pop();
        const type = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
        reply.header('Content-Type', type).header('Cache-Control', 'private, no-store');
        return reply.send(buf);
      } catch {
        reply.code(404);
        return { success: false, error: 'Screenshot not available' };
      }
    }
  );

  fastify.patch(
    '/bug-reports/:id',
    { preHandler: [authenticate, requirePage('analytics')] },
    async (request, reply) => {
      const id = parseInt((request.params as { id: string }).id, 10);
      const parsed = z
        .object({
          status: z.enum(BUG_STATUSES).optional(),
          admin_note: z.string().max(4000).nullable().optional(),
        })
        .safeParse(request.body);
      if (!Number.isFinite(id) || !parsed.success) {
        reply.code(400);
        return { success: false, error: 'Invalid update' };
      }
      const updated = await updateBugReport(id, parsed.data);
      if (!updated) {
        reply.code(404);
        return { success: false, error: 'Bug report not found' };
      }
      return { success: true, data: updated };
    }
  );

  // Get dashboard analytics (admin only)
  fastify.get(
    '/analytics',
    { preHandler: [authenticate, requirePage('analytics')] },
    async (request, _reply) => {
      const now = new Date();
      const today = wibDayStart(now);
      const thisWeek = new Date(today.getTime() - 6 * 24 * 60 * 60 * 1000);
      const thisMonth = wibMonthStart(now);
      const lastMonth = wibMonthStart(now, -1);

      // An optional date range narrows everything that counts events in a
      // period. Point-in-time figures (subscription mix, wallet balances) are
      // labelled as such in the response rather than pretending to follow it.
      const range = parseAnalyticsRange(request.query);
      const inRange = range ? { gte: range.from, lt: range.to } : undefined;

      // Counts — over the range when one is given, otherwise all time.
      const [
        totalUsers,
        totalChildren,
        totalSessions,
        totalLogs,
        totalSubscriptions,
      ] = await Promise.all([
        prisma.user.count(inRange ? { where: { created_at: inRange } } : undefined),
        prisma.child.count(inRange ? { where: { created_at: inRange } } : undefined),
        prisma.session.count(inRange ? { where: { date: inRange } } : undefined),
        prisma.parentLog.count(inRange ? { where: { created_at: inRange } } : undefined),
        prisma.subscription.count(inRange ? { where: { created_at: inRange } } : undefined),
      ]);

      // Active users. With a range, all three report activity inside it —
      // "daily/weekly/monthly" stop meaning anything once the reader picks
      // their own window, so the frontend relabels them to match.
      const [dailyActiveUsers, weeklyActiveUsers, monthlyActiveUsers] = await Promise.all(
        [today, thisWeek, thisMonth].map((gte) =>
          prisma.user.count({ where: activeUserWhere(inRange ?? { gte }) })
        )
      );

      // Log submissions per day (last 30 days)
      const logSubmissions = await prisma.parentLog.groupBy({
        by: ['created_at'],
        where: {
          created_at: inRange ?? {
            gte: new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000),
          },
        },
        _count: {
          id: true,
        },
      });

      // Subscription mix today. Ended plans count as expired even when their
      // stored status has not caught up yet.
      const subscriptions = await prisma.subscription.findMany({
        select: { plan_type: true, status: true, end_date: true },
      });
      const breakdown = new Map<string, { plan_type: string; status: string; count: number }>();
      let trialSubscriptions = 0;
      let activePaidSubscriptions = 0;
      for (const sub of subscriptions) {
        const running = sub.status === 'trial' || sub.status === 'active';
        const status = running && sub.end_date && sub.end_date < now ? 'expired' : sub.status;
        const key = `${sub.plan_type}|${status}`;
        const row = breakdown.get(key) ?? { plan_type: sub.plan_type, status, count: 0 };
        row.count += 1;
        breakdown.set(key, row);
        if (status === 'trial') trialSubscriptions += 1;
        if (status === 'active' && sub.plan_type !== 'free' && sub.plan_type !== 'therapist') {
          activePaidSubscriptions += 1;
        }
      }

      // AI token usage
      const aiTokenStats = await prisma.aITokenWallet.aggregate({
        _sum: {
          current_token_usage: true,
          monthly_token_limit: true,
        },
      });

      // What was actually spent comes from the usage ledger. Wallet balances go
      // back to 0 on every monthly renewal or admin reset; the ledger never does.
      const [tokensByFeature, tokensByUser, lifetimeTokens] = await Promise.all([
        prisma.aITokenUsageLog.groupBy({
          by: ['feature'],
          where: { created_at: inRange },
          _sum: { tokens: true },
        }),
        prisma.aITokenUsageLog.groupBy({
          by: ['user_id'],
          where: { created_at: inRange },
          _sum: { tokens: true },
          orderBy: { _sum: { tokens: 'desc' } },
        }),
        prisma.aITokenUsageLog.aggregate({ _sum: { tokens: true } }),
      ]);
      const featureTokens = tokensByFeature.map((r) => ({
        feature: r.feature,
        tokens: r._sum.tokens ?? 0,
      }));
      const totalTokensUsed = featureTokens.reduce((sum, r) => sum + r.tokens, 0);
      const avgTokensPerUser = tokensByUser.length ? totalTokensUsed / tokensByUser.length : 0;
      const totalTokenLimit = aiTokenStats._sum.monthly_token_limit || 0;

      // Users near quota (AI tokens) - using raw query for percentage calculation
      const allWallets = await prisma.aITokenWallet.findMany({
        where: {
          monthly_token_limit: {
            gt: 0,
          },
        },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      });

      const usersNearQuota = allWallets
        .filter(
          (wallet) =>
            wallet.current_token_usage >= wallet.monthly_token_limit * 0.8
        )
        .sort(
          (a, b) =>
            b.current_token_usage / b.monthly_token_limit -
            a.current_token_usage / a.monthly_token_limit
        )
        .slice(0, 10);

      // Top AI users by accumulated spend
      const topIds = tokensByUser.slice(0, 10).map((r) => r.user_id);
      const topUsersById = new Map(
        (
          await prisma.user.findMany({
            where: { id: { in: topIds } },
            select: { id: true, name: true, email: true, aiTokenWallet: true },
          })
        ).map((u) => [u.id, u])
      );

      // Recent activity — the chosen range, or the last 7 days by default.
      const recentLogs = await prisma.parentLog.count({
        where: { created_at: inRange ?? { gte: thisWeek } },
      });

      const recentSessions = await prisma.session.count({
        where: { date: inRange ?? { gte: thisWeek } },
      });

      // Monthly growth
      const usersThisMonth = await prisma.user.count({
        where: {
          created_at: {
            gte: thisMonth,
          },
        },
      });

      const usersLastMonth = await prisma.user.count({
        where: {
          created_at: {
            gte: lastMonth,
            lt: thisMonth,
          },
        },
      });

      const logsThisMonth = await prisma.parentLog.count({
        where: {
          created_at: {
            gte: thisMonth,
          },
        },
      });

      const logsLastMonth = await prisma.parentLog.count({
        where: {
          created_at: {
            gte: lastMonth,
            lt: thisMonth,
          },
        },
      });

      const estimatedAICost = estimateAiCostUsd(featureTokens);

      // Weekly home program (ABA) adoption among active children. With a
      // range, "have run" means ran inside it.
      const ranSessionWhere: Prisma.ChildAbaProgramSessionWhereInput = inRange
        ? { status: 'completed', completed_at: inRange }
        : { status: 'completed' };
      const [activeChildren, childrenRanAba] = await Promise.all([
        prisma.child.count({ where: { is_active: true } }),
        prisma.child.count({
          where: {
            is_active: true,
            abaProgramWeeks: { some: { sessions: { some: ranSessionWhere } } },
          },
        }),
      ]);

      return {
        success: true,
        data: {
          range: range
            ? {
                from: wibYmd(range.from),
                to: wibYmd(new Date(range.to.getTime() - 1)),
                days: range.days,
              }
            : null,
          overview: {
            total_users: totalUsers,
            total_children: totalChildren,
            total_sessions: totalSessions,
            total_logs: totalLogs,
            total_subscriptions: totalSubscriptions,
            daily_active_users: dailyActiveUsers,
            weekly_active_users: weeklyActiveUsers,
            monthly_active_users: monthlyActiveUsers,
          },
          aba_adoption: {
            active_children: activeChildren,
            children_ran: childrenRanAba,
            children_not_ran: Math.max(0, activeChildren - childrenRanAba),
          },
          activity: {
            recent_logs: recentLogs,
            recent_sessions: recentSessions,
            log_submissions: logSubmissions.map((item) => ({
              date: wibYmd(item.created_at),
              count: item._count.id,
            })),
          },
          subscriptions: {
            breakdown: [...breakdown.values()].sort((a, b) => b.count - a.count),
            funnel: {
              trial: trialSubscriptions,
              active_paid: activePaidSubscriptions,
              conversion_rate:
                subscriptions.length > 0
                  ? (activePaidSubscriptions / subscriptions.length) * 100
                  : 0,
            },
          },
          ai_usage: {
            total_tokens_used: totalTokensUsed,
            lifetime_tokens_used: lifetimeTokens._sum.tokens || 0,
            current_period_usage: aiTokenStats._sum.current_token_usage || 0,
            ai_users: tokensByUser.length,
            total_token_limit: totalTokenLimit,
            avg_tokens_per_user: Math.round(avgTokensPerUser),
            estimated_cost_usd: estimatedAICost.toFixed(2),
            users_near_quota: usersNearQuota.map((wallet) => ({
              user: wallet.user,
              current_usage: wallet.current_token_usage,
              monthly_limit: wallet.monthly_token_limit,
              usage_percentage: Math.round(
                (wallet.current_token_usage / wallet.monthly_token_limit) *
                  100
              ),
            })),
            top_users: tokensByUser.slice(0, 10).map((r) => {
              const u = topUsersById.get(r.user_id);
              return {
                user: { id: r.user_id, name: u?.name ?? '—', email: u?.email ?? '—' },
                tokens_used: r._sum.tokens ?? 0,
                current_usage: u?.aiTokenWallet?.current_token_usage ?? 0,
                monthly_limit: u?.aiTokenWallet?.monthly_token_limit ?? 0,
              };
            }),
          },
          growth: {
            users: {
              this_month: usersThisMonth,
              last_month: usersLastMonth,
              growth_percentage:
                usersLastMonth > 0
                  ? ((usersThisMonth - usersLastMonth) / usersLastMonth) * 100
                  : 0,
            },
            logs: {
              this_month: logsThisMonth,
              last_month: logsLastMonth,
              growth_percentage:
                logsLastMonth > 0
                  ? ((logsThisMonth - logsLastMonth) / logsLastMonth) * 100
                  : 0,
            },
          },
        },
      };
    }
  );

  // Get all users with subscription info (admin only)
  const adminCreateUserSchema = z.object({
    name: z.string().trim().min(2),
    email: z.string().trim().email().transform((value) => value.toLowerCase()),
    password: z.string().min(6),
    role: z.enum(['admin', 'therapist', 'consultant', 'parent']),
    phone_number: z.string().trim().optional(),
    is_email_verified: z.boolean().optional(),
  });

  const adminUpdateUserSchema = z.object({
    name: z.string().min(2).optional(),
    role: z.enum(['admin', 'therapist', 'consultant', 'parent']).optional(),
    phone_number: z.string().nullable().optional(),
    is_email_verified: z.boolean().optional(),
  });

  const userService = new UserService();

  fastify.get(
    '/users/:id',
    { preHandler: [authenticate, requireRole('admin')] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const userId = parseInt(id, 10);
      if (Number.isNaN(userId)) {
        reply.code(400);
        return { success: false, error: 'Invalid user id' };
      }

      // Explicit select: never ship password_hash / google_id to the client.
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          phone_number: true,
          referral_code: true,
          referred_by_code: true,
          points: true,
          created_at: true,
          is_email_verified: true,
          closed_at: true,
          closed_by: true,
          password_hash: true,
          google_id: true,
          subscription: true,
          aiTokenWallet: true,
          children: {
            where: { is_active: true },
            select: { id: true, name: true, created_at: true },
            orderBy: { created_at: 'desc' },
            take: 20,
          },
          _count: {
            select: {
              children: true,
              parentLogs: true,
              sessions: true,
              webauthnCredentials: true,
            },
          },
        },
      });

      if (!user) {
        reply.code(404);
        return { success: false, error: 'User not found' };
      }

      const { password_hash, google_id, ...safeUser } = user;
      return {
        success: true,
        data: {
          ...safeUser,
          // Sign-in methods available to this account.
          has_password: Boolean(password_hash),
          has_google: Boolean(google_id),
          biometric_devices: user._count.webauthnCredentials,
          consents: await prisma.userConsent.findMany({
            where: { user_id: userId },
            orderBy: { granted_at: 'desc' },
            select: {
              id: true,
              kind: true,
              version: true,
              items: true,
              language: true,
              source: true,
              ip_address: true,
              user_agent: true,
              granted_at: true,
              withdrawn_at: true,
            },
          }),
          current_consent_versions: CONSENT_VERSIONS,
        },
      };
    }
  );

  // Close an account: blocks sign-in and deletes every practice video of the
  // account and its children. Reopening restores sign-in only.
  fastify.post(
    '/users/:id/close',
    { preHandler: [authenticate, requireRole('admin')] },
    async (request, reply) => {
      const userId = parseInt((request.params as { id: string }).id, 10);
      const adminId = (request as AuthenticatedRequest).user!.id;
      if (Number.isNaN(userId)) {
        reply.code(400);
        return { success: false, error: 'Invalid user id' };
      }
      if (userId === adminId) {
        reply.code(400);
        return { success: false, error: 'You cannot close your own admin account here.' };
      }
      const target = await prisma.user.findUnique({ where: { id: userId }, select: { closed_at: true } });
      if (!target) {
        reply.code(404);
        return { success: false, error: 'User not found' };
      }
      if (target.closed_at) {
        return { success: true, data: { already_closed: true, videos_deleted: 0, videos_failed: 0 } };
      }
      const result = await closeAccount(userId, adminId);
      return { success: true, data: result };
    }
  );

  fastify.post(
    '/users/:id/reopen',
    { preHandler: [authenticate, requireRole('admin')] },
    async (request, reply) => {
      const userId = parseInt((request.params as { id: string }).id, 10);
      if (Number.isNaN(userId)) {
        reply.code(400);
        return { success: false, error: 'Invalid user id' };
      }
      const target = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
      if (!target) {
        reply.code(404);
        return { success: false, error: 'User not found' };
      }
      await reopenAccount(userId);
      return { success: true, data: { reopened: true } };
    }
  );

  // Reset a user's AI token usage back to 0 (support action, e.g. after a
  // billing correction). The monthly limit and renewal date stay untouched.
  fastify.post(
    '/users/:id/reset-token-usage',
    { preHandler: [authenticate, requireRole('admin')] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const userId = parseInt(id, 10);
      if (Number.isNaN(userId)) {
        reply.code(400);
        return { success: false, error: 'Invalid user id' };
      }

      const wallet = await prisma.aITokenWallet.findUnique({
        where: { user_id: userId },
      });
      if (!wallet) {
        reply.code(404);
        return { success: false, error: 'This user has no AI token wallet yet.' };
      }

      const updated = await prisma.aITokenWallet.update({
        where: { user_id: userId },
        data: {
          current_token_usage: 0,
          last_reset_date: new Date(),
        },
      });

      return { success: true, data: updated };
    }
  );

  // Give one user their own monthly AI token limit, or null to follow the plan
  // again. It survives plan changes, plan-limit edits and monthly renewals.
  fastify.put(
    '/users/:id/token-limit',
    { preHandler: [authenticate, requireRole('admin')] },
    async (request, reply) => {
      const userId = parseInt((request.params as { id: string }).id, 10);
      const parsed = z
        .object({ custom_token_limit: z.number().int().min(0).max(10_000_000).nullable() })
        .safeParse(request.body);
      if (Number.isNaN(userId) || !parsed.success) {
        reply.code(400);
        return { success: false, error: 'Enter a whole number between 0 and 10,000,000.' };
      }

      const updated = await setCustomTokenLimit(userId, parsed.data.custom_token_limit);
      if (!updated) {
        reply.code(404);
        return { success: false, error: 'This user has no AI token wallet yet.' };
      }
      logger.info(
        {
          userId,
          adminId: (request as any).user?.id,
          customTokenLimit: updated.custom_token_limit,
        },
        'Admin changed a user token limit'
      );
      return { success: true, data: updated };
    }
  );

  fastify.post(
    '/users',
    { preHandler: [authenticate, requireRole('admin')] },
    async (request, reply) => {
      try {
        const body = adminCreateUserSchema.parse(request.body);
        const user = await userService.createUser({
          name: body.name,
          email: body.email,
          password: body.password,
          role: body.role as Role,
          phone_number: body.phone_number,
          is_email_verified: body.is_email_verified ?? true,
        });
        reply.code(201);
        return { success: true, data: user };
      } catch (error: unknown) {
        reply.code(400);
        return { success: false, error: getUserFacingError(error, 'Failed to create user') };
      }
    }
  );

  fastify.put(
    '/users/:id',
    { preHandler: [authenticate, requireRole('admin')] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const userId = parseInt(id, 10);
      if (Number.isNaN(userId)) {
        reply.code(400);
        return { success: false, error: 'Invalid user id' };
      }

      try {
        const body = adminUpdateUserSchema.parse(request.body);
        const user = await userService.updateUser(userId, body);
        return { success: true, data: user };
      } catch (error: unknown) {
        reply.code(400);
        return { success: false, error: getUserFacingError(error, 'Failed to update user') };
      }
    }
  );

  fastify.get(
    '/users',
    { preHandler: [authenticate, requireRole('admin')] },
    async (request, _reply) => {
      const { role, search, page = '1', limit = '50' } = request.query as {
        role?: string;
        search?: string;
        page?: string;
        limit?: string;
      };

      const pageNum = parseInt(page);
      const limitNum = parseInt(limit);
      const skip = (pageNum - 1) * limitNum;

      const where: any = {};
      if (role) where.role = role;
      if (search) {
        // Check if search is a number (user ID)
        const searchNum = parseInt(search);
        if (!isNaN(searchNum)) {
          where.id = searchNum;
        } else {
          where.OR = [
            { name: { contains: search, mode: 'insensitive' } },
            { email: { contains: search, mode: 'insensitive' } },
          ];
        }
      }

      const [users, total] = await Promise.all([
        prisma.user.findMany({
          where,
          include: {
            subscription: true,
            aiTokenWallet: true,
            _count: {
              select: {
                children: true,
                parentLogs: true,
                sessions: true,
              },
            },
          },
          skip,
          take: limitNum,
          orderBy: {
            created_at: 'desc',
          },
        }),
        prisma.user.count({ where }),
      ]);

      // For search by ID, filter the results
      let filteredUsers = users;
      if (search && !isNaN(parseInt(search))) {
        const searchId = parseInt(search);
        filteredUsers = users.filter((u) => u.id === searchId);
      }

      // Latest consent of each kind per user, for the Consent column.
      const ids = filteredUsers.map((u) => u.id);
      const consentRows = ids.length
        ? await prisma.userConsent.findMany({
            where: { user_id: { in: ids } },
            orderBy: { granted_at: 'desc' },
            select: { user_id: true, kind: true, version: true, items: true, granted_at: true, withdrawn_at: true },
          })
        : [];
      const latest = new Map<string, (typeof consentRows)[number]>();
      for (const row of consentRows) {
        const key = `${row.user_id}:${row.kind}`;
        if (!latest.has(key)) latest.set(key, row);
      }
      const summarize = (userId: number, kind: 'registration' | 'practice_video') => {
        const row = latest.get(`${userId}:${kind}`);
        if (!row) return null;
        return {
          status: row.withdrawn_at
            ? 'withdrawn'
            : row.version === CONSENT_VERSIONS[kind]
              ? 'active'
              : 'outdated',
          version: row.version,
          items: row.items,
          granted_at: row.granted_at,
          withdrawn_at: row.withdrawn_at,
        };
      };

      return {
        success: true,
        // Never ship password hashes or Google ids to the browser.
        data: filteredUsers.map(({ password_hash: _ph, google_id: _gid, ...u }) => ({
          ...u,
          has_password: Boolean(_ph),
          consent_summary: {
            registration: summarize(u.id, 'registration'),
            practice_video: summarize(u.id, 'practice_video'),
          },
        })),
        pagination: {
          page: pageNum,
          limit: limitNum,
          total: filteredUsers.length === 1 && search ? 1 : total,
          total_pages: Math.ceil((filteredUsers.length === 1 && search ? 1 : total) / limitNum),
        },
      };
    }
  );

  // Send manual email to registered users (admin only)
  const sendEmailSchema = z.object({
    to: z.union([
      z.string().email(), // Single email
      z.array(z.string().email()), // Array of emails
      z.enum(['all', 'parents', 'therapists', 'admins']), // Send to all users of a role
    ]),
    subject: z.string().min(1),
    html: z.string().min(1),
    user_ids: z.array(z.number()).optional(), // Optional: specific user IDs
  });

  fastify.post(
    '/send-email',
    { preHandler: [authenticate, requirePage('send_email')] },
    async (request, reply) => {
      try {
        const body = sendEmailSchema.parse(request.body);

        const emailService = new EmailService();
        let recipients: string[] = [];

        // Determine recipients based on 'to' field
        if (typeof body.to === 'string') {
          if (body.to === 'all') {
            const allUsers = await prisma.user.findMany({
              where: { is_email_verified: true, closed_at: null },
              select: { email: true },
            });
            recipients = allUsers.map((u) => u.email);
          } else if (['parents', 'therapists', 'admins'].includes(body.to)) {
            const role = body.to.slice(0, -1) as 'parent' | 'therapist' | 'admin'; // Remove 's'
            const users = await prisma.user.findMany({
              where: {
                role,
                is_email_verified: true,
                closed_at: null,
              },
              select: { email: true },
            });
            recipients = users.map((u) => u.email);
          } else {
            // Single email address
            recipients = [body.to];
          }
        } else if (Array.isArray(body.to)) {
          // Array of email addresses
          recipients = body.to;
        }

        // If user_ids provided, filter to only those users
        if (body.user_ids && body.user_ids.length > 0) {
          const specificUsers = await prisma.user.findMany({
            where: {
              id: { in: body.user_ids },
              is_email_verified: true,
              closed_at: null,
            },
            select: { email: true },
          });
          recipients = specificUsers.map((u) => u.email);
        }

        if (recipients.length === 0) {
          reply.code(400);
          return {
            success: false,
            error: 'No valid recipients found',
          };
        }

        // Send email to all recipients
        const results = await Promise.allSettled(
          recipients.map((email) =>
            emailService.sendEmail({
              to: email,
              subject: body.subject,
              html: body.html,
            })
          )
        );

        const successful = results.filter((r) => r.status === 'fulfilled').length;
        const failed = results.filter((r) => r.status === 'rejected').length;

        return {
          success: true,
          message: `Email sent to ${successful} recipient(s)${failed > 0 ? `, ${failed} failed` : ''}`,
          data: {
            total_recipients: recipients.length,
            successful,
            failed,
            recipients: recipients.slice(0, 10), // Show first 10 for preview
          },
        };
      } catch (error: any) {
        reply.code(400);
        return {
          success: false,
          error: formatErrorMessage(error, 'Failed to send email'),
        };
      }
    }
  );

  // -----------------------------
  // AI Content Review (admin only)
  // Assessment reports + weekly ABA programs require admin approval before
  // parents can see them. Admins can list, view, edit, approve/reject, delete.
  // -----------------------------
  const reviewStatusEnum = z.enum(['pending', 'approved', 'rejected']);
  const reviewFilterEnum = z.enum(['pending', 'approved', 'rejected', 'all']);

  fastify.get(
    '/ai-content',
    { preHandler: [authenticate, requirePage('ai_review')] },
    async (request) => {
      const q = (request.query || {}) as { status?: string };
      const status = reviewFilterEnum.catch('pending').parse(q.status);
      const statusWhere = status === 'all' ? {} : { assessment_review_status: status };
      const weekStatusWhere = status === 'all' ? {} : { review_status: status };

      const [assessmentChildren, weeks] = await Promise.all([
        prisma.child.findMany({
          where: {
            OR: [
              { initial_assessment_report: { not: null } },
              { initial_assessment_report_id: { not: null } },
            ],
            ...statusWhere,
          },
          orderBy: { id: 'desc' },
          take: 200,
          include: { parent: { select: { id: true, name: true, email: true } } },
        }),
        prisma.childAbaProgramWeek.findMany({
          where: weekStatusWhere,
          orderBy: { id: 'desc' },
          take: 200,
          include: {
            child: {
              select: {
                id: true,
                name: true,
                parent_id: true,
                parent: { select: { id: true, name: true } },
              },
            },
          },
        }),
      ]);

      const assessments = assessmentChildren.map((c) => ({
        child_id: c.id,
        child_name: c.name,
        parent_name: c.parent?.name ?? null,
        review_status: c.assessment_review_status,
        reviewed_at: c.assessment_reviewed_at,
        report_en: c.initial_assessment_report,
        report_id: c.initial_assessment_report_id,
        created_at: c.created_at,
      }));

      // Reviews finished after a program was written: it doesn't know about them.
      const waiting = weeks.filter((w) => w.review_status === 'pending');
      const reviewed = waiting.length
        ? await prisma.abaProgramVideo.findMany({
            where: {
              child_id: { in: waiting.map((w) => w.child_id) },
              review_status: 'approved',
              reviewed_at: { not: null },
            },
            select: { child_id: true, reviewed_at: true },
          })
        : [];
      const reviewedSince = (childId: number, evidence: unknown) => {
        const at = Date.parse((evidence as { generated_at?: string } | null)?.generated_at ?? '');
        if (Number.isNaN(at)) return 0;
        return reviewed.filter((v) => v.child_id === childId && v.reviewed_at!.getTime() > at).length;
      };

      const weekItems = weeks.map((w) => ({
        week_id: w.id,
        child_id: w.child_id,
        child_name: w.child?.name ?? null,
        parent_name: w.child?.parent?.name ?? null,
        week_start: w.week_start,
        lifecycle_status: w.status,
        review_status: w.review_status,
        reviewed_at: w.reviewed_at,
        plan_json: w.plan_json,
        video_evidence: w.video_evidence_json,
        videos_reviewed_since:
          w.review_status === 'pending' ? reviewedSince(w.child_id, w.video_evidence_json) : 0,
        updated_at: w.updated_at,
      }));

      return { success: true, data: { assessments, weeks: weekItems } };
    }
  );

  // Approve / reject an assessment report
  fastify.post(
    '/ai-content/assessment/:childId/review',
    { preHandler: [authenticate, requirePage('ai_review')] },
    async (request, reply) => {
      const user = (request as any).user!;
      const childId = parseInt((request.params as any).childId, 10);
      if (Number.isNaN(childId)) {
        reply.code(400);
        return { success: false, error: 'Invalid child id' };
      }
      const { decision } = z
        .object({ decision: reviewStatusEnum })
        .parse(request.body);

      const updated = await prisma.child.update({
        where: { id: childId },
        data: {
          assessment_review_status: decision,
          assessment_reviewed_at: new Date(),
          assessment_reviewed_by: user.id,
        },
      });
      // The child page tells the parent we will email them when the wait ends.
      if (decision === 'approved') {
        void notifyParentOfApprovedContent({ kind: 'assessment', childId });
      }
      return { success: true, data: { child_id: updated.id, review_status: updated.assessment_review_status } };
    }
  );

  // Edit an assessment report's content (markdown)
  fastify.put(
    '/ai-content/assessment/:childId',
    { preHandler: [authenticate, requirePage('ai_review')] },
    async (request, reply) => {
      const childId = parseInt((request.params as any).childId, 10);
      if (Number.isNaN(childId)) {
        reply.code(400);
        return { success: false, error: 'Invalid child id' };
      }
      const body = z
        .object({
          report_en: z.string().nullable().optional(),
          report_id: z.string().nullable().optional(),
        })
        .parse(request.body);

      const updated = await prisma.child.update({
        where: { id: childId },
        data: {
          ...(body.report_en !== undefined ? { initial_assessment_report: body.report_en } : {}),
          ...(body.report_id !== undefined ? { initial_assessment_report_id: body.report_id } : {}),
        },
      });
      return {
        success: true,
        data: {
          child_id: updated.id,
          report_en: updated.initial_assessment_report,
          report_id: updated.initial_assessment_report_id,
        },
      };
    }
  );

  // Delete (clear) an assessment report
  fastify.delete(
    '/ai-content/assessment/:childId',
    { preHandler: [authenticate, requirePage('ai_review')] },
    async (request, reply) => {
      const childId = parseInt((request.params as any).childId, 10);
      if (Number.isNaN(childId)) {
        reply.code(400);
        return { success: false, error: 'Invalid child id' };
      }
      await prisma.child.update({
        where: { id: childId },
        data: {
          initial_assessment_report: null,
          initial_assessment_report_id: null,
          assessment_review_status: 'pending',
          assessment_reviewed_at: null,
          assessment_reviewed_by: null,
        },
      });
      return { success: true, data: { child_id: childId } };
    }
  );

  // Approve / reject a weekly ABA program
  fastify.post(
    '/ai-content/week/:weekId/review',
    { preHandler: [authenticate, requirePage('ai_review')] },
    async (request, reply) => {
      const user = (request as any).user!;
      const weekId = parseInt((request.params as any).weekId, 10);
      if (Number.isNaN(weekId)) {
        reply.code(400);
        return { success: false, error: 'Invalid week id' };
      }
      const { decision } = z
        .object({ decision: reviewStatusEnum })
        .parse(request.body);

      const updated = await prisma.childAbaProgramWeek.update({
        where: { id: weekId },
        data: {
          review_status: decision,
          reviewed_at: new Date(),
          reviewed_by: user.id,
        },
      });
      if (decision === 'approved') {
        void notifyParentOfApprovedContent({
          kind: 'weekly_program',
          childId: updated.child_id,
        });
      }
      return { success: true, data: { week_id: updated.id, review_status: updated.review_status } };
    }
  );

  // Edit a weekly ABA program's plan JSON
  fastify.put(
    '/ai-content/week/:weekId',
    { preHandler: [authenticate, requirePage('ai_review')] },
    async (request, reply) => {
      const weekId = parseInt((request.params as any).weekId, 10);
      if (Number.isNaN(weekId)) {
        reply.code(400);
        return { success: false, error: 'Invalid week id' };
      }
      const body = z
        .object({ plan_json: z.any() })
        .parse(request.body);
      if (body.plan_json === null || typeof body.plan_json !== 'object') {
        reply.code(400);
        return { success: false, error: 'plan_json must be a JSON object' };
      }

      const updated = await prisma.childAbaProgramWeek.update({
        where: { id: weekId },
        data: { plan_json: body.plan_json as any },
      });
      return { success: true, data: { week_id: updated.id, plan_json: updated.plan_json } };
    }
  );

  // Delete a weekly ABA program
  fastify.delete(
    '/ai-content/week/:weekId',
    { preHandler: [authenticate, requirePage('ai_review')] },
    async (request, reply) => {
      const weekId = parseInt((request.params as any).weekId, 10);
      if (Number.isNaN(weekId)) {
        reply.code(400);
        return { success: false, error: 'Invalid week id' };
      }
      await prisma.childAbaProgramWeek.delete({ where: { id: weekId } });
      return { success: true, data: { week_id: weekId } };
    }
  );
}

