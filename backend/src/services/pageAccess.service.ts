import { prisma } from '../lib/prisma.js';
import { logger } from '../utils/logger.js';

export const CONFIGURABLE_ROLES = ['parent', 'therapist', 'consultant'] as const;
export type ConfigurableRole = (typeof CONFIGURABLE_ROLES)[number];

type PageDef = {
  key: string;
  group: 'daily' | 'content' | 'clinical' | 'tools';
  /** Default per role. A role that is missing can never be given the page. */
  defaults: Partial<Record<ConfigurableRole, boolean>>;
};

const ALL_ON = { parent: true, therapist: true, consultant: true };
/** Admin pages: may be opened to staff, never to parents (anyone can sign up as one). */
const STAFF_OFF = { therapist: false, consultant: false };

/**
 * Pages whose access an admin can change. Admins always have everything, and
 * Users, Quota, Plans and Role access are deliberately absent: opening those
 * would let another role raise its own access or change billing.
 */
export const PAGES = [
  { key: 'logs', group: 'daily', defaults: ALL_ON },
  { key: 'reports', group: 'daily', defaults: ALL_ON },
  { key: 'modules', group: 'daily', defaults: ALL_ON },
  { key: 'goals', group: 'daily', defaults: ALL_ON },
  { key: 'sessions', group: 'daily', defaults: ALL_ON },
  { key: 'cms', group: 'content', defaults: STAFF_OFF },
  { key: 'banners', group: 'content', defaults: STAFF_OFF },
  { key: 'promotion_codes', group: 'content', defaults: STAFF_OFF },
  { key: 'initial_observation', group: 'clinical', defaults: STAFF_OFF },
  { key: 'learning_modules', group: 'clinical', defaults: STAFF_OFF },
  { key: 'master_programs', group: 'clinical', defaults: STAFF_OFF },
  { key: 'autism_cases', group: 'clinical', defaults: STAFF_OFF },
  { key: 'ai_review', group: 'clinical', defaults: STAFF_OFF },
  { key: 'video_validation', group: 'clinical', defaults: STAFF_OFF },
  { key: 'analytics', group: 'tools', defaults: STAFF_OFF },
  { key: 'send_email', group: 'tools', defaults: STAFF_OFF },
] as const satisfies readonly PageDef[];

export type PageKey = (typeof PAGES)[number]['key'];

const pageByKey = new Map<string, PageDef>(PAGES.map((p) => [p.key, p]));

export function isConfigurable(role: string, key: string): boolean {
  return typeof pageByKey.get(key)?.defaults[role as ConfigurableRole] === 'boolean';
}

// Overrides are read on almost every request, so they are cached and re-read
// periodically in case another process changed them.
const REFRESH_MS = 30 * 1000;
let overrides = new Map<string, boolean>();
let loadedAt = 0;
let loading: Promise<void> | null = null;

async function load(): Promise<void> {
  const rows = await prisma.rolePageAccess.findMany();
  overrides = new Map(rows.map((r) => [`${r.role}:${r.page_key}`, r.allowed]));
  loadedAt = Date.now();
}

async function ensureLoaded(): Promise<void> {
  if (Date.now() - loadedAt < REFRESH_MS) return;
  loading ??= load().finally(() => {
    loading = null;
  });
  try {
    await loading;
  } catch (err) {
    // Never fall back to defaults before the first load: that could re-open a
    // page an admin closed. Afterwards the last known settings are safe to use.
    if (!loadedAt) throw err;
    logger.error({ err }, 'Could not refresh role access; using last known settings');
  }
}

function resolve(role: string, key: string): boolean {
  if (role === 'admin') return pageByKey.has(key);
  if (!isConfigurable(role, key)) return false;
  return overrides.get(`${role}:${key}`) ?? pageByKey.get(key)!.defaults[role as ConfigurableRole]!;
}

export async function canAccessPage(role: string, key: PageKey): Promise<boolean> {
  if (role === 'admin') return true;
  await ensureLoaded();
  return resolve(role, key);
}

export async function listAllowedPages(role: string): Promise<string[]> {
  await ensureLoaded();
  return PAGES.filter((p) => resolve(role, p.key)).map((p) => p.key);
}

/** Matrix for the admin page. `null` = this role can never have the page. */
export async function getAccessMatrix() {
  await load();
  return PAGES.map((p) => ({
    key: p.key,
    group: p.group,
    roles: Object.fromEntries(
      CONFIGURABLE_ROLES.map((role) => [role, isConfigurable(role, p.key) ? resolve(role, p.key) : null]),
    ) as Record<ConfigurableRole, boolean | null>,
  }));
}

export async function saveAccess(
  changes: { role: ConfigurableRole; page_key: string; allowed: boolean }[],
  adminId: number,
): Promise<void> {
  await prisma.$transaction(
    changes.map((c) =>
      prisma.rolePageAccess.upsert({
        where: { role_page_key: { role: c.role, page_key: c.page_key } },
        create: { ...c, updated_by: adminId },
        update: { allowed: c.allowed, updated_by: adminId },
      }),
    ),
  );
  await load();
  logger.info({ adminId, changes }, 'Role access changed');
}
