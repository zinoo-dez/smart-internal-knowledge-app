import { describe, expect, it } from 'vitest';
import {
  AgentAnswerSchema,
  AgentCitationSchema,
  FaithfulnessJudgeSchema,
  MeetingActionItemSchema,
  MeetingSummarySchema,
  QueryCondensationSchema,
  QueryDecompositionSchema,
} from '@knowledge/shared';

describe('@knowledge/shared Zod Contract Schemas (Boundary & Validation Suite)', () => {
  describe('AgentAnswerSchema & AgentCitationSchema', () => {
    it('hydrates defaults cleanly for minimal grounded answers and validates full payloads', () => {
      const minimal = AgentAnswerSchema.parse({
        answer: 'Employees receive 20 days of annual leave [1].',
      });

      expect(minimal).toEqual({
        answer: 'Employees receive 20 days of annual leave [1].',
        citations: [],
        confidenceScore: 1,
        faithfulnessScore: 1,
        followUpQuestions: [],
        requiresHumanEscalation: false,
        escalationDepartment: 'NONE',
      });

      const full = AgentAnswerSchema.parse({
        answer: 'Contact HR for parental leave details [1].',
        citations: [
          {
            sourceId: 'src-1',
            documentTitle: 'HR Handbook',
            chunkId: 'chunk-1',
            snippet: 'Parental leave is 12 weeks paid.',
            relevanceScore: 0.94,
          },
        ],
        confidenceScore: 0.85,
        faithfulnessScore: 0.96,
        followUpQuestions: ['How do I apply in Workday?'],
        requiresHumanEscalation: true,
        escalationDepartment: 'HR',
      });

      expect(full.citations).toHaveLength(1);
      expect(full.escalationDepartment).toBe('HR');
    });

    it('rejects out-of-range confidence/faithfulness scores, invalid citation score, and unknown departments', () => {
      expect(
        AgentAnswerSchema.safeParse({ answer: 'ok', confidenceScore: 1.05 }).success,
      ).toBe(false);
      expect(
        AgentAnswerSchema.safeParse({ answer: 'ok', faithfulnessScore: -0.1 }).success,
      ).toBe(false);
      expect(
        AgentAnswerSchema.safeParse({ answer: 'ok', escalationDepartment: 'LEGAL_UNKNOWN' }).success,
      ).toBe(false);
      expect(
        AgentCitationSchema.safeParse({
          sourceId: '1',
          documentTitle: 'Doc',
          chunkId: 'c1',
          snippet: 'text',
          relevanceScore: 1.5,
        }).success,
      ).toBe(false);
    });
  });

  describe('FaithfulnessJudgeSchema', () => {
    it('parses valid judge verdict, trims rationale, and applies zero defaults', () => {
      const parsed = FaithfulnessJudgeSchema.parse({
        faithfulnessScore: 0.92,
        verdict: 'FAITHFUL',
        rationale: '  All claims match Source 1 verbatim.  ',
      });

      expect(parsed).toEqual({
        faithfulnessScore: 0.92,
        supportedClaims: 0,
        unsupportedClaims: 0,
        invalidCitationIndices: [],
        verdict: 'FAITHFUL',
        rationale: 'All claims match Source 1 verbatim.',
      });
    });

    it('rejects non-positive citation indices, fractional claim counts, invalid verdicts, and >400 char rationales', () => {
      expect(
        FaithfulnessJudgeSchema.safeParse({
          faithfulnessScore: 0.8,
          verdict: 'FAITHFUL',
          invalidCitationIndices: [0],
          rationale: 'Zero index invalid',
        }).success,
      ).toBe(false);

      expect(
        FaithfulnessJudgeSchema.safeParse({
          faithfulnessScore: 0.8,
          verdict: 'UNKNOWN_VERDICT',
          rationale: 'Bad verdict',
        }).success,
      ).toBe(false);

      expect(
        FaithfulnessJudgeSchema.safeParse({
          faithfulnessScore: 0.8,
          supportedClaims: 1.5,
          verdict: 'FAITHFUL',
          rationale: 'Float count',
        }).success,
      ).toBe(false);

      expect(
        FaithfulnessJudgeSchema.safeParse({
          faithfulnessScore: 0.8,
          verdict: 'FAITHFUL',
          rationale: 'x'.repeat(401),
        }).success,
      ).toBe(false);
    });
  });

  describe('MeetingSummarySchema & MeetingActionItemSchema', () => {
    it('applies default owner/priority and trims whitespace on action items and summary fields', () => {
      const item = MeetingActionItemSchema.parse({
        task: '  Rotate staging database credentials  ',
      });
      expect(item).toEqual({
        task: 'Rotate staging database credentials',
        owner: 'Unassigned',
        priority: 'MEDIUM',
      });

      const summary = MeetingSummarySchema.parse({
        title: '  Weekly Engineering Sync  ',
        executiveSummary: '  Completed pgvector HNSW migration.  ',
        actionItems: [item],
      });
      expect(summary.title).toBe('Weekly Engineering Sync');
      expect(summary.decisions).toEqual([]);
      expect(summary.openQuestions).toEqual([]);
      expect(summary.actionItems).toHaveLength(1);
    });

    it('rejects blank title, 1-char task, and invalid priority enum', () => {
      expect(
        MeetingSummarySchema.safeParse({ title: '   ', executiveSummary: 'Valid' }).success,
      ).toBe(false);
      expect(
        MeetingActionItemSchema.safeParse({ task: 'a', priority: 'HIGH' }).success,
      ).toBe(false);
      expect(
        MeetingActionItemSchema.safeParse({ task: 'Valid task', priority: 'URGENT' }).success,
      ).toBe(false);
    });
  });

  describe('QueryDecompositionSchema & QueryCondensationSchema', () => {
    it('accepts 1-3 concise decomposed queries and trimmed standalone queries', () => {
      const decomposed = QueryDecompositionSchema.parse({
        queries: ['  VPN setup guide  ', 'Annual leave policy'],
      });
      expect(decomposed.queries).toEqual(['VPN setup guide', 'Annual leave policy']);

      const condensed = QueryCondensationSchema.parse({
        standaloneQuery: '  How do I set up WireGuard VPN on macOS?  ',
      });
      expect(condensed.standaloneQuery).toBe('How do I set up WireGuard VPN on macOS?');
    });

    it('rejects empty query lists, >3 decomposed queries, and 1-char standalone queries', () => {
      expect(QueryDecompositionSchema.safeParse({ queries: [] }).success).toBe(false);
      expect(
        QueryDecompositionSchema.safeParse({ queries: ['q1', 'q2', 'q3', 'q4'] }).success,
      ).toBe(false);
      expect(
        QueryCondensationSchema.safeParse({ standaloneQuery: 'x' }).success,
      ).toBe(false);
      expect(
        QueryCondensationSchema.safeParse({ standaloneQuery: 'a'.repeat(401) }).success,
      ).toBe(false);
    });
  });
});
