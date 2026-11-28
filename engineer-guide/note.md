# VeriKnow (`smart-internal-knowledge-app`) Engineering Handover Series — Beginner to Advanced (30 Posts)

> **ရည်ရွယ်ချက်:** ဤ Document Series သည် **VeriKnow** Multi-Tenant Enterprise AI Internal Knowledge Assistant Platform ကြီးတစ်ခုလုံးကို **Project Handover (လုပ်ငန်းလက်လွှဲခြင်း)** ပြုလုပ်သည့်အခါ Developer အသစ်များ Beginner Level မှ Expert / Production Operations Level အထိ အဆင့်ဆင့် လွယ်ကူစွာ နားလည်သဘောပေါက်စေရန် ပြုစုထားသော Post (၃၀) တွဲ ဖြစ်ပါသည်။

---

## 🧭 Series Roadmap & ဖတ်ရှုရမည့် အစီအစဉ်

Post တစ်ခုချင်းစီတွင် အောက်ပါ Structure (၄) ပိုင်းကို တစ်သမတ်တည်း ထည့်သွင်းရှင်းပြထားပါသည်-
1. **ဘာလဲ & ဘယ်လိုစတင်တည်ဆောက်ထားလဲ (What & How It Was Built)** — Repo ထဲရှိ အမှန်တကယ် File များ၊ Code Pattern များနှင့် Command များ
2. **ဘာကြောင့် ဒီ Technology / Pattern ကို ရွေးချယ်သုံးထားတာလဲ (Why Chosen & Design Rationale)** — တခြား Alternatives များထက် ဘာကြောင့် ပိုသင့်တော်သလဲ
3. **အဓိက အားသာချက်များနှင့် Trade-offs (Key Advantages & Trade-offs)** — လက်တွေ့ Production တွင် ရရှိမည့် အကျိုးကျေးဇူးများနှင့် သတိထားရမည့်အချက်များ
4. **Handover Tip & Verification** — Developer အသစ်များ ကိုယ်တိုင်စစ်ဆေး/စမ်းသပ်ကြည့်နိုင်သော Command များနှင့် File Path များ

---

## 🟢 Level 1: Beginner — Foundations, Monorepo & Local Setup (Posts 01–07)

Project ကို စတင်ဝင်ရောက်လာသူတိုင်း အရင်ဆုံး နားလည်ထားရမည့် Architecture အခြေခံ၊ Monorepo တည်ဆောက်ပုံ၊ Shared Contracts၊ Docker Local Environment နှင့် Database/Vector Indexes များ။

| Post | ခေါင်းစဉ် | အဓိက အကြောင်းအရာ |
| :--- | :--- | :--- |
| **01** | [01-project-overview-and-architecture.md](./01-project-overview-and-architecture.md) | VeriKnow B2B AI Knowledge Assistant မိတ်ဆက်နှင့် 7-Layer System Architecture |
| **02** | [02-monorepo-npm-workspaces-and-turborepo.md](./02-monorepo-npm-workspaces-and-turborepo.md) | Monorepo (`apps/*`, `packages/*`), `npm` Workspaces နှင့် Turborepo Pipeline တည်ဆောက်ပုံ |
| **03** | [03-shared-contracts-enums-and-zod-schemas.md](./03-shared-contracts-enums-and-zod-schemas.md) | `packages/shared`: Contracts, Enums, Billing Tiers နှင့် Zod Schemas များ ခွဲထုတ်ခြင်း |
| **04** | [04-docker-compose-pgvector-pgbouncer-redis.md](./04-docker-compose-pgvector-pgbouncer-redis.md) | Local Infrastructure: `pgvector/pgvector:pg16`, PgBouncer Connection Pooler နှင့် Redis 7 |
| **05** | [05-prisma-schema-and-driver-adapter.md](./05-prisma-schema-and-driver-adapter.md) | `packages/database`: Prisma 7, `@prisma/adapter-pg`, `pg.Pool` Lazy Singleton နှင့် Schema |
| **06** | [06-postgres-hnsw-gin-and-composite-indexes.md](./06-postgres-hnsw-gin-and-composite-indexes.md) | `init_vector_indexes.sql`: HNSW Vector Index, `tsvector` GIN Index နှင့် ABAC Indexing |
| **07** | [07-nestjs-bootstrap-and-environment-config.md](./07-nestjs-bootstrap-and-environment-config.md) | `apps/api` Bootstrap (`main.ts`, `app.module.ts`): Helmet, CORS, ValidationPipe & Throttler |

---

## 🟡 Level 2: Intermediate — Multi-Tenancy, Auth, Ingestion & Next.js UI (Posts 08–16)

Authentication နှင့် Multi-Tenant Isolation၊ Async Document Ingestion Pipeline၊ Myanmar Unicode Chunking၊ PII Redaction၊ SaaS Connectors နှင့် Next.js 15 Frontend Architecture များ။

| Post | ခေါင်းစဉ် | အဓိက အကြောင်းအရာ |
| :--- | :--- | :--- |
| **08** | [08-clerk-auth-and-hmac-demo-sessions.md](./08-clerk-auth-and-hmac-demo-sessions.md) | `ClerkAuthGuard`, `RolesGuard`, RBAC နှင့် Server-Signed HMAC-SHA256 Demo Sessions |
| **09** | [09-multi-tenancy-and-tenant-prisma-extension.md](./09-multi-tenancy-and-tenant-prisma-extension.md) | `TenantContext` နှင့် `getTenantPrisma` Extension ဖြင့် IDOR / Cross-Tenant Leakage ကာကွယ်ခြင်း |
| **10** | [10-document-ingestion-and-bullmq-hybrid-queue.md](./10-document-ingestion-and-bullmq-hybrid-queue.md) | `DocumentsService`, `IngestionQueueService` (BullMQ + Inline Fallback) နှင့် Atomic Batch Insert |
| **11** | [11-markdown-aware-and-myanmar-unicode-chunking.md](./11-markdown-aware-and-myanmar-unicode-chunking.md) | `RecursiveTextChunker` & `pdf-parse`: Table/Code Preservation နှင့် Myanmar (`။`/`၊`) Chunking |
| **12** | [12-data-sanitizer-pii-redaction-and-vault.md](./12-data-sanitizer-pii-redaction-and-vault.md) | `DataSanitizerService`: Secret Redaction နှင့် Reversible HIPAA/Legal Pseudonymization Vault |
| **13** | [13-embeddings-and-production-guardrails.md](./13-embeddings-and-production-guardrails.md) | `EmbeddingService`: Gemini 768d Embeddings, Timeout Guard နှင့် Fail-Closed Production Mode |
| **14** | [14-saas-connectors-notion-confluence-and-cron.md](./14-saas-connectors-notion-confluence-and-cron.md) | `NotionConnector`, `ConfluenceConnector`, `SlackConnector` နှင့် `SyncSchedulerService` |
| **15** | [15-nextjs-app-router-ssr-and-route-groups.md](./15-nextjs-app-router-ssr-and-route-groups.md) | Next.js 15 App Router `(marketing)` vs `(app)` Route Groups, Edge Middleware & SSR |
| **16** | [16-bilingual-i18n-api-client-and-chat-ui.md](./16-bilingual-i18n-api-client-and-chat-ui.md) | EN/MY Cookie+Context i18n, `api-client.ts` Session Deduplication နှင့် Chat UI Components |

---

## 🟠 Level 3: Advanced — Hybrid RAG, Multi-Model Routing, Prompt Security & MCP (Posts 17–24)

VeriKnow ၏ အဓိက AI Engine ဖြစ်သော Hybrid Search + RRF + ABAC Ethical Walls၊ Cross-Lingual Re-Ranking၊ Semantic Cache၊ Multi-Model Circuit Breaker၊ Prompt Injection Defense၊ SSE Streaming နှင့် MCP Tool Hub များ။

| Post | ခေါင်းစဉ် | အဓိက အကြောင်းအရာ |
| :--- | :--- | :--- |
| **17** | [17-hybrid-search-rrf-and-abac-ethical-walls.md](./17-hybrid-search-rrf-and-abac-ethical-walls.md) | `HybridSearchService`: Vector + `tsvector` RRF Fusion, Dept ACL နှင့် ABAC Ethical Walls |
| **18** | [18-cross-encoder-reranking-and-cross-lingual-scoring.md](./18-cross-encoder-reranking-and-cross-lingual-scoring.md) | `RerankService`: Cohere/Jina External Reranker + Myanmar->English Local Cross-Lingual Scoring |
| **19** | [19-redis-semantic-cache-and-invalidation.md](./19-redis-semantic-cache-and-invalidation.md) | `SemanticCacheService`: 0.96 Cosine Hit, 4D Partitioning နှင့် Non-Blocking Redis `SCAN` |
| **20** | [20-query-rewriting-condensation-and-decomposition.md](./20-query-rewriting-condensation-and-decomposition.md) | `QueryRewriterService`: Multi-Turn Condensation, Compound Decomposition & Flash-Lite Tier |
| **21** | [21-multi-model-router-circuit-breaker-and-caching.md](./21-multi-model-router-circuit-breaker-and-caching.md) | `ModelRouterService`: Complexity Routing, Half-Open Circuit Breaker & Anthropic Prompt Caching |
| **22** | [22-prompt-security-xml-isolation-and-canary-leaks.md](./22-prompt-security-xml-isolation-and-canary-leaks.md) | `PromptSecurityService`: XML Escaping, Indirect Injection Scrubbing, U-Shape Context & Canaries |
| **23** | [23-sse-streaming-rag-agent-and-follow-up-filter.md](./23-sse-streaming-rag-agent-and-follow-up-filter.md) | `RagAgentService` & `createSseLineParser`: Real-Time SSE Token Streaming & `FollowUpStreamFilter` |
| **24** | [24-mcp-integration-aes256-vault-and-ssrf-armor.md](./24-mcp-integration-aes256-vault-and-ssrf-armor.md) | `McpService` & `McpToolLoopService`: MCP Hub, AES-256-GCM Vault & DNS-Rebinding SSRF Armor |

---

## 🔴 Level 4: Expert & Production Ops — Slack Bot, Evaluation, Billing, Testing & Cloud (Posts 25–30)

Omnichannel Slack Bot Integration၊ Automated Faithfulness Evaluation (LLM-as-a-Judge)၊ Usage Billing & Audit Logs၊ Testing Pyramid၊ Load Benchmarking နှင့် Production CI/CD + Docker/Nginx/VPS/Cloud Deployment များ။

| Post | ခေါင်းစဉ် | အဓိက အကြောင်းအရာ |
| :--- | :--- | :--- |
| **25** | [25-slack-bot-events-hmac-and-block-kit.md](./25-slack-bot-events-hmac-and-block-kit.md) | `SlackEventsController` & `SlackBotService`: HMAC Replay Guard, 3s Async SLA & Block Kit |
| **26** | [26-grounding-evaluation-llm-judge-and-knowledge-gaps.md](./26-grounding-evaluation-llm-judge-and-knowledge-gaps.md) | `GroundingEvaluatorService` & `FeedbackService`: Citation Grounding, NLI Judge & Gap Triage |
| **27** | [27-billing-metering-quotas-and-audit-logs.md](./27-billing-metering-quotas-and-audit-logs.md) | `BillingService` & `AuditLogService`: O(1)-RAM Aggregation, Tier Quotas & Compliance Logs |
| **28** | [28-testing-pyramid-vitest-supertest-and-playwright.md](./28-testing-pyramid-vitest-supertest-and-playwright.md) | Testing Pyramid: Vitest Unit/Red-Team, Supertest HTTP Integration & Playwright E2E |
| **29** | [29-load-testing-k6-and-concurrency-benchmarks.md](./29-load-testing-k6-and-concurrency-benchmarks.md) | Performance Benchmarks: `benchmark-k6.js` (100 VUs + SSE) & `benchmark-concurrency.js` |
| **30** | [30-ci-cd-docker-nginx-and-production-deployment.md](./30-ci-cd-docker-nginx-and-production-deployment.md) | GitHub Actions CI, Multi-Stage Docker, Nginx/Certbot, `deploy-vps.sh`, Render/Vercel & Handover |

---

## ⚡ Quick-Start Command Reference (Day-1 Onboarding)

```bash
# 1. Dependencies သွင်းပြီး Prisma Client Auto-generate လုပ်ရန် (postinstall hook ပါပြီးသား)
npm install

# 2. Local Infrastructure (PostgreSQL 16 + pgvector, PgBouncer, Redis 7) စတင်ရန်
npm run db:up

# 3. Database Schema & HNSW/GIN Vector Indexes များ ထည့်သွင်းရန်
npm run db:push --workspace=@knowledge/database
psql "$DATABASE_URL" -f packages/database/prisma/sql/init_vector_indexes.sql

# 4. Development Servers (Next.js Web :3000 + NestJS API :4000) Run ရန်
npm run dev

# 5. Full Verification Loop (Lint, Typecheck, Unit/Integration Tests, Build)
npx turbo run lint typecheck test build --concurrency=2
```
