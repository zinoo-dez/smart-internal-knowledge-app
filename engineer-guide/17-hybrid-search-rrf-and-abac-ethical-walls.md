# Post 17: Hybrid Search (RRF Fusion), Department ACL & ABAC Ethical Walls

> **Level:** 🟠 Advanced | **Category:** Retrieval Engine & Access Control  
> **Primary Files:** `apps/api/src/modules/search/hybrid-search.service.ts`, `apps/api/src/modules/search/search.controller.ts`, `apps/api/src/modules/search/hybrid-search.service.spec.ts`

---

## ၁။ ဘာလဲ & ဘယ်လိုစတင်တည်ဆောက်ထားလဲ (What & How It Was Built)

`HybridSearchService` (`apps/api/src/modules/search/hybrid-search.service.ts`) သည် Vector Similarity တစ်ခုတည်းကို အားမကိုးဘဲ PostgreSQL Native Single-Query CTE ဖြင့် **Dense Semantic Search + Sparse Keyword Search (Reciprocal Rank Fusion)** ကို Security Filters များနှင့်အတူ ပေါင်းစပ်ရှာဖွေပေးပါသည်-

1. **CTE 1 (`vector_matches`)**: `c.embedding <=> $1::vector` (Cosine Distance via HNSW Index) ဖြင့် Top `candidateLimit` (`Math.max(topK * 3, 20)`) ကို ရှာသည်။
2. **CTE 2 (`keyword_matches`)**: `plainto_tsquery('english', $4)` နှင့် `plainto_tsquery('simple', $4)` (`tsvector` GIN Index) + `ILIKE` ဖြင့် Exact Keyword / Acronyms / Code Tokens များကို `ts_rank_cd` Rank စီသည်။
3. **RRF Fusion (`FULL OUTER JOIN`)**:
   $$\text{RRF\_Score}(d) = \frac{1}{60 + \text{vector\_rank}} + \frac{1}{60 + \text{keyword\_rank}}$$
   Vector နှင့် Keyword နှစ်ခုလုံးတွင် Top Rank ရသော Chunk သည် `2 / 61` ဖြင့် ထိပ်ဆုံးသို့ ရောက်ရှိသည်။

### Enterprise ABAC & Ethical Walls (Zero-Leakage SQL + Fallback Filtering)
Search Query တိုင်း၏ CTE နှစ်ခုလုံးတွင် အောက်ပါ 4-Layer Security Filters များကို Parameterized SQL (`$1..$12`) ဖြင့် Enforced လုပ်ထားသည်-
- **Tenant Isolation**: `c."organizationId" = $2`
- **Department ACL**: `(c.department = 'ALL' OR c.department::text = $6 OR $7 = true)` (`isAdmin` bypassed for Dept)
- **Ethical Wall Blocked Users**: `NOT (c.metadata->'ethicalWallBlockedUsers' @> $8::jsonb)` — **Admin ဖြစ်သော်လည်း Conflict-of-Interest User ID ပါလျှင် Strictly Blocked** (`checkAccess()` တွင်လည်း ထပ်တူ Enforced)
- **Matter ID & Clearance Level**: `deniedMatterIds`, `matterIds`, နှင့် `clearanceLevel` (`PUBLIC: 0`, `INTERNAL: 1`, `CONFIDENTIAL: 2`, `RESTRICTED: 3`)

---

## ၂။ ဘာကြောင့် ဒီ Technology / Pattern ကို ရွေးချယ်သုံးထားတာလဲ (Why Chosen & Design Rationale)

1. **RRF ($k = 60$) vs Raw Score Normalization:**
   - Cosine Similarity Score (`0.0..1.0`) နှင့် PostgreSQL `ts_rank_cd` (`0.01..5.0`) တို့သည် Scale မတူညီသဖြင့် တိုက်ရိုက်ပေါင်း၍ မရပါ။ Rank-based RRF သည် Scale-invariant ဖြစ်ပြီး Hybrid Fusion တွင် Industry Standard ဖြစ်သည်။
2. **Pre-Retrieval Filtering (Inside Vector/Keyword CTEs) vs Post-Filtering:**
   - အကယ်၍ Top-5 ရှာပြီးမှ JS ထဲတွင် Department/Ethical Wall ကို Post-filter လုပ်ပါက 5 ခုလုံး Unauthorized ဖြစ်နေလျှင် User ထံ Result 0 ခုသာ ပြန်ရမည် ("Post-filtering Recall Collapse")။ SQL CTE `WHERE` Clause ထဲတွင် Pre-filter လုပ်ခြင်းဖြင့် Authorized Results အပြည့်အဝ ရရှိပြီး Security Leakage လုံးဝ မဖြစ်ပါ။

---

## ၃။ အဓိက အားသာချက်များနှင့် Trade-offs (Key Advantages & Trade-offs)

- **အားသာချက်များ:**
  - Single Database Round-trip ဖြင့် Hybrid RRF + ABAC Security ပြီးမြောက်ခြင်း။
  - Embedding API ခဏ Fail ဖြစ်ပါက `catch` block ထဲတွင် Prisma `findMany` + `this.checkAccess()` Fail-Closed ABAC Fallback ဖြင့် Keyword Search ဆက်လက်အလုပ်လုပ်ပေးခြင်း။
- **Trade-offs:**
  - `HNSW` Pre-filtering (`WHERE ... ORDER BY embedding <=> $1 LIMIT $3`) တွင် Tenant တစ်ခု၌ Row အရေအတွက် နည်းနေချိန် သို့မဟုတ် Restrictive Filter များလွန်းချိန်တွင် `pgvector` Iterative Index Scan (`pgvector 0.8+`) သို့မဟုတ် `ef_search` Tuning လိုအပ်နိုင်သည်။

---

## ၄။ Handover Tip & Verification

```bash
# Hybrid Search RRF, ABAC Ethical Wall & Search Controller Security Tests Run ရန်
npm test --workspace=@knowledge/api -- src/modules/search/hybrid-search.service.spec.ts src/modules/search/search.controller.spec.ts
```
