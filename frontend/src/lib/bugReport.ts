/**
 * Context for user bug reports: a short trail of what happened before the
 * report (pages, API calls, errors), device/page details, and a screenshot of
 * what the user saw. Nothing here is sent until the user submits a report.
 */

export type Breadcrumb =
  | { t: number; type: 'nav'; path: string }
  | { t: number; type: 'api'; method: string; url: string; status: number | null; ms: number | null }
  | { t: number; type: 'error'; message: string };

const MAX_BREADCRUMBS = 40;
const STORE_KEY = 'gradion_bug_trail';
let trail: Breadcrumb[] | null = null;

function load(): Breadcrumb[] {
  if (trail) return trail;
  try {
    trail = JSON.parse(sessionStorage.getItem(STORE_KEY) || '[]') as Breadcrumb[];
    if (!Array.isArray(trail)) trail = [];
  } catch {
    trail = [];
  }
  return trail;
}

/** Strip query strings (they can hold tokens) and keep URLs short. */
function cleanUrl(url: string): string {
  return url.split('?')[0].slice(0, 200);
}

type BreadcrumbInput =
  | { type: 'nav'; path: string }
  | { type: 'api'; method: string; url: string; status: number | null; ms: number | null }
  | { type: 'error'; message: string };

export function addBreadcrumb(b: BreadcrumbInput): void {
  if (typeof window === 'undefined') return;
  try {
    const list = load();
    const entry = { ...b, t: Date.now() } as Breadcrumb;
    if (entry.type === 'api') {
      // Never trail the bug-report upload itself.
      if (entry.url.includes('/bug-reports') || entry.url.includes('/analytics/')) return;
      entry.url = cleanUrl(entry.url);
    }
    if (entry.type === 'nav') entry.path = cleanUrl(entry.path);
    if (entry.type === 'error') entry.message = String(entry.message).slice(0, 300);
    list.push(entry);
    if (list.length > MAX_BREADCRUMBS) list.splice(0, list.length - MAX_BREADCRUMBS);
    sessionStorage.setItem(STORE_KEY, JSON.stringify(list));
  } catch {
    // Context collection must never break the app.
  }
}

export function getBreadcrumbs(): Breadcrumb[] {
  if (typeof window === 'undefined') return [];
  return [...load()];
}

/** Page and device details captured at the moment of the report. */
export function collectBugContext(language: string): Record<string, unknown> {
  const nav = navigator as Navigator & {
    connection?: { effectiveType?: string; downlink?: number; saveData?: boolean };
    standalone?: boolean;
  };
  return {
    captured_at: new Date().toISOString(),
    page_title: document.title.slice(0, 200),
    viewport: { width: window.innerWidth, height: window.innerHeight, dpr: window.devicePixelRatio },
    screen: { width: window.screen.width, height: window.screen.height },
    scroll_y: Math.round(window.scrollY),
    user_agent: navigator.userAgent,
    language: navigator.language,
    app_language: language,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    online: navigator.onLine,
    connection: nav.connection
      ? { type: nav.connection.effectiveType, downlink: nav.connection.downlink, save_data: nav.connection.saveData }
      : null,
    installed_app:
      window.matchMedia?.('(display-mode: standalone)').matches || nav.standalone === true ? true : false,
    breadcrumbs: getBreadcrumbs(),
  };
}

/**
 * Keep the whole request under the API proxy's 1 MB body limit (base64 adds
 * about a third, so ~650 KB of JPEG).
 */
const MAX_DATA_URL_CHARS = 880_000;

/**
 * Screenshot of exactly what is on screen (viewport, including fixed header and
 * bottom bar). Elements marked data-bug-ignore (the bug button) are left out.
 * Returns null if the browser cannot render it.
 */
export async function captureScreenshot(): Promise<string | null> {
  try {
    const { default: html2canvas } = await import('html2canvas-pro');
    const canvas = await html2canvas(document.body, {
      x: window.scrollX,
      y: window.scrollY,
      width: window.innerWidth,
      height: window.innerHeight,
      windowWidth: window.innerWidth,
      windowHeight: window.innerHeight,
      scale: Math.min(window.devicePixelRatio || 1, 1.5),
      useCORS: true,
      logging: false,
      backgroundColor: '#ffffff',
      ignoreElements: (el) => el instanceof HTMLElement && el.dataset.bugIgnore !== undefined,
    });
    let source: HTMLCanvasElement = canvas;
    for (let attempt = 0; attempt < 3; attempt++) {
      for (const quality of [0.75, 0.55, 0.4]) {
        const url = source.toDataURL('image/jpeg', quality);
        if (url.length <= MAX_DATA_URL_CHARS) return url;
      }
      // Still too big (very tall/wide screens): shrink and try again.
      const smaller = document.createElement('canvas');
      smaller.width = Math.round(source.width * 0.7);
      smaller.height = Math.round(source.height * 0.7);
      smaller.getContext('2d')?.drawImage(source, 0, 0, smaller.width, smaller.height);
      source = smaller;
    }
    return null;
  } catch {
    return null;
  }
}
