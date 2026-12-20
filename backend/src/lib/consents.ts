import type { FastifyRequest } from 'fastify';
import { Prisma } from '@prisma/client';
import { prisma } from './prisma.js';

/**
 * Consent kinds and the CURRENT version of each consent text. Bump a version
 * whenever its wording changes in the frontend (frontend/src/lib/consents.ts):
 * users who agreed to an older version are asked again.
 */
export const CONSENT_VERSIONS = {
  registration: 'registration-2026-12-20',
  practice_video: 'practice-video-2026-12-20',
} as const;

export type ConsentKind = keyof typeof CONSENT_VERSIONS;

/** Practice-video checkboxes; the first three must be ticked to record or upload. */
export const PRACTICE_VIDEO_REQUIRED = ['parent_guardian', 'own_image_voice', 'child_health_share'] as const;
export const PRACTICE_VIDEO_OPTIONAL = ['ai_improvement'] as const;

function requestMeta(request?: FastifyRequest) {
  if (!request) return {};
  const ua = request.headers['user-agent'];
  return {
    ip_address: request.ip ? String(request.ip).slice(0, 64) : null,
    user_agent: typeof ua === 'string' ? ua.slice(0, 400) : null,
  };
}

export async function recordConsent(
  args: {
    userId: number;
    kind: ConsentKind;
    items: Record<string, boolean>;
    language?: string | null;
    source: string;
    request?: FastifyRequest;
  },
  tx: Prisma.TransactionClient = prisma,
) {
  return tx.userConsent.create({
    data: {
      user_id: args.userId,
      kind: args.kind,
      version: CONSENT_VERSIONS[args.kind],
      items: args.items,
      language: args.language === 'en' ? 'en' : 'id',
      source: args.source,
      ...requestMeta(args.request),
    },
  });
}

/** The user's latest consent of this kind that was not withdrawn, any version. */
export async function latestActiveConsent(userId: number, kind: ConsentKind) {
  return prisma.userConsent.findFirst({
    where: { user_id: userId, kind, withdrawn_at: null },
    orderBy: { granted_at: 'desc' },
  });
}

/** True only for an active consent under the current text. */
export function isCurrentConsent(row: { version: string } | null | undefined, kind: ConsentKind): boolean {
  return Boolean(row && row.version === CONSENT_VERSIONS[kind]);
}
