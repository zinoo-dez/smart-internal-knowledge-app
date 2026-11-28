# Post 05: Database Layer (`packages/database`) — Prisma 7, Driver Adapter & Schema Design

> **Level:** 🟢 Beginner | **Category:** Persistence & ORM  
> **Primary Files:** `packages/database/prisma/schema.prisma`, `packages/database/src/index.ts`, `packages/database/prisma.config.ts`, `apps/api/src/modules/prisma/prisma.service.ts`

---

## ၁။ ဘာလဲ & ဘယ်လိုစတင်တည်ဆောက်ထားလဲ (What & How It Was Built)

`packages/database` (`@knowledge/database`) သည် PostgreSQL 16 + `pgvector` Database ကို Type-safe ဖြစ်စွာ ချိတ်ဆက်ပေးသည့် Layer ဖြစ်ပါသည်။

### Database Connection Architecture (`packages/database/src/index.ts`)
Prisma 7 တွင် **Driver Adapter Pattern** (`@prisma/adapter-pg` + `pg.Pool`) ကို အသုံးပြုထားပါသည်-
- `createPrismaClient()`: Dedicated `pg.Pool` (`max: DB_POOL_MAX || 20`, `idleTimeoutMillis: 30000`, `connectionTimeoutMillis: 5000`) ဖြင့် `PrismaClient` အသစ်တည်ဆောက်ပေးပြီး `$disconnect()` ခေါ်သည့်အခါ `pool.end()` ပါ အလိုအလျောက် ပိတ်ပေး (`attachPoolDisconnect`) သည်။
- `getPrismaClient()` & `prisma` Proxy: Import လုပ်ရုံဖြင့် DB Connection Pool နှစ်ထပ်မပွင့်စေရန် **Lazy Singleton Pattern** (`new Proxy`) ဖြင့် တည်ဆောက်ထားသည်။

### Core Entity Relationship (`schema.prisma`)

```mermaid
erDiagram
    Organization ||--o{ User : has
    Organization ||--o{ Document : owns
    Organization ||--o{ QueryLog : tracks
    Organization ||--o{ McpServer : configures
    Document ||--o{ DocumentChunk : splits_into
    Conversation ||--o{ ChatMessageRecord : contains
    QueryLog ||--o{ Feedback : receives
    McpServer ||--o{ McpTool : exposes
```

အဓိက Tables များ-
- `Organization` & `User`: Multi-tenant Root နှင့် Clerk Mapping (`clerkOrgId`, `clerkUserId`, `role`, `department`)
- `Document` & `DocumentChunk`: `embedding Unsupported("vector(768)")?` နှင့် `tsv Unsupported("tsvector")?` Columns များ ပါဝင်သည်။
- `QueryLog`, `Feedback`, `SupportTicket`, `AuditLog`: AI Cost/Latency/Faithfulness Metrics နှင့် Knowledge Gap Triage
- `Conversation`, `ChatMessageRecord`: Multi-turn Chat History နှင့် Citations Persistence
- `McpServer`, `McpTool`: External MCP Tool Registry (AES-256 Encrypted `envSecrets`)

---

## ၂။ ဘာကြောင့် ဒီ Technology / Pattern ကို ရွေးချယ်သုံးထားတာလဲ (Why Chosen & Design Rationale)

1. **`pg.Pool` + `@prisma/adapter-pg` (Driver Adapter):**
   - Connection Pool Size နှင့် Timeout များကို Node.js `pg` driver အဆင့်မှ တိကျစွာ ထိန်းချုပ်နိုင်ပြီး Serverless / PgBouncer Environments များနှင့် ပိုမိုသင့်တော်သည်။
2. **`Unsupported("vector(768)")` & `Unsupported("tsvector")` Columns:**
   - Prisma Schema သည် `pgvector` နှင့် `tsvector` Type များကို Native ORM Query အနေဖြင့် မသိသေးသော်လည်း Schema Migration ထဲတွင် `Unsupported(...)` ဖြင့် ထည့်သွင်းထားခြင်းဖြင့် `prisma db push` / `migrate` များတွင် Column မပျက်စီးဘဲ Safe ဖြစ်စေသည်။ (Vector Insert နှင့် Hybrid Search များကို Raw Parameterized SQL ဖြင့် တိုက်ရိုက် Run သည်)။

---

## ၃။ အဓိက အားသာချက်များနှင့် Trade-offs (Key Advantages & Trade-offs)

- **အားသာချက်များ:**
  - Lazy Proxy (`export const prisma = new Proxy(...)`) ကြောင့် Unit Tests များ သို့မဟုတ် NestJS `PrismaService` Run ချိန်တွင် Duplicate Connection Pool Leak လုံးဝ မဖြစ်ပါ။
  - `onDelete: Cascade` များ စနစ်တကျ ချိတ်ဆက်ထားသဖြင့် Document တစ်ခုဖျက်လိုက်သည်နှင့် ၎င်း၏ Vector Chunks များပါ အလိုအလျောက် ရှင်းလင်းသွားသည်။
- **Trade-offs:**
  - `DocumentChunk.embedding` နှင့် `tsv` ကို `Unsupported` Type အဖြစ် ထားရသဖြင့် ၎င်း Columns များပေါ်တွင် Query/Insert လုပ်သည့်အခါ `$queryRawUnsafe` / `$executeRawUnsafe` (Parameterized `$1, $2` placeholders) ကို ဂရုတစိုက် ရေးသားရသည်။

---

## ၄။ Handover Tip & Verification

```bash
# Prisma Client Generate & Build စစ်ဆေးရန်
npm run db:generate --workspace=@knowledge/database
npm run build --workspace=@knowledge/database
```
