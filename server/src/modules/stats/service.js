/**
 * Stats service: transactional progress tracking for keys and letter pairs.
 * Reads and writes evidence records within an established database transaction.
 * Supports placement group unlocks and skip-to-beginner baseline setup (SYS-16, SYS-60).
 */

import { updateKeyEvidence, eligibleUnlocks } from '../adaptive/mastery.js';
import { updatePairEvidence } from '../adaptive/statsUpdate.js';
import { skipPlacement } from '../adaptive/placement.js';

/**
 * Initializes locked or in_progress key rows for all active curriculum groups if missing.
 *
 * @param {Object} tx Prisma transaction client.
 * @param {string} userId UUID of student user.
 * @returns {Promise<Array<Object>>} Active key groups list.
 */
export async function ensureKeyProgress(tx, userId) {
  const groups = await tx.keyGroup.findMany({
    where: { isActive: true },
    orderBy: { id: 'asc' },
  });

  const records = groups.flatMap((group) =>
    [...group.keys].map((key) => ({
      userId,
      key,
      status: group.prerequisiteId === null ? 'in_progress' : 'locked',
    })),
  );

  await tx.keyStat.createMany({
    data: records,
    skipDuplicates: true,
  });

  return groups;
}

/**
 * Updates per-key evidence records from replayed session samples and unlocks eligible groups.
 *
 * @param {Object} tx Prisma transaction client.
 * @param {string} userId UUID of student user.
 * @param {Record<string, Object>} keyStats Key sample data from replay.
 * @param {Object} rules Captured session rules, target speed, and accuracy gate outcome.
 * @param {Date} now Current timestamp.
 * @returns {Promise<{ mastered: Array<string>, unlocked: Array<string> }>}
 */
export async function updateKeyProgress(tx, userId, keyStats, rules, now) {
  const mastered = [];
  const unlocked = [];

  for (const [key, sample] of Object.entries(keyStats)) {
    const row = await tx.keyStat.findUnique({
      where: { userId_key: { userId, key } },
    });

    if (!row || row.status === 'locked') {
      continue;
    }

    const updated = updateKeyEvidence(row, sample, rules);
    const data = {
      attempts: updated.attempts,
      latencySamples: updated.latencySamples,
      sessions: updated.sessions,
      accuracy: updated.accuracy,
      avgMs: updated.avgMs,
      status: updated.status,
      updatedAt: now,
    };

    if (row.status !== 'mastered' && data.status === 'mastered') {
      mastered.push(key);
      data.reviewStage = 0;
      data.lastReviewAt = null;
      data.nextReviewAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    }

    await tx.keyStat.update({
      where: { userId_key: { userId, key } },
      data,
    });
  }

  const groups = await tx.keyGroup.findMany({
    where: { isActive: true },
    orderBy: { id: 'asc' },
  });
  const stats = await tx.keyStat.findMany({
    where: { userId },
  });

  if (rules.passed) {
    for (const key of eligibleUnlocks(groups, stats)) {
      const result = await tx.keyStat.updateMany({
        where: { userId, key, status: 'locked' },
        data: { status: 'in_progress' },
      });
      if (result.count) {
        unlocked.push(key);
      }
    }
  }

  return { mastered, unlocked };
}

/**
 * Unlocks key groups determined by diagnostic placement evaluation.
 * Promotes locked keys to in_progress without demoting already mastered or in_progress keys.
 *
 * @param {Object} tx Prisma transaction client.
 * @param {string} userId UUID of student user.
 * @param {Array<number>} eligibleGroupIds Array of group IDs to unlock.
 * @returns {Promise<Array<string>>} Character keys newly unlocked to in_progress.
 */
export async function applyPlacementUnlocks(tx, userId, eligibleGroupIds = []) {
  if (!eligibleGroupIds.length) {
    return [];
  }

  const groups = await tx.keyGroup.findMany({
    where: {
      isActive: true,
      id: { in: eligibleGroupIds },
    },
  });

  const targetKeys = groups.flatMap((group) => [...group.keys]);
  const unlocked = [];

  for (const key of targetKeys) {
    const res = await tx.keyStat.updateMany({
      where: { userId, key, status: 'locked' },
      data: { status: 'in_progress' },
    });
    if (res.count > 0) {
      unlocked.push(key);
    }
  }

  return unlocked;
}

/**
 * Executes a skip-placement action for the user (SYS-16, SYS-60).
 * Unlocks the beginner home-row groups and marks placementDone = true without fabricated evidence.
 *
 * @param {Object} tx Prisma transaction client.
 * @param {string} userId UUID of student user.
 * @returns {Promise<Object>} Placement decision object.
 */
export async function skipPlacementService(tx, userId) {
  const groups = await ensureKeyProgress(tx, userId);
  const skipResult = skipPlacement({ groups });
  const unlocked = await applyPlacementUnlocks(tx, userId, skipResult.eligibleGroupIds);

  await tx.user.update({
    where: { id: userId },
    data: { placementDone: true },
  });

  return {
    ...skipResult,
    unlockedKeys: unlocked,
  };
}

/**
 * Updates tracked letter-pair evidence records if PairStat is supported by Prisma client.
 * Gracefully no-ops when PairStat table is pending migration (BE-02 schema note).
 *
 * @param {Object} tx Prisma transaction client.
 * @param {string} userId UUID of student user.
 * @param {Record<string, Object>} pairStats Pair sample data from replay.
 * @param {Object} rules Captured session rules.
 * @param {Date} now Current timestamp.
 * @returns {Promise<void>}
 */
export async function updatePairProgress(tx, userId, pairStats, rules, now) {
  if (!tx.pairStat || !pairStats || typeof pairStats !== 'object') {
    return;
  }

  for (const [pair, sample] of Object.entries(pairStats)) {
    const row = await tx.pairStat.findUnique({
      where: { userId_pair: { userId, pair } },
    });

    if (!row) {
      const initial = updatePairEvidence(
        {
          userId,
          pair,
          accuracy: null,
          avgMs: null,
          attempts: 0,
          latencySamples: 0,
          sessions: 0,
        },
        sample,
        rules,
      );
      await tx.pairStat.create({
        data: { ...initial, userId, pair, updatedAt: now },
      });
    } else {
      const updated = updatePairEvidence(row, sample, rules);
      await tx.pairStat.update({
        where: { userId_pair: { userId, pair } },
        data: { ...updated, updatedAt: now },
      });
    }
  }
}

/**
 * Retrieves all key statistics for a user.
 *
 * @param {Object} tx Prisma client or transaction client.
 * @param {string} userId UUID of student user.
 * @returns {Promise<Array<Object>>}
 */
export async function getUserKeyStats(tx, userId) {
  return tx.keyStat.findMany({
    where: { userId },
    orderBy: { key: 'asc' },
  });
}

/**
 * Retrieves tracked letter-pair statistics for a user if available.
 *
 * @param {Object} tx Prisma client or transaction client.
 * @param {string} userId UUID of student user.
 * @returns {Promise<Array<Object>>}
 */
export async function getUserPairStats(tx, userId) {
  if (!tx.pairStat) {
    return [];
  }
  return tx.pairStat.findMany({
    where: { userId },
    orderBy: { pair: 'asc' },
  });
}
