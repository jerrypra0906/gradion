'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft, Minus, Plus, ShieldCheck, X } from 'lucide-react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { InitialObservationForm } from '@/components/initialObservation/InitialObservationForm';
import { ObservationWizard } from '@/components/initialObservation/ObservationWizard';
import { apiClient, ApiResponse, Child, InitialObservationTemplate } from '@/lib/api';
import {
  IOTemplateJson,
  ObsFlatFormState,
  buildInitialObservationPayload,
  createEmptyObsFromTemplate,
  defaultInitialObservationTemplate,
  ensureTemplateShape,
  missingRequiredFieldKeysForTemplate,
  observationFieldDomId,
} from '@/lib/initialObservationTemplate';
import { useAuthStore } from '@/store/authStore';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { useTranslation } from '@/hooks/useTranslation';
import { cn } from '@/lib/utils';
import { childDraftKey } from '@/lib/childDraft';

type Step = 1 | 2 | 3;

type ChildDraft = {
  step: Step;
  formData: {
    name: string;
    birthdate: string;
    weekly_hours_target: number;
    environment: string;
    env_places?: string[];
  };
  observations: ObsFlatFormState[];
  activeObsIndex: number;
  /** Assessment screen the parent was on, so a resumed draft opens there. */
  wizardIndex?: number;
  savedAt: number;
};

const emptyFormData = () => ({
  name: '',
  birthdate: '',
  weekly_hours_target: 3,
  environment: '',
  env_places: [] as string[],
});

/** Design B2: everyday places as chips, plus a free note. */
const ENV_PLACES = {
  id: ['Rumah', 'Sekolah / daycare', 'Pengasuh', 'Kakek-nenek', 'Tempat terapi'],
  en: ['Home', 'School / daycare', 'Caregiver', 'Grandparents', 'Therapy centre'],
} as const;

const MONTHS_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const hasDraftContent = (
  formData: ChildDraft['formData'],
  step: Step,
  observations: ObsFlatFormState[],
) =>
  step >= 2 ||
  formData.name.trim() !== '' ||
  formData.environment.trim() !== '' ||
  formData.birthdate !== '' ||
  observations.some((o) => Object.values(o).some((v) => String(v ?? '').trim() !== ''));

export function NewChildPageContent() {
  const router = useRouter();
  const { user } = useAuthStore();
  const { t, language } = useTranslation();
  const [step, setStep] = useState<Step>(1);
  /** Wizard (one question per screen) vs the full checklist. */
  const [assessmentView, setAssessmentView] = useState<'wizard' | 'list'>('wizard');
  const [jumpTo, setJumpTo] = useState<{ key: string; nonce: number } | null>(null);
  const [formData, setFormData] = useState(emptyFormData());
  const [template, setTemplate] = useState<IOTemplateJson>(defaultInitialObservationTemplate());
  const [templateLoading, setTemplateLoading] = useState(true);
  const [activeObsIndex, setActiveObsIndex] = useState(0);
  const [wizardIndex, setWizardIndex] = useState(0);
  const [observations, setObservations] = useState<ObsFlatFormState[]>([
    createEmptyObsFromTemplate(defaultInitialObservationTemplate()),
  ]);
  const [error, setError] = useState('');
  const [partialBirth, setPartialBirth] = useState<{ y: string; m: string; d: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const submittingRef = useRef(false);
  const errorRef = useRef<HTMLDivElement | null>(null);
  /** Gaps stay unmarked until the parent has actually tried to submit. */
  const [showMissing, setShowMissing] = useState(false);
  const skipErrorScrollRef = useRef(false);

  // The submit button sits at the bottom of a long checklist; bring the
  // validation message into view so the parent immediately sees what's missing.
  useEffect(() => {
    if (!error) return;
    // When a specific field is being focused instead, don't fight it.
    if (skipErrorScrollRef.current) {
      skipErrorScrollRef.current = false;
      return;
    }
    errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [error]);

  // Recomputed live, so a gap clears its mark as soon as the parent fills it.
  const missingKeysByObs = useMemo(
    () => observations.map((obs) => new Set(missingRequiredFieldKeysForTemplate(template, obs))),
    [observations, template],
  );

  const draftKey = user ? childDraftKey(user.id) : null;
  const [hydrated, setHydrated] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);
  const draftRestoredRef = useRef(false);
  const [draftSavedAt, setDraftSavedAt] = useState<number | null>(null);

  useEffect(() => {
    if (!draftKey) return;
    try {
      const raw = localStorage.getItem(draftKey);
      if (raw) {
        const draft = JSON.parse(raw) as Partial<ChildDraft>;
        if (draft && typeof draft === 'object') {
          const restoredForm = { ...emptyFormData(), ...(draft.formData || {}) };
          if (!Array.isArray(restoredForm.env_places)) restoredForm.env_places = [];
          const restoredObs =
            Array.isArray(draft.observations) && draft.observations.length > 0
              ? draft.observations
              : null;
          const restoredStep: Step = draft.step === 3 ? 3 : draft.step === 2 ? 2 : 1;

          if (draft.formData) setFormData(restoredForm);
          if (restoredObs) setObservations(restoredObs);
          setStep(restoredStep);
          if (typeof draft.activeObsIndex === 'number') setActiveObsIndex(draft.activeObsIndex);
          if (typeof draft.wizardIndex === 'number') setWizardIndex(draft.wizardIndex);
          if (typeof draft.savedAt === 'number') setDraftSavedAt(draft.savedAt);

          if (hasDraftContent(restoredForm, restoredStep, restoredObs || [])) {
            draftRestoredRef.current = true;
            setDraftRestored(true);
          }
        }
      }
    } catch {
      // Ignore malformed draft
    } finally {
      setHydrated(true);
    }
  }, [draftKey]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setTemplateLoading(true);
        const res = await apiClient.get<ApiResponse<InitialObservationTemplate>>(
          '/children/initial-observation-template/active',
        );
        if (cancelled) return;
        if (res.data.success && res.data.data?.template_json) {
          const next = ensureTemplateShape(res.data.data.template_json);
          setTemplate(next);
          if (!draftRestoredRef.current) {
            setObservations([createEmptyObsFromTemplate(next)]);
          }
        }
      } catch {
        // Fall back to built-in default template
      } finally {
        if (!cancelled) setTemplateLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!hydrated || !draftKey) return;
    try {
      if (!hasDraftContent(formData, step, observations)) {
        localStorage.removeItem(draftKey);
        setDraftSavedAt(null);
        return;
      }
      const savedAt = Date.now();
      const draft: ChildDraft = { step, formData, observations, activeObsIndex, wizardIndex, savedAt };
      localStorage.setItem(draftKey, JSON.stringify(draft));
      setDraftSavedAt(savedAt);
    } catch {
      // Ignore storage errors
    }
  }, [hydrated, draftKey, step, formData, observations, activeObsIndex, wizardIndex]);

  const clearDraft = () => {
    if (!draftKey) return;
    try {
      localStorage.removeItem(draftKey);
    } catch {
      // ignore
    }
  };

  const handleSaveDraftAndExit = () => {
    if (draftKey) {
      try {
        const draft: ChildDraft = {
          step,
          formData,
          observations,
          activeObsIndex,
          wizardIndex,
          savedAt: Date.now(),
        };
        localStorage.setItem(draftKey, JSON.stringify(draft));
      } catch {
        // ignore
      }
    }
    router.push('/dashboard/children');
  };

  const handleDiscardDraft = () => {
    clearDraft();
    draftRestoredRef.current = false;
    setDraftRestored(false);
    setDraftSavedAt(null);
    setStep(1);
    setPartialBirth(null);
    setFormData(emptyFormData());
    setObservations([createEmptyObsFromTemplate(template)]);
    setActiveObsIndex(0);
    setWizardIndex(0);
    setError('');
  };

  const handleNext = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!formData.name.trim()) {
      setError(
        language === 'id'
          ? 'Nama anak wajib diisi sebelum melanjutkan.'
          : "Child's name is mandatory before continuing.",
      );
      return;
    }
    setStep(step === 1 ? 2 : 3);
    window.scrollTo({ top: 0 });
  };

  const handleCreate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    // Re-entry guard: `loading` state updates asynchronously, so a fast double
    // click can pass it twice — the ref blocks the second click synchronously.
    if (loading || submittingRef.current) return;
    setError('');

    if (!formData.name.trim()) {
      setError(
        language === 'id' ? 'Nama anak wajib diisi.' : "Child's name is mandatory.",
      );
      setStep(1);
      return;
    }

    // Missing fields are marked where they are and the first gap is focused.
    // Naming all sixteen in one red paragraph was a screen of red text on a
    // phone, after which the parent still had to hunt each field down by name.
    const lang: 'en' | 'id' = language === 'id' ? 'id' : 'en';
    const missingByObs = observations
      .map((obs, idx) => ({ idx, missing: missingRequiredFieldKeysForTemplate(template, obs) }))
      .filter((entry) => entry.missing.length > 0);
    if (missingByObs.length > 0) {
      setShowMissing(true);
      skipErrorScrollRef.current = true;
      const first = missingByObs[0];
      const total = missingByObs.reduce((sum, e) => sum + e.missing.length, 0);
      setError(
        lang === 'id'
          ? `Masih ada ${total} kolom wajib yang belum diisi. Kami bawa Anda ke yang pertama.`
          : `${total} mandatory ${total === 1 ? 'field is' : 'fields are'} still empty. Taking you to the first one.`,
      );
      setActiveObsIndex(first.idx);
      setJumpTo({ key: first.missing[0], nonce: Date.now() });
      // Let the tab switch render before scrolling to the field inside it.
      window.setTimeout(() => {
        const el = document.getElementById(observationFieldDomId(first.idx, first.missing[0]));
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        (el as HTMLElement | null)?.focus?.({ preventScroll: true });
      }, 80);
      return;
    }

    submittingRef.current = true;
    setLoading(true);

    const initial_observation = buildInitialObservationPayload(template, observations);

    try {
      const response = await apiClient.post<ApiResponse<Child>>('/children', {
        name: formData.name,
        birthdate: formData.birthdate,
        monthly_quota: formData.weekly_hours_target,
        environment: [
          formData.env_places.length ? formData.env_places.join(', ') : '',
          formData.environment.trim(),
        ]
          .filter(Boolean)
          .join('. '),
        lang: language,
        initial_observation,
      });
      if (response.data.success && response.data.data?.id) {
        clearDraft();
        router.push(`/dashboard/children/${response.data.data.id}`);
      } else {
        setError(response.data.error || 'Failed to create child');
      }
    } catch (err: unknown) {
      const e = err as { response?: { data?: { error?: string; message?: string } }; message?: string };
      const apiError = e.response?.data?.error || e.response?.data?.message;
      setError(apiError || e.message || 'Failed to create child');
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  if (!user || (user.role !== 'parent' && user.role !== 'admin')) {
    return null;
  }

  const id = language === 'id';
  const places = ENV_PLACES[id ? 'id' : 'en'];
  const months = id ? MONTHS_ID : MONTHS_EN;
  const [bYear, bMonth, bDay] = formData.birthdate ? formData.birthdate.split('-') : ['', '', ''];
  const setBirth = (y: string, m: string, d: string) => {
    if (!y || !m || !d) {
      // Keep partial choices visible until all three are picked.
      setPartialBirth({ y, m, d });
      return;
    }
    setPartialBirth(null);
    setFormData({ ...formData, birthdate: `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}` });
  };
  const by = partialBirth?.y ?? bYear;
  const bm = partialBirth?.m ?? (bMonth ? String(Number(bMonth)) : '');
  const bd = partialBirth?.d ?? (bDay ? String(Number(bDay)) : '');
  const ageText = (() => {
    if (!formData.birthdate) return null;
    const b = new Date(formData.birthdate);
    const now = new Date();
    let mo = (now.getFullYear() - b.getFullYear()) * 12 + (now.getMonth() - b.getMonth());
    if (now.getDate() < b.getDate()) mo -= 1;
    if (mo < 0) return null;
    const y = Math.floor(mo / 12);
    const m = mo % 12;
    return id ? `Usia: ${y ? `${y} tahun ` : ''}${m} bulan` : `Age: ${y ? `${y} yr ` : ''}${m} mo`;
  })();
  const thisYear = new Date().getFullYear();
  const childLabel = formData.name.trim() || (id ? 'anak' : 'your child');
  const selectCls =
    'min-h-[52px] w-full rounded-[14px] border-2 border-g-line bg-white px-3 text-base text-g-navy focus:border-g-teal focus:outline-none focus:ring-2 focus:ring-g-teal/30';

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-xl space-y-4">
        {/* Top: close, 3-stage path, counter */}
        {(step < 3 || assessmentView === 'list') && (
          <>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => (step === 1 ? router.back() : setStep((step - 1) as Step))}
                className="-ml-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-white"
                aria-label={step === 1 ? (id ? 'Tutup' : 'Close') : id ? 'Kembali' : 'Back'}
              >
                {step === 1 ? <X className="h-6 w-6 text-g-navy" aria-hidden /> : <ChevronLeft className="h-6 w-6 text-g-navy" aria-hidden />}
              </button>
              <div className="flex flex-1 gap-1.5" role="progressbar" aria-label={id ? 'Profil anak' : 'Child profile'} aria-valuemin={1} aria-valuemax={3} aria-valuenow={step}>
                {[1, 2, 3].map((n) => (
                  <div key={n} className={cn('h-2 flex-1 rounded', n <= step ? 'bg-g-teal' : 'bg-g-line')} />
                ))}
              </div>
              <span className="shrink-0 text-sm font-bold text-g-mut">{step}/3</span>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
              {[id ? '1 · Profil' : '1 · Profile', id ? '2 · Asesmen awal' : '2 · First assessment', id ? '3 · Program pertama' : '3 · First program'].map((label, i) => {
                const stage = step === 3 ? 2 : 1;
                return (
                  <span key={label} className={i + 1 === stage ? 'font-bold text-g-navy' : i + 1 < stage ? 'text-g-teal-ink' : 'text-g-mut'}>
                    {label}
                  </span>
                );
              })}
            </div>
          </>
        )}

        {draftRestored && (
          <div className="flex flex-col gap-2 rounded-2xl bg-g-amber-bg px-4 py-3 text-sm text-g-amber-ink sm:flex-row sm:items-center sm:justify-between">
            <span>
              {id
                ? 'Draf tersimpan dipulihkan. Anda dapat melanjutkan dari tempat terakhir.'
                : 'Resumed your saved draft. You can continue where you left off.'}
            </span>
            <button type="button" onClick={handleDiscardDraft} className="min-h-[44px] shrink-0 font-bold text-g-navy underline underline-offset-2">
              {id ? 'Mulai dari awal' : 'Start over'}
            </button>
          </div>
        )}

        <form onSubmit={step < 3 ? handleNext : handleCreate} className="space-y-5" noValidate>
          {error && (
            <div ref={errorRef} role="alert" className="rounded-2xl bg-g-amber-bg px-4 py-3 text-sm font-bold text-g-danger">
              {error}
            </div>
          )}

          {step === 1 && (
            <>
              <h1 className="font-display text-[24px] font-extrabold text-g-navy">{id ? 'Kenalkan anak Anda' : 'Introduce your child'}</h1>
              <div>
                <Input
                  label={
                    <>
                      {id ? 'Nama anak' : "Child's name"} <span className="text-g-danger">*</span>
                    </>
                  }
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder={t('enterChildName')}
                />
                <p className="mt-1.5 text-[13px] text-g-mut">{id ? 'Nama panggilan sudah cukup.' : 'A nickname is enough.'}</p>
              </div>
              <fieldset>
                <legend className="mb-1.5 text-sm font-bold text-g-navy">
                  {id ? 'Tanggal lahir' : 'Date of birth'} <span className="font-normal text-g-mut">({id ? 'opsional' : 'optional'})</span>
                </legend>
                <div className="grid grid-cols-[1fr_1.6fr_1.2fr] gap-2">
                  <select aria-label={id ? 'Tanggal' : 'Day'} className={selectCls} value={bd} onChange={(e) => setBirth(by, bm, e.target.value)}>
                    <option value="">{id ? 'Tgl' : 'Day'}</option>
                    {Array.from({ length: 31 }, (_, i) => (
                      <option key={i + 1} value={String(i + 1)}>{i + 1}</option>
                    ))}
                  </select>
                  <select aria-label={id ? 'Bulan' : 'Month'} className={selectCls} value={bm} onChange={(e) => setBirth(by, e.target.value, bd)}>
                    <option value="">{id ? 'Bulan' : 'Month'}</option>
                    {months.map((m, i) => (
                      <option key={m} value={String(i + 1)}>{m}</option>
                    ))}
                  </select>
                  <select aria-label={id ? 'Tahun' : 'Year'} className={selectCls} value={by} onChange={(e) => setBirth(e.target.value, bm, bd)}>
                    <option value="">{id ? 'Tahun' : 'Year'}</option>
                    {Array.from({ length: 19 }, (_, i) => String(thisYear - i)).map((y) => (
                      <option key={y} value={y}>{y}</option>
                    ))}
                  </select>
                </div>
                {ageText && <p className="mt-1.5 text-[13px] font-bold text-g-teal-ink">{ageText}</p>}
              </fieldset>
              <div className="flex gap-3 rounded-2xl bg-g-teal-bg p-4 text-sm text-g-body">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-g-teal-ink" aria-hidden />
                <span>
                  <b className="text-g-navy">{id ? 'Privasi anak terjaga.' : "Your child's privacy is protected."}</b>{' '}
                  {id
                    ? 'Gradion tidak meminta nama lengkap, foto, atau diagnosis. Data hanya dipakai untuk menyusun latihan dan bisa Anda hapus kapan saja.'
                    : 'Gradion does not ask for a full name, photo, or diagnosis. Data is only used to plan practice and you can delete it any time.'}
                </span>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <h1 className="font-display text-[24px] font-extrabold text-g-navy">
                {id ? `Kebiasaan latihan ${childLabel}` : `${childLabel}'s practice habits`}
              </h1>
              <div>
                <span id="hrs-lab" className="mb-1.5 block text-sm font-bold text-g-navy">
                  {id ? 'Target jam latihan mingguan' : 'Weekly practice target'} <span className="text-g-danger">*</span>
                </span>
                <div className="flex items-center justify-between gap-3 rounded-2xl border-2 border-g-line bg-white p-3">
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, weekly_hours_target: Math.max(1, formData.weekly_hours_target - 1) })}
                    className="flex h-12 w-12 items-center justify-center rounded-xl bg-g-gray"
                    aria-label={id ? 'Kurangi satu jam' : 'One hour less'}
                  >
                    <Minus className="h-5 w-5" aria-hidden />
                  </button>
                  <div className="text-center" aria-labelledby="hrs-lab" aria-live="polite">
                    <span className="block font-display text-2xl font-extrabold text-g-navy">
                      {formData.weekly_hours_target} {id ? 'jam' : 'h'}
                    </span>
                    <span className="text-[13px] text-g-mut">
                      ± {Math.round((formData.weekly_hours_target * 60) / 7)} {id ? 'menit per hari' : 'min a day'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, weekly_hours_target: Math.min(40, formData.weekly_hours_target + 1) })}
                    className="flex h-12 w-12 items-center justify-center rounded-xl bg-g-gray"
                    aria-label={id ? 'Tambah satu jam' : 'One hour more'}
                  >
                    <Plus className="h-5 w-5" aria-hidden />
                  </button>
                </div>
                <p className="mt-1.5 text-[13px] text-g-mut">
                  {id ? '3 jam disarankan untuk awal. Bisa diubah kapan saja bersama terapis.' : '3 hours is a good start. You can change it any time with the therapist.'}
                </p>
              </div>
              <fieldset>
                <legend className="mb-1.5 text-sm font-bold text-g-navy">
                  {id ? 'Lingkungan sehari-hari' : 'Everyday settings'} <span className="font-normal text-g-mut">({id ? 'opsional' : 'optional'})</span>
                </legend>
                <div className="flex flex-wrap gap-2">
                  {places.map((pl) => {
                    const on = formData.env_places.includes(pl);
                    return (
                      <button
                        key={pl}
                        type="button"
                        aria-pressed={on}
                        onClick={() =>
                          setFormData({
                            ...formData,
                            env_places: on ? formData.env_places.filter((x) => x !== pl) : [...formData.env_places, pl],
                          })
                        }
                        className={cn(
                          'min-h-[44px] rounded-full border-2 px-4 text-sm',
                          on ? 'border-g-teal bg-g-teal-bg font-bold text-g-navy' : 'border-g-line bg-white text-g-navy',
                        )}
                      >
                        {pl}
                      </button>
                    );
                  })}
                </div>
                <Textarea
                  aria-label={id ? 'Catatan lingkungan' : 'Notes on settings'}
                  className="mt-3"
                  value={formData.environment}
                  onChange={(e) => setFormData({ ...formData, environment: e.target.value })}
                  placeholder={id ? 'Contoh: rutinitas, pengasuh, pemicu yang sering terjadi…' : 'E.g. routines, caregivers, common triggers…'}
                />
              </fieldset>
            </>
          )}

          {step === 3 && (
            <>
              {templateLoading && <div className="h-24 animate-pulse rounded-2xl bg-g-line/60" />}
              {!templateLoading && assessmentView === 'wizard' && (
                <ObservationWizard
                  template={template}
                  language={id ? 'id' : 'en'}
                  childName={formData.name.trim()}
                  obs={observations[0] || createEmptyObsFromTemplate(template)}
                  onChange={(next) => setObservations((prev) => prev.map((o, idx) => (idx === 0 ? next : o)))}
                  missingKeys={showMissing ? missingKeysByObs[0] : undefined}
                  jumpTo={jumpTo}
                  onFinish={() => handleCreate()}
                  onRestLater={handleSaveDraftAndExit}
                  onExitStart={() => setStep(2)}
                  finishing={loading}
                  initialIndex={wizardIndex}
                  onIndexChange={setWizardIndex}
                />
              )}
              {!templateLoading && assessmentView === 'list' && (
                <>
                  <div>
                    <div className="mb-3 flex flex-wrap items-center gap-2">
                      {observations.map((_, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setActiveObsIndex(idx)}
                          className={cn(
                            'min-h-[44px] rounded-full border-2 px-4 text-sm font-bold',
                            idx === activeObsIndex ? 'border-g-teal bg-g-teal-bg text-g-navy' : 'border-g-line bg-white text-g-mut',
                          )}
                        >
                          OBS {idx + 1}
                          {showMissing && missingKeysByObs[idx]?.size > 0 && (
                            <span className="ml-1.5 rounded-full bg-g-amber-bg px-1.5 py-0.5 text-[11px] font-bold text-g-danger">
                              {missingKeysByObs[idx].size}
                            </span>
                          )}
                        </button>
                      ))}
                      {observations.length < 4 && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setObservations((p) => [...p, createEmptyObsFromTemplate(template)]);
                            setActiveObsIndex(observations.length);
                          }}
                        >
                          + OBS
                        </Button>
                      )}
                    </div>
                    <p className="text-[13px] text-g-mut">{t('obsOptionalHelp')}</p>
                  </div>
                  <InitialObservationForm
                    template={template}
                    language={id ? 'id' : 'en'}
                    obs={observations[activeObsIndex] || createEmptyObsFromTemplate(template)}
                    onChange={(next) => {
                      setObservations((prev) => prev.map((o, idx) => (idx === activeObsIndex ? next : o)));
                    }}
                    obsIndex={activeObsIndex}
                    missingKeys={showMissing ? missingKeysByObs[activeObsIndex] : undefined}
                  />
                </>
              )}
              {!templateLoading && (
                <button
                  type="button"
                  onClick={() => setAssessmentView(assessmentView === 'wizard' ? 'list' : 'wizard')}
                  className="mx-auto block min-h-[44px] text-sm font-bold text-g-teal-ink underline underline-offset-2"
                >
                  {assessmentView === 'wizard'
                    ? id ? 'Tampilkan semua butir sekaligus' : 'Show all items at once'
                    : id ? 'Kembali ke satu pertanyaan per layar' : 'Back to one question per screen'}
                </button>
              )}
            </>
          )}

          {(step < 3 || assessmentView === 'list') && (
            <div className="space-y-2.5 pt-2">
              <p className="text-center text-[13px] text-g-mut">
                {draftSavedAt
                  ? id
                    ? `Tersimpan otomatis ${new Date(draftSavedAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`
                    : `Auto-saved at ${new Date(draftSavedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`
                  : id
                    ? 'Tersimpan otomatis'
                    : 'Saved automatically'}
              </p>
              <Button type="submit" className="w-full" disabled={loading || (step === 3 && templateLoading)}>
                {step === 1
                  ? id ? 'Lanjut' : 'Continue'
                  : step === 2
                    ? id ? 'Lanjut ke asesmen awal · ± 6 menit' : 'On to the first assessment · about 6 min'
                    : loading
                      ? t('creating')
                      : id ? 'Selesai & buat program' : 'Finish & build the program'}
              </Button>
              {step > 1 && (
                <Button type="button" variant="outline" size="sm" className="w-full" onClick={() => setStep((step - 1) as Step)} disabled={loading}>
                  {id ? 'Kembali' : 'Back'}
                </Button>
              )}
              <button
                type="button"
                onClick={handleSaveDraftAndExit}
                disabled={loading}
                className="block w-full min-h-[44px] text-sm font-bold text-g-teal-ink underline underline-offset-2"
              >
                {id ? 'Simpan draf & keluar' : 'Save draft & exit'}
              </button>
            </div>
          )}
        </form>
      </div>
    </DashboardLayout>
  );
}
