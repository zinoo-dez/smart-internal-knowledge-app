# Post 28: Testing Pyramid — Vitest Unit, Red-Team Security, Supertest & Playwright E2E

> **Level:** 🔴 Expert & Production Ops | **Category:** Quality Assurance & Automated Testing  
> **Primary Files:** `apps/api/vitest.config.ts`, `apps/api/src/test/http-integration.spec.ts`, `apps/api/src/test/main-features.integration.spec.ts`, `apps/api/src/modules/auth/guards/security-redteam.spec.ts`, `apps/web/vitest.config.ts`, `apps/web/e2e/knowledge-assistant.spec.ts`

---

## ၁။ ဘာလဲ & ဘယ်လိုစတင်တည်ဆောက်ထားလဲ (What & How It Was Built)

VeriKnow တွင် Code Refactoring ပြုလုပ်တိုင်း Regressions မဖြစ်စေရန် **4-Layer Testing Pyramid** ကို တည်ဆောက်ထားပါသည်-

1. **Layer 1 — Unit Tests (Vitest + Testing Library / jsdom)**:
   - **API**: Service တိုင်းတွင် `.spec.ts` တွဲလျက်ရှိသည် (`text-chunker.spec.ts`, `data-sanitizer.service.spec.ts`, `hybrid-search.service.spec.ts`, `rerank.service.spec.ts`, `semantic-cache.service.spec.ts`, `model-router.service.spec.ts`, `grounding-evaluator.service.spec.ts`, `mcp.service.spec.ts`, `search.controller.spec.ts`, `mcp.controller.spec.ts`)။
   - **Web**: `api-client.spec.tsx`, `sse-parser.spec.ts`, `chat-message-list.spec.tsx`, `chat-omnibox.spec.tsx`, `citation-drawer.spec.tsx`, `app-shell.spec.tsx`, `language-switcher.spec.tsx`, `landing-content.spec.ts`။
2. **Layer 2 — Adversarial Red-Team Security Tests**:
   - `security-redteam.spec.ts`, `throttler.spec.ts`, `clerk-auth.guard.spec.ts`, `roles.guard.spec.ts` တို့ဖြင့် Cross-Tenant IDOR, Role Spoofing, `ValidationPipe` Mass Assignment, SSRF Bypass နှင့် Rate Limiting Metadata တို့ကို စစ်ဆေးသည်။
3. **Layer 3 — HTTP Integration Tests (Supertest + Full NestJS `ValidationPipe`)**:
   - `apps/api/src/test/http-integration.spec.ts` နှင့် `main-features.integration.spec.ts` တို့တွင် Real `INestApplication` ကို Boot တက်ပြီး `POST /api/auth/demo-session`, `POST /api/chat/stream`, `POST /api/documents`, `POST /api/mcp/...` Endpoints များ၏ HTTP Status Codes, Validation Rejections နှင့် Auth Guards များကို Supertest ဖြင့် စမ်းသပ်သည်။
4. **Layer 4 — End-to-End Browser Journeys (Playwright)**:
   - `apps/web/e2e/knowledge-assistant.spec.ts` ဖြင့် Landing Page SSR & EN/MY Toggle, `/chat` Omnibox + Citation `<dialog>` Modal + Escape Handling, Mobile `375x812` Zero Horizontal Overflow နှင့် `/admin/*` Pages များကို Real Chromium Browser တွင် စစ်ဆေးသည်။

---

## ၂။ ဘာကြောင့် ဒီ Technology / Pattern ကို ရွေးချယ်သုံးထားတာလဲ (Why Chosen & Design Rationale)

1. **Vitest (API + Web) vs Jest:**
   - Jest ထက် TypeScript ESM/CommonJS Config ပိုမိုရှင်းလင်းပြီး Execution Speed ၃-၅ ဆ ပိုမြန်သည်။ Next.js + NestJS နှစ်ခုလုံးတွင် Test Runner တစ်မျိုးတည်း (`vitest`) ကို တူညီစွာ သုံးနိုင်သည်။
2. **Mock-First Offline Unit Tests (`NODE_ENV=test`):**
   - Unit & Supertest Tests များ Run ရန် External Gemini API Key သို့မဟုတ် Running PostgreSQL/Redis Container မလိုအပ်စေရန် Service Layer များတွင် Clean DI Mocks နှင့် Deterministic Offline Guards များ ထည့်သွင်းထားသဖြင့် GitHub Actions CI တွင် စက္ကန့်ပိုင်းအတွင်း Pass ဖြစ်သည်။

---

## ၃။ အဓိက အားသာချက်များနှင့် Trade-offs (Key Advantages & Trade-offs)

- **အားသာချက်များ:**
  - Controller, Service, Security Guard, UI Component နှင့် E2E User Journey အလွှာတိုင်းတွင် Automated Coverage ရှိခြင်း။
- **Trade-offs:**
  - Supertest Integration Tests များသည် Prisma Client ကို Mock လုပ်ထားသဖြင့် Raw `pgvector` SQL Syntax မှန်ကန်မှုကို ထပ်ဆင့်စစ်ဆေးလိုပါက Local `docker compose up -d` Postgres Container နှင့် ချိတ်ဆက်ပြီး Smoke Test Run ကြည့်သင့်သည်။

---

## ၄။ Handover Tip & Verification

```bash
# API & Web Unit/Integration Tests Run ရန် (Concurrency controlled)
npm test --workspace=@knowledge/api
npm test --workspace=@knowledge/web

# Playwright E2E Tests Run ရန် (web server run နေစဉ် သို့မဟုတ် playwright webServer config ဖြင့်)
npm run test:e2e --workspace=@knowledge/web
```
