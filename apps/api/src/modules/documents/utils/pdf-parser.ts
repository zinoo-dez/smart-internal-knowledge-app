import { Logger } from '@nestjs/common';
import { PDFParse } from 'pdf-parse';

export async function extractTextFromPdf(buffer: Buffer): Promise<string> {
  if (buffer.length === 0) {
    return '';
  }

  const logger = new Logger('PdfParser');
  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  try {
    const result = await parser.getText();
    return result.text || '';
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    logger.warn(`PDF parsing fallback: ${message}`);
    return buffer.toString('utf-8');
  } finally {
    await parser.destroy().catch(() => undefined);
  }
}
