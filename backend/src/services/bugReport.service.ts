import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { config } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { deleteObject, putPrivateObject } from '../lib/privateMedia.js';
import { EmailService, getEmailDeliveryStatus } from './email.service.js';
import { ERROR_ALERT_RECIPIENT } from './analytics.service.js';

/**
 * User bug reports from the floating bug button. Screenshots can show a child's
 * name or progress, so they live in private storage, are only viewable by
 * admins, and are deleted after SCREENSHOT_RETENTION_DAYS or on account closure.
 */

export const BUG_CATEGORIES = ['display', 'not_working', 'error', 'video', 'other'] as const;
export type BugCategory = (typeof BUG_CATEGORIES)[number];
export const BUG_STATUSES = ['new', 'in_progress', 'resolved', 'wont_fix'] as const;
export type BugStatus = (typeof BUG_STATUSES)[number];

export const SCREENSHOT_MAX_BYTES = 2.5 * 1024 * 1024;
export const SCREENSHOT_RETENTION_DAYS = 90;
const MAX_REPORTS_PER_HOUR = 10;
const CONTEXT_MAX_CHARS = 60_000;

const CATEGORY_LABEL: Record<BugCategory, string> = {
  display: 'Display looks wrong',
  not_working: 'Button / feature not working',
  error: 'Error message',
  video: 'Video recording / upload',
  other: 'Other',
};

export class BugReportError extends Error {
  constructor(
    message: string,
    public statusCode: number,
    public code: string,
  ) {
    super(message);
  }
}

/** Decode a data: URL screenshot, accepting only real JPEG / PNG / WebP bytes. */
export function decodeScreenshot(dataUrl: string): { buffer: Buffer; contentType: string; ext: string } {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl);
  if (!m) throw new BugReportError('Screenshot must be a JPEG, PNG or WebP image', 400, 'bad_screenshot');
  const buffer = Buffer.from(m[2], 'base64');
  if (buffer.length === 0) throw new BugReportError('Screenshot is empty', 400, 'bad_screenshot');
  if (buffer.length > SCREENSHOT_MAX_BYTES) {
    throw new BugReportError('Screenshot is too large', 413, 'screenshot_too_large');
  }
  const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng = buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const isWebp = buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP';
  if (isJpeg) return { buffer, contentType: 'image/jpeg', ext: 'jpg' };
  if (isPng) return { buffer, contentType: 'image/png', ext: 'png' };
  if (isWebp) return { buffer, contentType: 'image/webp', ext: 'webp' };
  throw new BugReportError('Screenshot is not a valid image', 400, 'bad_screenshot');
}

/** Keep the stored context bounded: drop the oldest breadcrumbs until it fits. */
function boundContext(context: unknown): Prisma.InputJsonValue | undefined {
  if (!context || typeof context !== 'object') return undefined;
  const ctx = { ...(context as Record<string, unknown>) };
  let json = JSON.stringify(ctx);
  while (json.length > CONTEXT_MAX_CHARS && Array.isArray(ctx.breadcrumbs) && ctx.breadcrumbs.length > 0) {
    ctx.breadcrumbs = (ctx.breadcrumbs as unknown[]).slice(Math.ceil((ctx.breadcrumbs as unknown[]).length / 4));
    json = JSON.stringify(ctx);
  }
  if (json.length > CONTEXT_MAX_CHARS) return { truncated: true } as Prisma.InputJsonValue;
  return JSON.parse(json) as Prisma.InputJsonValue;
}

export async function createBugReport(input: {
  userId: number;
  role: string | null;
  userEmail: string | null;
  userName: string | null;
  category: BugCategory;
  description: string;
  path?: string | null;
  pageUrl?: string | null;
  sessionId?: string | null;
  device?: string | null;
  context?: unknown;
  screenshot?: string | null;
}) {
  const hourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const recent = await prisma.bugReport.count({ where: { user_id: input.userId, created_at: { gte: hourAgo } } });
  if (recent >= MAX_REPORTS_PER_HOUR) {
    throw new BugReportError('Too many reports in the last hour. Please try again later.', 429, 'rate_limited');
  }

  // Validate the image before writing anything.
  const shot = input.screenshot ? decodeScreenshot(input.screenshot) : null;

  const report = await prisma.bugReport.create({
    data: {
      user_id: input.userId,
      role: input.role,
      category: input.category,
      description: input.description.trim().slice(0, 4000),
      path: input.path?.slice(0, 500) ?? null,
      page_url: input.pageUrl?.slice(0, 1000) ?? null,
      session_id: input.sessionId?.slice(0, 100) ?? null,
      device: input.device?.slice(0, 100) ?? null,
      context: boundContext(input.context),
    },
  });

  let screenshotSaved = false;
  if (shot) {
    const now = new Date();
    const key = `bug-reports/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}/${
      report.id
    }-${crypto.randomBytes(6).toString('hex')}.${shot.ext}`;
    try {
      const backend = await putPrivateObject(key, shot.buffer, shot.contentType);
      await prisma.bugReport.update({
        where: { id: report.id },
        data: { screenshot_key: key, screenshot_backend: backend, screenshot_size: shot.buffer.length },
      });
      screenshotSaved = true;
    } catch (err) {
      // The report itself is still useful without the picture.
      logger.warn({ err, reportId: report.id }, 'Failed to store bug report screenshot');
    }
  }

  void sendBugReportAlert({
    id: report.id,
    category: input.category,
    description: report.description,
    path: report.path,
    userEmail: input.userEmail,
    userName: input.userName,
    role: input.role,
    hasScreenshot: screenshotSaved,
  });

  return { id: report.id, screenshot_saved: screenshotSaved };
}

async function sendBugReportAlert(input: {
  id: number;
  category: BugCategory;
  description: string;
  path: string | null;
  userEmail: string | null;
  userName: string | null;
  role: string | null;
  hasScreenshot: boolean;
}): Promise<void> {
  try {
    if (!getEmailDeliveryStatus().configured) return;
    const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const url = `${config.frontendUrl}/dashboard/admin/analytics?bug=${input.id}#bug-reports`;
    const row = (label: string, value: string) =>
      `<tr><td style="padding:6px 12px 6px 0;font-weight:bold;white-space:nowrap;vertical-align:top;">${label}</td><td style="padding:6px 0;">${value}</td></tr>`;
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 640px; margin: 0 auto;">
        <h2 style="color:#1A2B4C;">New bug report #${input.id}</h2>
        <div style="background:#f1f5f9;border-left:4px solid #1A2B4C;padding:14px 18px;border-radius:8px;margin:18px 0;">
          <table style="width:100%;border-collapse:collapse;font-size:14px;">
            ${row('Type', escape(CATEGORY_LABEL[input.category]))}
            ${row('Page', escape(input.path || 'unknown'))}
            ${row('From', escape(`${input.userName || ''} ${input.userEmail ? `<${input.userEmail}>` : ''}`.trim() || 'unknown'))}
            ${input.role ? row('Role', escape(input.role)) : ''}
            ${row('Screenshot', input.hasScreenshot ? 'attached in admin' : 'none')}
          </table>
        </div>
        <p style="white-space:pre-wrap;font-size:14px;">${escape(input.description)}</p>
        <p><a href="${url}" style="background:#1A2B4C;color:#fff;padding:10px 20px;border-radius:6px;text-decoration:none;display:inline-block;">Open in Admin Analytics</a></p>
      </div>`;
    await new EmailService().sendEmail({
      to: ERROR_ALERT_RECIPIENT,
      subject: `[Gradion] Bug report #${input.id} — ${CATEGORY_LABEL[input.category]} on ${input.path || 'app'}`,
      html,
    });
  } catch (err) {
    logger.warn({ err, reportId: input.id }, 'Failed to send bug report email');
  }
}

export async function listBugReports(params: { since: Date; until?: Date; status?: BugStatus }) {
  const where: Prisma.BugReportWhereInput = {
    created_at: { gte: params.since, ...(params.until ? { lt: params.until } : {}) },
  };
  const [reports, byStatus, openTotal] = await Promise.all([
    prisma.bugReport.findMany({
      where: params.status ? { ...where, status: params.status } : where,
      orderBy: { created_at: 'desc' },
      take: 200,
      select: {
        id: true,
        category: true,
        description: true,
        path: true,
        device: true,
        status: true,
        role: true,
        created_at: true,
        screenshot_key: true,
        screenshot_deleted_at: true,
        user: { select: { id: true, name: true, email: true } },
      },
    }),
    prisma.bugReport.groupBy({ by: ['status'], where, _count: { _all: true } }),
    // Open reports regardless of date, so nothing slips out of view.
    prisma.bugReport.count({ where: { status: { in: ['new', 'in_progress'] } } }),
  ]);
  const counts: Record<string, number> = { new: 0, in_progress: 0, resolved: 0, wont_fix: 0 };
  for (const g of byStatus) counts[g.status] = g._count._all;
  return {
    total: Object.values(counts).reduce((a, b) => a + b, 0),
    open_total: openTotal,
    counts,
    reports: reports.map(({ screenshot_key, screenshot_deleted_at, ...r }) => ({
      ...r,
      has_screenshot: Boolean(screenshot_key) && !screenshot_deleted_at,
    })),
  };
}

export async function getBugReport(id: number) {
  const r = await prisma.bugReport.findUnique({
    where: { id },
    include: { user: { select: { id: true, name: true, email: true, role: true, phone_number: true } } },
  });
  if (!r) return null;
  const { screenshot_key, screenshot_backend: _b, ...rest } = r;
  return { ...rest, has_screenshot: Boolean(screenshot_key) && !r.screenshot_deleted_at };
}

export async function updateBugReport(id: number, patch: { status?: BugStatus; admin_note?: string | null }) {
  const existing = await prisma.bugReport.findUnique({ where: { id }, select: { status: true } });
  if (!existing) return null;
  const data: Prisma.BugReportUpdateInput = {};
  if (patch.status) {
    data.status = patch.status;
    const done = patch.status === 'resolved' || patch.status === 'wont_fix';
    if (done && existing.status !== patch.status) data.resolved_at = new Date();
    if (!done) data.resolved_at = null;
  }
  if (patch.admin_note !== undefined) data.admin_note = patch.admin_note?.slice(0, 4000) || null;
  return prisma.bugReport.update({ where: { id }, data, select: { id: true, status: true, admin_note: true, resolved_at: true } });
}

async function deleteScreenshots(where: Prisma.BugReportWhereInput): Promise<{ deleted: number; failed: number }> {
  const rows = await prisma.bugReport.findMany({
    where: { ...where, screenshot_key: { not: null }, screenshot_deleted_at: null },
    select: { id: true, screenshot_key: true },
    take: 500,
  });
  let deleted = 0;
  let failed = 0;
  for (const row of rows) {
    try {
      await deleteObject(row.screenshot_key!);
      await prisma.bugReport.update({ where: { id: row.id }, data: { screenshot_deleted_at: new Date() } });
      deleted++;
    } catch (err) {
      failed++;
      logger.warn({ err, reportId: row.id }, 'Failed to delete bug report screenshot');
    }
  }
  return { deleted, failed };
}

/** Nightly: screenshots older than the retention window, and any left on closed accounts. */
export async function purgeOldBugScreenshots() {
  const cutoff = new Date(Date.now() - SCREENSHOT_RETENTION_DAYS * 24 * 60 * 60 * 1000);
  return deleteScreenshots({ OR: [{ created_at: { lt: cutoff } }, { user: { closed_at: { not: null } } }] });
}

/** Account closure: remove every screenshot the user sent (they may show their child). */
export async function deleteBugScreenshotsForUser(userId: number) {
  return deleteScreenshots({ user_id: userId });
}
