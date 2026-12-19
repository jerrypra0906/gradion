'use client';

import {
  asEnrichedSkills,
  parseTrialStats,
  parseTrialTokens,
  trialTokenClass,
  trialTokenLabel,
  type EnrichedSkillPractice,
} from '@/lib/abaTrialDisplay';
import { ParentLog, ProgramVideoFeedback } from '@/lib/api';
import { cn } from '@/lib/utils';

function normName(s: string): string {
  return String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Clinical feedback on a practice video, shown under the program it belongs
 * to. Approved: score + what went well + what to try next. Rejected: why the
 * video could not be assessed, so the parent knows to record again.
 */
function VideoFeedbackBlock({
  feedback,
  language,
}: {
  feedback: ProgramVideoFeedback;
  language: 'en' | 'id';
}) {
  const isId = language === 'id';
  if (feedback.status === 'rejected') {
    return (
      <div className="mt-2 rounded-lg border border-[#FFB900]/35 bg-[#FFB900]/10 px-3 py-2.5">
        <p className="text-xs font-semibold text-[#152354]">
          🎬 {isId ? 'Video latihan belum bisa dinilai' : 'Practice video could not be assessed'}
        </p>
        {feedback.rejection_reason && (
          <p className="mt-1 text-xs leading-relaxed text-[#152354]/75">{feedback.rejection_reason}</p>
        )}
        <p className="mt-1 text-[11px] text-[#152354]/55">
          {isId ? 'Silakan rekam lagi di latihan berikutnya.' : 'Please record again in your next practice.'}
        </p>
      </div>
    );
  }
  return (
    <div className="mt-2 rounded-lg border border-[#2BBFAB]/30 bg-[#2BBFAB]/5 px-3 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-[#152354]">
          🎬 {isId ? 'Umpan balik video dari tim klinis' : 'Video feedback from the clinical team'}
        </p>
        {typeof feedback.score === 'number' && (
          <span className="rounded-full border border-[#2BBFAB]/35 bg-white px-2 py-0.5 text-[11px] font-semibold text-[#0E6B62]">
            {isId ? 'Kesesuaian dengan panduan' : 'Matches the guide'}: {feedback.score}/100
          </span>
        )}
      </div>
      {feedback.feedback_text && (
        <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-[#152354]/80">
          {feedback.feedback_text}
        </p>
      )}
      {feedback.strengths.length > 0 && (
        <div className="mt-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#0E6B62]">
            {isId ? 'Yang sudah baik' : 'What went well'}
          </p>
          <ul className="mt-0.5 space-y-0.5 text-xs text-[#152354]/80">
            {feedback.strengths.map((s, i) => (
              <li key={i}>✓ {s}</li>
            ))}
          </ul>
        </div>
      )}
      {feedback.improvements.length > 0 && (
        <div className="mt-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#152354]/60">
            {isId ? 'Coba di latihan berikutnya' : 'Try next time'}
          </p>
          <ul className="mt-0.5 space-y-0.5 text-xs text-[#152354]/80">
            {feedback.improvements.map((s, i) => (
              <li key={i}>→ {s}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Match each feedback to the program card it belongs to (id first, then name). */
function groupVideoFeedback(
  feedback: ProgramVideoFeedback[],
  skills: Array<{ name: string; program_id?: string }>,
): { bySkill: Map<number, ProgramVideoFeedback[]>; unmatched: ProgramVideoFeedback[] } {
  const bySkill = new Map<number, ProgramVideoFeedback[]>();
  const unmatched: ProgramVideoFeedback[] = [];
  for (const fb of feedback) {
    let idx = skills.findIndex((s) => s.program_id && s.program_id === fb.program_id);
    if (idx < 0) idx = skills.findIndex((s) => normName(s.name) === normName(fb.program_name));
    if (idx < 0) {
      unmatched.push(fb);
      continue;
    }
    bySkill.set(idx, [...(bySkill.get(idx) || []), fb]);
  }
  return { bySkill, unmatched };
}

interface ActivityLogEntryBodyProps {
  log: ParentLog;
  language: 'en' | 'id';
  compact?: boolean;
}

function AccuracyBar({ pct }: { pct: number }) {
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#E5E8EB]">
        <div
          className={cn(
            'h-full rounded-full transition-all',
            pct >= 80 ? 'bg-[#2BBFAB]' : pct >= 50 ? 'bg-[#FFB900]' : 'bg-red-400',
          )}
          style={{ width: `${Math.min(100, pct)}%` }}
        />
      </div>
      <span className="shrink-0 text-xs font-semibold tabular-nums text-[#152354]/70">{pct}%</span>
    </div>
  );
}

function TrialChipRow({
  trialData,
  language,
  maxVisible = 20,
}: {
  trialData?: string;
  language: 'en' | 'id';
  maxVisible?: number;
}) {
  const tokens = parseTrialTokens(trialData);
  if (!tokens.length) return null;

  const visible = tokens.slice(0, maxVisible);
  const hidden = tokens.length - visible.length;

  return (
    <div className="flex flex-wrap gap-1" aria-label={language === 'id' ? 'Hasil trial' : 'Trial results'}>
      {visible.map((token, i) => (
        <span
          key={i}
          title={trialTokenLabel(token, language)}
          className={cn(
            'inline-flex h-6 min-w-[1.5rem] items-center justify-center rounded-md border px-1 text-xs font-bold',
            trialTokenClass(token),
          )}
        >
          {token}
        </span>
      ))}
      {hidden > 0 && (
        <span className="inline-flex h-6 items-center px-1 text-xs text-[#152354]/45">+{hidden}</span>
      )}
    </div>
  );
}

function AbaProgramResultCard({
  skill,
  language,
}: {
  skill: EnrichedSkillPractice;
  language: 'en' | 'id';
}) {
  const stats = parseTrialStats(skill.trial_data);

  return (
    <div className="rounded-xl border border-[#E5E8EB] bg-[#FDF8F1]/40 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-snug text-[#152354]">{skill.name}</p>
          {skill.domain && (
            <p className="mt-0.5 text-xs text-[#152354]/50">{skill.domain}</p>
          )}
          {skill.target && (
            <p className="mt-1 text-xs text-[#152354]/65">
              <span className="font-medium text-[#152354]/80">
                {language === 'id' ? 'Target' : 'Target'}:
              </span>{' '}
              {skill.target}
            </p>
          )}
        </div>
        {stats.total > 0 && (
          <div className="shrink-0 text-right">
            <p className="text-xs font-medium text-[#152354]/55">
              {language === 'id' ? 'Akurasi mandiri' : 'Independent accuracy'}
            </p>
            <p className="text-sm font-bold text-[#0E6B62]">
              {stats.independent}/{stats.total}
            </p>
          </div>
        )}
      </div>

      {stats.total > 0 && (
        <div className="mt-2 space-y-2">
          <AccuracyBar pct={stats.accuracyPct} />
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#152354]/55">
            <span>
              <span className="font-semibold text-[#0E6B62]">+</span> {stats.independent}{' '}
              {language === 'id' ? 'mandiri' : 'independent'}
            </span>
            <span>
              <span className="font-semibold text-[#8A6100]">p</span> {stats.prompted}{' '}
              {language === 'id' ? 'dibantu' : 'prompted'}
            </span>
            <span>
              <span className="font-semibold text-red-600">−</span> {stats.incorrect}{' '}
              {language === 'id' ? 'belum bisa' : 'not yet'}
            </span>
            {stats.other > 0 && (
              <span>
                <span className="font-semibold text-[#152354]/60">os</span> {stats.other}
              </span>
            )}
          </div>
          <TrialChipRow trialData={skill.trial_data} language={language} />
        </div>
      )}
    </div>
  );
}

function ManualSkillsList({
  skills,
}: {
  skills: Array<{ name: string; rating: number }>;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {skills.map((skill, idx) => (
        <span
          key={idx}
          className="rounded-full border border-[#2BBFAB]/25 bg-[#2BBFAB]/10 px-2.5 py-0.5 text-xs font-medium text-[#0E6B62]"
        >
          {skill.name} ({skill.rating}/5)
        </span>
      ))}
    </div>
  );
}

export function ActivityLogEntryBody({ log, language, compact = false }: ActivityLogEntryBodyProps) {
  const isAba = Boolean(log.aba_session_id);
  const rawSkills = (log.skills_practiced || []) as EnrichedSkillPractice[];
  const hasTrialData = rawSkills.some((s) => s.trial_data);
  const enrichedSkills = asEnrichedSkills(rawSkills);
  // Match on the raw names: display names are reformatted for reading.
  const { bySkill, unmatched } = groupVideoFeedback(log.program_video_feedback || [], rawSkills);

  const unmatchedBlock =
    unmatched.length > 0 ? (
      <div className="space-y-1">
        {unmatched.map((fb) => (
          <div key={fb.id}>
            <p className="text-xs font-semibold text-[#152354]">{fb.program_name}</p>
            <VideoFeedbackBlock feedback={fb} language={language} />
          </div>
        ))}
      </div>
    ) : null;

  if (isAba && hasTrialData) {
    return (
      <div className={cn('space-y-2', compact ? 'mt-2' : 'mt-3')}>
        <p className="text-xs font-semibold uppercase tracking-wide text-[#152354]/45">
          {language === 'id' ? 'Program yang dilakukan' : 'Programs completed'}
        </p>
        <div className="space-y-2">
          {enrichedSkills.map((skill, idx) => (
            <div key={idx}>
              <AbaProgramResultCard skill={skill} language={language} />
              {(bySkill.get(idx) || []).map((fb) => (
                <VideoFeedbackBlock key={fb.id} feedback={fb} language={language} />
              ))}
            </div>
          ))}
        </div>
        {unmatchedBlock}
      </div>
    );
  }

  if (isAba && enrichedSkills.length > 0) {
    return (
      <div className={cn('space-y-2', compact ? 'mt-2' : 'mt-3')}>
        <p className="text-xs font-semibold uppercase tracking-wide text-[#152354]/45">
          {language === 'id' ? 'Program yang dilakukan' : 'Programs completed'}
        </p>
        <div className="space-y-2">
          {enrichedSkills.map((skill, idx) => (
            <div key={idx}>
              <div className="rounded-xl border border-[#E5E8EB] bg-[#FDF8F1]/40 px-3 py-2.5">
                <p className="text-sm font-semibold text-[#152354]">{skill.name}</p>
                {skill.domain && (
                  <p className="mt-0.5 text-xs text-[#152354]/50">{skill.domain}</p>
                )}
              </div>
              {(bySkill.get(idx) || []).map((fb) => (
                <VideoFeedbackBlock key={fb.id} feedback={fb} language={language} />
              ))}
            </div>
          ))}
        </div>
        {unmatchedBlock}
      </div>
    );
  }

  if (rawSkills.length > 0) {
    return (
      <div className={cn(compact ? 'mt-2' : 'mt-3')}>
        <p className="mb-1.5 text-sm font-medium text-[#152354]/80">
          {language === 'id' ? 'Keterampilan yang dilatih' : 'Skills practiced'}
        </p>
        <ManualSkillsList skills={enrichedSkills} />
      </div>
    );
  }

  if (log.activities) {
    return (
      <p className={cn('text-sm text-[#152354]/70', compact ? 'mt-2' : 'mt-3')}>{log.activities}</p>
    );
  }

  return null;
}
