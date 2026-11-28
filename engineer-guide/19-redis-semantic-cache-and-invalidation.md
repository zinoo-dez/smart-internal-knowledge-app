# Post 19: Distributed Redis Semantic Cache & ABAC-Safe Invalidation

> **Level:** 🟠 Advanced | **Category:** Cost Optimization & Caching  
> **Primary Files:** `apps/api/src/modules/search/semantic-cache.service.ts`, `apps/api/src/modules/search/semantic-cache.service.spec.ts`

---

## ၁။ ဘာလဲ & ဘယ်လိုစတင်တည်ဆောက်ထားလဲ (What & How It Was Built)

ဝန်ထမ်းများ ထပ်ခါတလဲလဲ မေးလေ့ရှိသော မေးခွန်းများ (ဥပမာ "Annual leave policy က ဘာလဲ?" နှင့် "How many annual leave days do we get?") အတွက် LLM ကို ထပ်မခေါ်ဘဲ **0-Cost / Millisecond Hit** ပြန်ပေးနိုင်ရန် `SemanticCacheService` ကို တည်ဆောက်ထားပါသည်။

### 4-Dimensional Security Partition Key
Cache Leakage လုံးဝ မဖြစ်စေရန် Entry တိုင်းကို အောက်ပါ Partition Key ဖြင့် သီးသန့်ခွဲထားသည်-
```
semcache:${organizationId}:${department}:${clearanceLevel}:${language}
```
- **Cosine Similarity Threshold**: `0.96` (`>= 0.96` ဖြစ်မှ Cache Hit ဟု သတ်မှတ်)
- **Dual-Store Architecture**: Redis List (`LPUSH` + `LTRIM 0 249` + `EXPIRE 7 days`) နှင့် In-Memory Map (`MAX_ENTRIES_PER_PARTITION = 250`) နှစ်ခုလုံးကို Support လုပ်ထားပြီး Redis Offline ဖြစ်လျှင် Local In-Memory Mode ဖြင့် ဆက်လက်အလုပ်လုပ်သည်။
- **Zero-Leakage ABAC Guardrail**: User တွင် `matterIds` သို့မဟုတ် `deniedMatterIds` (Fine-grained Legal Ethical Wall) ရှိနေပါက `hasFineGrainedMatterScope(tenant)` ဖြင့် **Shared Cache ကို လုံးဝ Bypass** လုပ်သည်။
- **Non-Blocking Cache Invalidation (`invalidate()`)**: Document အသစ်တင်ခြင်း၊ ပြင်ဆင်ခြင်း၊ ဖျက်ခြင်း ပြုလုပ်သည့်အခါ Redis ကို Lock မကျစေရန် Blocking `KEYS` Command အစား **Cursor-based `SCAN` (`COUNT 100`)** ဖြင့် သက်ဆိုင်ရာ Tenant/Department Cache များကိုသာ Evict လုပ်ပေးသည်။

---

## ၂။ ဘာကြောင့် ဒီ Technology / Pattern ကို ရွေးချယ်သုံးထားတာလဲ (Why Chosen & Design Rationale)

1. **Exact-String Cache vs Semantic Vector Cache:**
   - Exact-String Cache (`hash(query)`) သည် "Wi-Fi password?" နှင့် "What is the office wifi password?" ကို မတူဟု ယူဆပြီး Cache Miss ဖြစ်တတ်သည်။ Embedding Vector Cosine Similarity (`>= 0.96`) ဖြင့် တိုင်းတာခြင်းဖြင့် အဓိပ္ပာယ်တူ မေးခွန်းများကိုပါ Cache Hit ရရှိစေသည်။
2. **Language & Clearance Inside Partition Key:**
   - English မေးခွန်း၏ Cached Answer ကို Myanmar မေးခွန်း (သို့မဟုတ် `RESTRICTED` Clearance Answer ကို `INTERNAL` User) ထံ မှားယွင်းမပို့မိစေရန် `clearanceLevel` နှင့် `language` (`en` / `my`) ကို Partition Key ထဲတွင် မဖြစ်မနေ ထည့်သွင်းထားခြင်း ဖြစ်သည်။
3. **`SCAN` vs `KEYS`:**
   - Redis သည် Single-threaded ဖြစ်သောကြောင့် Production တွင် `KEYS semcache:*` Run ပါက Cluster တစ်ခုလုံး Freeze ဖြစ်သွားနိုင်သည်။ Non-blocking `SCAN` သည် ထို Production Outage ကို ကာကွယ်ပေးသည်။

---

## ၃။ အဓိက အားသာချက်များနှင့် Trade-offs (Key Advantages & Trade-offs)

- **အားသာချက်များ:**
  - Cache Hit ဖြစ်တိုင်း Hybrid Search DB Load + LLM Token Cost (`~$0.002/query` estimated savings) ကို 100% ချွေတာနိုင်ပြီး `getStats(orgId)` ဖြင့် Analytics Dashboard တွင် Real-time ပြသနိုင်သည်။
- **Trade-offs:**
  - Multi-turn Follow-up Queries (Conversation Context ပါသော မေးခွန်းများ) သို့မဟုတ် Live MCP Tool Calls များအတွက် Shared Semantic Cache ကို မသုံးဘဲ Direct RAG/Tools Path ကိုသာ သွားသင့်သည် (ထို Logic ကို `RagAgentService` တွင် ထိန်းချုပ်ထားသည်)။

---

## ၄။ Handover Tip & Verification

```bash
# Semantic Cache Cosine Threshold, Partition Isolation & Non-Blocking SCAN Tests Run ရန်
npm test --workspace=@knowledge/api -- src/modules/search/semantic-cache.service.spec.ts
```
