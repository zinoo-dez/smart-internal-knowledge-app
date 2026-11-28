# Post 30: CI/CD Pipeline, Docker Multi-Stage, Hardened Nginx/VPS & Final Handover

> **Level:** 🔴 Expert & Production Ops | **Category:** DevOps, Security Hardening & Handover  
> **Primary Files:** `.github/workflows/ci.yml`, `apps/api/Dockerfile`, `apps/web/Dockerfile`, `docker-compose.prod.yml`, `nginx/nginx.conf`, `scripts/deploy-vps.sh`, `render.yaml`, `vercel.json`, `docs/DEPLOYMENT_FREE.md`

---

## ၁။ ဘာလဲ & ဘယ်လိုစတင်တည်ဆောက်ထားလဲ (What & How It Was Built)

VeriKnow ကို Production သို့ လုံခြုံစိတ်ချစွာ Deploy လုပ်နိုင်ရန် CI Pipeline နှင့် Deployment Options (၂) မျိုး (Self-Hosted Hardened VPS Docker Stack + Free/Managed PaaS Vercel/Render) အသင့်တည်ဆောက်ထားပါသည်-

### 1. GitHub Actions CI Pipeline (`.github/workflows/ci.yml`)
`main` Branch သို့ Push / PR တိုင်းတွင် Node 22 ဖြင့် အဆင့် (၆) ဆင့် Auto-verify လုပ်သည်-
`npm ci` $\rightarrow$ `db:generate` $\rightarrow$ `turbo run lint` $\rightarrow$ `turbo run typecheck` $\rightarrow$ `turbo run test` $\rightarrow$ `npm audit --omit=dev --audit-level=critical` $\rightarrow$ `turbo run build`။

### 2. Multi-Stage Non-Root Dockerfiles & `docker-compose.prod.yml`
- **Multi-Stage Alpine (`node:22-alpine` + `dumb-init`)**: `deps` $\rightarrow$ `builder` $\rightarrow$ `runner` (API Runs as `USER node`, Web Runs as `USER nextjs` using Next.js `standalone` output)။
- **Network & Localhost Isolation (`docker-compose.prod.yml`)**:
  - `postgres`, `redis`, `api`, `web` Containers အားလုံးကို **`127.0.0.1:...` Loopback Interface** တွင်သာ Bind လုပ်ထားသဖြင့် Docker UFW Bypass Vulnerability မဖြစ်စေဘဲ `postgres` & `redis` ကို `internal: true` (`backend-network`) ထဲတွင် သီးသန့်ထားရှိသည်။
- **Hardened Nginx Reverse Proxy + Certbot (`nginx/nginx.conf` & `scripts/deploy-vps.sh`)**:
  - `server_tokens off`, `client_max_body_size 25M`, HTTP Security Headers (`nosniff`, `DENY`, `Referrer-Policy`)
  - **Stealth Rules**: `/.git`, `/.env`, `*.sql`, `*.bak`, `*.log`, `*.sh` Requests များကို `404` ပြန်ပေး (ACME `/.well-known/acme-challenge/` ကိုသာ ခွင့်ပြု)။
  - **SSE Rate Limiting**: `/api/chat/stream` (`5r/s burst=10`) နှင့် `/api/` (`20r/s burst=30`) Zones ခွဲထားပြီး **`proxy_buffering off`** ဖြင့် Real-time SSE Streaming ကို ချောမွေ့စေသည်။
  - `deploy-vps.sh`: UFW Firewall (Port 22, 80, 443 ONLY) + `.env.production` (`chmod 600`) + Let's Encrypt Certbot SSL Auto-bootstrap။

### 3. Managed Cloud Alternative (`vercel.json` + `render.yaml`)
- **Frontend**: Vercel (`npx turbo run build --filter=@knowledge/web...`, Output: `apps/web/.next`)
- **Backend**: Render (`render.yaml` Free/Pro Web Service, `preDeployCommand`: `db:migrate:deploy || db:push`, `healthCheckPath: /health`)

---

## ၂။ ဘာကြောင့် ဒီ Technology / Pattern ကို ရွေးချယ်သုံးထားတာလဲ (Why Chosen & Design Rationale)

1. **Docker `127.0.0.1` Binding + Internal Network:**
   - Docker သည် Linux `iptables` ကို တိုက်ရိုက် Modify လုပ်သဖြင့် `ports: ["5432:5432"]` ဟု ရေးမိလျှင် UFW Firewall ပိတ်ထားသည့်တိုင် DB Port သည် Public Internet သို့ ပွင့်သွားတတ်သည်။ `127.0.0.1:5432:5432` နှင့် `internal: true` network သည် ထို Critical Cloud Vulnerability ကို ပိတ်ဆို့ပေးသည်။
2. **`dumb-init` PID 1 Signal Handling:**
   - Container Stop/Rolling Update လုပ်သည့်အခါ `SIGTERM` Signal ကို Node.js ထံ မှန်ကန်စွာ ပို့ပေးမှသာ `PrismaService`, `SemanticCacheService` နှင့် `IngestionQueueService` ၏ `onModuleDestroy()` Graceful Shutdown Hooks များ အလုပ်လုပ်မည် ဖြစ်သည်။

---

## ၃။ အဓိက အားသာချက်များနှင့် Trade-offs (Key Advantages & Trade-offs)

- **အားသာချက်များ:**
  - Self-hosted VPS (Full Control, Low Fixed Cost) သို့မဟုတ် Vercel + Render (Zero Ops) နှစ်မျိုးလုံးသို့ Ready-to-Deploy ဖြစ်နေခြင်း။
  - Critical Dependency Vulnerabilities များကို `npm audit --omit=dev --audit-level=critical` ဖြင့် CI တွင် အလိုအလျောက် Gate ထားခြင်း။
- **Trade-offs:**
  - VPS Deployment တွင် Initial Certbot SSL ထုတ်ယူပြီးနောက် `nginx/nginx.conf` ရှိ HTTPS `443` Server Block ကို Uncomment လုပ်ပြီး Nginx Reload လုပ်ပေးရန် လိုအပ်သည်။

---

## ၄။ Final Day-2 Handover Verification Checklist

Project လက်လွှဲယူမည့် Engineer အနေဖြင့် အောက်ပါ Checklist ကို အဆင့်လိုက် စစ်ဆေးအတည်ပြုပါ-

- [ ] **Environment & Secrets**: `.env.example` ကို ကြည့်၍ `.env` ထဲတွင် `DATABASE_URL`, `REDIS_URL`, `GEMINI_API_KEY`, `ENCRYPTION_SECRET` (32+ chars), `CLERK_SECRET_KEY` များ မှန်ကန်ကြောင်း စစ်ဆေးပါ (`.env` ကို Git ထဲ ဘယ်တော့မှ မထည့်ပါနှင့်)။
- [ ] **Database & Vector Indexes**: `npm run db:push --workspace=@knowledge/database` နှင့် `init_vector_indexes.sql` ကို DB ပေါ်တွင် Apply လုပ်ပြီးကြောင်း စစ်ဆေးပါ။
- [ ] **Full Verification Gate**:
  ```bash
  npx turbo run lint typecheck test build --concurrency=2
  ```
- [ ] **Production Security Sanity**:
  - `NODE_ENV=production` တွင် `DEMO_AUTH_ENABLED` ကို Real SaaS ဖြစ်ပါက `"false"` ထားပါ။
  - `ALLOW_SYNTHETIC_EMBEDDINGS` ကို Real Production တွင် `"false"` ထားပါ။
  - `ALLOWED_ORIGINS` တွင် Actual Frontend Domain URL ကိုသာ သတ်မှတ်ပါ။
- [ ] **Health Check**: API `GET /health` မှ Database & Redis Connectivity `"ok"` ပြန်လာကြောင်း အတည်ပြုပါ။
