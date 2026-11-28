# Post 02: Monorepo Structure — `npm` Workspaces & Turborepo Pipeline

> **Level:** 🟢 Beginner | **Category:** Monorepo & Build System  
> **Primary Files:** `package.json`, `turbo.json`, `apps/api/package.json`, `apps/web/package.json`, `packages/shared/package.json`, `packages/database/package.json`

---

## ၁။ ဘာလဲ & ဘယ်လိုစတင်တည်ဆောက်ထားလဲ (What & How It Was Built)

VeriKnow ကို **Monorepo** ပုံစံဖြင့် တည်ဆောက်ထားပြီး Root `package.json` တွင် `npm` Workspaces ကို အသုံးပြုထားပါသည်-

```json
{
  "name": "smart-internal-knowledge-app",
  "workspaces": ["apps/*", "packages/*"],
  "scripts": {
    "postinstall": "prisma generate --schema=packages/database/prisma/schema.prisma",
    "dev": "turbo run dev",
    "build": "turbo run build",
    "lint": "turbo run lint",
    "test": "turbo run test",
    "typecheck": "turbo run typecheck"
  }
}
```

### Package Dependency Graph

```mermaid
flowchart LR
    WEB["@knowledge/web (apps/web)"] --> SHARED["@knowledge/shared (packages/shared)"]
    API["@knowledge/api (apps/api)"] --> SHARED
    API --> DB["@knowledge/database (packages/database)"]
```

`turbo.json` တွင် Task Graph ကို Dependency Order အတိုင်း သတ်မှတ်ထားပါသည်-
- **`build`**: `"dependsOn": ["^build"]` ဖြစ်သောကြောင့် `apps/api` သို့မဟုတ် `apps/web` ကို Build မလုပ်မီ `@knowledge/shared` နှင့် `@knowledge/database` တို့ကို အရင် Compile လုပ်ပေးသည်။
- **`typecheck`, `lint`, `test`**: Topology (`^`) အတိုင်း Shared Packages များမှ စတင်စစ်ဆေးပြီး Cache မှတ်သားပေးသည်။
- **`dev`**: `"cache": false, "persistent": true` ဖြစ်သောကြောင့် Next.js (`:3000`) နှင့် NestJS (`:4000`) တို့ကို တစ်ပြိုင်နက် Watch Mode ဖြင့် Run ပေးသည်။

---

## ၂။ ဘာကြောင့် ဒီ Technology / Pattern ကို ရွေးချယ်သုံးထားတာလဲ (Why Chosen & Design Rationale)

1. **Single-Repo vs Multi-Repo:**
   - Frontend (`Next.js`) နှင့် Backend (`NestJS`) ကြား API Request/Response Contract များ၊ SSE Event Types များနှင့် Zod Schemas များ မကြာခဏ ပြောင်းလဲလေ့ရှိသည်။
   - Monorepo ဖြစ်သည့်အတွက် `@knowledge/shared` ထဲတွင် Type တစ်ခုပြင်လိုက်ရုံဖြင့် Frontend နှင့် Backend နှစ်ဖက်စလုံးတွင် `tsc --noEmit` ဖြင့် Type Error များကို ချက်ချင်း ဖမ်းမိနိုင်သည်။
2. **Turborepo Task Caching & Filtering:**
   - CI/CD (`.github/workflows/ci.yml`) နှင့် Cloud Deployments (`vercel.json`, `render.yaml`) များတွင် `npx turbo run build --filter=@knowledge/web...` သို့မဟုတ် `--filter=@knowledge/api...` ဖြင့် လိုအပ်သော App နှင့် ၎င်း၏ Dependencies များကိုသာ Build လုပ်နိုင်သည်။
3. **Automatic `postinstall` Prisma Generation:**
   - Developer အသစ်တစ်ဦး `npm install` ရိုက်လိုက်သည်နှင့် `prisma generate` ပါ တစ်ခါတည်း Run သွားစေရန် `postinstall` script ထည့်ထားခြင်း ဖြစ်သည်။

---

## ၃။ အဓိက အားသာချက်များနှင့် Trade-offs (Key Advantages & Trade-offs)

- **အားသာချက်များ:**
  - Atomic Commits: Shared Schema ပြောင်းလဲမှု၊ API Endpoint ပြောင်းလဲမှုနှင့် Frontend UI Update ကို PR တစ်ခုတည်းတွင် အတူတကွ Review လုပ်နိုင်သည်။
  - Build Speed: Turborepo Content-Hash Caching ကြောင့် မပြောင်းလဲသော Packages များကို ပြန် Compile လုပ်စရာမလိုဘဲ `FULL TURBO` Cache Hit ရရှိသည်။
- **Trade-offs & Host Safeguard:**
  - Monorepo တစ်ခုလုံးကို `npx turbo run test` ဖြင့် Unconstrained Parallel Run ပါက စက်၏ CPU/RAM ကို အလွန်သုံးစွဲတတ်သည်။ ထို့ကြောင့် Local စက်ပေါ်တွင် `--concurrency=2` ကန့်သတ်ပြီး Run ရန် အထူးအကြံပြုပါသည်။

---

## ၄။ Handover Tip & Verification

```bash
# Shared & Database packages များကို အရင် Build လုပ်ပြီး Monorepo တစ်ခုလုံး Typecheck စစ်ဆေးရန်
npx turbo run build --filter=@knowledge/shared --filter=@knowledge/database
npx turbo run typecheck --concurrency=2
```
