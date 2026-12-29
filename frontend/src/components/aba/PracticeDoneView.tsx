'use client';

import Link from 'next/link';
import { CalendarCheck, Check } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { parseTrialStats } from '@/lib/abaTrialDisplay';
import type { AbaProgramSession, AbaProgramWeek } from '@/lib/api';

type TaskResult = { key: string; name: string; independent: number; scored: number };

/** Tasks that were actually practised, with skipped ("os") trials left out of the count. */
function taskResults(week: AbaProgramWeek, session: AbaProgramSession): TaskResult[] {
  const plan = week.plan_json as {
    programs?: Array<{ id?: unknown; name?: unknown }>;
    daily_guided_flow?: Array<{ activities?: Array<{ id?: unknown; title?: unknown }> }>;
  } | null;
  const programNames = new Map(
    (plan?.programs ?? []).map((p) => [String(p?.id), String(p?.name ?? '')]),
  );
  const titles = new Map(
    (plan?.daily_guided_flow ?? [])
      .flatMap((d) => d?.activities ?? [])
      .map((a) => [String(a?.id), String(a?.title ?? '')]),
  );
  const results = session.guided_results_json as {
    activities?: Array<{
      activity_id?: unknown;
      linked_program_id?: unknown;
      trial_sets?: Array<{ trial_data?: string }>;
    }>;
  } | null;

  return (results?.activities ?? []).flatMap((a, i) => {
    const stats = parseTrialStats((a.trial_sets ?? []).map((s) => s?.trial_data ?? '').join(' '));
    if (!stats.total) return [];
    return [
      {
        key: `${String(a.activity_id)}-${i}`,
        name:
          programNames.get(String(a.linked_program_id)) || titles.get(String(a.activity_id)) || '',
        independent: stats.independent,
        scored: stats.total - stats.other,
      },
    ];
  });
}

/**
 * What a parent sees when a practice session has been saved: what was done,
 * how far the next stage is, and when to come back. Finishing used to drop
 * them on the long child page with no sign that anything had been recorded.
 */
export function PracticeDoneView({
  week,
  session,
  childId,
  language,
}: {
  week: AbaProgramWeek;
  session: AbaProgramSession;
  childId: number;
  language: 'id' | 'en';
}) {
  const id = language === 'id';
  const tasks = taskResults(week, session);
  const scored = tasks.reduce((n, r) => n + r.scored, 0);
  const independent = tasks.reduce((n, r) => n + r.independent, 0);
  const progress = week.program_progress;
  const remaining = progress
    ? Math.max(0, progress.required_executions - progress.min_executions)
    : null;
  // The same address can be reopened from history days later.
  const finishedToday =
    !session.completed_at ||
    new Date(session.completed_at).toDateString() === new Date().toDateString();

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <section className="rounded-[22px] bg-g-navy p-6 text-center text-white">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-g-teal text-g-navy">
          <Check className="h-7 w-7" aria-hidden />
        </span>
        <h1 className="mt-4 font-display text-[26px] font-extrabold leading-tight">
          {finishedToday
            ? id
              ? 'Kerja bagus!'
              : 'Well done!'
            : id
              ? 'Latihan ini sudah tersimpan'
              : 'This practice is saved'}
        </h1>
        {finishedToday && (
          <p className="mt-1 text-sm text-g-navy-soft">
            {id ? 'Latihan hari ini sudah tersimpan.' : "Today's practice is saved."}
          </p>
        )}
        {scored > 0 && (
          <p className="mt-5">
            <span className="block font-display text-[34px] font-extrabold leading-none">
              {id ? `${independent} dari ${scored}` : `${independent} of ${scored}`}
            </span>
            <span className="mt-1 block text-sm text-g-navy-soft">
              {id ? 'percobaan dilakukan mandiri' : 'trials done independently'}
            </span>
          </p>
        )}
      </section>

      {tasks.length > 0 && (
        <section className="rounded-[20px] border border-g-line bg-white p-5">
          <h2 className="font-display text-[17px] font-bold text-g-navy">
            {id ? 'Yang dilatih' : 'What you practised'}
          </h2>
          <ul className="mt-2 divide-y divide-g-line">
            {tasks.map((r) => (
              <li key={r.key} className="flex items-baseline justify-between gap-4 py-2.5 text-sm">
                <span className="min-w-0 text-g-navy">{r.name}</span>
                <span className="shrink-0 font-semibold text-g-navy">
                  {r.scored > 0
                    ? id
                      ? `${r.independent} dari ${r.scored} mandiri`
                      : `${r.independent} of ${r.scored} independent`
                    : id
                      ? 'Dilewati'
                      : 'Skipped'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="flex gap-3 rounded-[20px] border border-g-line bg-white p-5 text-sm text-g-navy">
        <CalendarCheck className="mt-0.5 h-5 w-5 shrink-0 text-g-teal-ink" aria-hidden />
        <div className="space-y-1">
          {finishedToday && (
            <p className="font-semibold">
              {id ? 'Latihan berikutnya: besok' : 'Next practice: tomorrow'}
            </p>
          )}
          {remaining !== null && remaining > 0 && (
            <p className="leading-relaxed">
              {id
                ? `${remaining} sesi lagi sebelum Gradion menyiapkan tahap berikutnya.`
                : `${remaining} more ${remaining === 1 ? 'session' : 'sessions'} before Gradion prepares the next stage.`}
            </p>
          )}
          {remaining === 0 && progress?.can_generate_new && (
            <p className="leading-relaxed">
              {id
                ? 'Target latihan tercapai! Kami kirim email saat program berikutnya siap. Sementara itu, program ini boleh terus dilatih.'
                : 'Practice target reached! We will email you when the next program is ready. Until then, keep practising this one.'}
            </p>
          )}
        </div>
      </section>

      <div className="space-y-2">
        <Link href="/dashboard" className="block">
          <Button variant="brand" className="w-full">
            {id ? 'Selesai' : 'Done'}
          </Button>
        </Link>
        <Link href={`/dashboard/children/${childId}`} className="block">
          <Button variant="outline" className="w-full">
            {id ? 'Lihat halaman anak' : "See your child's page"}
          </Button>
        </Link>
      </div>
    </div>
  );
}
