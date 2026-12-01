/**
 * Pure prompt builder for bounded server-only LLM exercise generation.
 * Includes only effective spec/course constraints and optional validation feedback;
 * never includes UI locale, user PII, or credentials.
 */
import {
  MIN_FOCUS_KEY_OCCURRENCES,
  MIN_FOCUS_PAIR_OCCURRENCES,
} from '@typeflow/shared';

/**
 * Build system and user prompts from a validated generation specification.
 * @param {object} params
 * @param {object} params.spec Effective generation spec from buildSpec.
 * @param {Array<{code?: string, message: string}>} [params.feedback] Validation errors for the single retry.
 * @returns {{systemPrompt: string, userPrompt: string}}
 */
export function buildGenerationPrompt({ spec, feedback = [] }) {
  const systemPrompt = [
    'You generate English touch-typing practice passages.',
    'Return ONLY a JSON object of the form {"text":"..."} with no extra commentary.',
    'Obey every character, length, and focus constraint strictly.',
  ].join(' ');

  const lines = [
    `Mode: ${spec.mode}`,
    `Allowed characters (JSON): ${JSON.stringify(spec.allowedCharacters ?? [])}`,
    `Use ONLY characters from Allowed characters. No leading/trailing spaces, no double spaces, no newlines.`,
  ];

  if (spec.length) {
    lines.push(
      `Length: between ${spec.length.min} and ${spec.length.max} characters (target ${spec.length.target}).`,
    );
  }
  if (Array.isArray(spec.focusKeys) && spec.focusKeys.length > 0) {
    lines.push(
      `Focus keys (each must appear at least ${MIN_FOCUS_KEY_OCCURRENCES} times): ${spec.focusKeys.join(', ')}`,
    );
  }
  if (Array.isArray(spec.focusPairs) && spec.focusPairs.length > 0) {
    lines.push(
      `Focus pairs (each must appear at least ${MIN_FOCUS_PAIR_OCCURRENCES} times): ${spec.focusPairs.join(', ')}`,
    );
  }
  if (spec.theme) {
    lines.push(`Theme: ${spec.theme}`);
  }
  if (spec.courseVersionId || spec.lessonId) {
    lines.push(
      `Course constraint context: version=${spec.courseVersionId ?? 'none'}, lesson=${spec.lessonId ?? 'none'}`,
    );
  }

  if (Array.isArray(feedback) && feedback.length > 0) {
    lines.push(
      `Previous attempt failed validation. Fix these issues: ${feedback.map((item) => item.message).join('; ')}`,
    );
  }

  return {
    systemPrompt,
    userPrompt: lines.join('\n'),
  };
}
