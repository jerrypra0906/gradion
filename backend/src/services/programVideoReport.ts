// --- Report shape -------------------------------------------------------------

export type StepVerdict = 'followed' | 'partial' | 'missed' | 'not_observable';
export type TrialMatchVerdict = 'matches' | 'partially_matches' | 'does_not_match' | 'not_applicable';

export type ReadinessLevel = 'ready_to_advance' | 'keep_practicing' | 'needs_easier_step' | 'cannot_judge';
export const READINESS_LEVELS: ReadinessLevel[] = [
  'ready_to_advance',
  'keep_practicing',
  'needs_easier_step',
  'cannot_judge',
];

export interface ProgramVideoReport {
  /** 0-100: how closely the parent followed this program's guidance. */
  overall_score: number;
  confidence: 'high' | 'medium' | 'low';
  /** Clinical summary for the reviewing admin. */
  summary: string;
  video_quality: { usable: boolean; issues: string[] };
  steps: Array<{ step: string; verdict: StepVerdict; timestamp: string | null; note: string }>;
  prompting: { score: number; notes: string; events: Array<{ timestamp: string; detail: string }> };
  reinforcement: { score: number; notes: string; events: Array<{ timestamp: string; detail: string }> };
  trial_recording_match: { verdict: TrialMatchVerdict; notes: string };
  /** Is the CHILD ready for the next level? For the clinical team, never shown to the parent. */
  child_readiness: { level: ReadinessLevel; reason: string; next_step: string };
  /** Parent-facing. */
  strengths: string[];
  /** Parent-facing. */
  improvements: string[];
  /** Parent-facing message, warm and specific. */
  parent_feedback: string;
}

const STEP_VERDICTS: StepVerdict[] = ['followed', 'partial', 'missed', 'not_observable'];
const MATCH_VERDICTS: TrialMatchVerdict[] = ['matches', 'partially_matches', 'does_not_match', 'not_applicable'];

export const REPORT_JSON_SCHEMA = {
  type: 'object',
  properties: {
    overall_score: { type: 'integer', minimum: 0, maximum: 100 },
    confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
    summary: { type: 'string' },
    video_quality: {
      type: 'object',
      properties: { usable: { type: 'boolean' }, issues: { type: 'array', items: { type: 'string' } } },
      required: ['usable', 'issues'],
    },
    steps: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          step: { type: 'string' },
          verdict: { type: 'string', enum: STEP_VERDICTS },
          timestamp: { type: ['string', 'null'] },
          note: { type: 'string' },
        },
        required: ['step', 'verdict', 'note'],
      },
    },
    prompting: {
      type: 'object',
      properties: {
        score: { type: 'integer', minimum: 0, maximum: 100 },
        notes: { type: 'string' },
        events: {
          type: 'array',
          items: {
            type: 'object',
            properties: { timestamp: { type: 'string' }, detail: { type: 'string' } },
            required: ['timestamp', 'detail'],
          },
        },
      },
      required: ['score', 'notes', 'events'],
    },
    reinforcement: {
      type: 'object',
      properties: {
        score: { type: 'integer', minimum: 0, maximum: 100 },
        notes: { type: 'string' },
        events: {
          type: 'array',
          items: {
            type: 'object',
            properties: { timestamp: { type: 'string' }, detail: { type: 'string' } },
            required: ['timestamp', 'detail'],
          },
        },
      },
      required: ['score', 'notes', 'events'],
    },
    trial_recording_match: {
      type: 'object',
      properties: { verdict: { type: 'string', enum: MATCH_VERDICTS }, notes: { type: 'string' } },
      required: ['verdict', 'notes'],
    },
    child_readiness: {
      type: 'object',
      properties: {
        level: { type: 'string', enum: READINESS_LEVELS },
        reason: { type: 'string' },
        next_step: { type: 'string' },
      },
      required: ['level', 'reason', 'next_step'],
    },
    strengths: { type: 'array', items: { type: 'string' } },
    improvements: { type: 'array', items: { type: 'string' } },
    parent_feedback: { type: 'string' },
  },
  required: [
    'overall_score',
    'confidence',
    'summary',
    'video_quality',
    'steps',
    'prompting',
    'reinforcement',
    'trial_recording_match',
    'child_readiness',
    'strengths',
    'improvements',
    'parent_feedback',
  ],
};

function clampScore(v: unknown): number {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, n));
}

export function str(v: unknown, max = 4000): string {
  return String(v ?? '').trim().slice(0, max);
}

export function strList(v: unknown, maxItems = 12): string[] {
  return Array.isArray(v) ? v.map((x) => str(x, 600)).filter(Boolean).slice(0, maxItems) : [];
}

function eventList(v: unknown): Array<{ timestamp: string; detail: string }> {
  if (!Array.isArray(v)) return [];
  return v
    .map((e: any) => ({ timestamp: str(e?.timestamp, 16), detail: str(e?.detail, 600) }))
    .filter((e) => e.detail)
    .slice(0, 30);
}

/** Coerce model output (or an admin-edited report) into a well-formed report. */
export function normalizeReport(raw: unknown): ProgramVideoReport {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>;
  const confidence = ['high', 'medium', 'low'].includes(r.confidence) ? r.confidence : 'low';
  return {
    overall_score: clampScore(r.overall_score),
    confidence,
    summary: str(r.summary),
    video_quality: {
      usable: r.video_quality?.usable !== false,
      issues: strList(r.video_quality?.issues),
    },
    steps: Array.isArray(r.steps)
      ? r.steps
          .map((s: any) => ({
            step: str(s?.step, 600),
            verdict: (STEP_VERDICTS.includes(s?.verdict) ? s.verdict : 'not_observable') as StepVerdict,
            timestamp: s?.timestamp ? str(s.timestamp, 16) : null,
            note: str(s?.note, 800),
          }))
          .filter((s: { step: string }) => s.step)
          .slice(0, 20)
      : [],
    prompting: {
      score: clampScore(r.prompting?.score),
      notes: str(r.prompting?.notes),
      events: eventList(r.prompting?.events),
    },
    reinforcement: {
      score: clampScore(r.reinforcement?.score),
      notes: str(r.reinforcement?.notes),
      events: eventList(r.reinforcement?.events),
    },
    trial_recording_match: {
      verdict: (MATCH_VERDICTS.includes(r.trial_recording_match?.verdict)
        ? r.trial_recording_match.verdict
        : 'not_applicable') as TrialMatchVerdict,
      notes: str(r.trial_recording_match?.notes),
    },
    child_readiness: {
      level: READINESS_LEVELS.includes(r.child_readiness?.level) ? r.child_readiness.level : 'cannot_judge',
      reason: str(r.child_readiness?.reason, 800),
      next_step: str(r.child_readiness?.next_step, 600),
    },
    strengths: strList(r.strengths),
    improvements: strList(r.improvements),
    parent_feedback: str(r.parent_feedback),
  };
}

/** Starting point for an admin reviewing a video the AI could not analyze. */
export function emptyReport(steps: string[]): ProgramVideoReport {
  return normalizeReport({
    overall_score: 0,
    confidence: 'low',
    video_quality: { usable: true, issues: [] },
    steps: steps.map((step) => ({ step, verdict: 'not_observable', timestamp: null, note: '' })),
    prompting: { score: 0, notes: '', events: [] },
    reinforcement: { score: 0, notes: '', events: [] },
    trial_recording_match: { verdict: 'not_applicable', notes: '' },
    child_readiness: { level: 'cannot_judge', reason: '', next_step: '' },
    strengths: [],
    improvements: [],
    parent_feedback: '',
  });
}
