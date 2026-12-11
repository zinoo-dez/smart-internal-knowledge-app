import { Injectable, Logger } from '@nestjs/common';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  OkfDocument,
  OkfDocumentSchema,
  OkfKnowledgeArea,
  TenantContext,
} from '@knowledge/shared';

export type OkfRoutingDecision = 'tier1_okf' | 'tier2_rag' | 'tier3_agent';

export interface NormalizedOkfEntry {
  id: string;
  domain: string;
  topic: string;
  topicMy?: string;
  content: string;
  contentMy?: string;
  tags: string[];
  questionVariants: string[];
  allowedRoles: string[];
  requiresLiveData: boolean;
  uiRoute?: string;
  contentHash: string;
  normalizedHeader: string;
  normalizedVariants: string[];
  normalizedTags: string[];
  headerTrigrams: Set<string>;
}

export interface OkfScoredCandidate {
  entry: NormalizedOkfEntry;
  score: number;
}

export interface OkfRouteResult {
  decision: OkfRoutingDecision;
  language: 'en' | 'my';
  topScore: number;
  requiresLiveContext: boolean;
  ambiguousCrossDomain: boolean;
  routeReason: string;
  matchedEntry: NormalizedOkfEntry | null;
  topCandidates: OkfScoredCandidate[];
}

interface CachedOkfIndex {
  cacheKey: string;
  entries: NormalizedOkfEntry[];
  lastUpdated: string;
}

const MYANMAR_CHAR_REGEX = /[\u1000-\u109F]/;
const ZERO_WIDTH_REGEX = /[\u200B-\u200D\uFEFF]/g;
const TRAILING_PUNCT_REGEX = /[။၊?!.,\s]+$/g;

// Unconditional live-data & state-mutation signals (EN + MY)
const UNCONDITIONAL_LIVE_PATTERNS: RegExp[] = [
  /\b(today|now|currently|right now|active|live|this week|this month|yesterday)\b/i,
  /(ဒီနေ့|ယနေ့|အခု|လက်ရှိ|ဒီအပတ်|ဒီလ|မနေ့က)/,
  /\b(my|remaining|balance|left|assigned to me)\b/i,
  /(ကျွန်တော့်|ကျွန်မ|လက်ကျန်)/,
  /\b(revenue|sales|profit|staff list|active sessions|who is on shift|open tickets|recent logs)\b/i,
  /(ရောင်းအား|ဝင်ငွေ|အမြတ်|ဝန်ထမ်းစာရင်း|ဘယ်သူတွေရှိလဲ)/,
  /\b(branch\s+[a-z0-9]+|table\s+\d+|#\d{3,})\b/i,
  /(ဆိုင်ခွဲ|စားပွဲ\s*[0-9၀-၉]+)/,
  /\b(create|book|reserve|cancel|approve|reject|update|delete|submit|open a ticket|file a ticket)\b/i,
  /(ဖွင့်ပေး|ပိတ်ပေး|ပယ်ဖျက်|အတည်ပြု|စာရင်းသွင်း|ပြင်ပေး|ဖွင့်ချင်)/,
];

const SCOPED_COUNT_PATTERN = /(\b(how many|total|count)\b|ဘယ်နှစ်|စုစုပေါင်း)/i;

@Injectable()
export class OkfRouterService {
  private readonly logger = new Logger(OkfRouterService.name);
  private cachedIndex: CachedOkfIndex | null = null;
  private readonly okfFilePath: string;

  constructor(customFilePath?: string) {
    if (customFilePath) {
      this.okfFilePath = customFilePath;
      return;
    }
    const candidates = [
      path.resolve(__dirname, '..', 'data', 'okf-knowledge.json'),
      path.resolve(process.cwd(), 'src/modules/chat/data/okf-knowledge.json'),
      path.resolve(process.cwd(), 'apps/api/src/modules/chat/data/okf-knowledge.json'),
    ];
    this.okfFilePath = candidates.find((p) => fs.existsSync(p)) ?? candidates[0]!;
  }

  public detectLanguage(text: string): 'en' | 'my' {
    return MYANMAR_CHAR_REGEX.test(text) ? 'my' : 'en';
  }

  public normalizeText(text: string): string {
    return text
      .normalize('NFC')
      .replace(ZERO_WIDTH_REGEX, '')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(TRAILING_PUNCT_REGEX, '')
      .toLowerCase();
  }

  public extractTrigrams(text: string): Set<string> {
    const normalized = this.normalizeText(text).replace(/\s+/g, '');
    const trigrams = new Set<string>();
    if (!normalized) return trigrams;
    if (normalized.length < 3) {
      trigrams.add(normalized);
      return trigrams;
    }
    for (let i = 0; i <= normalized.length - 3; i++) {
      trigrams.add(normalized.slice(i, i + 3));
    }
    return trigrams;
  }

  public extractAsciiWords(text: string): Set<string> {
    const matches = this.normalizeText(text).match(/[a-z0-9]{2,}/g);
    return new Set(matches ?? []);
  }

  public jaccardSimilarity(a: Set<string>, b: Set<string>): number {
    if (a.size === 0 || b.size === 0) return 0;
    let intersection = 0;
    for (const token of a) {
      if (b.has(token)) intersection++;
    }
    const union = a.size + b.size - intersection;
    return union === 0 ? 0 : intersection / union;
  }

  public computeContentHash(entry: {
    topic: string;
    content: string;
    topicMy?: string;
    contentMy?: string;
    tags: string[];
  }): string {
    const payload = [
      this.normalizeText(entry.topic),
      this.normalizeText(entry.content),
      this.normalizeText(entry.topicMy || ''),
      this.normalizeText(entry.contentMy || ''),
      entry.tags.map((t) => this.normalizeText(t)).sort().join(','),
    ].join('|');
    return createHash('sha256').update(payload, 'utf8').digest('hex');
  }

  public loadAndFlattenIndex(forceReload = false): NormalizedOkfEntry[] {
    if (!fs.existsSync(this.okfFilePath)) {
      return [];
    }

    const stats = fs.statSync(this.okfFilePath);
    const cacheKey = `okf_index:${createHash('sha256')
      .update(`${stats.mtimeMs}:${stats.size}`)
      .digest('hex')}`;

    if (!forceReload && this.cachedIndex?.cacheKey === cacheKey) {
      return this.cachedIndex.entries;
    }

    const rawJson = fs.readFileSync(this.okfFilePath, 'utf8');
    const parsed = OkfDocumentSchema.safeParse(JSON.parse(rawJson));
    if (!parsed.success) {
      this.logger.error(`Invalid OKF knowledge file: ${parsed.error.message}`);
      return [];
    }

    const entries = this.flattenDocument(parsed.data);
    this.cachedIndex = {
      cacheKey,
      entries,
      lastUpdated: parsed.data.last_updated || '',
    };
    return entries;
  }

  public flattenDocument(doc: OkfDocument): NormalizedOkfEntry[] {
    const entries: NormalizedOkfEntry[] = [];

    for (const [areaKey, area] of Object.entries(doc.knowledge_areas) as [
      string,
      OkfKnowledgeArea,
    ][]) {
      const buckets = [
        ...area.policies,
        ...area.procedures,
        ...area.sops,
        ...area.tips,
      ];
      for (const item of buckets) {
        entries.push(
          this.buildNormalizedEntry({
            id: item.id,
            domain: areaKey,
            topic: item.topic,
            topicMy: item.topic_my,
            content: item.content,
            contentMy: item.content_my,
            tags: item.tags,
            questionVariants: item.question_variants,
            allowedRoles: item.allowed_roles,
            requiresLiveData: item.requires_live_data,
            uiRoute: item.ui_route,
          }),
        );
      }

      // OKF v1 advisory string arrays -> deterministic IDs
      const maxAdvice = Math.max(area.advice.length, area.advice_my.length);
      for (let idx = 0; idx < maxAdvice; idx++) {
        const enAdvice = area.advice[idx] || area.advice_my[idx] || '';
        if (!enAdvice) continue;
        entries.push(
          this.buildNormalizedEntry({
            id: `${areaKey}-advice-${idx}`,
            domain: areaKey,
            topic: area.title,
            topicMy: area.title_my,
            content: enAdvice,
            contentMy: area.advice_my[idx],
            tags: [areaKey, area.title],
            questionVariants: [],
            allowedRoles: ['*'],
            requiresLiveData: false,
          }),
        );
      }
    }

    for (const faq of doc.faqs) {
      entries.push(
        this.buildNormalizedEntry({
          id: faq.id,
          domain: faq.domain,
          topic: faq.question,
          topicMy: faq.question_my,
          content: faq.answer,
          contentMy: faq.answer_my,
          tags: faq.tags,
          questionVariants: [
            faq.question,
            ...(faq.question_my ? [faq.question_my] : []),
            ...faq.question_variants,
          ],
          allowedRoles: faq.allowed_roles,
          requiresLiveData: faq.requires_live_data,
          uiRoute: faq.ui_route,
        }),
      );
    }

    return entries;
  }

  private buildNormalizedEntry(input: {
    id: string;
    domain: string;
    topic: string;
    topicMy?: string;
    content: string;
    contentMy?: string;
    tags: string[];
    questionVariants: string[];
    allowedRoles: string[];
    requiresLiveData: boolean;
    uiRoute?: string;
  }): NormalizedOkfEntry {
    const normalizedHeader = this.normalizeText(
      `${input.topic} ${input.topicMy || ''}`,
    );
    const normalizedVariants = Array.from(
      new Set(
        input.questionVariants
          .map((v) => this.normalizeText(v))
          .filter((v) => v.length > 0),
      ),
    );
    const normalizedTags = Array.from(
      new Set(input.tags.map((t) => this.normalizeText(t)).filter((t) => t.length > 0)),
    );
    const headerTrigrams = this.extractTrigrams(
      `${input.topic} ${input.topicMy || ''} ${normalizedVariants.join(' ')}`,
    );

    return {
      ...input,
      contentHash: this.computeContentHash(input),
      normalizedHeader,
      normalizedVariants,
      normalizedTags,
      headerTrigrams,
    };
  }

  public isAllowedForRole(entry: NormalizedOkfEntry, userRole: string): boolean {
    if (entry.allowedRoles.includes('*')) return true;
    const roleUpper = (userRole || 'MEMBER').toUpperCase();
    return entry.allowedRoles.some((r) => r.toUpperCase() === roleUpper);
  }

  public hasUnconditionalLiveSignal(query: string): boolean {
    const normalized = query.normalize('NFC');
    return UNCONDITIONAL_LIVE_PATTERNS.some((pattern) => pattern.test(normalized));
  }

  public hasScopedCountingSignal(query: string): boolean {
    const normalized = query.normalize('NFC');
    return SCOPED_COUNT_PATTERN.test(normalized);
  }

  public scoreEntry(
    normalizedQuery: string,
    queryTrigrams: Set<string>,
    queryWords: Set<string>,
    entry: NormalizedOkfEntry,
  ): number {
    let score = 0;

    // 1. Exact or variant match (+0.70)
    const exactOrVariant = entry.normalizedVariants.some(
      (variant) =>
        normalizedQuery === variant ||
        normalizedQuery.includes(variant) ||
        (normalizedQuery.length >= 12 && variant.includes(normalizedQuery)),
    );
    if (exactOrVariant) {
      score += 0.7;
    }

    // 2. Topic phrase match (+0.35)
    const normTopic = this.normalizeText(entry.topic);
    const normTopicMy = this.normalizeText(entry.topicMy || '');
    const topicMatch =
      (normTopic.length >= 4 && normalizedQuery.includes(normTopic)) ||
      (normTopicMy.length >= 4 && normalizedQuery.includes(normTopicMy)) ||
      this.jaccardSimilarity(queryTrigrams, this.extractTrigrams(normTopic)) >= 0.75 ||
      (normTopicMy.length > 0 &&
        this.jaccardSimilarity(queryTrigrams, this.extractTrigrams(normTopicMy)) >= 0.75);
    if (topicMatch) {
      score += 0.35;
    }

    // 3. Weighted tag hits (capped at +0.45)
    let tagScore = 0;
    for (const tag of entry.normalizedTags) {
      const hit =
        normalizedQuery.includes(tag) ||
        queryWords.has(tag);
      if (hit) {
        tagScore += tag.length >= 6 ? 0.2 : 0.15;
      }
    }
    score += Math.min(0.45, tagScore);

    // 4. Trigram Jaccard similarity (0.00..0.25)
    const jaccard = this.jaccardSimilarity(queryTrigrams, entry.headerTrigrams);
    score += 0.25 * jaccard;

    return Math.min(1.0, Number(score.toFixed(4)));
  }

  public route(query: string, tenant: TenantContext): OkfRouteResult {
    const language = this.detectLanguage(query);
    const entries = this.loadAndFlattenIndex().filter((entry) =>
      this.isAllowedForRole(entry, tenant.userRole),
    );

    const normalizedQuery = this.normalizeText(query);
    const queryTrigrams = this.extractTrigrams(query);
    const queryWords = this.extractAsciiWords(query);

    const scored: OkfScoredCandidate[] = entries
      .map((entry) => ({
        entry,
        score: this.scoreEntry(normalizedQuery, queryTrigrams, queryWords, entry),
      }))
      .filter((c) => c.score > 0)
      .sort((a, b) => b.score - a.score);

    const top1 = scored[0] ?? null;
    const top2 = scored[1] ?? null;
    const topScore = top1?.score ?? 0;

    const unconditionalLive = this.hasUnconditionalLiveSignal(query);
    const scopedCount = this.hasScopedCountingSignal(query);
    const requiresLiveContext =
      unconditionalLive ||
      Boolean(top1?.entry.requiresLiveData) ||
      (scopedCount && (unconditionalLive || topScore < 0.82));

    const ambiguousCrossDomain = Boolean(
      top1 &&
        top2 &&
        top1.entry.domain !== top2.entry.domain &&
        top1.score - top2.score < 0.05,
    );

    if (requiresLiveContext) {
      return {
        decision: 'tier3_agent',
        language,
        topScore,
        requiresLiveContext: true,
        ambiguousCrossDomain,
        routeReason: unconditionalLive
          ? 'live_signal_detected'
          : top1?.entry.requiresLiveData
            ? 'okf_requires_live_data'
            : 'scoped_count_low_confidence',
        matchedEntry: top1?.entry ?? null,
        topCandidates: scored.slice(0, 2),
      };
    }

    if (topScore >= 0.82 && !ambiguousCrossDomain && top1) {
      return {
        decision: 'tier1_okf',
        language,
        topScore,
        requiresLiveContext: false,
        ambiguousCrossDomain: false,
        routeReason: 'deterministic_okf_match',
        matchedEntry: top1.entry,
        topCandidates: scored.slice(0, 2),
      };
    }

    return {
      decision: 'tier2_rag',
      language,
      topScore,
      requiresLiveContext: false,
      ambiguousCrossDomain,
      routeReason: ambiguousCrossDomain
        ? 'ambiguous_cross_domain_okf'
        : topScore >= 0.4
          ? 'partial_okf_seeded_rag'
          : 'no_okf_match_hybrid_rag',
      matchedEntry: top1?.entry ?? null,
      topCandidates: scored.slice(0, 2),
    };
  }

  public getLocalizedReply(entry: NormalizedOkfEntry, language: 'en' | 'my'): string {
    const title = language === 'my' && entry.topicMy ? entry.topicMy : entry.topic;
    const body = language === 'my' && entry.contentMy ? entry.contentMy : entry.content;
    return `### ${title}\n\n${body}`;
  }

  public getOfflineFallbackMessage(
    language: 'en' | 'my',
    topEntry: NormalizedOkfEntry | null,
  ): string {
    if (topEntry) {
      const reply = this.getLocalizedReply(topEntry, language);
      const notice =
        language === 'my'
          ? '\n\n> *မှတ်ချက်: AI ဝန်ဆောင်မှု ယာယီချိတ်ဆက်မရသဖြင့် Local OKF Knowledge မှ အနီးစပ်ဆုံး အဖြေကို ပြသပေးထားပါသည်။*'
          : '\n\n> *Note: Cloud AI is temporarily unavailable; showing the closest verified guidance from local OKF knowledge.*';
      return `${reply}${notice}`;
    }

    return language === 'my'
      ? 'Cloud AI ဝန်ဆောင်မှု ယာယီချိတ်ဆက်မရသဖြင့် ကျေးဇူးပြု၍ ခဏအကြာတွင် ပြန်လည်ကြိုးစားပါ သို့မဟုတ် Knowledge Base / Support Ticket စာမျက်နှာကို အသုံးပြုပါ။'
      : 'Cloud AI is temporarily unavailable. Please try again shortly, or browse the Knowledge Base and Support pages for verified internal policies.';
  }
}
