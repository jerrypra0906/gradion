import type { User } from './api';

/** Keys match PAGES in backend/src/services/pageAccess.service.ts. */
export type PageKey =
  | 'logs'
  | 'reports'
  | 'modules'
  | 'goals'
  | 'sessions'
  | 'cms'
  | 'banners'
  | 'promotion_codes'
  | 'initial_observation'
  | 'learning_modules'
  | 'master_programs'
  | 'autism_cases'
  | 'ai_review'
  | 'video_validation'
  | 'analytics'
  | 'send_email';

/** Which page key guards which part of the dashboard. */
const ROUTES: [prefix: string, key: PageKey][] = [
  ['/dashboard/logs', 'logs'],
  ['/dashboard/reports', 'reports'],
  ['/dashboard/modules', 'modules'],
  ['/dashboard/goals', 'goals'],
  ['/dashboard/sessions', 'sessions'],
  ['/dashboard/cms', 'cms'],
  ['/dashboard/landing-page', 'cms'],
  ['/dashboard/banners', 'banners'],
  ['/dashboard/admin/promotion-codes', 'promotion_codes'],
  ['/dashboard/admin/initial-observation-template', 'initial_observation'],
  ['/dashboard/admin/learning-modules', 'learning_modules'],
  ['/dashboard/admin/master-programs', 'master_programs'],
  ['/dashboard/admin/autism-cases', 'autism_cases'],
  ['/dashboard/admin/ai-content-review', 'ai_review'],
  ['/dashboard/admin/video-validation', 'video_validation'],
  ['/dashboard/admin/analytics', 'analytics'],
  ['/dashboard/admin/send-email', 'send_email'],
];

export function pageKeyForPath(path: string): PageKey | null {
  return ROUTES.find(([prefix]) => path === prefix || path.startsWith(`${prefix}/`))?.[1] ?? null;
}

/** Shown until the role's list has loaded, so the menu does not go missing. */
const EVERYDAY: PageKey[] = ['logs', 'reports', 'modules', 'goals', 'sessions'];

type AccessUser = Pick<User, 'role' | 'page_access'> | null | undefined;

/** The server enforces the same rule; this only decides what to show. */
export function canAccessPage(user: AccessUser, key: PageKey): boolean {
  if (!user) return false;
  return user.role === 'admin' || (user.page_access ?? EVERYDAY).includes(key);
}

export function canOpenPath(user: AccessUser, path: string): boolean {
  if (!user) return false;
  if (user.role === 'admin') return true;
  const key = pageKeyForPath(path);
  return key ? canAccessPage(user, key) : !path.startsWith('/dashboard/admin');
}
