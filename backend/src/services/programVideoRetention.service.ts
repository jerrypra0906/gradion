import { prisma } from '../lib/prisma.js';
import { config } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { deleteObject, listPrivateObjects } from '../lib/privateMedia.js';
import { deletePracticeVideoFile } from './accountClosure.service.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Delete practice-video FILES past retention: N days after an admin approved
 * or rejected them, and in every case M days (30) after upload — the limit
 * parents are promised in the consent text. The database row — AI analysis,
 * admin edits, parent feedback — is kept; only the bytes go.
 */
export async function purgeExpiredProgramVideos(
  now: Date = new Date(),
): Promise<{ deleted: number; failed: number }> {
  const reviewedCutoff = new Date(now.getTime() - config.programVideos.retentionDays * DAY_MS);
  const unreviewedCutoff = new Date(now.getTime() - config.programVideos.unreviewedDays * DAY_MS);

  const due = await prisma.abaProgramVideo.findMany({
    where: {
      video_deleted_at: null,
      // Never pull a file out from under an analysis in progress.
      status: { not: 'analyzing' },
      OR: [
        { review_status: { in: ['approved', 'rejected'] }, reviewed_at: { lt: reviewedCutoff } },
        { created_at: { lt: unreviewedCutoff } },
      ],
    },
    select: { id: true, storage_key: true },
    take: 500,
  });

  let deleted = 0;
  let failed = 0;
  for (const video of due) {
    try {
      await deleteObject(video.storage_key);
      await prisma.abaProgramVideo.update({
        where: { id: video.id },
        data: { video_deleted_at: now },
      });
      deleted += 1;
    } catch (err) {
      failed += 1;
      logger.error({ err, videoId: video.id }, 'Failed to delete expired practice video');
    }
  }

  // Safety net: any video still stored for a closed account (its own uploads or
  // its children's) is deleted now — e.g. if deletion failed at closing time.
  const closedLeftovers = await prisma.abaProgramVideo.findMany({
    where: {
      video_deleted_at: null,
      OR: [{ uploader: { closed_at: { not: null } } }, { child: { parent: { closed_at: { not: null } } } }],
    },
    select: { id: true, status: true, storage_key: true },
    take: 500,
  });
  for (const video of closedLeftovers) {
    try {
      await deletePracticeVideoFile(video, now);
      deleted += 1;
    } catch (err) {
      failed += 1;
      logger.error({ err, videoId: video.id }, 'Failed to delete practice video of a closed account');
    }
  }

  if (deleted || failed) {
    logger.info({ deleted, failed }, 'Practice video retention run');
  }
  return { deleted, failed };
}

/**
 * Delete practice-video files that no video row points to. They appear when a
 * slow upload finishes after the parent replaced that video with a newer one
 * (the row is deleted at replace time), or when a delete half-failed. Files
 * younger than minAgeMs are left alone so an upload in progress is never hit.
 */
export async function purgeOrphanProgramVideoFiles(
  minAgeMs = 6 * 60 * 60 * 1000,
  now: Date = new Date(),
): Promise<{ checked: number; deleted: number; failed: number }> {
  let files: Array<{ key: string; lastModified: Date }>;
  try {
    files = await listPrivateObjects('program-videos/');
  } catch (err: any) {
    // The production bucket role may not allow s3:ListBucket; replaced videos
    // are still cleaned up through the deletion queue below.
    logger.warn({ err: err?.name || String(err) }, 'Cannot list practice video storage; orphan sweep skipped');
    return { checked: 0, deleted: 0, failed: 0 };
  }
  if (files.length === 0) return { checked: 0, deleted: 0, failed: 0 };
  const rows = await prisma.abaProgramVideo.findMany({ select: { storage_key: true } });
  const known = new Set(rows.map((r) => r.storage_key.replace(/^\/+/, '')));
  let deleted = 0;
  let failed = 0;
  for (const f of files) {
    if (known.has(f.key)) continue;
    if (now.getTime() - f.lastModified.getTime() < minAgeMs) continue;
    try {
      await deleteObject(f.key);
      deleted += 1;
    } catch (err) {
      failed += 1;
      logger.error({ err, key: f.key }, 'Failed to delete orphaned practice video file');
    }
  }
  if (deleted || failed) {
    logger.info({ checked: files.length, deleted, failed }, 'Orphaned practice video files purged');
  }
  return { checked: files.length, deleted, failed };
}

/** How long a replaced video's upload can still be running. */
const REDELETE_AFTER_MS = 24 * 60 * 60 * 1000;

/** Delete this storage key again later (see PrivateObjectDeletion). */
export async function scheduleObjectDeletion(key: string, after = REDELETE_AFTER_MS): Promise<void> {
  const delete_after = new Date(Date.now() + after);
  await prisma.privateObjectDeletion.upsert({
    where: { key },
    create: { key, delete_after },
    update: { delete_after, attempts: 0 },
  });
}

/** Run due re-deletes. Deleting a key that no longer exists is fine. */
export async function runScheduledObjectDeletions(
  now: Date = new Date(),
): Promise<{ deleted: number; failed: number }> {
  const due = await prisma.privateObjectDeletion.findMany({
    where: { delete_after: { lte: now } },
    take: 500,
  });
  let deleted = 0;
  let failed = 0;
  for (const row of due) {
    // Never delete a file a live video row still uses (key reused somehow).
    const inUse = await prisma.abaProgramVideo.findFirst({
      where: { storage_key: row.key },
      select: { id: true },
    });
    try {
      if (!inUse) await deleteObject(row.key);
      await prisma.privateObjectDeletion.delete({ where: { key: row.key } });
      deleted += 1;
    } catch (err) {
      failed += 1;
      logger.error({ err, key: row.key }, 'Scheduled storage deletion failed');
      await prisma.privateObjectDeletion
        .update({
          where: { key: row.key },
          data: { attempts: { increment: 1 }, delete_after: new Date(now.getTime() + REDELETE_AFTER_MS) },
        })
        .catch(() => {});
    }
  }
  if (deleted || failed) logger.info({ deleted, failed }, 'Scheduled storage deletions run');
  return { deleted, failed };
}
