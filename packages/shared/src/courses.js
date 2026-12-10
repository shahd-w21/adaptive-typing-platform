import { z } from 'zod';

export const courseLevelSchema = z.enum(['beginner', 'intermediate', 'advanced']);
export const courseTopicSchema = z.enum(['foundations', 'speed', 'numbers_symbols', 'code_prose']);
export const courseStatusSchema = z.enum(['draft', 'published', 'archived']);

export const lessonPreviewSchema = z.object({
  id: z.string().min(1),
  lessonIndex: z.number().int().nonnegative(),
  title: z.string().min(1),
  type: z.enum(['lesson', 'practice', 'checkpoint', 'review']),
  keysIntroduced: z.array(z.string()).optional(),
});

export const unitPreviewSchema = z.object({
  id: z.string().min(1),
  unitIndex: z.number().int().nonnegative(),
  title: z.string().min(1),
  description: z.string().optional(),
  lessonCount: z.number().int().nonnegative(),
  lessons: z.array(lessonPreviewSchema).optional(),
});

export const courseSummarySchema = z.object({
  id: z.string().min(1),
  versionId: z.string().min(1),
  slug: z.string().min(1),
  title: z.string().min(1),
  description: z.string(),
  level: courseLevelSchema,
  topic: courseTopicSchema,
  status: z.enum(['published', 'archived']),
  estimatedHours: z.number().positive(),
  totalUnits: z.number().int().nonnegative(),
  totalLessons: z.number().int().nonnegative(),
  keyFocus: z.string(),
  tags: z.array(z.string().min(1)).default([]),
  prerequisites: z.array(z.string()),
  objectives: z.array(z.string()),
});

export const courseDetailSchema = courseSummarySchema.extend({
  units: z.array(unitPreviewSchema),
});

export const courseCatalogResponseSchema = z.object({
  courses: z.array(courseSummarySchema),
});

/** Query fields accepted by the public catalog; draft rows are never returned. */
export const courseCatalogQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  level: z.union([courseLevelSchema, z.literal('all')]).optional(),
  topic: z.union([courseTopicSchema, z.literal('all')]).optional(),
  tag: z.string().trim().max(50).optional(),
  status: z.enum(['all', 'published', 'archived']).default('all'),
});

export const courseDetailResponseSchema = courseDetailSchema;

/** Admin lesson authoring schema within course draft units (SYS-58, SYS-59, SYS-63). */
export const adminLessonAuthoringSchema = z.object({
  id: z.string().min(1),
  lessonIndex: z.number().int().nonnegative(),
  title: z.string().min(1, 'Lesson title is required'),
  type: z.enum(['lesson', 'practice', 'checkpoint', 'review']).default('lesson'),
  keysIntroduced: z.array(z.string()).optional().default([]),
  allowedModes: z.array(z.string()).optional().default(['practice']),
  difficulty: courseLevelSchema.optional().default('beginner'),
  contentRef: z.string().optional().default(''),
  prerequisites: z.array(z.string()).optional().default([]),
  completionCriteria: z
    .object({
      minAccuracy: z.number().min(0).max(100).optional().default(92),
      targetWpm: z.number().nonnegative().optional().default(20),
    })
    .optional(),
});

/** Admin unit authoring schema within course drafts */
export const adminUnitAuthoringSchema = z.object({
  id: z.string().min(1),
  unitIndex: z.number().int().nonnegative(),
  title: z.string().min(1, 'Unit title is required'),
  description: z.string().default(''),
  lessonCount: z.number().int().nonnegative().default(0),
  lessons: z.array(adminLessonAuthoringSchema).optional().default([]),
});

/** Admin course metadata schema (SYS-58, SYS-62) */
export const adminCourseMetadataSchema = z.object({
  id: z.string().min(1),
  versionId: z.string().min(1),
  versionLabel: z.string().min(1, 'Version label is required'),
  slug: z
    .string()
    .min(1, 'Slug is required')
    .regex(/^[a-z0-9-]+$/, 'Slug must consist of lowercase letters, numbers, and hyphens'),
  title: z.string().min(1, 'Title is required'),
  description: z.string().default(''),
  level: courseLevelSchema,
  topic: courseTopicSchema,
  status: courseStatusSchema,
  estimatedHours: z.number().positive('Estimated hours must be a positive number'),
  keyFocus: z.string().min(1, 'Key focus is required'),
  tags: z.array(z.string().min(1)).default([]),
  prerequisites: z.array(z.string().min(1)).default([]),
  objectives: z.array(z.string().min(1)).min(1, 'At least one learning objective is required'),
  revision: z.number().int().nonnegative().default(1),
  updatedAt: z.string().optional(),
  author: z.string().optional(),
});

/** Admin full course authoring schema including ordered units */
export const adminCourseDetailSchema = adminCourseMetadataSchema.extend({
  units: z.array(adminUnitAuthoringSchema).default([]),
  totalUnits: z.number().int().nonnegative().optional(),
  totalLessons: z.number().int().nonnegative().optional(),
});

/** Admin courses list item */
export const adminCourseSummarySchema = adminCourseMetadataSchema.extend({
  totalUnits: z.number().int().nonnegative(),
  totalLessons: z.number().int().nonnegative(),
});

/** Admin courses list response */
export const adminCourseListResponseSchema = z.object({
  courses: z.array(adminCourseSummarySchema),
});

/**
 * Node progression states required by SYS-58-61 for course learning paths:
 * - locked: Prerequisites unmet
 * - available: Ready to begin
 * - in-progress: Active current lesson
 * - completed: Official server replay passed
 * - placement-exempt: Verified competence by initial diagnostic (distinct from completed/mastered)
 */
export const lessonNodeStatusSchema = z.enum([
  'locked',
  'available',
  'in-progress',
  'completed',
  'placement-exempt',
]);

export const lessonEvidenceStatusSchema = z.enum([
  'unknown',
  'weak',
  'stale',
  'qualified',
]);

export const lessonExemptionPolicySchema = z.object({
  policyVersion: z.string(),
  reasonCode: z.string(),
  reason: z.string(),
  evaluatedAt: z.string().optional(),
});

export const lessonNodeSchema = z.object({
  id: z.string().min(1),
  lessonIndex: z.number().int().nonnegative(),
  title: z.string().min(1),
  type: z.enum(['lesson', 'practice', 'checkpoint', 'review']),
  status: lessonNodeStatusSchema,
  reason: z.string().optional(),
  reasonCode: z.string().optional(),
  evidenceStatus: lessonEvidenceStatusSchema.optional(),
  keysIntroduced: z.array(z.string()).default([]),
  contributingSessionIds: z.array(z.string()).optional(),
  exemptionPolicy: lessonExemptionPolicySchema.optional(),
  completionCriteria: z
    .object({
      minAccuracy: z.number().min(0).max(100).optional(),
      targetWpm: z.number().nonnegative().optional(),
    })
    .optional(),
  isNextAction: z.boolean().default(false),
});

export const unitPathSchema = z.object({
  id: z.string().min(1),
  unitIndex: z.number().int().nonnegative(),
  title: z.string().min(1),
  description: z.string().optional(),
  status: z.enum(['locked', 'available', 'in-progress', 'completed']),
  lessonCount: z.number().int().nonnegative(),
  completedLessonsCount: z.number().int().nonnegative(),
  lessons: z.array(lessonNodeSchema),
});

export const nextActionSchema = z.object({
  lessonId: z.string().min(1),
  unitId: z.string().min(1),
  title: z.string().min(1),
  type: z.enum(['lesson', 'practice', 'checkpoint', 'review']),
  actionLabel: z.string(),
  reason: z.string(),
});

export const coursePathResponseSchema = z.object({
  courseId: z.string().min(1),
  courseVersionId: z.string().min(1),
  courseTitle: z.string().min(1),
  enrollmentId: z.string().min(1),
  status: z.enum(['active', 'completed', 'paused']),
  progressPercent: z.number().min(0).max(100),
  completedLessonsCount: z.number().int().nonnegative(),
  totalLessonsCount: z.number().int().nonnegative(),
  placementExemptionsCount: z.number().int().nonnegative().default(0),
  nextAction: nextActionSchema.nullable(),
  units: z.array(unitPathSchema),
});

export const courseSessionContextSchema = z.object({
  courseId: z.string().min(1),
  courseVersionId: z.string().optional(),
  enrollmentId: z.string().min(1),
  lessonId: z.string().min(1),
  mode: z.string().default('practice'),
});

/** Single validation diagnostic from course graph & feasibility validation (SYS-58, SYS-62, SYS-63). */
export const courseValidationIssueSchema = z.object({
  severity: z.enum(['error', 'warning']),
  code: z.string().min(1),
  nodeId: z.string().optional(),
  unitId: z.string().optional(),
  message: z.string().min(1),
});

/** Course validation response DTO. */
export const courseValidationResponseSchema = z.object({
  valid: z.boolean(),
  issues: z.array(courseValidationIssueSchema),
});

/** Admin course list query parameters. */
export const adminCourseListQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  status: z.enum(['all', 'draft', 'published', 'archived']).default('all'),
  level: z.union([courseLevelSchema, z.literal('all')]).optional(),
  topic: z.union([courseTopicSchema, z.literal('all')]).optional(),
});

/** Request body to create a new course with its initial draft version. */
export const createAdminCourseRequestSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(1, 'Slug is required')
    .max(80)
    .regex(/^[a-z0-9-]+$/, 'Slug must consist of lowercase letters, numbers, and hyphens'),
  versionLabel: z.string().trim().min(1).max(40).default('v1.0.0-draft'),
  title: z.string().trim().min(1, 'Title is required').max(160),
  description: z.string().max(2000).default(''),
  level: courseLevelSchema.default('beginner'),
  topic: courseTopicSchema.default('foundations'),
  estimatedHours: z.number().positive('Estimated hours must be a positive number'),
  keyFocus: z.string().trim().min(1, 'Key focus is required').max(200),
  tags: z.array(z.string().trim().min(1)).default([]),
  prerequisites: z.array(z.string().trim().min(1)).default([]),
  objectives: z.array(z.string().trim().min(1)).min(1, 'At least one learning objective is required'),
  units: z.array(adminUnitAuthoringSchema).default([]),
});

/** Request body to update an existing draft version with optimistic concurrency revision. */
export const updateAdminCourseRequestSchema = createAdminCourseRequestSchema
  .omit({ slug: true })
  .extend({
    slug: z
      .string()
      .trim()
      .min(1)
      .max(80)
      .regex(/^[a-z0-9-]+$/)
      .optional(),
    expectedRevision: z.number().int().positive(),
    forceSave: z.boolean().optional().default(false),
  });

/** Request body to publish a validated course draft into an immutable snapshot. */
export const publishCourseRequestSchema = z.object({
  versionLabel: z.string().trim().min(1).max(40).optional(),
  expectedRevision: z.number().int().positive().optional(),
});

/** Request body for non-persistent admin course path preview (SYS-63). */
export const previewCourseRequestSchema = z.object({
  mode: z.enum(['novice', 'experienced']).default('novice'),
});

