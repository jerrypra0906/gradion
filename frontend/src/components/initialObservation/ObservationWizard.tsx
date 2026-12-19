'use client';

import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, Coffee, Minus, Plus } from 'lucide-react';
import {
  IOField,
  IOTemplateJson,
  ObsFlatFormState,
  isFieldRequiredNow,
  labelForField,
  titleForSection,
} from '@/lib/initialObservationTemplate';
import { renderField } from '@/components/initialObservation/InitialObservationForm';
import { cn } from '@/lib/utils';

/**
 * Design B3 — the initial assessment one question per screen, with a short
 * break between sections. Same template, same answers, same validation as the
 * full checklist (InitialObservationForm); only the pacing changes.
 */

type QuestionStep = { kind: 'q'; section: number; fields: IOField[] };
type BreakStep = { kind: 'break'; doneSection: number };
type Step = QuestionStep | BreakStep;

function buildSteps(template: IOTemplateJson): Step[] {
  const steps: Step[] = [];
  template.sections.forEach((section, si) => {
    const fields = section.fields;
    for (let i = 0; i < fields.length; i++) {
      const f = fields[i];
      const next = fields[i + 1];
      // "Name of another behaviour" + its frequency belong on one screen.
      if (f.type === 'text' && next && next.key === f.key.replace(/_label$/, '')) {
        steps.push({ kind: 'q', section: si, fields: [f, next] });
        i++;
      } else {
        steps.push({ kind: 'q', section: si, fields: [f] });
      }
    }
    if (si < template.sections.length - 1) steps.push({ kind: 'break', doneSection: si });
  });
  return steps;
}

const stripPct = (s: string) => s.replace(/\s*\(%\)\s*$/, '');

type Props = {
  template: IOTemplateJson;
  language: 'en' | 'id';
  childName: string;
  obs: ObsFlatFormState;
  onChange: (next: ObsFlatFormState) => void;
  missingKeys?: Set<string>;
  /** When this changes, jump to the screen holding that field key. */
  jumpTo?: { key: string; nonce: number } | null;
  onFinish: () => void;
  onRestLater: () => void;
  onExitStart: () => void;
  finishing?: boolean;
  /** Screen to open on, e.g. where a saved draft left off. */
  initialIndex?: number;
  /** Reports the current screen so a draft can resume there. */
  onIndexChange?: (index: number) => void;
};

export function ObservationWizard({
  template,
  language,
  childName,
  obs,
  onChange,
  missingKeys,
  jumpTo,
  onFinish,
  onRestLater,
  onExitStart,
  finishing,
  initialIndex = 0,
  onIndexChange,
}: Props) {
  const id = language === 'id';
  const steps = useMemo(() => buildSteps(template), [template]);
  const questionTotal = steps.filter((s) => s.kind === 'q').length;
  const [index, setIndex] = useState(() =>
    Math.max(0, Math.min(initialIndex, steps.length - 1)),
  );

  useEffect(() => {
    onIndexChange?.(index);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  useEffect(() => {
    if (!jumpTo) return;
    const at = steps.findIndex((s) => s.kind === 'q' && s.fields.some((f) => f.key === jumpTo.key));
    if (at >= 0) setIndex(at);
  }, [jumpTo, steps]);

  const step = steps[Math.min(index, steps.length - 1)];
  const questionNo = steps.slice(0, index + 1).filter((s) => s.kind === 'q').length;
  const isLast = index === steps.length - 1;
  const marks = missingKeys ?? new Set<string>();
  const sectionIndex = step.kind === 'q' ? step.section : step.doneSection;
  const sectionSteps = steps.filter((s) => s.kind === 'q' && s.section === sectionIndex);
  const posInSection =
    step.kind === 'q' ? sectionSteps.indexOf(step) : sectionSteps.length - 1;

  const go = (d: number) => {
    setIndex((i) => Math.max(0, Math.min(steps.length - 1, i + d)));
    if (typeof window !== 'undefined') window.scrollTo({ top: 0 });
  };

  /** "Belum yakin" is stored as missing, never as zero (README rule). */
  const unsure = () => {
    if (step.kind !== 'q') return;
    const next = { ...obs };
    for (const f of step.fields) {
      if (f.type === 'fs_1_to_5') {
        next[`${f.key}_f`] = '';
        next[`${f.key}_s`] = '';
      } else if (f.type !== 'text') {
        next[f.key] = '';
      }
    }
    onChange(next);
    if (isLast) onFinish();
    else go(1);
  };

  const anyRequiredHere =
    step.kind === 'q' && step.fields.some((f) => isFieldRequiredNow(f, obs));

  return (
    <div className="mx-auto flex min-h-[calc(100vh-11rem)] max-w-xl flex-col gap-4 lg:min-h-0">
      {/* Top: back, progress, counter */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => (index === 0 ? onExitStart() : go(-1))}
          className="-ml-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-white"
          aria-label={index === 0 ? (id ? 'Kembali' : 'Back') : id ? 'Pertanyaan sebelumnya' : 'Previous question'}
        >
          <ChevronLeft className="h-6 w-6 text-g-navy" aria-hidden />
        </button>
        <div
          className="h-2.5 flex-1 overflow-hidden rounded-full bg-g-line"
          role="progressbar"
          aria-label={id ? 'Kemajuan asesmen' : 'Assessment progress'}
          aria-valuemin={0}
          aria-valuemax={questionTotal}
          aria-valuenow={questionNo}
        >
          <div className="h-full rounded-full bg-g-teal transition-all" style={{ width: `${(questionNo / questionTotal) * 100}%` }} />
        </div>
        <span className="shrink-0 text-sm font-bold text-g-mut">
          {questionNo}/{questionTotal}
        </span>
      </div>

      {/* Section tabs */}
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
        {template.sections.map((sec, i) => (
          <span key={sec.key} className={i === sectionIndex ? 'font-bold text-g-navy' : i < sectionIndex ? 'text-g-teal-ink' : 'text-g-mut'}>
            {i + 1} · {titleForSection(sec, language)}
          </span>
        ))}
      </div>

      {step.kind === 'q' ? (
        <div className="flex flex-col gap-4">
          <div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-bold uppercase tracking-[0.04em] text-g-teal-ink">
                {id ? 'Bagian' : 'Part'} {step.section + 1} · {titleForSection(template.sections[step.section], language)}
              </span>
              <span className="flex gap-1" aria-hidden>
                {sectionSteps.map((_, i) => (
                  <span key={i} className={cn('h-1.5 w-1.5 rounded-full', i <= posInSection ? 'bg-g-teal' : 'bg-g-line')} />
                ))}
              </span>
            </div>
            <h1 className="mt-2 font-display text-[22px] font-extrabold leading-snug text-g-navy lg:text-[26px]">
              {step.fields[step.fields.length - 1].type === 'fs_1_to_5'
                ? id
                  ? `${stripPct(labelForField(step.fields[step.fields.length - 1], language))}: seberapa sering ${childName || 'anak'} mengalaminya?`
                  : `${stripPct(labelForField(step.fields[step.fields.length - 1], language))}: how often does ${childName || 'your child'} show it?`
                : step.fields[0].type === 'percent_0_100'
                  ? id
                    ? `Saat diminta "${stripPct(labelForField(step.fields[0], language))}", seberapa sering ${childName || 'anak'} melakukannya?`
                    : `Asked to "${stripPct(labelForField(step.fields[0], language))}", how often does ${childName || 'your child'} do it?`
                  : stripPct(labelForField(step.fields[0], language))}
            </h1>
            {!anyRequiredHere && (
              <p className="mt-1 text-sm text-g-mut">{id ? 'Opsional — boleh dilewati.' : 'Optional — you can skip it.'}</p>
            )}
          </div>

          {step.fields.map((f) =>
            f.type === 'number_minutes' ? (
              <MinutesStepper
                key={f.key}
                value={String(obs[f.key] ?? '')}
                onChange={(v) => onChange({ ...obs, [f.key]: v })}
                language={language}
                childName={childName}
                missing={marks.has(f.key)}
                fieldId={f.key}
              />
            ) : (
              renderField(f, language, obs, onChange, 0, marks)
            ),
          )}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-[22px] bg-g-navy px-6 py-10 text-center text-white">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-g-teal text-g-navy">
            <Coffee className="h-7 w-7" aria-hidden />
          </span>
          <span className="text-xs font-bold uppercase tracking-[0.04em] text-[#BFE9E2]">
            {id ? `Bagian ${step.doneSection + 1} selesai` : `Part ${step.doneSection + 1} done`}
          </span>
          <h1 className="font-display text-2xl font-extrabold">{id ? 'Jeda sebentar?' : 'A short break?'}</h1>
          <p className="max-w-sm text-[15px] text-g-navy-soft">
            {id
              ? 'Jawaban Anda sudah tersimpan. Boleh lanjut sekarang atau nanti dari Beranda.'
              : 'Your answers are saved. Carry on now, or later from Home.'}
          </p>
          <div className="mt-2 w-full max-w-sm rounded-2xl bg-white/10 px-4 py-3 text-left text-sm">
            <span className="block text-xs font-bold uppercase tracking-[0.04em] text-[#BFE9E2]">{id ? 'Berikutnya' : 'Next'}</span>
            <span className="font-bold">
              {titleForSection(template.sections[step.doneSection + 1], language)} ·{' '}
              {template.sections[step.doneSection + 1].fields.length} {id ? 'butir' : 'items'}
            </span>
          </div>
        </div>
      )}

      <div className="flex-1" />

      {step.kind === 'q' ? (
        <div className="sticky bottom-0 -mx-4 space-y-2 bg-g-bg/95 px-4 pb-4 pt-2 backdrop-blur sm:mx-0 sm:px-0">
          <p className="text-center text-[13px] text-g-mut">
            {id ? 'Tidak perlu tepat. Jawaban tersimpan otomatis.' : 'No need to be exact. Answers save automatically.'}
          </p>
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] gap-2.5">
            <button
              type="button"
              onClick={unsure}
              className="min-h-[52px] rounded-2xl border-2 border-g-line bg-white px-3 text-[15px] font-bold text-g-navy"
            >
              {id ? 'Belum yakin' : 'Not sure'}
            </button>
            {isLast ? (
              <button
                type="button"
                onClick={onFinish}
                disabled={finishing}
                className="min-h-[52px] rounded-2xl bg-g-navy px-3 text-[15px] font-bold text-white disabled:opacity-60"
              >
                {finishing ? (id ? 'Menyimpan…' : 'Saving…') : id ? 'Selesai' : 'Finish'}
              </button>
            ) : (
              <button type="button" onClick={() => go(1)} className="min-h-[52px] rounded-2xl bg-g-navy px-3 text-[15px] font-bold text-white">
                {id ? 'Lanjutkan' : 'Continue'}
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-2.5 pb-4">
          <button type="button" onClick={() => go(1)} className="min-h-[52px] w-full rounded-2xl bg-g-amber px-3 font-bold text-g-navy">
            {id ? 'Lanjut ke' : 'On to'} {titleForSection(template.sections[step.doneSection + 1], language)}
          </button>
          <button type="button" onClick={onRestLater} className="min-h-[44px] w-full text-sm font-bold text-g-teal-ink underline underline-offset-2">
            {id ? 'Istirahat dulu, lanjutkan nanti' : 'Take a break, continue later'}
          </button>
        </div>
      )}
    </div>
  );
}

function MinutesStepper({
  value,
  onChange,
  language,
  childName,
  missing,
  fieldId,
}: {
  value: string;
  onChange: (v: string) => void;
  language: 'en' | 'id';
  childName: string;
  missing: boolean;
  fieldId: string;
}) {
  const id = language === 'id';
  const n = value === '' ? null : Number(value);
  const set = (v: number) => onChange(String(Math.max(0, Math.min(120, v))));
  return (
    <div id={`obs-0-${fieldId}`} tabIndex={-1} className="focus:outline-none">
      <div className={cn('flex items-center justify-between gap-3 rounded-2xl border-2 bg-white p-3', missing ? 'border-g-danger/50' : 'border-g-line')}>
        <button type="button" onClick={() => set((n ?? 1) - 1)} className="flex h-12 w-12 items-center justify-center rounded-xl bg-g-gray" aria-label={id ? 'Kurangi satu menit' : 'One minute less'}>
          <Minus className="h-5 w-5" aria-hidden />
        </button>
        <span className="font-display text-2xl font-extrabold text-g-navy" aria-live="polite">
          {n === null ? '—' : `${n} ${id ? 'menit' : 'min'}`}
        </span>
        <button type="button" onClick={() => set((n ?? 2) + 1)} className="flex h-12 w-12 items-center justify-center rounded-xl bg-g-gray" aria-label={id ? 'Tambah satu menit' : 'One minute more'}>
          <Plus className="h-5 w-5" aria-hidden />
        </button>
      </div>
      <p className="mt-2 text-sm text-g-mut">
        {id
          ? `Perkiraan saja. Misalnya, berapa lama ${childName || 'anak'} bermain balok sebelum beralih.`
          : `A rough guess. For example, how long ${childName || 'your child'} plays with blocks before switching.`}
      </p>
      {missing && <p className="mt-1 text-sm font-bold text-g-danger">{id ? 'Belum diisi' : 'Not filled in yet'}</p>}
    </div>
  );
}
