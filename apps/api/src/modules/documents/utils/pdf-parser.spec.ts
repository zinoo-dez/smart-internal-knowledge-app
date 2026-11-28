import { describe, expect, it } from 'vitest';
import { extractTextFromPdf } from './pdf-parser';

function buildMinimalPdf(text: string): Buffer {
  const escaped = text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const streamBody = `BT /F1 12 Tf 72 720 Td (${escaped}) Tj ET`;
  const objects = [
    '1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n',
    '2 0 obj<</Type/Pages/Count 1/Kids[3 0 R]>>endobj\n',
    '3 0 obj<</Type/Page/MediaBox[0 0 612 792]/Parent 2 0 R/Resources<</Font<</F1 4 0 R>>>>/Contents 5 0 R>>endobj\n',
    '4 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\n',
    `5 0 obj<</Length ${Buffer.byteLength(streamBody, 'utf8')}>>stream\n${streamBody}\nendstream\nendobj\n`,
  ];

  const header = '%PDF-1.4\n';
  let body = header;
  const offsets: number[] = [0];

  for (const obj of objects) {
    offsets.push(Buffer.byteLength(body, 'utf8'));
    body += obj;
  }

  const xrefOffset = Buffer.byteLength(body, 'utf8');
  let xref = `xref\n0 ${offsets.length}\n`;
  xref += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i++) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }

  const trailer = `trailer<</Size ${offsets.length}/Root 1 0 R>>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(body + xref + trailer, 'utf8');
}

describe('extractTextFromPdf (pdf-parse v2 regression & failure modes)', () => {
  it('extracts plain text cleanly from a real binary PDF without hitting fallback', async () => {
    const pdfBuffer = buildMinimalPdf('VeriKnow Annual Leave Policy 2026');

    const extracted = await extractTextFromPdf(pdfBuffer);

    expect(extracted).toContain('VeriKnow Annual Leave Policy 2026');
    expect(extracted).not.toContain('%PDF-1.4');
    expect(extracted).not.toContain('endobj');
  });

  it('returns empty string immediately for an empty buffer', async () => {
    const extracted = await extractTextFromPdf(Buffer.alloc(0));

    expect(extracted).toBe('');
  });

  it('falls back gracefully to UTF-8 text when given malformed/non-PDF bytes', async () => {
    const rawFallback = Buffer.from('Plain text fallback policy content', 'utf8');

    const extracted = await extractTextFromPdf(rawFallback);

    expect(extracted).toBe('Plain text fallback policy content');
  });
});
