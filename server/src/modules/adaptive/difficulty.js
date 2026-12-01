/**
 * Pure adaptive difficulty and passage-length calculation from per-key evidence.
 * Derives difficulty tier (1 = drills, 2 = mixed, 3 = natural prose/stories)
 * and target length from unlocked alphabet size, accuracy, and speed vs targetWpm.
 */

/**
 * Compute adaptive difficulty and target character length from owned KeyStat evidence.
 * @param {object} params
 * @param {Array<{key: string, status?: string, accuracy?: number|null, avgMs?: number|null}>} params.keys
 * @param {number} [params.targetWpm] Student's captured target WPM.
 * @param {string|null} [params.courseLevel] Optional course level ('beginner'|'intermediate'|'advanced').
 * @returns {{
 *   difficulty: 1 | 2 | 3,
 *   targetLength: number,
 *   unlockedCount: number,
 *   masteredCount: number,
 *   meanAccuracy: number | null,
 *   meanWpm: number | null,
 * }}
 */
export function computeAdaptiveProfile({ keys = [], targetWpm = 40, courseLevel = null } = {}) {
  const unlockedCount = keys.length;
  const masteredCount = keys.filter((row) => row.status === 'mastered').length;

  const accuracyRows = keys.filter((row) => typeof row.accuracy === 'number' && Number.isFinite(row.accuracy));
  const meanAccuracy = accuracyRows.length > 0
    ? accuracyRows.reduce((sum, row) => sum + row.accuracy, 0) / accuracyRows.length
    : null;

  const speedRows = keys.filter((row) => typeof row.avgMs === 'number' && Number.isFinite(row.avgMs) && row.avgMs > 0);
  const meanAvgMs = speedRows.length > 0
    ? speedRows.reduce((sum, row) => sum + row.avgMs, 0) / speedRows.length
    : null;
  const meanWpm = meanAvgMs !== null ? 60_000 / (5 * meanAvgMs) : null;
  const speedRatio = meanWpm !== null && targetWpm > 0 ? meanWpm / targetWpm : 0;

  let difficulty = 1;
  let targetLength = unlockedCount <= 10 ? 75 : 85;

  const eligibleForProse = unlockedCount >= 22
    && meanAccuracy !== null
    && meanAccuracy >= 95
    && speedRatio >= 0.75
    && courseLevel !== 'beginner';

  const eligibleForMixed = unlockedCount >= 12
    && meanAccuracy !== null
    && meanAccuracy >= 92
    && (speedRatio >= 0.5 || masteredCount >= 6);

  if (eligibleForProse) {
    difficulty = 3;
    targetLength = Math.min(220, Math.round(140 + Math.min(1, speedRatio - 0.75) * 120));
  } else if (eligibleForMixed) {
    difficulty = 2;
    targetLength = Math.min(140, Math.round(95 + Math.min(1, speedRatio) * 45));
  }

  return {
    difficulty,
    targetLength,
    unlockedCount,
    masteredCount,
    meanAccuracy,
    meanWpm,
  };
}
