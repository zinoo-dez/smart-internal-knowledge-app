# Post 18: Cross-Encoder Re-Ranking & Myanmar-to-English Cross-Lingual Scoring

> **Level:** 🟠 Advanced | **Category:** Retrieval Precision & Cross-Lingual AI  
> **Primary Files:** `apps/api/src/modules/search/rerank.service.ts`, `apps/api/src/modules/search/rerank.service.spec.ts`

---

## ၁။ ဘာလဲ & ဘယ်လိုစတင်တည်ဆောက်ထားလဲ (What & How It Was Built)

Stage 1 (`HybridSearchService`) မှ Candidate Chunks `topK * 3` (အနည်းဆုံး 20 ခု) ကို ရရှိပြီးနောက် `RerankService.rerank()` သည် 2nd-Stage Scoring ပြုလုပ်ပြီး အကိုက်ညီဆုံး `topK` Chunks ကိုသာ LLM ထံ ပေးပို့ပါသည်။

`RerankService` တွင် **2-Tier Architecture + Strict Timeout Guard** ပါဝင်ပါသည်-
1. **Tier 1: External Multilingual Cross-Encoder (`tryExternalMultilingualRerank`)**:
   - `COHERE_API_KEY` (`rerank-v3.5`) သို့မဟုတ် `JINA_API_KEY` (`jina-reranker-v2-base-multilingual`) ပါရှိပါက `fetch` ဖြင့် ခေါ်ယူပြီး Zero Extra SDK Dependency ဖြင့် Re-rank လုပ်သည်။
   - `AbortController` Timeout Guard (`800ms` local / `1500ms` external) ကျော်လွန်ပါက Stage-1 RRF Candidates များကို ချက်ချင်း Graceful Fallback ပြန်ပေးသည်။
2. **Tier 2: Cross-Lingual-Safe Local Cross-Encoder (`executeLocalCrossLingualScoring`)**:
   - External Key မရှိသည့်အခါ အလုပ်လုပ်ပြီး Query Script နှင့် Candidate Script တို့ကို `NON_LATIN_SCRIPT_REGEX` (Myanmar `\u1000-\u109F` စသည်) ဖြင့် စစ်ဆေးသည်။
   - **Monolingual English Path**: Exact Phrase (`0.20`), Token Coverage (`0.30`), Normalized RRF (`0.30`), Title Alignment (`0.10`), Tabular/Structural Signal (`0.10`) တို့ဖြင့် တွက်ချက်ပြီး Lexical Match မရှိသော Weak Noise များကို Filter Out လုပ်သည်။
   - **Cross-Lingual / Myanmar Path (`isCrossLingualPair || queryIsNonLatin`)**: User က မြန်မာလို မေးပြီး Company Doc က English ဖြစ်နေလျှင် English Lexical Overlap မရှိသည့်အတွက် Score `0.0` မဖြစ်သွားစေရန် **Semantic Vector RRF (`0.65`) + Latin Tech Bridge Terms (`VPN`, `AWS`, `HR`) (`0.15`) + Structural Signals** ဖြင့် ထိန်းသိမ်းပေးသည်။
3. **Evaluation Metric (`calculateNDCG`)**: Retrieval Benchmarking အတွက် $DCG@k$ နှင့် $NDCG@k$ တွက်ချက်သည့် Helper ပါဝင်သည်။

---

## ၂။ ဘာကြောင့် ဒီ Technology / Pattern ကို ရွေးချယ်သုံးထားတာလဲ (Why Chosen & Design Rationale)

1. **Why 2nd-Stage Re-Ranking?**
   - Stage 1 (Bi-Encoder Embedding) သည် Query နှင့် Document ကို သီးခြားစီ Compress လုပ်ပြီး Cosine Similarity တွက်သဖြင့် Deep Token-level Interaction ကို မမြင်နိုင်ပါ။ Top-20 ကို Re-rank လုပ်ပြီး Top-4 ကိုသာ LLM ထံ ပို့ခြင်းဖြင့် Context Window Token Cost လျော့ကျပြီး Answer Accuracy တက်လာသည်။
2. **Why Cross-Lingual-Safe Local Scoring?**
   - ရိုးရိုး Local Keyword Reranker များသည် English Lexical Overlap `0` ဖြစ်နေသော `"ကုမ္ပဏီ VPN ဘယ်လိုချိတ်မလဲ?"` (Query) vs `"WireGuard Setup Guide"` (Chunk) ကို Score `0` ပေးပြီး ဖျက်ချပစ်တတ်သည်။ VeriKnow ၏ Cross-Lingual Path သည် ထို Bug ကို စနစ်တကျ ဖြေရှင်းထားသည်။

---

## ၃။ အဓိက အားသာချက်များနှင့် Trade-offs (Key Advantages & Trade-offs)

- **အားသာချက်များ:**
  - External API Key မထည့်ဘဲ Local Scoring ဖြင့် Zero-Latency + Zero-Cost အလုပ်လုပ်နိုင်ခြင်း၊ Key ထည့်လိုက်ရုံဖြင့် Cohere/Jina Multilingual Reranker သို့ Upgrade ဖြစ်သွားခြင်း။
  - Markdown Tables (`|` pipes, currency/numbers) ပါသော Policy Chunks များကို `isTabularInquiry` Detect လုပ်ပြီး ဦးစားပေး Ranking မြှင့်တင်ပေးခြင်း။
- **Trade-offs:**
  - External Reranker HTTP Call သည် `150-400ms` Latency ထပ်တိုးစေနိုင်သော်လည်း Timeout `1500ms` ဖြင့် Tail Latency (p99) မတက်အောင် ကန့်သတ်ထားသည်။

---

## ၄။ Handover Tip & Verification

```bash
# Cross-Lingual Myanmar->English Reranking, Timeout & NDCG@k Tests Run ရန်
npm test --workspace=@knowledge/api -- src/modules/search/rerank.service.spec.ts
```
