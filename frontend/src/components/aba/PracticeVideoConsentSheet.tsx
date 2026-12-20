'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { ChevronLeft, Clock, ExternalLink, Eye, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { apiClient, ApiResponse, PracticeVideoConsentItems, ProgramVideoSettings } from '@/lib/api';
import {
  ConsentLang,
  PRACTICE_VIDEO_COPY,
  PRACTICE_VIDEO_ITEMS,
  PRACTICE_VIDEO_REQUIRED_KEYS,
  PracticeVideoItemKey,
} from '@/lib/consents';
import { cn } from '@/lib/utils';

type Props = {
  open: boolean;
  language: ConsentLang;
  /** Previous answers, when reviewing an existing consent. */
  initialItems?: PracticeVideoConsentItems | null;
  /** The parent agreed to an older text — say why they see this again. */
  needsReconsent?: boolean;
  source: 'video_capture' | 'profile';
  onClose: () => void;
  onSaved: (consent: Pick<ProgramVideoSettings, 'consented' | 'consented_at' | 'consent_version' | 'consent_items'>) => void;
};

const EMPTY: Record<PracticeVideoItemKey, boolean> = {
  parent_guardian: false,
  own_image_voice: false,
  child_health_share: false,
  ai_improvement: false,
};

/**
 * Practice-video consent: how the video is used, then three required and one
 * optional checkbox. Full screen on phones, a centred panel on larger screens.
 */
export function PracticeVideoConsentSheet({
  open,
  language,
  initialItems,
  needsReconsent,
  source,
  onClose,
  onSaved,
}: Props) {
  const t = PRACTICE_VIDEO_COPY[language];
  const [items, setItems] = useState<Record<PracticeVideoItemKey, boolean>>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setItems(initialItems ? { ...EMPTY, ...initialItems } : EMPTY);
    setError('');
  }, [open, initialItems]);

  // Escape closes; the page behind does not scroll.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, busy, onClose]);

  // Rendered into <body>: an ancestor with a transform or backdrop filter would
  // otherwise turn "fixed inset-0" into a box inside the page, not the screen.
  if (!open || typeof document === 'undefined') return null;

  const ready = PRACTICE_VIDEO_REQUIRED_KEYS.every((k) => items[k]);

  const save = async () => {
    if (!ready || busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await apiClient.post<ApiResponse<ProgramVideoSettings>>('/program-videos/consent', {
        items,
        language,
        source,
      });
      if (!res.data.success || !res.data.data) throw new Error(res.data.error || 'failed');
      onSaved(res.data.data);
    } catch {
      setError(t.failed);
    } finally {
      setBusy(false);
    }
  };

  const infoRows = [
    { icon: Eye, title: t.accessTitle, body: <>{t.accessBody}</> },
    {
      icon: Clock,
      title: t.keepTitle,
      body: (
        <>
          {t.keepBefore}
          <span className="rounded-full bg-[#E8FAF8] px-2 py-0.5 font-bold text-[#0E6B62]">{t.keepDays}</span>
          {t.keepAfter}
        </>
      ),
    },
    { icon: SlidersHorizontal, title: t.controlTitle, body: <>{t.controlBody}</> },
  ];

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-stretch justify-center bg-[#152354]/50 backdrop-blur-sm sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="video-consent-heading"
    >
      <div className="flex h-full w-full flex-col bg-white sm:h-auto sm:max-h-[92vh] sm:max-w-xl sm:rounded-3xl sm:shadow-2xl">
        {/* Top bar */}
        <div className="flex items-center gap-3 border-b border-[#E5E8EB] px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F1F4F8] text-[#152354] hover:bg-[#E5E8EB]"
            aria-label={t.back}
          >
            <ChevronLeft className="h-5 w-5" aria-hidden />
          </button>
          <div className="font-montserrat text-base font-bold text-[#152354]">{t.screenTitle}</div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 pb-4 pt-5">
          <div className="flex items-start gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#2BBFAB]">
              <ShieldCheck className="h-7 w-7 text-white" aria-hidden />
            </div>
            <div>
              <h2 id="video-consent-heading" className="font-montserrat text-xl font-extrabold leading-tight text-[#152354]">
                {t.heading}
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#5B6478]">{t.intro}</p>
            </div>
          </div>

          {needsReconsent && (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900" role="status">
              {t.newVersion}
            </div>
          )}

          <div className="mt-5 space-y-4 rounded-2xl bg-[#F4F7FB] p-4">
            {infoRows.map(({ icon: Icon, title, body }) => (
              <div key={title} className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E8FAF8]">
                  <Icon className="h-5 w-5 text-[#152354]" aria-hidden />
                </div>
                <p className="text-sm leading-relaxed text-[#152354]/85">
                  <span className="font-bold text-[#152354]">{title}</span> {body}
                </p>
              </div>
            ))}
          </div>

          <h3 className="mt-6 font-montserrat text-lg font-bold text-[#152354]">{t.consentHeading}</h3>
          <div className="mt-3 space-y-2.5">
            {PRACTICE_VIDEO_ITEMS.map((item) => {
              const checked = items[item.key];
              const optional = item.badge === 'optional';
              return (
                <label
                  key={item.key}
                  htmlFor={`video-consent-${item.key}`}
                  className={cn(
                    'flex cursor-pointer items-start gap-3 rounded-2xl border bg-white p-3.5 transition-colors',
                    checked ? 'border-[#2BBFAB] bg-[#F5FDFC]' : 'border-[#DDE2E8] hover:border-[#2BBFAB]/60',
                  )}
                >
                  <input
                    id={`video-consent-${item.key}`}
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => setItems((prev) => ({ ...prev, [item.key]: e.target.checked }))}
                    className="mt-0.5 h-[22px] w-[22px] shrink-0 accent-[#2BBFAB]"
                  />
                  <span className="text-sm leading-relaxed text-[#152354]/90">
                    <span
                      className={cn(
                        'mr-1.5 inline-block rounded-full px-2.5 py-0.5 text-xs font-bold',
                        optional ? 'bg-[#E6F1FD] text-[#1F5FA8]' : 'bg-[#E8FAF8] text-[#0E6B62]',
                      )}
                    >
                      {t.badges[item.badge]}
                    </span>
                    {item.text[language]}
                  </span>
                </label>
              );
            })}
          </div>

          <p className="mt-4 text-sm leading-relaxed text-[#5B6478]">{t.othersNote}</p>
          <Link
            href="/cms/privacy"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-[#0E6B62] underline underline-offset-2"
          >
            {t.privacyLink}
            <ExternalLink className="h-4 w-4" aria-hidden />
          </Link>

          {error && (
            <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
              {error}
            </div>
          )}
        </div>

        <div className="border-t border-[#E5E8EB] px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
          <button
            type="button"
            onClick={() => void save()}
            disabled={!ready || busy}
            className={cn(
              'flex min-h-[52px] w-full items-center justify-center rounded-2xl px-4 text-base font-bold transition-colors',
              ready && !busy ? 'bg-[#152354] text-white hover:bg-[#0F1A40]' : 'cursor-not-allowed bg-[#A9B1C7] text-white/90',
            )}
          >
            {busy ? t.saving : initialItems ? t.save : t.agree}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
