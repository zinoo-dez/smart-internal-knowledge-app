# Post 04: Local Infrastructure — Docker Compose (`pgvector`, PgBouncer & Redis)

> **Level:** 🟢 Beginner | **Category:** Infrastructure & Local Setup  
> **Primary Files:** `docker-compose.yml`, `.env.example`, `package.json`

---

## ၁။ ဘာလဲ & ဘယ်လိုစတင်တည်ဆောက်ထားလဲ (What & How It Was Built)

Local Development Environment တွင် Developer တိုင်း OS မရွေး (macOS / Linux / Windows) တစ်သမတ်တည်း Run နိုင်စေရန် Root `docker-compose.yml` ဖြင့် Infrastructure Service (၃) ခုကို Containerize လုပ်ထားပါသည်-

1. **`postgres` (`pgvector/pgvector:pg16`)**:
   - Standard PostgreSQL 16 Image မဟုတ်ဘဲ `pgvector` Extension တစ်ပါတည်း ပါဝင်သော Official Image ကို သုံးထားသည်။
   - Host Port Conflict မဖြစ်စေရန် Host `5434` $\rightarrow$ Container `5432` သို့ Map လုပ်ထားပြီး `pg_isready` Healthcheck ပါဝင်သည်။
2. **`pgbouncer` (`edoburu/pgbouncer:latest`)**:
   - Port `6432` တွင် Run နေပြီး `POOL_MODE=transaction`, `MAX_CLIENT_CONN=1000`, `DEFAULT_POOL_SIZE=25` ဖြင့် Configure လုပ်ထားသည်။
   - `depends_on: postgres (condition: service_healthy)` ဖြင့် Postgres Ready ဖြစ်မှ တက်လာစေသည်။
3. **`redis` (`redis:7-alpine`)**:
   - Port `6381` $\rightarrow$ `6379` တွင် Run ပြီး **BullMQ Ingestion Queue** နှင့် **Semantic Vector Cache** တို့အတွက် အသုံးပြုသည်။ `redis-cli ping` Healthcheck ပါဝင်သည်။

---

## ၂။ ဘာကြောင့် ဒီ Technology / Pattern ကို ရွေးချယ်သုံးထားတာလဲ (Why Chosen & Design Rationale)

1. **PostgreSQL + `pgvector` vs Dedicated Vector DB (Pinecone/Qdrant/Milvus):**
   - Dedicated Vector DB သီးခြားထားပါက Relational Data (`Organization`, `Document`, `Department`, `ethicalWallBlockedUsers`) နှင့် Vector Embedding များကြား **Distributed Sync Consistency Problem** ဖြစ်ပေါ်တတ်သည်။
   - `pgvector` ကို PostgreSQL ထဲတွင် တစ်ပါတည်း သုံးခြင်းဖြင့် ACID Transaction တစ်ခုတည်းအတွင်း SQL `WHERE organizationId = $1` ABAC Security Filter နှင့် Cosine Distance (`<=>`) ကို တိုက်ရိုက် Join ပြီး ရှာဖွေနိုင်သည်။
2. **Non-Default Host Ports (`5434`, `6381`):**
   - Developer များ၏ စက်ထဲတွင် မူလ Postgres (`5432`) သို့မဟုတ် Redis (`6379`) များ ရှိနှင့်ပြီးသား ဖြစ်တတ်သောကြောင့် Port မတိုက်စေရန် `5434` နှင့် `6381` ကို ခွဲထားခြင်း ဖြစ်သည်။
3. **PgBouncer Transaction Pooling:**
   - Serverless / High-Concurrency Environment များတွင် PostgreSQL Connection Exhaustion မဖြစ်စေရန် Connection Multiplexing ပြုလုပ်ပေးသည်။

---

## ၃။ အဓိက အားသာချက်များနှင့် Trade-offs (Key Advantages & Trade-offs)

- **အားသာချက်များ:**
  - Single-command `npm run db:up` ဖြင့် Vector DB + Queue + Pooler အားလုံး ၅ စက္ကန့်အတွင်း အသင့်ဖြစ်သည်။
  - `postgres_data` နှင့် `redis_data` Named Volumes များကြောင့် Container Restart လုပ်လည်း Data မပျောက်ပျက်ပါ။
- **Trade-offs:**
  - `pgbouncer` တွင် `POOL_MODE=transaction` သုံးထားသဖြင့် Transaction ပြင်ပ၌ Session-level Prepared Statements များကို သတိထားရမည် (`PrismaPg` Driver Adapter နှင့် Raw Parameterized Queries များက ၎င်းကို ချောမွေ့စွာ Handle လုပ်ပေးသည်)။
  - `.env` ထဲရှိ `DATABASE_URL` port (`5432` vs `5434` vs `6432`) နှင့် `REDIS_URL` port (`6379` vs `6381`) ကို `docker-compose.yml` port mapping နှင့် ကိုက်ညီအောင် ချိန်ညှိပေးရန် လိုအပ်သည်။

---

## ၄။ Handover Tip & Verification

```bash
# Container များ စတင်ပြီး Healthy status စစ်ဆေးရန်
npm run db:up
docker compose ps

# Pgvector extension & Redis connectivity စမ်းသပ်ရန်
docker exec -it knowledge_assistant_redis redis-cli ping
docker exec -it knowledge_assistant_postgres psql -U postgres -d knowledge_assistant_db -c "SELECT extname FROM pg_extension;"
```
