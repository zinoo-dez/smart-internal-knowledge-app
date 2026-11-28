# Post 01: VeriKnow Project Overview & 7-Layer System Architecture

> **Level:** 🟢 Beginner | **Category:** Foundations & Architecture  
> **Primary Files:** `AGENTS.md`, `docs/ARCHITECTURE.md`, `apps/api/src/app.module.ts`, `apps/web/src/app/(marketing)/page.tsx`

---

## ၁။ ဘာလဲ & ဘယ်လိုစတင်တည်ဆောက်ထားလဲ (What & How It Was Built)

**VeriKnow (`smart-internal-knowledge-app`)** သည် ကုမ္ပဏီတွင်း စာရွက်စာတမ်းများ (PDF/Text Upload, Notion, Confluence, Slack) ကို စုစည်းပြီး ဝန်ထမ်းများ၏ မေးခွန်းများကို **တိကျသော Source Citations (`[1]`, `[2]`)** များဖြင့် ပြန်လည်ဖြေကြားပေးသည့် **Multi-Tenant B2B AI Internal Knowledge Assistant** ဖြစ်ပါသည်။

Project တစ်ခုလုံးကို **7-Layer Architecture** ဖြင့် ခွဲခြားတည်ဆောက်ထားပါသည်-

```mermaid
flowchart TB
    CLIENT["1. Client Layer: Next.js 15 Web (:3000) & Slack Bot"]
    PERIMETER["2. Security Perimeter: Nginx, Helmet, CORS, Throttler, ClerkAuthGuard"]
    APP["3. Core App Services: Chat, Documents, Search, Billing, Audit, Feedback, MCP"]
    AI["4. AI & RAG Engine: Semantic Cache -> Hybrid RRF -> Reranker -> Model Router"]
    MODELS["5. LLM Providers: Gemini 2.5 Flash (Default), Claude Sonnet 4, OpenAI GPT-4o"]
    DATA["6. Data Persistence: PostgreSQL 16 + pgvector, PgBouncer, Redis 7 + BullMQ"]
    OBS["7. Observability & Loop: LangSmith Tracing, QueryLog Metrics, Grounding Judge"]

    CLIENT --> PERIMETER --> APP --> AI --> MODELS
    APP --> DATA
    AI --> DATA
    APP --> OBS
```

Project Root တွင် Monorepo Structure ဖြင့် အဓိက Folder (၂) ခု ခွဲထားပါသည်-
- **`apps/web`**: Next.js 15 (App Router, React 19, Tailwind CSS) ဖြင့် တည်ဆောက်ထားသော Marketing Landing Page နှင့် Authenticated Workspace (`/chat`, `/admin/*`, `/docs`)
- **`apps/api`**: NestJS 12 + TypeScript API Gateway နှင့် Background BullMQ Ingestion Worker (`:4000`)
- **`packages/shared`**: Frontend နှင့် Backend နှစ်ဖက်စလုံး မျှဝေသုံးစွဲသော DTO interfaces, Enums, Billing Tier Quotas နှင့် Zod Schemas
- **`packages/database`**: Prisma 7 + `@prisma/adapter-pg` + `pgvector` HNSW/GIN SQL scripts

---

## ၂။ ဘာကြောင့် ဒီ Technology / Pattern ကို ရွေးချယ်သုံးထားတာလဲ (Why Chosen & Design Rationale)

1. **Simple Vector Search အစား Hybrid RAG (4-Stage Pipeline) ကို ရွေးချယ်ခြင်း:**
   - Pure Vector Search တစ်ခုတည်းသည် Technical Acronyms (ဥပမာ `WireGuard`, `P1 SLA`, `51820`) သို့မဟုတ် Exact Policy Codes များကို ရှာဖွေရာတွင် အားနည်းတတ်ပါသည်။
   - ထို့ကြောင့် VeriKnow တွင် **Layer 1 (Redis Semantic Cache)** $\rightarrow$ **Layer 2 (PostgreSQL Dense Vector + `tsvector` RRF Hybrid Search)** $\rightarrow$ **Layer 3 (Cross-Encoder Re-Ranker)** $\rightarrow$ **Layer 4 (Grounded LLM Generation)** ဟူ၍ အဆင့် (၄) ဆင့် တည်ဆောက်ထားခြင်း ဖြစ်ပါသည်။
2. **All-in-One Monolithic Micro-Services Modular Pattern (NestJS):**
   - Microservices (၁၀) ခုကျော် ခွဲထုတ်မည့်အစား **Modular Monolith (NestJS Modules)** အဖြစ် `AuthModule`, `DocumentsModule`, `SearchModule`, `ChatModule`, `McpModule`, `BillingModule`, `FeedbackModule`, `AuditModule` များကို `apps/api` တစ်ခုတည်းအတွင်း ရှင်းလင်းစွာ ခွဲထားပါသည်။

---

## ၃။ အဓိက အားသာချက်များနှင့် Trade-offs (Key Advantages & Trade-offs)

- **အားသာချက်များ:**
  - **Zero Hallucination Focus:** Citation `[1]`, `[2]` များနှင့် `GroundingEvaluatorService` ပါဝင်သောကြောင့် Document ထဲ မပါသောအကြောင်းအရာများကို ခန့်မှန်းမဖြေဘဲ Safe Refusal ပြုလုပ်ပြီး Support Ticket ဖွင့်ရန် လမ်းညွှန်ပေးသည်။
  - **Bilingual Enterprise Ready (EN/MY):** Myanmar Unicode (`။`, `၊`) Chunking, Myanmar Query Detection, Cross-lingual English-to-Myanmar Grounding ပါဝင်သည်။
  - **Graceful Degradation (Resilience):** Redis သို့မဟုတ် External LLM API Key မရှိသည့် Offline/Demo Environment တွင်ပင် In-Memory Fallback နှင့် Deterministic Fallback များဖြင့် App ကို Crash မဖြစ်ဘဲ စမ်းသပ်နိုင်သည်။
- **Trade-offs:**
  - Modular Monolith ဖြစ်သောကြောင့် Document Ingestion Worker Load အလွန်များလာပါက Production တွင် API Node နှင့် Worker Node ကို Process သီးခြားခွဲ Run ရန် (`IngestionQueueService` worker separation) လိုအပ်လာနိုင်သည်။

---

## ၄။ Handover Tip & Verification

Developer အသစ်တစ်ဦးအနေဖြင့် Repository တစ်ခုလုံး၏ Module Map ကို စစ်ဆေးလိုပါက အောက်ပါ File များကို ဦးစွာ ဖတ်ရှုပါ-
- Architecture Blueprint: [`docs/ARCHITECTURE.md`](../docs/ARCHITECTURE.md)
- AI & Workspace Guidelines: [`AGENTS.md`](../AGENTS.md)
- API Root Module Wiring: [`apps/api/src/app.module.ts`](../apps/api/src/app.module.ts)

```bash
# Workspace package များအားလုံး၏ build status နှင့် module wiring ကို စစ်ဆေးရန်
ls -la apps/ packages/
cat package.json
```
