import type { WeekVideoEvidence } from '@/lib/api';
import { READINESS_LABEL, readinessClass } from '@/lib/videoValidation';

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** Which reviewed videos a weekly program was based on, for the admin approving it. */
export function WeekVideoEvidencePanel({
  evidence,
  reviewedSince,
}: {
  evidence: WeekVideoEvidence | null;
  reviewedSince: number;
}) {
  // Programs written before video reviews were used have no record.
  if (!evidence) return null;
  return (
    <section className="rounded-lg border border-gray-200 bg-white p-4 text-sm text-gray-800">
      <h3 className="font-semibold text-gray-900">Video reviews used for this program</h3>
      {evidence.programs.length === 0 ? (
        <p className="mt-1 text-gray-600">None. There were no approved videos in the last 8 weeks.</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {evidence.programs.map((p) => (
            <li key={p.program_id}>
              <span className="font-medium text-gray-900">{p.program_name}</span>{' '}
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${readinessClass(p.readiness)}`}>
                {READINESS_LABEL[p.readiness]}
              </span>{' '}
              <span className="text-xs text-gray-600">
                {plural(p.reviewed_videos, 'video')}, latest {p.latest_video_date}
                {p.readiness_source === 'message' && ' · read from the message to the parent'}
                {p.readiness_conflict && ' · choice and message disagreed, cautious level used'}
              </span>
              {(p.readiness_reason || p.next_step) && (
                <div className="text-gray-700">
                  {p.readiness_reason && <p>{p.readiness_reason}</p>}
                  {p.next_step && <p>Next step: {p.next_step}</p>}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {(reviewedSince > 0 || evidence.awaiting_review > 0) && (
        <p className="mt-3 rounded border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900">
          {evidence.awaiting_review > 0 &&
            `${plural(evidence.awaiting_review, 'video')} had not been reviewed when this program was written. `}
          {reviewedSince > 0 &&
            `${plural(reviewedSince, 'video')} approved since then and not used here. Refresh the program on the child's page to include them.`}
        </p>
      )}
    </section>
  );
}
