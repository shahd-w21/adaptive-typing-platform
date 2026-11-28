/**
 * Pure difficulty progression governed by SRS Section 9.2 and SYS-19.
 *
 * Rules:
 * - Levels: 1 (key drills/short words), 2 (varied word sequences), 3 (short natural passages).
 * - Below 90% raw accuracy: move down one level (minimum 1).
 * - From 90% to below the raw accuracy gate (95%): hold current level.
 * - At/above raw accuracy gate (95%) AND at/above target net WPM: move up one level (maximum 3).
 * - Otherwise: hold current level.
 * - Difficulty changes are strictly bounded to [1, 3] and feasible levels.
 * - Increasing difficulty NEVER introduces locked characters (Difficulty is separate from unlocking).
 * - No difficulty increase below gate or from sparse/missing evidence.
 */

import {
  DEFAULT_RAW_ACCURACY_GATE,
  DEFAULT_DIFFICULTY_REDUCTION_THRESHOLD,
  DEFAULT_TARGET_WPM,
  DEFAULT_DIFFICULTY_MIN,
  DEFAULT_DIFFICULTY_MAX,
} from './defaults.js';

/**
 * Calculates the next difficulty level based on session performance metrics and explicit rules.
 * Pure function: deterministic and reproducible.
 *
 * @param {Object} params Input parameters.
 * @param {number} [params.currentDifficulty=1] Current difficulty level (1, 2, or 3).
 * @param {Object} params.sessionMetrics Replayed session performance metrics.
 * @param {number|null} params.sessionMetrics.rawAccuracy Raw accuracy percentage (0-100).
 * @param {number|null} params.sessionMetrics.netWpm Net words per minute.
 * @param {Object} [params.rules={}] Configuration rules and gates.
 * @param {number} [params.rules.rawAccuracyGate=95] Minimum raw accuracy to allow difficulty increase.
 * @param {number} [params.rules.difficultyReductionThreshold=90] Threshold below which difficulty drops.
 * @param {number} [params.rules.targetWpm=40] Target net WPM required for difficulty increase.
 * @param {Object} [params.feasibility={}] Content feasibility constraints.
 * @param {number} [params.feasibility.maxFeasibleLevel=3] Maximum difficulty supported by active alphabet.
 * @returns {Object} Progression result with next level, stable reason code, and parameters.
 */
export function calculateNextDifficulty({
  currentDifficulty = DEFAULT_DIFFICULTY_MIN,
  sessionMetrics = {},
  rules = {},
  feasibility = {},
}) {
  const minLevel = DEFAULT_DIFFICULTY_MIN;
  const maxLevel = DEFAULT_DIFFICULTY_MAX;

  // Clamp starting difficulty to valid integer bounds [1, 3]
  const current = Math.min(
    Math.max(Math.floor(currentDifficulty) || minLevel, minLevel),
    maxLevel,
  );

  const rawAccuracyGate = rules.rawAccuracyGate ?? DEFAULT_RAW_ACCURACY_GATE;
  const reductionThreshold =
    rules.difficultyReductionThreshold ?? DEFAULT_DIFFICULTY_REDUCTION_THRESHOLD;
  const targetWpm = rules.targetWpm ?? DEFAULT_TARGET_WPM;
  const maxFeasible = feasibility.maxFeasibleLevel ?? maxLevel;

  const rawAccuracy = sessionMetrics?.rawAccuracy ?? null;
  const netWpm = sessionMetrics?.netWpm ?? null;

  // Handle sparse or missing evidence: hold difficulty; never increase (SYS-19)
  if (rawAccuracy === null || netWpm === null) {
    return {
      previousDifficulty: current,
      difficulty: current,
      changed: false,
      reasonCode: 'DIFFICULTY_HELD_INSUFFICIENT_EVIDENCE',
      reasonParams: {
        rawAccuracy,
        netWpm,
        targetWpm,
        rawAccuracyGate,
        difficultyReductionThreshold: reductionThreshold,
      },
      reason: 'Insufficient performance evidence to adjust difficulty level.',
    };
  }

  // Rule 1: Below 90% raw accuracy -> move down one level (bounded at minLevel)
  if (rawAccuracy < reductionThreshold) {
    const next = Math.max(minLevel, current - 1);
    const changed = next !== current;
    return {
      previousDifficulty: current,
      difficulty: next,
      changed,
      reasonCode: changed ? 'DIFFICULTY_DECREASED' : 'DIFFICULTY_MIN_LEVEL',
      reasonParams: {
        rawAccuracy,
        netWpm,
        targetWpm,
        reductionThreshold,
      },
      reason: changed
        ? `Raw accuracy (${Math.round(rawAccuracy)}%) fell below ${reductionThreshold}% threshold; reducing difficulty level.`
        : `Raw accuracy (${Math.round(rawAccuracy)}%) fell below ${reductionThreshold}%, but already at minimum difficulty.`,
    };
  }

  // Rule 2: From 90% to below the raw accuracy gate (95%) -> hold current level
  if (rawAccuracy < rawAccuracyGate) {
    return {
      previousDifficulty: current,
      difficulty: current,
      changed: false,
      reasonCode: 'DIFFICULTY_HELD_BELOW_GATE',
      reasonParams: {
        rawAccuracy,
        netWpm,
        targetWpm,
        rawAccuracyGate,
      },
      reason: `Raw accuracy (${Math.round(rawAccuracy)}%) is below the ${rawAccuracyGate}% gate; holding difficulty level.`,
    };
  }

  // Rule 3: At or above raw accuracy gate (>= 95%)
  // Check net speed against target WPM
  if (netWpm < targetWpm) {
    return {
      previousDifficulty: current,
      difficulty: current,
      changed: false,
      reasonCode: 'DIFFICULTY_HELD_SPEED',
      reasonParams: {
        rawAccuracy,
        netWpm,
        targetWpm,
        rawAccuracyGate,
      },
      reason: `Raw accuracy met ${rawAccuracyGate}% gate, but net speed (${Math.round(netWpm)} WPM) is below target ${targetWpm} WPM; holding difficulty level.`,
    };
  }

  // Both raw accuracy gate AND target net WPM are met!
  // Check maximum difficulty and content feasibility limits
  if (current >= maxLevel) {
    return {
      previousDifficulty: current,
      difficulty: maxLevel,
      changed: false,
      reasonCode: 'DIFFICULTY_MAX_LEVEL',
      reasonParams: {
        rawAccuracy,
        netWpm,
        targetWpm,
        maxLevel,
      },
      reason: `Met gate and speed target, but already at maximum difficulty level (${maxLevel}).`,
    };
  }

  if (current + 1 > maxFeasible) {
    return {
      previousDifficulty: current,
      difficulty: current,
      changed: false,
      reasonCode: 'DIFFICULTY_FEASIBILITY_LIMIT',
      reasonParams: {
        rawAccuracy,
        netWpm,
        targetWpm,
        maxFeasibleLevel: maxFeasible,
      },
      reason: `Met gate and speed target, but active alphabet restricts difficulty to level ${maxFeasible}.`,
    };
  }

  // Advance one feasible difficulty level
  const next = current + 1;
  return {
    previousDifficulty: current,
    difficulty: next,
    changed: true,
    reasonCode: 'DIFFICULTY_INCREASED',
    reasonParams: {
      rawAccuracy,
      netWpm,
      targetWpm,
      rawAccuracyGate,
    },
    reason: `Met ${rawAccuracyGate}% accuracy gate and ${targetWpm} WPM speed target; increasing difficulty to level ${next}.`,
  };
}
