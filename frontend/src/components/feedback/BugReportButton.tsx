'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePathname } from 'next/navigation';
import { Bug, CheckCircle2, Loader2, X } from 'lucide-react';
import { apiClient, getApiErrorMessage } from '@/lib/api';
import { deviceLabel, getSessionId } from '@/lib/analytics';
import { captureScreenshot, collectBugContext } from '@/lib/bugReport';
import { cn } from '@/lib/utils';

const SIZE = 52; // px: easy to hit with a thumb, small enough not to cover content
const EDGE = 12;
const POS_KEY = 'gradion_bug_button_pos';
const HINT_KEY = 'gradion_bug_button_hint_seen';
const DRAG_THRESHOLD = 6;

type Saved = { side: 'left' | 'right'; top: number };
type Lang = 'id' | 'en';

const CATEGORIES: Array<{ value: string; id: string; en: string }> = [
  { value: 'not_working', id: 'Tombol/fitur tidak berfungsi', en: "Button/feature doesn't work" },
  { value: 'error', id: 'Muncul pesan error', en: 'Error message' },
  { value: 'display', id: 'Tampilan berantakan', en: 'Display looks wrong' },
  { value: 'video', id: 'Rekam/unggah video', en: 'Video recording/upload' },
  { value: 'other', id: 'Lainnya', en: 'Other' },
];

function clampTop(top: number): number {
  const max = window.innerHeight - SIZE - EDGE;
  return Math.max(EDGE + 56, Math.min(top, max)); // stay below the top header
}

function defaultPos(): Saved {
  // Above the mobile bottom tab bar; bottom-right corner on desktop.
  const bottomGap = window.innerWidth < 1024 ? 96 : 24;
  return { side: 'right', top: window.innerHeight - SIZE - bottomGap };
}

function readSaved(): Saved {
  try {
    const raw = JSON.parse(localStorage.getItem(POS_KEY) || 'null') as { side?: string; ratio?: number } | null;
    if (raw && (raw.side === 'left' || raw.side === 'right') && typeof raw.ratio === 'number') {
      return { side: raw.side, top: raw.ratio * window.innerHeight };
    }
  } catch {
    // fall through
  }
  return defaultPos();
}

function leftFor(side: 'left' | 'right'): number {
  return side === 'left' ? EDGE : window.innerWidth - SIZE - EDGE;
}

/**
 * Floating "report a problem" button for parents. Tap to report (a screenshot
 * of the current screen is taken first); drag to move it out of the way. It
 * snaps to the nearest side and remembers where it was left.
 */
export function BugReportButton({ language }: { language: Lang }) {
  const isId = language === 'id';
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [open, setOpen] = useState(false);
  const [hint, setHint] = useState(false);

  const drag = useRef<{ startX: number; startY: number; originLeft: number; originTop: number; moved: boolean } | null>(
    null,
  );

  // Form state
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [screenshot, setScreenshot] = useState<string | null>(null);
  const [includeShot, setIncludeShot] = useState(true);
  const [context, setContext] = useState<Record<string, unknown> | null>(null);
  const [reportPath, setReportPath] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [sentId, setSentId] = useState<number | null>(null);

  useEffect(() => {
    setMounted(true);
    const saved = readSaved();
    setPos({ left: leftFor(saved.side), top: clampTop(saved.top) });
    if (!localStorage.getItem(HINT_KEY)) {
      setHint(true);
      const t = window.setTimeout(() => {
        setHint(false);
        localStorage.setItem(HINT_KEY, '1');
      }, 7000);
      return () => window.clearTimeout(t);
    }
  }, []);

  // Keep the button on screen when the window size or orientation changes.
  useEffect(() => {
    const onResize = () => {
      const saved = readSaved();
      setPos({ left: leftFor(saved.side), top: clampTop(saved.top) });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const save = (side: 'left' | 'right', top: number) => {
    try {
      localStorage.setItem(POS_KEY, JSON.stringify({ side, ratio: top / window.innerHeight }));
    } catch {
      // ignore
    }
  };

  const startReport = useCallback(async () => {
    if (capturing) return;
    setHint(false);
    localStorage.setItem(HINT_KEY, '1');
    setCapturing(true);
    setReportPath(window.location.pathname);
    setContext(collectBugContext(language));
    const shot = await captureScreenshot();
    setScreenshot(shot);
    setIncludeShot(Boolean(shot));
    setCategory('');
    setDescription('');
    setError('');
    setSentId(null);
    setCapturing(false);
    setOpen(true);
  }, [capturing, language]);

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!pos) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { startX: e.clientX, startY: e.clientY, originLeft: pos.left, originTop: pos.top, moved: false };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (!d.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    if (!d.moved) {
      d.moved = true;
      setDragging(true);
      setHint(false);
    }
    const left = Math.max(EDGE, Math.min(d.originLeft + dx, window.innerWidth - SIZE - EDGE));
    setPos({ left, top: clampTop(d.originTop + dy) });
  };

  const onPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (!d.moved) {
      void startReport();
      return;
    }
    setDragging(false);
    const current = pos ?? { left: d.originLeft, top: d.originTop };
    const side: 'left' | 'right' = current.left + SIZE / 2 < window.innerWidth / 2 ? 'left' : 'right';
    const top = clampTop(current.top);
    setPos({ left: leftFor(side), top });
    save(side, top);
    e.preventDefault();
  };

  const submit = async () => {
    if (!category || description.trim().length < 5) return;
    setSending(true);
    setError('');
    try {
      const res = await apiClient.post<{ success: boolean; data?: { id: number } }>('/bug-reports', {
        category,
        description: description.trim(),
        path: reportPath,
        page_url: window.location.origin + reportPath,
        session_id: getSessionId(),
        device: deviceLabel(),
        context,
        screenshot: includeShot ? screenshot : null,
      });
      setSentId(res.data.data?.id ?? 0);
    } catch (e) {
      setError(
        getApiErrorMessage(e, isId ? 'Laporan gagal dikirim. Coba lagi.' : 'Could not send the report. Please try again.'),
      );
    } finally {
      setSending(false);
    }
  };

  // Close the sheet on route change.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  if (!mounted || !pos) return null;

  const canSend = Boolean(category) && description.trim().length >= 5 && !sending;

  return (
    <>
      {!open && (
        <button
          type="button"
          data-bug-ignore
          aria-label={isId ? 'Laporkan masalah' : 'Report a problem'}
          title={isId ? 'Laporkan masalah (geser untuk memindahkan)' : 'Report a problem (drag to move)'}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => {
            drag.current = null;
            setDragging(false);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              void startReport();
            }
          }}
          style={{ left: pos.left, top: pos.top, width: SIZE, height: SIZE, touchAction: 'none' }}
          className={cn(
            'fixed z-[45] flex items-center justify-center rounded-full bg-g-navy text-white shadow-lg ring-4 ring-white/80 select-none',
            dragging ? 'scale-110 cursor-grabbing opacity-90' : 'cursor-pointer transition-[left,top] duration-200 hover:bg-[#1f3170]',
          )}
        >
          {capturing ? <Loader2 className="h-6 w-6 animate-spin" aria-hidden /> : <Bug className="h-6 w-6" aria-hidden />}
        </button>
      )}

      {hint && !open && (
        <div
          data-bug-ignore
          role="status"
          style={{
            top: pos.top + SIZE / 2,
            ...(pos.left < window.innerWidth / 2 ? { left: pos.left + SIZE + 10 } : { right: window.innerWidth - pos.left + 10 }),
          }}
          className="pointer-events-none fixed z-[45] max-w-[220px] -translate-y-1/2 rounded-xl bg-g-navy px-3 py-2 text-xs font-semibold text-white shadow-lg"
        >
          {isId ? 'Ada masalah? Ketuk untuk melapor. Geser jika menghalangi.' : 'Found a problem? Tap to report. Drag if it is in the way.'}
        </div>
      )}

      {open &&
        createPortal(
          <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center" data-bug-ignore>
            <div className="absolute inset-0 bg-g-navy/50" onClick={() => !sending && setOpen(false)} aria-hidden />
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="bug-report-title"
              className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 pb-[max(20px,env(safe-area-inset-bottom))] shadow-xl sm:rounded-3xl"
            >
              <div className="mb-4 flex items-start justify-between gap-3">
                <div>
                  <h2 id="bug-report-title" className="font-display text-lg font-extrabold text-g-navy">
                    {isId ? 'Laporkan masalah' : 'Report a problem'}
                  </h2>
                  <p className="text-sm text-g-mut">
                    {isId ? 'Ceritakan apa yang terjadi. Tim Gradion akan memeriksanya.' : 'Tell us what happened. The Gradion team will look into it.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  disabled={sending}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-g-mut hover:bg-g-bg"
                  aria-label={isId ? 'Tutup' : 'Close'}
                >
                  <X className="h-5 w-5" aria-hidden />
                </button>
              </div>

              {sentId !== null ? (
                <div className="py-6 text-center">
                  <CheckCircle2 className="mx-auto h-12 w-12 text-g-teal-ink" aria-hidden />
                  <p className="mt-3 font-bold text-g-navy">
                    {isId ? 'Terima kasih! Laporan Anda sudah terkirim.' : 'Thank you! Your report has been sent.'}
                  </p>
                  <p className="mt-1 text-sm text-g-mut">
                    {isId ? `Nomor laporan: #${sentId}. Kami akan menghubungi Anda bila perlu info tambahan.` : `Report number: #${sentId}. We will contact you if we need more details.`}
                  </p>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="mt-5 h-11 rounded-xl bg-g-navy px-6 font-bold text-white"
                  >
                    {isId ? 'Selesai' : 'Done'}
                  </button>
                </div>
              ) : (
                <>
                  <fieldset>
                    <legend className="mb-2 text-sm font-bold text-g-navy">{isId ? 'Jenis masalah' : 'What kind of problem?'}</legend>
                    <div className="flex flex-wrap gap-2">
                      {CATEGORIES.map((c) => (
                        <button
                          key={c.value}
                          type="button"
                          aria-pressed={category === c.value}
                          onClick={() => setCategory(c.value)}
                          className={cn(
                            'min-h-[40px] rounded-full border px-3 text-sm font-semibold',
                            category === c.value ? 'border-g-navy bg-g-navy text-white' : 'border-g-line bg-white text-g-navy hover:bg-g-bg',
                          )}
                        >
                          {isId ? c.id : c.en}
                        </button>
                      ))}
                    </div>
                  </fieldset>

                  <label htmlFor="bug-description" className="mt-4 block text-sm font-bold text-g-navy">
                    {isId ? 'Apa yang terjadi?' : 'What happened?'}
                  </label>
                  <textarea
                    id="bug-description"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    rows={4}
                    maxLength={4000}
                    placeholder={
                      isId
                        ? 'Contoh: Saya menekan tombol Simpan, tapi tidak terjadi apa-apa.'
                        : 'Example: I tapped Save, but nothing happened.'
                    }
                    className="mt-1.5 w-full rounded-xl border border-g-line p-3 text-[15px] text-g-navy placeholder:text-g-mut/70 focus:border-g-navy focus:outline-none"
                  />

                  <div className="mt-4 rounded-xl border border-g-line p-3">
                    {screenshot ? (
                      <>
                        <label className="flex items-center gap-2 text-sm font-bold text-g-navy">
                          <input
                            type="checkbox"
                            checked={includeShot}
                            onChange={(e) => setIncludeShot(e.target.checked)}
                            className="h-5 w-5 accent-[#152354]"
                          />
                          {isId ? 'Sertakan tangkapan layar' : 'Include screenshot'}
                        </label>
                        {includeShot && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={screenshot}
                            alt={isId ? 'Tangkapan layar halaman' : 'Screenshot of the page'}
                            className="mt-2 max-h-56 w-auto rounded-lg border border-g-line"
                          />
                        )}
                      </>
                    ) : (
                      <p className="text-sm text-g-mut">
                        {isId ? 'Tangkapan layar tidak bisa diambil di perangkat ini.' : 'A screenshot could not be taken on this device.'}
                      </p>
                    )}
                    <p className="mt-2 text-xs text-g-mut">
                      {isId
                        ? 'Info halaman dan perangkat ikut terkirim otomatis. Tangkapan layar hanya dilihat tim Gradion dan dihapus setelah 90 hari.'
                        : 'Page and device details are sent automatically. Screenshots are only seen by the Gradion team and deleted after 90 days.'}
                    </p>
                  </div>

                  {error && (
                    <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-800">
                      {error}
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={() => void submit()}
                    disabled={!canSend}
                    className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-g-navy font-bold text-white disabled:opacity-40"
                  >
                    {sending && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />}
                    {isId ? 'Kirim laporan' : 'Send report'}
                  </button>
                  {!canSend && !sending && (
                    <p className="mt-2 text-center text-xs text-g-mut">
                      {isId ? 'Pilih jenis masalah dan tulis sedikit penjelasan.' : 'Pick a problem type and add a short description.'}
                    </p>
                  )}
                </>
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
