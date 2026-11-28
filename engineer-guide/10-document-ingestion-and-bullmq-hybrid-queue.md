# Post 10: Asynchronous Document Ingestion & Hybrid BullMQ Queue

> **Level:** 🟡 Intermediate | **Category:** Ingestion Pipeline & Background Workers  
> **Primary Files:** `apps/api/src/modules/documents/documents.controller.ts`, `apps/api/src/modules/documents/documents.service.ts`, `apps/api/src/modules/documents/workers/ingestion-queue.service.ts`, `apps/api/src/modules/documents/workers/ingestion.processor.ts`

---

## ၁။ ဘာလဲ & ဘယ်လိုစတင်တည်ဆောက်ထားလဲ (What & How It Was Built)

PDF ဖိုင်ကြီးများ သို့မဟုတ် Confluence/Notion စာမျက်နှာများကို Text Extraction, PII Sanitization, Chunking, Batch Embedding နှင့် Postgres Vector Insert ပြုလုပ်ခြင်းသည် စက္ကန့်ပိုင်းမှ မိနစ်ပိုင်းအထိ ကြာနိုင်သောကြောင့် HTTP Request Thread ကို Block မဖြစ်စေရန် **Asynchronous Queue Architecture** ဖြင့် တည်ဆောက်ထားပါသည်-

```mermaid
flowchart LR
    API["DocumentsController (POST /api/documents or /upload)"] --> SVC["DocumentsService (Create PENDING Record)"]
    SVC --> Q["IngestionQueueService"]
    Q -->|Redis Online| BULL["BullMQ Queue + Worker (concurrency: 3, 3x exponential backoff)"]
    Q -->|Redis Offline / Test| INLINE["setImmediate() Inline Fallback"]
    BULL --> PROC["IngestionProcessor.processDocument()"]
    INLINE --> PROC
    PROC --> DB["Atomic $transaction: Delete Old -> Batch Insert 50 chunks/query -> Mark INDEXED"]
```

### Key Implementation Details:
- **`IngestionQueueService`**:
  - `onModuleInit()` တွင် `REDIS_URL` (`upstash.io` ဖြစ်ပါက `rediss://` TLS auto-upgrade) ဖြင့် BullMQ `Queue` နှင့် `Worker` (`concurrency: 3`, `attempts: 3`, `exponential backoff: 2000ms`) ကို ချိတ်ဆက်သည်။
  - Redis မရှိသည့် Environment တွင် `setImmediate()` ဖြင့် Non-blocking Inline Background Execution သို့ အလိုအလျောက် Fallback လုပ်သည်။
- **`IngestionProcessor.processDocument()`**:
  1. Document status ကို `PROCESSING` သို့ ပြောင်းသည်။
  2. `DataSanitizerService.sanitizeText()` ဖြင့် Secrets/PII များ Redact လုပ်သည်။
  3. `RecursiveTextChunker(600, 100)` ဖြင့် Chunk ခွဲသည်။
  4. `EmbeddingService.embedDocuments()` ဖြင့် **DB Transaction ပြင်ပတွင်** Batch (50 chunks/call) Embedding တွက်သည်။
  5. Prisma `$transaction(..., { timeout: 30000 })` အတွင်း Chunk ဟောင်းများ ဖျက်ပြီး Multi-Row Parameterized `INSERT INTO document_chunks` (50 rows/batch, `embedding::vector` + `to_tsvector('simple', ...) || to_tsvector('english', ...)`) ဖြင့် သိမ်းဆည်းကာ `INDEXED` ဟု Update လုပ်သည်။

---

## ၂။ ဘာကြောင့် ဒီ Technology / Pattern ကို ရွေးချယ်သုံးထားတာလဲ (Why Chosen & Design Rationale)

1. **Embedding Network I/O ကို `$transaction` အပြင်ဘက် ထုတ်ထားခြင်း:**
   - DB Transaction ဖွင့်ထားစဉ် Gemini Embedding API ကို ခေါ်ပါက Network Delay ကြောင့် PostgreSQL Row Locks များ အချိန်ကြာမြင့်စွာ ပိတ်မိပြီး Connection Pool Exhaust ဖြစ်တတ်သည်။ Vector များ အားလုံးရပြီးမှ Atomic Transaction ဖွင့်ခြင်းဖြင့် DB Lock Time ကို Milliseconds အဆင့်သို့ လျှော့ချထားသည်။
2. **Batch Multi-Row `INSERT` (50 chunks/query) vs N+1 Single Inserts:**
   - Chunk 500 ခုပါသော PDF ကို တစ်ခုချင်း `INSERT` လုပ်ပါက Network Round-trips 500 ကြိမ် ကုန်ကျမည်။ Batch 50 ခုစီ Multi-Row Values ဖြင့် Insert လုပ်ခြင်းဖြင့် DB Round-trips ၁၀ ဆ လျော့ကျသွားသည်။

---

## ၃။ အဓိက အားသာချက်များနှင့် Trade-offs (Key Advantages & Trade-offs)

- **အားသာချက်များ:**
  - HTTP `POST /api/documents/upload` သည် `201/202` (`status: PENDING`) ကို ချက်ချင်းပြန်ပေးသဖြင့် UI Freeze မဖြစ်ခြင်း။
  - Transient Error (Gemini Rate Limit) ဖြစ်ပါက BullMQ Exponential Backoff ဖြင့် 3 ကြိမ် Auto-Retry လုပ်ပေးပြီး ကျရှုံးပါက `status: FAILED` + `errorMessage` မှတ်တမ်းတင်ပေးခြင်း။
- **Trade-offs:**
  - Inline Fallback Mode တွင် Server Process ရုတ်တရက် Restart ဖြစ်သွားပါက Queue ထဲမှ In-flight Job ပျောက်နိုင်သည်။ Production တွင် `REDIS_URL` မဖြစ်မနေ ချိတ်ဆက်သုံးသင့်သည်။

---

## ၄။ Handover Tip & Verification

```bash
# Ingestion Processor & Documents Service Unit Tests များ စစ်ဆေးရန်
npm test --workspace=@knowledge/api -- src/modules/documents/workers/ src/modules/documents/documents.service.spec.ts
```
