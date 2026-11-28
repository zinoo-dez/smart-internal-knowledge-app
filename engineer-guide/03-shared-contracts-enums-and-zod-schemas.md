# Post 03: Shared Package (`packages/shared`) — Contracts, Enums & Zod Schemas

> **Level:** 🟢 Beginner | **Category:** Type Safety & Shared Contracts  
> **Primary Files:** `packages/shared/src/index.ts`, `packages/shared/src/contracts.ts`, `packages/shared/src/enums.ts`, `packages/shared/src/types/billing.types.ts`, `packages/shared/src/schemas/*.ts`

---

## ၁။ ဘာလဲ & ဘယ်လိုစတင်တည်ဆောက်ထားလဲ (What & How It Was Built)

`packages/shared` (`@knowledge/shared`) သည် VeriKnow စနစ်တစ်ခုလုံး၏ **Single Source of Truth (SSOT)** ဖြစ်ပါသည်။ Frontend (`apps/web`) နှင့် Backend (`apps/api`) တို့ အပြန်အလှန် ဆက်သွယ်ရာတွင် အသုံးပြုသော Types များအားလုံးကို ဤ Package တွင် စုစည်းထားပါသည်-

1. **`enums.ts`**: `UserRole` (`ADMIN`, `MEMBER`), `Department` (`ALL`, `HR`, `ENGINEERING`, `OPERATIONS`, `EXECUTIVE`), `DocumentSource`, `IngestionStatus`, `ClearanceLevel` (`PUBLIC`, `INTERNAL`, `CONFIDENTIAL`, `RESTRICTED`), `McpTransport`, `McpStatus`, `AuditAction`, `AIModelProvider`, `ModelComplexityTier` စသည့် Enums များ။
2. **`contracts.ts`**:
   - Auth & ABAC: `TenantContext` (`organizationId`, `userId`, `matterIds`, `deniedMatterIds`, `clearanceLevel`)
   - RAG & Retrieval: `DocumentCitation`, `SearchQueryRequest`, `ChatCompletionRequest`, `ToolExecutionStreamEvent`
   - Enterprise Features: `AuditLogItem`, `KnowledgeGapItem`, `SlackEventPayload`, `McpServerSummary`
3. **`types/billing.types.ts`**: `SubscriptionTier` (`FREE`, `PRO`, `ENTERPRISE`) နှင့် `SUBSCRIPTION_TIERS` Quota Table (Free: 100 queries / 10 docs, Pro: 2,500 queries / 100 docs, Enterprise: 10,000 queries / 10,000 docs)။
4. **`schemas/*.ts`**: LLM Structured Outputs များကို Runtime တွင် စစ်ဆေးသည့် **Zod Schemas**:
   - `agent-answer.schema.ts` (`AgentAnswerSchema`)
   - `evaluation.schema.ts` (`FaithfulnessJudgeSchema`)
   - `rag-helper.schema.ts` (`QueryDecompositionSchema`, `QueryCondensationSchema`)
   - `meeting-summary.schema.ts` (Meeting Notes Summarizer schema)

---

## ၂။ ဘာကြောင့် ဒီ Technology / Pattern ကို ရွေးချယ်သုံးထားတာလဲ (Why Chosen & Design Rationale)

1. **Compile-Time + Runtime Validation (TypeScript + Zod):**
   - TypeScript Interfaces များသည် Compile လုပ်ပြီးနောက် JS Runtime တွင် ပျောက်ကွယ်သွားသည်။
   - AI LLM များ (Gemini/Claude/GPT-4o) ထံမှ ပြန်လာသော JSON Output များသည် Format မှားယွင်းနိုင်သဖြင့် `zod` Schema ဖြင့် `.safeParse()` / `.parse()` နှင့် LangChain `.withStructuredOutput(Schema)` တို့တွင် တိုက်ရိုက် ချိတ်ဆက်သုံးထားသည်။
2. **Quota & Pricing Alignment (`SUBSCRIPTION_TIERS`):**
   - Landing Page ရှိ Pricing Table (`apps/web`) နှင့် Backend Quota Enforcer (`BillingService`) တို့သည် `SUBSCRIPTION_TIERS` Constant တစ်ခုတည်းကိုသာ ဖတ်ရှုသောကြောင့် Marketing Copy နှင့် Backend Limit ကွဲလွဲခြင်း (Drift) မဖြစ်တော့ပါ။

---

## ၃။ အဓိက အားသာချက်များနှင့် Trade-offs (Key Advantages & Trade-offs)

- **အားသာချက်များ:**
  - Frontend နှင့် Backend ကြား API Payload Contract ကိုက်ညီမှု 100% အာမခံနိုင်ခြင်း။
  - `packages/shared` တွင် Dependency နည်းပါး (Zero Heavy Runtime Deps) သောကြောင့် Edge/Browser/Node Environments အားလုံးတွင် Import လုပ်သုံးနိုင်ခြင်း။
- **Trade-offs:**
  - `packages/shared/src/*` ကို ပြင်ဆင်ပြီးတိုင်း `npm run build --workspace=@knowledge/shared` ပြန် Run မှသာ `dist/` ထဲသို့ `.d.ts` နှင့် `.js` များ Update ဖြစ်မည်ကို Developer များ သတိပြုရမည်။

---

## ၄။ Handover Tip & Verification

```bash
# Shared package ကို build လုပ်ပြီး output declarations (.d.ts) များကို စစ်ဆေးရန်
npm run build --workspace=@knowledge/shared
ls -la packages/shared/dist/schemas/
```
