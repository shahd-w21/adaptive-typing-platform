/**
 * Print-friendly PDF certificate renderer (BE-20).
 * Generates a deterministic, self-contained PDF 1.4 document buffer in memory
 * using built-in Helvetica/Courier Type1 fonts with zero external dependencies
 * or filesystem side effects. Always run outside database transactions.
 */
import { CERTIFICATE_LABEL } from '@typeflow/shared';

/**
 * Convert arbitrary Unicode characters outside printable WinAnsi/ASCII to safe
 * ASCII equivalents and escape PDF literal string delimiters `(`, `)`, and `\`.
 * Certificate PDFs are intentionally not machine-translated and use Western digits
 * and stable print-friendly typography regardless of website theme/locale (SRS 10.5).
 *
 * @param {string} value Raw text to place in a PDF text operator.
 * @returns {string} Escaped PDF literal string content.
 */
function escapePdfText(value) {
  const normalized = String(value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '');

  let safe = '';
  for (const char of normalized) {
    const code = char.charCodeAt(0);
    if (code >= 0x20 && code <= 0x7e) {
      if (char === '\\' || char === '(' || char === ')') {
        safe += `\\${char}`;
      } else {
        safe += char;
      }
    } else if (code === 0xa0) {
      safe += ' ';
    } else {
      safe += '?';
    }
  }
  return safe;
}

/**
 * Format a numeric metric to at most two decimal places with Western digits.
 *
 * @param {number} value Finite numeric metric.
 * @param {string} unit Display unit suffix.
 * @returns {string} Formatted metric string.
 */
function formatMetric(value, unit) {
  const rounded = Math.round(Number(value) * 100) / 100;
  const text = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/\.?0+$/, '');
  return `${text} ${unit}`;
}

/**
 * Format a positive duration in seconds into a clear human-readable English label.
 *
 * @param {number} durationSeconds Certified test duration in seconds.
 * @returns {string} Formatted duration label (e.g. '3 minutes (180 seconds)').
 */
function formatDuration(durationSeconds) {
  const seconds = Math.max(1, Math.trunc(Number(durationSeconds) || 0));
  if (seconds % 60 === 0) {
    const minutes = seconds / 60;
    const unit = minutes === 1 ? 'minute' : 'minutes';
    return `${minutes} ${unit} (${seconds} seconds)`;
  }
  return `${seconds} seconds`;
}

/**
 * Build a PDF text drawing command at exact page coordinates (72 pt = 1 inch).
 *
 * @param {object} line Text placement options.
 * @returns {string} Raw PDF content stream instructions.
 */
function drawText({ font = 'F1', size = 12, x, y, color = '0.14 0.18 0.24', text }) {
  return [
    'BT',
    `${color} rg`,
    `/${font} ${size} Tf`,
    `1 0 0 1 ${x} ${y} Tm`,
    `(${escapePdfText(text)}) Tj`,
    'ET',
  ].join('\n');
}

/**
 * Render an unproctored TypeFlow performance certificate as a landscape Letter PDF
 * (`792 x 612` points). Includes only consented public fields and mandatory
 * self-study / unproctored disclosures (SYS-38, SRS 10.4, DESIGN.md 5.3).
 *
 * @param {object} certificate Validated certificate payload.
 * @param {string} certificate.code Public verification code (`TF-YYYY-...`).
 * @param {string} certificate.displayName Consented recipient display name (never email).
 * @param {string | Date} certificate.issuedAt UTC issue timestamp or ISO date string.
 * @param {number} certificate.durationSeconds Test duration in seconds.
 * @param {number} certificate.netWpm Official net speed in WPM.
 * @param {number} certificate.rawAccuracy Official raw accuracy percentage.
 * @param {string} [certificate.verificationUrl] Optional public verification URL.
 * @returns {Buffer} Complete binary PDF 1.4 document buffer.
 */
export function renderCertificatePdf({
  code,
  displayName,
  issuedAt,
  durationSeconds,
  netWpm,
  rawAccuracy,
  verificationUrl,
} = {}) {
  if (!code || typeof code !== 'string') {
    throw new Error('Certificate PDF requires a verification code');
  }
  if (!displayName || typeof displayName !== 'string' || displayName.includes('@')) {
    throw new Error('Certificate PDF requires a non-email consented display name');
  }
  if (!Number.isFinite(netWpm) || netWpm < 0) {
    throw new Error('Certificate PDF requires a valid netWpm metric');
  }
  if (!Number.isFinite(rawAccuracy) || rawAccuracy < 0 || rawAccuracy > 100) {
    throw new Error('Certificate PDF requires a valid rawAccuracy metric');
  }
  if (!Number.isInteger(durationSeconds) || durationSeconds <= 0) {
    throw new Error('Certificate PDF requires a positive integer durationSeconds');
  }

  const parsedDate = issuedAt instanceof Date ? issuedAt : new Date(issuedAt);
  if (Number.isNaN(parsedDate.getTime())) {
    throw new Error('Certificate PDF requires a valid issuedAt timestamp');
  }
  const issueDate = parsedDate.toISOString().slice(0, 10);
  const safeRecipient = displayName.trim().slice(0, 100) || 'TypeFlow learner';

  // Fixed print-friendly light paper geometry (792 x 612 pt landscape).
  const streamCommands = [
    // Warm paper background (#FBFAF8)
    '0.984 0.980 0.973 rg',
    '0 0 792 612 re f',
    // Outer navy frame (#242E3E)
    '0.141 0.180 0.243 RG',
    '2.5 w',
    '36 36 720 540 re S',
    // Inner cobalt accent rule (#145EFF)
    '0.078 0.369 1.000 RG',
    '1 w',
    '46 46 700 520 re S',
    // Top navy header band
    '0.141 0.180 0.243 rg',
    '46 496 700 70 re f',
    drawText({
      font: 'F2',
      size: 20,
      x: 72,
      y: 530,
      color: '0.961 0.953 0.941',
      text: 'TypeFlow',
    }),
    drawText({
      font: 'F2',
      size: 12,
      x: 72,
      y: 510,
      color: '0.749 0.859 0.996',
      text: CERTIFICATE_LABEL,
    }),
    drawText({
      font: 'F3',
      size: 12,
      x: 520,
      y: 522,
      color: '0.961 0.953 0.941',
      text: `CODE: ${code}`,
    }),
    // Main certificate title & recipient
    drawText({
      font: 'F1',
      size: 13,
      x: 72,
      y: 448,
      color: '0.318 0.357 0.408',
      text: 'This record certifies the unproctored English QWERTY test performance of:',
    }),
    drawText({
      font: 'F2',
      size: 30,
      x: 72,
      y: 406,
      color: '0.141 0.180 0.243',
      text: safeRecipient,
    }),
    // Divider line under recipient
    '0.831 0.827 0.816 RG',
    '1 w',
    '72 390 m 720 390 l S',
    // Metrics grid boxes
    '0.918 0.910 0.894 rg',
    '72 276 196 92 re f',
    '290 276 196 92 re f',
    '508 276 212 92 re f',
    drawText({
      font: 'F2',
      size: 11,
      x: 88,
      y: 344,
      color: '0.318 0.357 0.408',
      text: 'OFFICIAL NET SPEED',
    }),
    drawText({
      font: 'F2',
      size: 24,
      x: 88,
      y: 310,
      color: '0.078 0.369 1.000',
      text: formatMetric(netWpm, 'WPM'),
    }),
    drawText({
      font: 'F2',
      size: 11,
      x: 306,
      y: 344,
      color: '0.318 0.357 0.408',
      text: 'OFFICIAL RAW ACCURACY',
    }),
    drawText({
      font: 'F2',
      size: 24,
      x: 306,
      y: 310,
      color: '0.086 0.396 0.204',
      text: formatMetric(rawAccuracy, '%'),
    }),
    drawText({
      font: 'F2',
      size: 11,
      x: 524,
      y: 344,
      color: '0.318 0.357 0.408',
      text: 'TEST DURATION',
    }),
    drawText({
      font: 'F2',
      size: 16,
      x: 524,
      y: 314,
      color: '0.141 0.180 0.243',
      text: formatDuration(durationSeconds),
    }),
    // Issue metadata
    drawText({
      font: 'F2',
      size: 11,
      x: 72,
      y: 232,
      color: '0.318 0.357 0.408',
      text: `Issued UTC Date: ${issueDate}`,
    }),
    drawText({
      font: 'F3',
      size: 11,
      x: 306,
      y: 232,
      color: '0.141 0.180 0.243',
      text: `Verification Code: ${code}`,
    }),
    ...(verificationUrl
      ? [
          drawText({
            font: 'F1',
            size: 10,
            x: 72,
            y: 208,
            color: '0.204 0.267 0.349',
            text: `Verify online: ${verificationUrl}`,
          }),
        ]
      : []),
    // Footer divider and explicit unproctored disclaimer (SYS-38, SRS 9.5 & 10.4)
    '0.831 0.827 0.816 RG',
    '1 w',
    '72 146 m 720 146 l S',
    drawText({
      font: 'F2',
      size: 10,
      x: 72,
      y: 124,
      color: '0.141 0.180 0.243',
      text: `${CERTIFICATE_LABEL} — Self-Study Assessment Disclosure`,
    }),
    drawText({
      font: 'F1',
      size: 9.5,
      x: 72,
      y: 106,
      color: '0.318 0.357 0.408',
      text: 'This document records server-replayed metrics from an unproctored online typing test on physical English QWERTY.',
    }),
    drawText({
      font: 'F1',
      size: 9.5,
      x: 72,
      y: 90,
      color: '0.318 0.357 0.408',
      text: 'It does not certify supervised identity verification, proctored examination conditions, or independently observed input.',
    }),
  ];

  const contentStream = `${streamCommands.join('\n')}\n`;
  const contentByteLength = Buffer.byteLength(contentStream, 'ascii');

  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 792 612] /Resources << /Font << /F1 4 0 R /F2 5 0 R /F3 6 0 R >> >> /Contents 7 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n',
    '6 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>\nendobj\n',
    `7 0 obj\n<< /Length ${contentByteLength} >>\nstream\n${contentStream}endstream\nendobj\n`,
  ];

  const header = '%PDF-1.4\n';
  const offsets = [0];
  let currentOffset = Buffer.byteLength(header, 'ascii');

  for (const objectText of objects) {
    offsets.push(currentOffset);
    currentOffset += Buffer.byteLength(objectText, 'ascii');
  }

  const xrefOffset = currentOffset;
  const xrefLines = [
    'xref',
    `0 ${objects.length + 1}`,
    '0000000000 65535 f ',
    ...offsets.slice(1).map((offset) => `${String(offset).padStart(10, '0')} 00000 n `),
  ];
  const xrefSection = `${xrefLines.join('\n')}\n`;
  const trailer = [
    'trailer',
    `<< /Size ${objects.length + 1} /Root 1 0 R >>`,
    'startxref',
    String(xrefOffset),
    '%%EOF\n',
  ].join('\n');

  return Buffer.from(header + objects.join('') + xrefSection + trailer, 'ascii');
}
