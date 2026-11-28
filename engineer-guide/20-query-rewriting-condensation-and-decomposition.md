# Post 20: Query Rewriting — Multi-Turn Condensation & Compound Decomposition

> **Level:** 🟠 Advanced | **Category:** Agentic Pre-Retrieval Pipeline  
> **Primary Files:** `apps/api/src/modules/chat/services/query-rewriter.service.ts`, `apps/api/src/modules/chat/services/query-rewriter.service.spec.ts`, `packages/shared/src/schemas/rag-helper.schema.ts`

---

## ၁။ ဘာလဲ & ဘယ်လိုစတင်တည်ဆောက်ထားလဲ (What & How It Was Built)

User များသည် Chat ထဲတွင် Pronoun များသုံးပြီး ဆက်မေးတတ်ကြသလို ("What is the VPN setup?" $\rightarrow$ "How do I install it on Mac?")၊ မေးခွန်းနှစ်ခုကို တစ်ပြိုင်တည်း ပေါင်းမေးတတ်ကြပါသည် ("What is our annual leave policy and how do I connect to VPN?")။ ထိုအခြေအနေများတွင် Vector Search မလွဲစေရန် `QueryRewriterService` ကို တည်ဆောက်ထားပါသည်-

1. **Multi-Turn Query Condensation (`condenseFollowUpQuery`)**:
   - `priorTurns` (နောက်ဆုံး 6 turns) နှင့် လက်ရှိမေးခွန်းကို Flash-Lite Helper Model (`resolveHelperModel()`) ထံ XML `<conversation_history>` + `<user_query>` tags များဖြင့် ပို့ပြီး `QueryCondensationSchema` (`{ standaloneQuery }`) အဖြစ် Self-Contained Search Query ထုတ်ယူသည်။
   - **Cross-Lingual Rule**: မြန်မာမေးခွန်းဖြစ်ပါက မြန်မာ Keyword များအပြင် English Technical Terms (`VPN`, `AWS`, `HR`) များပါ ထည့်ပေးရန် Prompt Rule ထည့်ထားသဖြင့် English Documentation များကိုပါ Hybrid Search က ရှာတွေ့နိုင်သည်။
2. **Compound Query Decomposition (`decomposeQuery`)**:
   - Conjunctions (`and what is`, `compare`, `နှင့်`, `ပြီးတော့`, `?` ၂ ခု+) သို့မဟုတ် Deep Research Mode ဖြစ်ပါက `QueryDecompositionSchema` (`{ queries: [...] }`, max 3 sub-queries) အဖြစ် ခွဲထုတ်ပြီး Parallel Hybrid Search Run ပေးသည်။
3. **Timeout & Offline Fallback**:
   - Helper LLM Calls များကို `HELPER_TIMEOUT_MS` (`5000ms`) ဖြင့် Bound လုပ်ထားပြီး LLM Offline ဖြစ်နေပါက Deterministic Anaphor Regex (`it`, `that`, `အဲဒါ`, `ဒါကို`) ဖြင့် Fallback Rewrite လုပ်ပေးသည်။

---

## ၂။ ဘာကြောင့် ဒီ Technology / Pattern ကို ရွေးချယ်သုံးထားတာလဲ (Why Chosen & Design Rationale)

1. **Dedicated Flash-Lite Helper Model (`gemini-2.5-flash-lite` / `gpt-4o-mini`):**
   - Query Rewriting သည် Simple Transformation Task ဖြစ်သောကြောင့် User ရွေးထားသော Heavy Reasoning Model (Claude Sonnet 4 / GPT-4o) ကို မဖြုန်းတီးဘဲ Sub-second Flash-Lite Tier ဖြင့်သာ Run ခြင်းက Latency နှင့် Cost နှစ်ခုလုံးကို ၁၀ ဆခန့် သက်သာစေသည်။
2. **Zod `.withStructuredOutput()` + Regex JSON Fallback:**
   - Structured Output Support လုပ်သော Model များတွင် Native JSON Schema Mode ကို သုံးပြီး Support မလုပ်သော Custom/Mock Models များတွင် Regex Extract + `safeParse()` ဖြင့် Clean Fallback လုပ်ထားသည်။

---

## ၃။ အဓိက အားသာချက်များနှင့် Trade-offs (Key Advantages & Trade-offs)

- **အားသာချက်များ:**
  - Multi-turn Follow-up Conversations များတွင် Retrieval Recall သိသိသာသာ မြင့်တက်လာခြင်း။
  - Simple Single-question များတွင် `shouldExpand === false` ဖြစ်သဖြင့် Decomposition LLM Call ကို Skip လုပ်ကာ Latency 0ms ထိန်းထားနိုင်ခြင်း။
- **Trade-offs:**
  - Multi-turn Conversation တွင် Helper LLM Call ၁ ကြိမ် ထပ်ပေါင်းရသဖြင့် Time-to-First-Token (TTFT) တွင် `~200-400ms` ပိုကြာနိုင်သည် (`5000ms` hard cap ဖြင့် ထိန်းထားသည်)။

---

## ၄။ Handover Tip & Verification

```bash
# Query Condensation, Decomposition & Timeout Fallback Tests Run ရန်
npm test --workspace=@knowledge/api -- src/modules/chat/services/query-rewriter.service.spec.ts
```
