/**
 * Course placement, entry recommendation, and compatible skill evidence transfer.
 * Implements Dev 4's interface for SYS-58, SYS-59, SYS-60, and SYS-61:
 * - Recommends starting lesson based on diagnostic exemptions or beginner entry.
 * - Lessons qualifying for exemption receive status 'placement-exempt' (distinct from 'completed').
 * - Placement alone NEVER completes a course or awards performance certificates (SYS-60, SYS-64).
 * - Enrolls returning students in new courses by transferring compatible evidence without resetting skill.
 * - Identifies missing prerequisite skills and recommends targeted entry checks for gaps.
 */

/**
 * Evaluates whether a course lesson qualifies for placement exemption based on learner skill evidence.
 * Strict boundary: checkpoint lessons can never be exempt from placement alone (SYS-60, SYS-64).
 *
 * @param {Object} lesson Course lesson definition.
 * @param {Object} userSkillProfile User's shared skill profile with key evidence.
 * @returns {{ exempt: boolean, reason: string, status: string }}
 */
export function evaluateLessonExemption(lesson, userSkillProfile = {}) {
  // Checkpoints, final tests, and assessments can never be exempt from placement (SYS-60, SYS-64)
  if (lesson.type === 'checkpoint' || lesson.type === 'review') {
    return {
      exempt: false,
      reason: 'Assessment checkpoints require verified live completion.',
      status: 'locked',
    };
  }

  const keysIntroduced = lesson.keysIntroduced ?? [];
  if (!keysIntroduced.length) {
    return {
      exempt: false,
      reason: 'Lesson introduces no specific key group.',
      status: 'available',
    };
  }

  const userKeys = userSkillProfile.keys ?? [];
  const keyMap = new Map(userKeys.map((k) => [k.key, k]));

  // Check if every introduced key has qualifying prior evidence
  const allKeysQualified = keysIntroduced.every((char) => {
    const keyRecord = keyMap.get(char);
    if (!keyRecord) return false;

    // Mastered key or key with sufficient diagnostic evidence
    if (keyRecord.status === 'mastered') return true;
    if (keyRecord.status === 'in_progress') {
      const attempts = keyRecord.attempts ?? 0;
      const accuracy = keyRecord.accuracy ?? 0;
      return attempts >= 3 && accuracy >= 95;
    }
    return false;
  });

  if (allKeysQualified) {
    return {
      exempt: true,
      reason: 'Exempt based on placement diagnostic (verified competence without unearned rewards)',
      status: 'placement-exempt',
    };
  }

  return {
    exempt: false,
    reason: 'Prerequisites met; lesson ready to start.',
    status: 'available',
  };
}

/**
 * Recommends the entry point into a course based on diagnostic decisions and shared skill evidence.
 *
 * @param {Object} params Input parameters.
 * @param {Object} params.course Course definition with units and lessons.
 * @param {Object} params.userSkillProfile Shared per-user skill profile ({ keys: [...] }).
 * @param {Object} [params.placementDecision] Diagnostic placement outcome.
 * @returns {Object} Recommended starting lesson, action label, and exemptions list.
 */
export function recommendCourseEntry({
  course,
  userSkillProfile = {},
  placementDecision = null,
}) {
  const units = course.units ?? [];
  const allLessons = units.flatMap((u) =>
    (u.lessons ?? []).map((l) => ({ ...l, unitId: u.id })),
  );

  if (!allLessons.length) {
    return {
      courseId: course.id,
      startingLessonId: null,
      startingUnitId: null,
      actionLabel: 'Course Unavailable',
      reasonCode: 'EMPTY_COURSE',
      reason: 'No lessons available in this course.',
      exemptLessonIds: [],
      requiresEntryCheck: false,
    };
  }

  const firstLesson = allLessons[0];
  const firstUnit = units[0];

  // 1. Novice or Skipped Placement -> Beginner Entry
  if (!placementDecision || placementDecision.status === 'skipped') {
    return {
      courseId: course.id,
      courseTitle: course.title,
      startingLessonId: firstLesson.id,
      startingUnitId: firstUnit?.id ?? firstLesson.unitId,
      actionLabel: 'Start Lesson',
      reasonCode: 'BEGINNER_ENTRY',
      reason: 'First step on your touch typing journey',
      exemptLessonIds: [],
      requiresEntryCheck: false,
    };
  }

  // 2. Check for unmet course prerequisites
  if (course.prerequisites && course.prerequisites.length > 0) {
    const hasUnmetPrerequisites = course.prerequisites.some((prereq) => {
      // If prerequisite requires prior course or skill
      if (typeof prereq === 'string' && prereq.toLowerCase().includes('foundation')) {
        const completedFoundations = userSkillProfile.completedCourseIds?.includes(
          'c-foundations-01',
        );
        return !completedFoundations;
      }
      return false;
    });

    if (hasUnmetPrerequisites) {
      return {
        courseId: course.id,
        courseTitle: course.title,
        startingLessonId: firstLesson.id,
        startingUnitId: firstUnit?.id ?? firstLesson.unitId,
        actionLabel: 'Review Prerequisites',
        reasonCode: 'PREREQUISITES_UNMET',
        reason: 'Recommended beginner foundation course first to build required keystroke agility.',
        exemptLessonIds: [],
        requiresEntryCheck: true,
      };
    }
  }

  // 3. Evaluate lesson exemptions in sequence
  const exemptLessonIds = [];
  let nextActionLesson = null;

  for (const lesson of allLessons) {
    const evaluation = evaluateLessonExemption(lesson, userSkillProfile);
    if (evaluation.exempt) {
      exemptLessonIds.push(lesson.id);
    } else if (!nextActionLesson) {
      nextActionLesson = lesson;
    }
  }

  const targetLesson = nextActionLesson ?? firstLesson;

  return {
    courseId: course.id,
    courseTitle: course.title,
    startingLessonId: targetLesson.id,
    startingUnitId: targetLesson.unitId,
    actionLabel: exemptLessonIds.length > 0 ? 'Resume Lesson' : 'Start Lesson',
    reasonCode:
      exemptLessonIds.length > 0
        ? 'PLACEMENT_EXEMPTIONS_GRANTED'
        : 'DIAGNOSTIC_EVALUATED',
    reason:
      exemptLessonIds.length > 0
        ? `Exempt based on placement diagnostic (${exemptLessonIds.length} lesson(s) skipped).`
        : 'Diagnostic confirmed starting level.',
    exemptLessonIds,
    requiresEntryCheck: false,
  };
}

/**
 * Transfers shared user skill evidence onto an enrollment's units and lessons path.
 * Retains separate enrollment progress and ensures placement exemptions never award unearned rewards (SYS-60, SYS-61).
 *
 * @param {Object} params Input parameters.
 * @param {Object} params.course Course definition with units and lessons.
 * @param {Object} params.userSkillProfile Shared key evidence profile.
 * @param {Object} [params.enrollment={}] Existing enrollment state.
 * @returns {Object} Structured course path representation.
 */
export function transferSkillToEnrollment({
  course,
  userSkillProfile = {},
  enrollment = {},
}) {
  const units = course.units ?? [];
  let totalLessonsCount = 0;
  let completedLessonsCount = 0;
  let placementExemptionsCount = 0;
  let nextAction = null;

  const mappedUnits = units.map((unit, uIdx) => {
    const lessons = unit.lessons ?? [];
    let unitCompletedCount = 0;

    const mappedLessons = lessons.map((lesson, lIdx) => {
      totalLessonsCount++;
      const isAlreadyCompleted = enrollment.completedLessonIds?.includes(lesson.id);

      if (isAlreadyCompleted) {
        completedLessonsCount++;
        unitCompletedCount++;
        return {
          ...lesson,
          status: 'completed',
          reason: 'Lesson completed',
          isNextAction: false,
        };
      }

      // Check placement exemption
      const exemption = evaluateLessonExemption(lesson, userSkillProfile);
      if (exemption.exempt) {
        placementExemptionsCount++;
        return {
          ...lesson,
          status: 'placement-exempt',
          reason: exemption.reason,
          isNextAction: false,
        };
      }

      // Determine next actionable lesson
      const isAvailable =
        !nextAction &&
        (uIdx === 0 && lIdx === 0 ||
          unitCompletedCount > 0 ||
          placementExemptionsCount > 0);

      if (isAvailable && !nextAction) {
        nextAction = {
          lessonId: lesson.id,
          unitId: unit.id,
          title: lesson.title,
          type: lesson.type,
          actionLabel: 'Start Lesson',
          reason: 'Ready to start',
        };
        return {
          ...lesson,
          status: 'available',
          reason: 'Ready to start',
          isNextAction: true,
        };
      }

      return {
        ...lesson,
        status: 'locked',
        reason: 'Locked: Complete previous lesson first',
        isNextAction: false,
      };
    });

    return {
      ...unit,
      status: unitCompletedCount === lessons.length ? 'completed' : uIdx === 0 ? 'in-progress' : 'locked',
      lessonCount: lessons.length,
      completedLessonsCount: unitCompletedCount,
      lessons: mappedLessons,
    };
  });

  const progressPercent =
    totalLessonsCount > 0
      ? Math.round((completedLessonsCount / totalLessonsCount) * 100)
      : 0;

  return {
    courseId: course.id,
    courseVersionId: course.versionId ?? 'cv-default',
    courseTitle: course.title,
    enrollmentId: enrollment.id ?? 'enr-transferred',
    status: enrollment.status ?? 'active',
    progressPercent,
    completedLessonsCount,
    totalLessonsCount,
    placementExemptionsCount,
    nextAction,
    units: mappedUnits,
  };
}
