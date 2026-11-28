# Post 13: Vector Embeddings & Fail-Closed Production Guardrails (`EmbeddingService`)

> **Level:** 🟡 Intermediate | **Category:** Vector Embeddings & Reliability  
> **Primary Files:** `apps/api/src/modules/documents/services/embedding.service.ts`, `apps/api/src/modules/documents/services/embedding.service.spec.ts`, `.env.example`

---

## ၁။ ဘာလဲ & ဘယ်လိုစတင်တည်ဆောက်ထားလဲ (What & How It Was Built)

`EmbeddingService` သည် User Queries (`embedText`) နှင့် Document Chunks Batch (`embedDocuments`) များကို PostgreSQL `vector(768)` Column နှင့် ကိုက်ညီသော **768-dimensional Float Vectors** များအဖြစ် ပြောင်းလဲပေးသည့် Service ဖြစ်ပါသည်။

- **Model**: `GoogleGenerativeAIEmbeddings` (`GEMINI_EMBEDDING_MODEL || 'gemini-embedding-001'`, `outputDimensionality: 768`)
- **Timeout Guardrail (`withTimeout`)**: Embedding API Call တိုင်းကို `EMBEDDING_TIMEOUT_MS || 15000` (15 seconds) Timeout Timer ဖြင့် `Promise.race()` လုပ်ထားပြီး `finally { clearTimeout(timer) }` ဖြင့် Timer Leak မဖြစ်အောင် ထိန်းချုပ်ထားသည်။
- **Strict Production Fail-Closed Guard (`isStrictProductionMode`)**:
  ```typescript
  return process.env.NODE_ENV === 'production' && process.env.ALLOW_SYNTHETIC_EMBEDDINGS !== 'true';
  ```
  Production Mode တွင် `GEMINI_API_KEY` မပါလျှင် သို့မဟုတ် Embedding API Timeout/Error ဖြစ်လျှင် **Fake/Synthetic Vector များကို DB ထဲသို့ ဘယ်တော့မှ မသွင်းဘဲ Error Throw လုပ်** သည်။ ထိုအခါ BullMQ Worker က Job ကို Retry ပြန်လုပ်ပေးနိုင်သည်။
- **Dev/Test/Demo Deterministic Fallback (`generateDeterministicVector`)**:
  - `NODE_ENV !== 'production'` သို့မဟုတ် `ALLOW_SYNTHETIC_EMBEDDINGS="true"` (Keyless Portfolio Demo) တွင် Text ကို SHA-256 Hash ဖြင့် Deterministic 768d Unit Vector ထုတ်ပေးသဖြင့် API Key မရှိဘဲ Unit/Integration Tests များ 100% Pass ဖြစ်စေသည်။

---

## ၂။ ဘာကြောင့် ဒီ Technology / Pattern ကို ရွေးချယ်သုံးထားတာလဲ (Why Chosen & Design Rationale)

1. **Silent Fallback ကို Production တွင် ပိတ်ပင်ထားခြင်း (Fail-Closed):**
   - အကယ်၍ Production တွင် Gemini API ခဏ Downtime ဖြစ်ချိန်၌ SHA-256 Synthetic Vector များဖြင့် Fallback လုပ်ပြီး `pgvector` ထဲသို့ သိမ်းလိုက်ပါက ထို Document သည် Semantic Search တွင် လုံးဝ ရှာမတွေ့နိုင်သည့် Corrupted Vector Data ဖြစ်သွားမည် ("Silent Data Poisoning")။
   - ထို့ကြောင့် Strict Production တွင် Error Throw လုပ်ပြီး BullMQ Retry Pipeline သို့ ပြန်ပို့ခြင်းကသာ Data Integrity ကို ထိန်းသိမ်းနိုင်သည်။
2. **Dimensionality Lock (`768`):**
   - `gemini-embedding-001` သည် Default 3072 dimensions ထုတ်နိုင်သော်လည်း `outputDimensionality: 768` ဖြင့် Matryoshka Truncation သတ်မှတ်ထားခြင်းကြောင့် `schema.prisma` ၏ `vector(768)` နှင့် ကိုက်ညီပြီး HNSW Memory Usage ကို ၄ ဆ သက်သာစေသည်။

---

## ၃။ အဓိက အားသာချက်များနှင့် Trade-offs (Key Advantages & Trade-offs)

- **အားသာချက်များ:**
  - Keyless CI/CD & Local Tests များအတွက် Zero Cost & Zero Network Flakiness။
  - Production တွင် Vector Poisoning မှ 100% ကာကွယ်ပေးခြင်း။
- **Trade-offs:**
  - Embedding Model Provider သို့မဟုတ် Vector Dimension (`768`) ကို နောင်တွင် ပြောင်းလဲလိုပါက ရှိပြီးသား `document_chunks` အားလုံးကို Re-embed လုပ်ပြီး `schema.prisma` နှင့် `init_vector_indexes.sql` ကိုပါ Update လုပ်ရန် လိုအပ်သည်။

---

## ၄။ Handover Tip & Verification

```bash
# Embedding Service Unit & Fail-Closed Production Tests Run ရန်
npm test --workspace=@knowledge/api -- src/modules/documents/services/embedding.service.spec.ts
```
