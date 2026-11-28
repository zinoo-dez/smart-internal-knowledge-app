# Post 21: Multi-Model Router, Half-Open Circuit Breaker & Prompt Caching

> **Level:** 🟠 Advanced | **Category:** LLM Reliability & FinOps  
> **Primary Files:** `apps/api/src/modules/chat/services/model-router.service.ts`, `apps/api/src/modules/chat/services/model-router.service.spec.ts`

---

## ၁။ ဘာလဲ & ဘယ်လိုစတင်တည်ဆောက်ထားလဲ (What & How It Was Built)

Single LLM Provider တစ်ခုတည်းကိုသာ မှီခိုနေပါက API Outage သို့မဟုတ် Rate Limit (429) ကြုံတွေ့ချိန်တွင် Enterprise Product တစ်ခုလုံး ရပ်တန့်သွားနိုင်ပါသည်။ `ModelRouterService` သည် **Multi-Provider Abstraction + FinOps + Resilience Engine** ဖြစ်ပါသည်-

1. **Dynamic Complexity Classification (`classifyQueryComplexity`)**:
   - Multi-part Questions (`?` $\ge$ 2 ခု), Analytical Keywords (`compare`, `architecture`, `gdpr`, `hipaa`, `compliance`, `trade-off`), သို့မဟုတ် Extended Query (`> 160 chars`) ဖြစ်ပါက **Reasoning Tier (`CLAUDE` / `claude-sonnet-4-20250514`)** သို့ Auto-Route လုပ်သည်။
   - Standard Direct Lookups များကို Ultra-Low-Latency **Flash Tier (`GEMINI` / `gemini-2.5-flash`)** သို့ Route လုပ်သည်။
2. **Stateful Half-Open Circuit Breaker (`CLOSED` $\leftrightarrow$ `OPEN` $\leftrightarrow$ `HALF_OPEN`)**:
   - Provider တစ်ခု 连续 `CIRCUIT_FAILURE_THRESHOLD` (`3`) ကြိမ် Fail (သို့မဟုတ် `20s` Timeout) ဖြစ်ပါက Circuit ကို `OPEN` ပြောင်းပြီး `60s` Cooldown (`CIRCUIT_COOLDOWN_MS`) အတွင်း ထို Provider ကို Skip ကာ နောက် Provider (`GEMINI` $\rightarrow$ `CLAUDE` $\rightarrow$ `OPENAI`) သို့ Instant Failover လုပ်သည်။
   - Cooldown ကျော်လွန်ပြီးနောက် `HALF_OPEN` Probe ၁ ကြိမ်စမ်းပြီး အောင်မြင်ပါက `CLOSED` သို့ ပြန်လည် Recovery ဖြစ်သည်။
   - Provider ၃ ခုလုံး Fail ဖြစ်သွားလျှင်ပင် `FALLBACK / deterministic-synthesizer` ဖြင့် Grounded Safe Answer ထုတ်ပေးသည်။
3. **Provider-Aligned Prompt Caching (`buildProviderSystemMessage`)**:
   - Claude တွင် `<knowledge_base_context>` ရှေ့ရှိ Static Instructions ကို `cache_control: { type: 'ephemeral' }` Block အဖြစ် ခွဲထုတ်ပေးပြီး, `extractUsageMetadata()` မှ `cache_read` Tokens များကိုပါ တိကျစွာ Track လုပ်သည်။
4. **Rolling Hourly Token Budget (`checkAndConsumeTokenBudget`)**:
   - Org/Dept အလိုက် `500,000 tokens/hour` Sliding Window Guard နှင့် Expired-entry Memory Eviction (`MAX_LEDGER_ENTRIES = 5000`) ပါဝင်သည်။

---

## ၂။ ဘာကြောင့် ဒီ Technology / Pattern ကို ရွေးချယ်သုံးထားတာလဲ (Why Chosen & Design Rationale)

1. **Half-Open Circuit Breaker vs Simple Retry Loop:**
   - Provider တစ်ခု Down နေချိန်တွင် Request တိုင်းက Timeout `20s` စောင့်ပြီးမှ Failover လုပ်နေပါက User များ 20s ကြာ နှောင့်နှေးနေမည်။ Circuit Breaker `OPEN` ဖြစ်သွားပါက Failed Provider ကို 0ms ဖြင့် ကျော်ပြီး Healthy Provider ထံ တိုက်ရိုက်ပို့နိုင်သည်။
2. **Extended Thinking Compatibility (`thinkingLevel === 'deep'`):**
   - Claude Extended Thinking ဖွင့်သည့်အခါ Anthropic API သည် `temperature < 1` ကို Reject လုပ်တတ်သဖြင့် `ModelRouterService` တွင် `isDeepThinking` ဖြစ်ပါက `temperature` ကို Omit လုပ်ပြီး `thinking: { type: 'enabled', budget_tokens: 2048 }` ထည့်ပေးခြင်းကဲ့သို့ Provider-specific Edge Cases များကိုပါ Handle လုပ်ထားသည်။

---

## ၃။ အဓိက အားသာချက်များနှင့် Trade-offs (Key Advantages & Trade-offs)

- **အားသာချက်များ:**
  - High Availability (99.9%+): Gemini Outage ဖြစ်လျှင် Claude/OpenAI သို့ Seamless Failover။
  - Anthropic Ephemeral Cache Control + Gemini/OpenAI Prefix Alignment ကြောင့် System Prompt Token Cost 80-90% အထိ လျှော့ချနိုင်ခြင်း။
- **Trade-offs:**
  - `circuitStates` နှင့် `tokenUsageLedger` တို့သည် Node Process In-Memory Map ဖြစ်သဖြင့် Multi-Replica API Pods များကြား Circuit State Share လိုပါက Redis-backed Circuit Registry သို့ ပြောင်းလဲနိုင်သည်။

---

## ၄။ Handover Tip & Verification

```bash
# Circuit Breaker State Transitions, Complexity Router & Usage Extraction Tests Run ရန်
npm test --workspace=@knowledge/api -- src/modules/chat/services/model-router.service.spec.ts
```
