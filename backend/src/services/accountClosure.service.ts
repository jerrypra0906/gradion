import { prisma } from '../lib/prisma.js';
import { deleteBugScreenshotsForUser } from './bugReport.service.js';
import { logger } from '../utils/logger.js';
import { deleteObject } from '../lib/privateMedia.js';

/** Not analyzed yet: deleting the video leaves nothing worth keeping. */
const PRE_ANALYSIS = new Set(['awaiting_upload', 'uploaded', 'queued']);

/**
 * Delete one practice video's file now. Before analysis there is nothing to
 * keep, so the row goes too; afterwards the analysis, review and feedback stay
 * and only the bytes are removed.
 */
export async function deletePracticeVideoFile(
  video: { id: number; status: string; storage_key: string },
  now: Date = new Date(),
): Promise<void> {
  await deleteObject(video.storage_key);
  if (PRE_ANALYSIS.has(video.status)) {
    await prisma.abaProgramVideo.delete({ where: { id: video.id } }).catch(async () => {
      await prisma.abaProgramVideo.update({ where: { id: video.id }, data: { video_deleted_at: now } });
    });
  } else {
    await prisma.abaProgramVideo.update({ where: { id: video.id }, data: { video_deleted_at: now } });
  }
}

/**
 * Delete every stored video that belongs to this account: videos it uploaded
 * and videos of its children (whoever uploaded them).
 */
export async function deleteAllVideosForUser(
  userId: number,
  now: Date = new Date(),
): Promise<{ deleted: number; failed: number }> {
  const videos = await prisma.abaProgramVideo.findMany({
    where: {
      video_deleted_at: null,
      OR: [{ uploader_id: userId }, { child: { parent_id: userId } }],
    },
    select: { id: true, status: true, storage_key: true },
  });
  let deleted = 0;
  let failed = 0;
  for (const video of videos) {
    try {
      await deletePracticeVideoFile(video, now);
      deleted += 1;
    } catch (err) {
      failed += 1;
      logger.error({ err, videoId: video.id, userId }, 'Failed to delete practice video');
    }
  }
  return { deleted, failed };
}

// --- Closed-account cache ------------------------------------------------------
// Sign-in tokens are stateless JWTs, so the auth middleware checks this set to
// shut out a closed account immediately. Refreshed from the database regularly
// (and on start) in case another process closed or reopened an account.

const closedIds = new Set<number>();
let lastRefresh = 0;
const REFRESH_MS = 60 * 1000;

export async function refreshClosedAccounts(): Promise<void> {
  const rows = await prisma.user.findMany({ where: { closed_at: { not: null } }, select: { id: true } });
  closedIds.clear();
  for (const r of rows) closedIds.add(r.id);
  lastRefresh = Date.now();
}

export function isAccountClosed(userId: number): boolean {
  if (Date.now() - lastRefresh > REFRESH_MS) {
    lastRefresh = Date.now();
    void refreshClosedAccounts().catch((err) => logger.error({ err }, 'Closed-account refresh failed'));
  }
  return closedIds.has(userId);
}

/**
 * Close an account: sign-in stops at once, practice-video consent is
 * withdrawn and every stored video of the account and its children is
 * deleted. Other data stays until deleted on request.
 */
export async function closeAccount(
  userId: number,
  closedBy: number,
): Promise<{ videos_deleted: number; videos_failed: number }> {
  const now = new Date();
  await prisma.$transaction([
    prisma.user.update({
      where: { id: userId },
      data: { closed_at: now, closed_by: closedBy, video_consent_at: null },
    }),
    prisma.userConsent.updateMany({
      where: { user_id: userId, kind: 'practice_video', withdrawn_at: null },
      data: { withdrawn_at: now },
    }),
  ]);
  closedIds.add(userId);
  const { deleted, failed } = await deleteAllVideosForUser(userId, now);
  // Bug-report screenshots may show the child too.
  await deleteBugScreenshotsForUser(userId).catch((err) =>
    logger.warn({ err, userId }, 'Failed to delete bug screenshots on closure'),
  );
  logger.info({ userId, closedBy, videosDeleted: deleted, videosFailed: failed }, 'Account closed');
  return { videos_deleted: deleted, videos_failed: failed };
}

/** Reopen a closed account (admin). Deleted videos cannot come back. */
export async function reopenAccount(userId: number): Promise<void> {
  await prisma.user.update({ where: { id: userId }, data: { closed_at: null, closed_by: null } });
  closedIds.delete(userId);
  logger.info({ userId }, 'Account reopened');
}
