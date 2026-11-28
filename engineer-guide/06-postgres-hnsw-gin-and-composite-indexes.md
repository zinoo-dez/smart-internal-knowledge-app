# Post 06: PostgreSQL Production Indexes — HNSW Vector, `tsvector` GIN & ABAC JSONB

> **Level:** 🟢 Beginner | **Category:** Database Performance & Indexing  
> **Primary Files:** `packages/database/prisma/sql/init_vector_indexes.sql`, `packages/database/prisma/schema.prisma`

---

## ၁။ ဘာလဲ & ဘယ်လိုစတင်တည်ဆောက်ထားလဲ (What & How It Was Built)

Prisma Schema ၏ `@@index` တစ်ခုတည်းဖြင့် Vector Search နှင့် Full-Text Search Indexes များကို ဖန်တီး၍ မရသောကြောင့် `packages/database/prisma/sql/init_vector_indexes.sql` တွင် Production Indexes (၆) ခုကို သီးသန့် SQL ဖြင့် သတ်မှတ်ထားပါသည်-

1. **HNSW Vector Index (`idx_document_chunks_embedding_hnsw`)**:
   ```sql
   CREATE INDEX IF NOT EXISTS idx_document_chunks_embedding_hnsw
   ON document_chunks
   USING hnsw (embedding vector_cosine_ops)
   WITH (m = 16, ef_construction = 64);
   ```
   Gemini `768d` Embedding Vectors များကို Cosine Distance (`<=>`) ဖြင့် Milliseconds ပိုင်းအတွင်း Approximate Nearest Neighbor (ANN) ရှာဖွေပေးသည်။
2. **Full-Text Search GIN Index (`idx_document_chunks_tsv`)**:
   `USING gin (tsv)` ဖြင့် English နှင့် Simple (Multilingual/Code) Tokenizers နှစ်မျိုးပေါင်းထားသော Keyword Search ကို မြန်ဆန်စေသည်။
3. **Multi-Tenant Composite B-Tree Indexes**:
   - `idx_chunks_org_doc` ON `document_chunks ("organizationId", "documentId")`
   - `idx_chunks_org_dept` ON `document_chunks ("organizationId", department)`
   - `idx_query_logs_org_created` ON `query_logs ("organizationId", "createdAt" DESC)`
4. **ABAC Ethical Wall JSONB Index (`idx_document_chunks_metadata_gin`)**:
   `USING gin (metadata jsonb_path_ops)` ဖြင့် `ethicalWallBlockedUsers` JSON Containment (`@>`) Query များကို Index Scan ဖြစ်စေသည်။

---

## ၂။ ဘာကြောင့် ဒီ Technology / Pattern ကို ရွေးချယ်သုံးထားတာလဲ (Why Chosen & Design Rationale)

1. **HNSW vs IVFFlat:**
   - **IVFFlat** Index သည် Data အလုံအလောက် မရှိသေးခင် (Empty Table) တွင် Index ဆောက်ပါက Clustering Quality ကျဆင်းပြီး Training Step လိုအပ်သည်။
   - **HNSW (`m = 16, ef_construction = 64`)** သည် Empty Table တွင် ကြိုတင်တည်ဆောက်ထားနိုင်ပြီး Dynamic Inserts များ ထပ်တိုးလာချိန်တွင်ပင် High Recall (>95%) နှင့် Sub-10ms Query Latency ကို ထိန်းသိမ်းနိုင်သည်။
2. **`jsonb_path_ops` Operator Class:**
   - Default JSONB GIN index ထက် Index Size ပိုသေးပြီး `@>` Containment Queries (`c.metadata->'ethicalWallBlockedUsers' @> $8::jsonb`) များတွင် ပိုမိုမြန်ဆန်သည်။

---

## ၃။ အဓိက အားသာချက်များနှင့် Trade-offs (Key Advantages & Trade-offs)

- **အားသာချက်များ:**
  - Tenant Data များ သိန်း/သန်းချီ တိုးလာသည့်တိုင် Sequential Table Scan မဖြစ်ဘဲ Index-Only / Bitmap Index Scan များဖြင့် Low Latency ထိန်းထားနိုင်သည်။
- **Trade-offs:**
  - HNSW Index သည် Memory (RAM) ကို IVFFlat ထက် ပိုမိုအသုံးပြုပြီး Write/Ingestion Time တွင် Index Graph Update လုပ်ရသဖြင့် CPU အနည်းငယ် ပိုကုန်ကျသည်။ (ထို့ကြောင့် `IngestionProcessor` တွင် Batch Insert 50 chunks/query ဖြင့် Optimize လုပ်ထားသည်)။

---

## ၄။ Handover Tip & Verification

DB Schema Push လုပ်ပြီးတိုင်း ဤ SQL ဖိုင်ကို Apply လုပ်ထားကြောင်း သေချာစစ်ဆေးပါ-
```bash
psql "$DATABASE_URL" -f packages/database/prisma/sql/init_vector_indexes.sql
psql "$DATABASE_URL" -c "\di idx_document_chunks*"
```
