import * as fs from 'node:fs';
import * as path from 'node:path';
import { OkfDocumentSchema } from '@knowledge/shared';
import { OkfRouterService } from '../modules/chat/services/okf-router.service';

export interface OkfValidationReport {
  valid: boolean;
  entryCount: number;
  errors: string[];
  warnings: string[];
}

export function validateOkfFile(filePath: string): OkfValidationReport {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!fs.existsSync(filePath)) {
    return { valid: false, entryCount: 0, errors: [`File not found: ${filePath}`], warnings };
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (err: unknown) {
    return {
      valid: false,
      entryCount: 0,
      errors: [`Invalid JSON syntax: ${err instanceof Error ? err.message : String(err)}`],
      warnings,
    };
  }

  const parsed = OkfDocumentSchema.safeParse(parsedJson);
  if (!parsed.success) {
    return {
      valid: false,
      entryCount: 0,
      errors: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
      warnings,
    };
  }

  const doc = parsed.data;
  const requiresMyanmar = doc.language.includes('my');
  const router = new OkfRouterService(filePath);
  const entries = router.flattenDocument(doc);
  const seenIds = new Set<string>();

  for (const entry of entries) {
    if (seenIds.has(entry.id)) {
      errors.push(`Duplicate OKF entry id detected: "${entry.id}"`);
    }
    seenIds.add(entry.id);

    if (entry.tags.length === 0) {
      errors.push(`OKF entry "${entry.id}" has empty tags array`);
    }

    if (requiresMyanmar) {
      if (!entry.topicMy || entry.topicMy.trim().length === 0) {
        errors.push(`OKF entry "${entry.id}" missing Myanmar translation: topic_my/question_my`);
      }
      if (!entry.contentMy || entry.contentMy.trim().length === 0) {
        errors.push(`OKF entry "${entry.id}" missing Myanmar translation: content_my/answer_my`);
      }
    }
  }

  return {
    valid: errors.length === 0,
    entryCount: entries.length,
    errors,
    warnings,
  };
}

function runCli(): void {
  const command = process.argv[2] || 'validate';
  const defaultPath = path.resolve(__dirname, '..', 'modules', 'chat', 'data', 'okf-knowledge.json');
  const filePath = process.argv[3] ? path.resolve(process.argv[3]) : defaultPath;

  if (command === 'validate') {
    const report = validateOkfFile(filePath);
    if (!report.valid) {
      console.error(`OKF validation failed (${report.errors.length} error(s)):`);
      for (const err of report.errors) console.error(`  - ${err}`);
      process.exit(1);
    }
    console.log(`OKF validation passed: ${report.entryCount} entries verified.`);
    return;
  }

  if (command === 'sync') {
    const report = validateOkfFile(filePath);
    if (!report.valid) {
      console.error(`OKF sync aborted due to validation errors:`);
      for (const err of report.errors) console.error(`  - ${err}`);
      process.exit(1);
    }
    const router = new OkfRouterService(filePath);
    const entries = router.loadAndFlattenIndex(true);
    const manifest = entries.map((e) => ({
      id: e.id,
      domain: e.domain,
      contentHash: e.contentHash,
      requiresLiveData: e.requiresLiveData,
    }));
    console.log(
      JSON.stringify(
        {
          action: 'okf:sync',
          syncedCount: manifest.length,
          entries: manifest,
        },
        null,
        2,
      ),
    );
    return;
  }

  console.error(`Unknown OKF CLI command "${command}". Use "validate" or "sync".`);
  process.exit(1);
}

if (require.main === module) {
  runCli();
}
