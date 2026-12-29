import type { AiAccuracy, VideoLearning } from '@/lib/api';
import { READINESS_LABEL, readinessClass } from '@/lib/videoValidation';

const ACCURACY: Record<AiAccuracy, { label: string; cls: string }> = {
  accurate: { label: 'AI review was accurate', cls: 'bg-green-100 text-green-800' },
  partly_accurate: { label: 'AI review was partly accurate', cls: 'bg-amber-100 text-amber-800' },
  inaccurate: { label: 'AI review was inaccurate', cls: 'bg-red-100 text-red-800' },
};

function Points({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div>
      <h3 className="text-xs font-semibold text-gray-700">{title}</h3>
      <ul className="mt-1 list-disc space-y-0.5 pl-5">
        {items.map((x, i) => (
          <li key={i}>{x}</li>
        ))}
      </ul>
    </div>
  );
}

/** What the AI learned by comparing its review with the clinician's. */
export function VideoLearningPanel({ learning }: { learning: VideoLearning }) {
  return (
    <section className="rounded-lg bg-white p-4 text-sm text-gray-800 shadow" aria-live="polite">
      <h2 className="font-semibold text-gray-900">What the AI learned from your review</h2>
      {learning.state === 'pending' && (
        <p className="mt-1 text-gray-600">Comparing its review with yours. This can take a few minutes.</p>
      )}
      {learning.state === 'failed' && (
        <p className="mt-1 text-gray-600">
          The AI could not process this review. Your scores and message are still used; saving again retries it.
        </p>
      )}
      {learning.state === 'done' && (
        <div className="mt-2 space-y-3">
          <div className="flex flex-wrap gap-2 text-xs font-semibold">
            {learning.ai_accuracy && (
              <span className={`rounded-full px-2.5 py-1 ${ACCURACY[learning.ai_accuracy].cls}`}>
                {ACCURACY[learning.ai_accuracy].label}
              </span>
            )}
            <span className={`rounded-full px-2.5 py-1 ${readinessClass(learning.decision.level)}`}>
              {READINESS_LABEL[learning.decision.level]}
            </span>
          </div>
          {learning.decision.conflict && (
            <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900">
              Your choice and your message to the parent point to different levels. The more cautious one is
              used. To change it, edit either one and save again.
            </p>
          )}
          {learning.readiness_basis && (
            <p>
              <span className="font-semibold">From your message:</span> {learning.readiness_basis}
            </p>
          )}
          {learning.next_focus && (
            <p>
              <span className="font-semibold">Next focus:</span> {learning.next_focus}
            </p>
          )}
          <Points title="What the AI got right" items={learning.got_right} />
          <Points title="What the AI got wrong or missed" items={learning.got_wrong} />
          {learning.lesson && (
            <p>
              <span className="font-semibold">Lesson for future videos:</span> {learning.lesson}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
