import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { config } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { EmailService, getEmailDeliveryStatus } from './email.service.js';

/** Where error alerts go. */
export const ERROR_ALERT_RECIPIENT = 'care@gradion.id';

/** Don't re-alert on the same problem more than once per hour. */
const ALERT_THROTTLE_MS = 60 * 60 * 1000;

/**
 * Safety net so a broad outage can't flood care@gradion.id: at most this many
 * alert emails per hour across all problems. Everything is still recorded and
 * visible in Admin → Analytics.
 */
const ALERT_MAX_PER_HOUR = 8;

/**
 * Which failures deserve an email. 4xx responses are expected outcomes
 * (missing CMS block, expired session, quota reached) and would drown the real
 * signal, so they are recorded but not emailed. Server faults, network
 * failures and uncaught client exceptions are genuine breakage.
 */
function shouldAlert(source: string, statusCode: number | null): boolean {
  if (source === 'client') return true;
  if (statusCode === null) return true; // network/CORS failure — the user saw nothing load
  return statusCode >= 500;
}

/** A single page can't sensibly hold someone for more than ~2h; clamp outliers. */
const MAX_DURATION_MS = 2 * 60 * 60 * 1000;

/**
 * Collapse concrete ids out of a route so views aggregate per screen:
 *   /dashboard/children/27/aba-program -> /dashboard/children/:id/aba-program
 * Also drops the query string, so nothing identifying is stored in the path.
 */
export function normalizePath(raw: string): string {
  const path = String(raw || '/').split('?')[0].split('#')[0];
  const normalized = path
    .split('/')
    .map((segment) => {
      if (!segment) return segment;
      if (/^\d+$/.test(segment)) return ':id';
      // UUIDs and long opaque tokens (e.g. verification links).
      if (/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(segment)) return ':id';
      if (segment.length > 24 && /^[A-Za-z0-9_-]+$/.test(segment)) return ':token';
      return segment;
    })
    .join('/');
  return normalized.slice(0, 200) || '/';
}

export type IncomingPageView = {
  session_id: string;
  path: string;
  referrer_path?: string | null;
  duration_ms?: number;
  is_exit?: boolean;
  entered_at?: string;
  device?: string | null;
};

/** Store a batch of page views (sent by the browser on route change / unload). */
export async function recordPageViews(input: {
  views: IncomingPageView[];
  userId?: number | null;
  role?: string | null;
}): Promise<number> {
  const rows = input.views
    .filter((v) => v && typeof v.session_id === 'string' && typeof v.path === 'string')
    .slice(0, 50)
    .map((v) => {
      const entered = v.entered_at ? new Date(v.entered_at) : new Date();
      return {
        session_id: String(v.session_id).slice(0, 64),
        user_id: input.userId ?? null,
        role: input.role ?? null,
        path: normalizePath(v.path),
        referrer_path: v.referrer_path ? normalizePath(v.referrer_path) : null,
        duration_ms: Math.max(0, Math.min(MAX_DURATION_MS, Math.round(Number(v.duration_ms) || 0))),
        is_exit: Boolean(v.is_exit),
        device: v.device ? String(v.device).slice(0, 60) : null,
        entered_at: Number.isNaN(entered.getTime()) ? new Date() : entered,
      };
    });

  if (!rows.length) return 0;
  const result = await prisma.analyticsPageView.createMany({ data: rows });
  return result.count;
}

export type IncomingError = {
  session_id?: string | null;
  path?: string | null;
  source?: string;
  name?: string | null;
  message: string;
  stack?: string | null;
  status_code?: number | null;
  device?: string | null;
};

function fingerprintOf(input: {
  source: string;
  path: string | null;
  name: string | null;
  message: string;
  statusCode: number | null;
}) {
  // Numbers in messages (ids, timestamps) would fragment otherwise-identical errors.
  const stableMessage = input.message.replace(/\d+/g, 'N').slice(0, 300);
  return crypto
    .createHash('sha1')
    .update([input.source, input.path ?? '', input.name ?? '', stableMessage, input.statusCode ?? ''].join('|'))
    .digest('hex')
    .slice(0, 16);
}

/**
 * Record an error and, when it's a newly-seen problem (or the first recurrence
 * after the throttle window), email care@gradion.id. Best-effort: reporting an
 * error must never itself throw into the request path.
 */
export async function recordError(input: {
  error: IncomingError;
  userId?: number | null;
  role?: string | null;
  userEmail?: string | null;
}): Promise<{ id: string; notified: boolean }> {
  const source = ['client', 'api', 'server'].includes(String(input.error.source))
    ? String(input.error.source)
    : 'client';
  const path = input.error.path ? normalizePath(input.error.path) : null;
  const name = input.error.name ? String(input.error.name).slice(0, 120) : null;
  const message = String(input.error.message || 'Unknown error').slice(0, 1000);
  const statusCode = Number.isFinite(Number(input.error.status_code))
    ? Number(input.error.status_code)
    : null;
  const fingerprint = fingerprintOf({ source, path, name, message, statusCode });

  const row = await prisma.analyticsError.create({
    data: {
      session_id: input.error.session_id ? String(input.error.session_id).slice(0, 64) : null,
      user_id: input.userId ?? null,
      role: input.role ?? null,
      path,
      source,
      name,
      message,
      stack: input.error.stack ? String(input.error.stack).slice(0, 4000) : null,
      status_code: statusCode,
      fingerprint,
      device: input.error.device ? String(input.error.device).slice(0, 60) : null,
    },
  });

  // A closed (fixed) problem that happens again is not fixed: reopen it.
  try {
    await prisma.analyticsErrorStatus.updateMany({
      where: { fingerprint, status: 'closed', closed_at: { lt: row.created_at } },
      data: { status: 'open', note: `Reopened: happened again on ${row.created_at.toISOString()}` },
    });
  } catch (err) {
    logger.warn({ err, fingerprint }, 'Failed to reopen closed error group');
  }

  let notified = false;
  try {
    const since = new Date(Date.now() - ALERT_THROTTLE_MS);
    const recentlyNotified = await prisma.analyticsError.findFirst({
      where: { fingerprint, notified_at: { gte: since }, id: { not: row.id } },
      select: { id: true },
    });
    const alertsThisHour = await prisma.analyticsError.count({
      where: { notified_at: { gte: since } },
    });

    if (!shouldAlert(source, statusCode)) {
      // Recorded for the dashboard, but not worth an email.
    } else if (alertsThisHour >= ALERT_MAX_PER_HOUR) {
      logger.warn({ fingerprint }, 'Error alert suppressed — hourly email cap reached');
    } else if (!recentlyNotified) {
      const occurrences = await prisma.analyticsError.count({ where: { fingerprint } });
      const sent = await sendErrorAlert({
        fingerprint,
        source,
        path,
        name,
        message,
        statusCode,
        occurrences,
        userEmail: input.userEmail ?? null,
        role: input.role ?? null,
        stack: input.error.stack ?? null,
      });
      if (sent) {
        await prisma.analyticsError.update({
          where: { id: row.id },
          data: { notified_at: new Date() },
        });
        notified = true;
      }
    }
  } catch (err) {
    logger.warn({ err, fingerprint }, 'Failed to process error alert');
  }

  return { id: String(row.id), notified };
}

async function sendErrorAlert(input: {
  fingerprint: string;
  source: string;
  path: string | null;
  name: string | null;
  message: string;
  statusCode: number | null;
  occurrences: number;
  userEmail: string | null;
  role: string | null;
  stack: string | null;
}): Promise<boolean> {
  if (!getEmailDeliveryStatus().configured) return false;

  const escape = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const analyticsUrl = `${config.frontendUrl}/dashboard/admin/analytics`;
  const row = (label: string, value: string) =>
    `<tr><td style="padding:6px 12px 6px 0;font-weight:bold;white-space:nowrap;">${label}</td><td style="padding:6px 0;">${value}</td></tr>`;

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 640px; margin: 0 auto;">
      <h2 style="color:#b91c1c;">Gradion error report</h2>
      <p>An error was captured in the app${
        input.occurrences > 1 ? ` (seen ${input.occurrences}× in total)` : ' (first time seen)'
      }.</p>
      <div style="background:#fef2f2;border-left:4px solid #b91c1c;padding:14px 18px;border-radius:8px;margin:18px 0;">
        <table style="width:100%;border-collapse:collapse;font-size:14px;">
          ${row('Where', escape(input.path || 'unknown page'))}
          ${row('Type', escape(`${input.source}${input.name ? ` · ${input.name}` : ''}`))}
          ${input.statusCode ? row('Status', String(input.statusCode)) : ''}
          ${row('Message', escape(input.message))}
          ${row('User', escape(input.userEmail || 'not signed in'))}
          ${input.role ? row('Role', escape(input.role)) : ''}
          ${row('Fingerprint', input.fingerprint)}
        </table>
      </div>
      ${
        input.stack
          ? `<pre style="background:#f3f4f6;padding:12px;border-radius:6px;font-size:12px;overflow-x:auto;white-space:pre-wrap;">${escape(
              String(input.stack).slice(0, 1500)
            )}</pre>`
          : ''
      }
      <p><a href="${analyticsUrl}" style="background:#1A2B4C;color:#fff;padding:10px 20px;border-radius:6px;text-decoration:none;display:inline-block;">Open Admin Analytics</a></p>
      <p style="color:#6b7280;font-size:12px;margin-top:24px;">
        Repeats of this same error are muted for 1 hour to avoid flooding this inbox.
      </p>
    </div>
  `;

  try {
    const emailService = new EmailService();
    await emailService.sendEmail({
      to: ERROR_ALERT_RECIPIENT,
      subject: `[Gradion] Error on ${input.path || 'app'} — ${input.message.slice(0, 80)}`,
      html,
    });
    logger.info({ fingerprint: input.fingerprint }, 'Sent error alert email');
    return true;
  } catch (err) {
    logger.warn({ err }, 'Failed to send error alert email');
    return false;
  }
}

export const AUDIENCES = ['customers', 'parent', 'visitor', 'team'] as const;
/** customers = parents + signed-out visitors, i.e. everyone except our own team. */
export type Audience = (typeof AUDIENCES)[number];

/** A visit with activity this recently may still be going on, so it has not "dropped off". */
const VISIT_IDLE_MS = 30 * 60 * 1000;

type Period = { from: Date; to: Date } | null;

/**
 * Engagement + drop-off report. Null period = all time.
 *
 * Drop-off is counted once per visit, on the last page of that visit. The
 * stored is_exit flag is NOT used: the browser sets it every time a tab is
 * hidden (phone locked, app switched), which happens several times per visit.
 * For the same reason consecutive rows for one page are merged into one view.
 *
 * Two kinds of ended visit are reported apart from drop-offs:
 *  - finished: a practice session was completed during the visit;
 *  - unidentified: a dashboard visit that only ever sent login-less rows (the
 *    app was reopened for a few seconds), so there is no telling who or why.
 *    These are also left out of the per-page visits, or they would dilute the rate.
 */
export async function getEngagementReport(period: Period, audience: Audience = 'customers') {
  const inPeriod = period
    ? Prisma.sql`entered_at >= ${period.from} AND entered_at < ${period.to}`
    : Prisma.sql`TRUE`;
  const wanted = audience === 'customers' ? ['parent', 'visitor'] : [audience];
  const idleSince = new Date(Date.now() - VISIT_IDLE_MS);

  // Rows sent while a page closes carry no login, so the audience is decided
  // for the whole visit rather than row by row.
  const steps = Prisma.sql`
    WITH visit AS (
      SELECT session_id,
             MAX(user_id) AS user_id,
             MIN(entered_at) AS first_seen,
             MAX(entered_at + duration_ms * INTERVAL '1 millisecond') AS last_seen,
             CASE
               WHEN BOOL_OR(role IN ('admin', 'therapist', 'consultant')) THEN 'team'
               WHEN BOOL_OR(role = 'parent') THEN 'parent'
               WHEN BOOL_OR(path LIKE '/dashboard/admin%') THEN 'team'
               WHEN BOOL_OR(path LIKE '/dashboard%') THEN 'parent'
               ELSE 'visitor'
             END AS audience
      FROM analytics_page_views
      WHERE ${inPeriod}
      GROUP BY session_id
    ),
    outcome AS (
      SELECT v.*,
             v.user_id IS NULL AND v.audience <> 'visitor' AS unidentified,
             EXISTS (
               SELECT 1 FROM child_aba_program_sessions s
               WHERE s.user_id = v.user_id
                 AND s.status = 'completed'
                 AND s.completed_at BETWEEN v.first_seen AND v.last_seen + INTERVAL '5 minutes'
             ) AS finished
      FROM visit v
      WHERE v.audience IN (${Prisma.join(wanted)})
    ),
    marked AS (
      SELECT p.id, p.session_id, p.path, p.duration_ms, p.entered_at, v.user_id, v.last_seen,
             v.finished, v.unidentified,
             CASE WHEN LAG(p.path) OVER w IS DISTINCT FROM p.path THEN 1 ELSE 0 END AS is_new
      FROM analytics_page_views p
      JOIN outcome v ON v.session_id = p.session_id
      WHERE ${inPeriod}
      WINDOW w AS (PARTITION BY p.session_id ORDER BY p.entered_at, p.id)
    ),
    numbered AS (
      SELECT *, SUM(is_new) OVER (PARTITION BY session_id ORDER BY entered_at, id) AS step_no
      FROM marked
    ),
    steps AS (
      SELECT session_id, step_no, path,
             MAX(user_id) AS user_id,
             SUM(duration_ms) AS duration_ms,
             BOOL_OR(finished) AS finished,
             BOOL_OR(unidentified) AS unidentified,
             MAX(last_seen) < ${idleSince} AS ended,
             step_no = MAX(step_no) OVER (PARTITION BY session_id) AS is_last
      FROM numbered
      GROUP BY session_id, step_no, path
    )`;

  const [pages, totals] = await Promise.all([
    prisma.$queryRaw<
      Array<{
        path: string;
        views: bigint;
        visits: bigint;
        median_duration_ms: number | null;
        drop_offs: bigint;
        finished: bigint;
        median_before_leaving_ms: number | null;
      }>
    >`
      ${steps}
      SELECT path,
             COUNT(*) AS views,
             COUNT(DISTINCT session_id) AS visits,
             PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY duration_ms) AS median_duration_ms,
             COUNT(*) FILTER (WHERE is_last AND ended AND NOT finished) AS drop_offs,
             COUNT(*) FILTER (WHERE is_last AND ended AND finished) AS finished,
             PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY duration_ms)
               FILTER (WHERE is_last AND ended AND NOT finished) AS median_before_leaving_ms
      FROM steps
      WHERE NOT unidentified
      GROUP BY path
      ORDER BY drop_offs DESC, visits DESC, path
      LIMIT 100
    `,
    prisma.$queryRaw<
      Array<{
        views: bigint;
        visits: bigint;
        users: bigint;
        median_duration_ms: number | null;
        single: bigint;
        ended: bigint;
        finished: bigint;
        unidentified: bigint;
      }>
    >`
      ${steps}
      SELECT COUNT(*) AS views,
             COUNT(DISTINCT session_id) AS visits,
             COUNT(DISTINCT user_id) AS users,
             PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY duration_ms) AS median_duration_ms,
             COUNT(*) FILTER (WHERE is_last AND step_no = 1) AS single,
             COUNT(*) FILTER (WHERE is_last AND ended) AS ended,
             COUNT(*) FILTER (WHERE is_last AND ended AND finished) AS finished,
             COUNT(*) FILTER (WHERE is_last AND ended AND unidentified) AS unidentified
      FROM steps
    `,
  ]);

  const num = (v: bigint | number | null | undefined) => Number(v ?? 0);
  const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);
  const t = totals[0];
  const droppedOff = num(t?.ended) - num(t?.finished) - num(t?.unidentified);

  return {
    audience,
    totals: {
      views: num(t?.views),
      visits: num(t?.visits),
      users: num(t?.users),
      median_duration_ms: Math.round(num(t?.median_duration_ms)),
      single_page_visits: num(t?.single),
      bounce_rate_pct: pct(num(t?.single), num(t?.visits)),
      ended_visits: num(t?.ended),
      dropped_off_visits: droppedOff,
      finished_visits: num(t?.finished),
      unidentified_visits: num(t?.unidentified),
    },
    pages: pages.map((p) => ({
      path: p.path,
      views: num(p.views),
      visits: num(p.visits),
      median_duration_ms: Math.round(num(p.median_duration_ms)),
      drop_offs: num(p.drop_offs),
      /** Visits that ended here after completing a practice session: not a drop-off. */
      finished: num(p.finished),
      /** Of the visits that saw this page, how many gave up on it. */
      drop_off_rate_pct: pct(num(p.drop_offs), num(p.visits)),
      /** Of all drop-offs in the report, how many happened here. */
      share_pct: pct(num(p.drop_offs), droppedOff),
      median_before_leaving_ms: Math.round(num(p.median_before_leaving_ms)),
    })),
  };
}

export const ERROR_STATUSES = ['open', 'closed', 'ignored'] as const;
export type ErrorStatus = (typeof ERROR_STATUSES)[number];
export type ErrorStatusFilter = ErrorStatus | 'all';

/** Errors grouped by fingerprint, with their triage status. Null period = all time. */
export async function getErrorReport(period: Period, statusFilter: ErrorStatusFilter = 'all') {
  const inPeriod = period
    ? Prisma.sql`created_at >= ${period.from} AND created_at < ${period.to}`
    : Prisma.sql`TRUE`;

  const groups = await prisma.$queryRaw<
    Array<{
      fingerprint: string;
      source: string;
      path: string | null;
      name: string | null;
      message: string;
      status_code: number | null;
      occurrences: bigint;
      affected_users: bigint;
      last_seen: Date;
      status: string;
      note: string | null;
      closed_at: Date | null;
    }>
  >`
    SELECT g.*,
           COALESCE(s.status, 'open') AS status,
           s.note,
           s.closed_at
    FROM (
      SELECT fingerprint,
             MIN(source)   AS source,
             MIN(path)     AS path,
             MIN(name)     AS name,
             MIN(message)  AS message,
             MIN(status_code) AS status_code,
             COUNT(*)      AS occurrences,
             COUNT(DISTINCT user_id) AS affected_users,
             MAX(created_at) AS last_seen
      FROM analytics_errors
      WHERE ${inPeriod}
      GROUP BY fingerprint
    ) g
    LEFT JOIN analytics_error_status s ON s.fingerprint = g.fingerprint
    WHERE ${statusFilter}::text = 'all' OR COALESCE(s.status, 'open') = ${statusFilter}::text
    ORDER BY g.last_seen DESC
    LIMIT 100
  `;

  // Group counts per status for the filter tabs (whole range, not just this page).
  const countRows = await prisma.$queryRaw<Array<{ status: string; groups: bigint; occurrences: bigint }>>`
    SELECT COALESCE(s.status, 'open') AS status,
           COUNT(*) AS groups,
           SUM(g.n) AS occurrences
    FROM (
      SELECT fingerprint, COUNT(*) AS n
      FROM analytics_errors
      WHERE ${inPeriod}
      GROUP BY fingerprint
    ) g
    LEFT JOIN analytics_error_status s ON s.fingerprint = g.fingerprint
    GROUP BY 1
  `;
  const counts: Record<ErrorStatus, number> = { open: 0, closed: 0, ignored: 0 };
  let total = 0;
  for (const r of countRows) {
    if ((ERROR_STATUSES as readonly string[]).includes(r.status)) counts[r.status as ErrorStatus] = Number(r.groups);
    // The headline follows the open/closed/ignored tab, like the list below it.
    if (statusFilter === 'all' || r.status === statusFilter) total += Number(r.occurrences);
  }

  return {
    total,
    counts,
    groups: groups.map((g) => ({
      fingerprint: g.fingerprint,
      source: g.source,
      path: g.path,
      name: g.name,
      message: g.message,
      status_code: g.status_code,
      occurrences: Number(g.occurrences),
      affected_users: Number(g.affected_users),
      last_seen: g.last_seen,
      status: g.status as ErrorStatus,
      note: g.note,
      closed_at: g.closed_at,
    })),
  };
}

/** Set the triage status of one error group. */
export async function setErrorStatus(input: {
  fingerprint: string;
  status: ErrorStatus;
  note?: string | null;
  userId?: number | null;
}) {
  const closed_at = input.status === 'open' ? null : new Date();
  const data = {
    status: input.status,
    note: input.note === undefined ? undefined : input.note?.trim().slice(0, 1000) || null,
    closed_at,
    updated_by: input.userId ?? null,
  };
  return prisma.analyticsErrorStatus.upsert({
    where: { fingerprint: input.fingerprint },
    create: { fingerprint: input.fingerprint, ...data },
    update: data,
  });
}
