/**
 * Student course API operations. Published versions are read-only snapshots;
 * enrollment writes capture the selected version and are safe to retry.
 */
import {
  courseCatalogResponseSchema,
  courseDetailSchema,
  courseSummarySchema,
  myEnrollmentsResponseSchema,
  enrollmentSummarySchema,
  ownedEnrollmentPathResponseSchema,
} from '@typeflow/shared';
import { createCourseRepository } from './repository.js';
import {
  buildEnrollmentPath,
  normalizeUnits,
  summarizeEnrollmentProgress,
} from './path.js';
import { HttpError } from '../../middleware/validate.js';

const isUuid = value => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

/** Convert persistence rows into the public, validated course summary DTO. */
function summaryOf(course, version) {
  const units = normalizeUnits(version);
  const totalLessons = units.reduce((sum, unit) => sum + unit.lessons.length, 0);
  return courseSummarySchema.parse({
    id: course.id,
    versionId: version.id,
    slug: course.slug,
    title: version.title,
    description: version.description,
    level: version.level,
    topic: version.topic,
    status: version.status === 'archived' ? 'archived' : 'published',
    estimatedHours: version.estimatedHours,
    totalUnits: units.length,
    totalLessons,
    keyFocus: version.keyFocus,
    tags: Array.isArray(version.tags) ? version.tags.map(String) : [],
    prerequisites: version.prerequisites,
    objectives: version.objectives,
  });
}

/** Build the public enrollment view using only saved lesson completion IDs. */
function enrollmentOf(enrollment) {
  const version = enrollment.courseVersion;
  const summary = summarizeEnrollmentProgress(version, enrollment.completedLessonIds);

  return enrollmentSummarySchema.parse({
    id: enrollment.id,
    courseId: enrollment.courseId,
    courseVersionId: enrollment.courseVersionId,
    status: enrollment.status,
    enrolledAt: enrollment.enrolledAt.toISOString(),
    lastActiveAt: enrollment.lastActiveAt.toISOString(),
    completedAt: enrollment.completedAt?.toISOString() ?? null,
    progressPercent: summary.progressPercent,
    completedLessonsCount: summary.completedLessonsCount,
    totalLessonsCount: summary.totalLessonsCount,
    course: summaryOf(enrollment.course, version),
    ...(summary.currentUnit && summary.currentLesson ? {
      currentUnit: {
        id: summary.currentUnit.id,
        title: summary.currentUnit.title,
        index: summary.currentUnit.unitIndex,
      },
      currentLesson: {
        id: summary.currentLesson.id,
        title: summary.currentLesson.title,
        index: summary.currentLesson.lessonIndex,
        type: summary.currentLesson.type,
      },
    } : {}),
    resumeLink: `/courses/${enrollment.courseId}/path`,
  });
}

/**
 * Build student-facing catalog and enrollment operations.
 * @param {object} dependencies Prisma database client and optional clock.
 * @returns {object} Validated course API operations.
 */
export function createCourseService({ database, now = () => new Date() }) {
  const repository = createCourseRepository(database);

  return {
    /** Return searchable public snapshots, excluding drafts by construction. */
    async catalog(filters) {
      const rows = await repository.listPublished(filters);
      const courses = rows
        .map(course => course.versions[0] ? summaryOf(course, course.versions[0]) : null)
        .filter(Boolean);
      return courseCatalogResponseSchema.parse({ courses });
    },

    /** Return a published detail, or an archived read-only snapshot. */
    async detail(identifier) {
      const course = await repository.findByIdOrSlug(identifier);
      if (!course) throw new HttpError(404, 'NOT_FOUND', 'Course not found');

      const version = course.versions.find(item => item.status === 'published')
        ?? course.versions.find(item => item.status === 'archived');
      if (!version) throw new HttpError(404, 'NOT_FOUND', 'Course not found');

      const summary = summaryOf(course, version);
      return courseDetailSchema.parse({ ...summary, units: normalizeUnits(version) });
    },

    /** List the signed-in user's enrollment summaries and captured versions. */
    async myEnrollments(userId) {
      const rows = await repository.listEnrollments(userId);
      return myEnrollmentsResponseSchema.parse({ enrollments: rows.map(enrollmentOf) });
    },

    /** Create or recover one enrollment for the user's selected published version. */
    async enroll(userId, identifier) {
      const course = await repository.findByIdOrSlug(identifier);
      // Draft-only courses have no published/archived versions and must return 404 to prevent existence leaks.
      if (!course || course.versions.length === 0) {
        throw new HttpError(404, 'NOT_FOUND', 'Course not found');
      }
      const version = course.versions.find(item => item.status === 'published');
      if (!version) throw new HttpError(409, 'COURSE_UNAVAILABLE', 'Course is not open for enrollment');

      const existing = await repository.findEnrollmentForVersion(userId, version.id);
      if (existing) return { enrollment: enrollmentOf(existing) };

      try {
        const timestamp = now();
        const created = await repository.createEnrollment({
          userId,
          courseId: course.id,
          courseVersionId: version.id,
          status: 'active',
          enrolledAt: timestamp,
          lastActiveAt: timestamp,
        });
        return { enrollment: enrollmentOf(created) };
      } catch (error) {
        // The compound unique index makes concurrent identical enrollments idempotent.
        if (error.code !== 'P2002') throw error;
        const winner = await repository.findEnrollmentForVersion(userId, version.id);
        if (!winner) throw error;
        return { enrollment: enrollmentOf(winner) };
      }
    },

    /** Read an enrollment snapshot only after an ownership-scoped database lookup. */
    async ownedPath(userId, enrollmentId) {
      if (!isUuid(enrollmentId)) throw new HttpError(400, 'INVALID_REQUEST', 'Invalid enrollment identifier');
      const enrollment = await repository.findOwnedEnrollment(userId, enrollmentId);
      if (!enrollment) throw new HttpError(404, 'NOT_FOUND', 'Enrollment not found');
      return ownedEnrollmentPathResponseSchema.parse({
        enrollment: enrollmentOf(enrollment),
        course: {
          ...summaryOf(enrollment.course, enrollment.courseVersion),
          units: normalizeUnits(enrollment.courseVersion),
        },
        path: buildEnrollmentPath({
          course: enrollment.course,
          version: enrollment.courseVersion,
          enrollment,
        }),
      });
    },
  };
}
