# Post 15: Next.js 15 App Router — SSR Route Groups & Edge Middleware

> **Level:** 🟡 Intermediate | **Category:** Frontend Architecture & SSR  
> **Primary Files:** `apps/web/src/middleware.ts`, `apps/web/src/app/layout.tsx`, `apps/web/src/app/(marketing)/page.tsx`, `apps/web/src/app/(marketing)/layout.tsx`, `apps/web/src/app/(app)/layout.tsx`, `apps/web/src/app/(marketing)/legal/*/page.tsx`

---

## ၁။ ဘာလဲ & ဘယ်လိုစတင်တည်ဆောက်ထားလဲ (What & How It Was Built)

Frontend (`apps/web`) ကို Next.js 15 App Router + React 19 ဖြင့် တည်ဆောက်ထားပြီး **Public Marketing Routes** နှင့် **Authenticated Workspace Routes** များကို **Route Groups** ဖြင့် ရှင်းလင်းစွာ ခွဲခြားထားပါသည်-

1. **`(marketing)` Route Group (Zero-Spinner SSR & SEO)**:
   - `/` (`page.tsx`): Async React Server Component ဖြစ်ပြီး `getServerLanguage()` ဖြင့် Server Side မှ Cookie ဖတ်ကာ `HeroSection`, `MetricsStrip`, `FeaturesSection`, `ArchitectureSection`, `UseCasesSection`, `PricingSection`, `CtaBanner` တို့ကို HTML အပြည့်အစုံ Render လုပ်ပေးသည်။ (Client-side Loading Spinner မပြဘဲ Instant First Paint & SEO Metadata ရရှိသည်)။
   - `/legal/privacy`, `/legal/terms`, `/legal/cookies`: Compliance Pages များ။
2. **`(app)` Route Group (Interactive AI Workspace)**:
   - `/chat`: Streaming AI Chat Interface
   - `/admin/documents`, `/admin/analytics`, `/admin/knowledge-gaps`, `/admin/audit-logs`, `/admin/mcp`, `/admin/billing`: Enterprise Admin Suites
   - `/docs`: Interactive Technical Documentation Viewer
3. **Edge Middleware (`src/middleware.ts`)**:
   - `createRouteMatcher(['/admin(.*)', '/chat(.*)'])` ဖြင့် Protected Routes များကို စစ်ဆေးသည်။
   - Clerk Keys များ Configure လုပ်ထားပြီး `DEMO_AUTH_ENABLED !== 'true'` ဖြစ်ပါက `await auth.protect()` ဖြင့် Edge Level တွင် တားဆီးပေးသည်။ Clerk Keys မရှိသေးသော Local/Portfolio Demo Mode တွင် `NextResponse.next()` ဖြင့် ချောမွေ့စွာ ဝင်ရောက်စမ်းသပ်နိုင်သည်။

---

## ၂။ ဘာကြောင့် ဒီ Technology / Pattern ကို ရွေးချယ်သုံးထားတာလဲ (Why Chosen & Design Rationale)

1. **`(marketing)` vs `(app)` Route Group Separation:**
   - Marketing Landing Page တွင် App Sidebar (`AppShell`) သို့မဟုတ် Heavy Clerk Client Auth Wrapper များ မလိုအပ်ပါ။ Route Groups ခွဲထားခြင်းဖြင့် Landing Page Bundle Size ကို သေးငယ်စေပြီး `/` Load Time နှင့် LCP (Largest Contentful Paint) ကို အမြန်ဆုံး ဖြစ်စေသည်။
2. **Next.js `output: 'standalone'` (`next.config.ts` & `apps/web/Dockerfile`):**
   - Docker Image Build လုပ်သည့်အခါ `node_modules` တစ်ခုလုံး မထည့်ဘဲ Standalone Trace Files များကိုသာ ယူသုံးနိုင်သဖြင့် Production Image Size ကို သိသိသာသာ လျှော့ချနိုင်သည်။

---

## ၃။ အဓိက အားသာချက်များနှင့် Trade-offs (Key Advantages & Trade-offs)

- **အားသာချက်များ:**
  - Server-side `generateMetadata()` ကြောင့် English/Myanmar ဘာသာစကားအလိုက် Page Title & Description များ SEO-friendly ဖြစ်ခြင်း။
  - Dedicated `error.tsx`, `not-found.tsx`, `(app)/loading.tsx` Boundaries များကြောင့် UI Crash ဖြစ်လျှင်ပင် User-friendly Recovery Screen ပြသနိုင်ခြင်း။
- **Trade-offs:**
  - Client Component (`'use client'`) နှင့် Server Component Boundaries များကို သတိထားရန် လိုအပ်ပြီး, Server Component ထဲတွင် `useLanguage()` Hook ကို မသုံးဘဲ `getServerLanguage()` + `LANDING_CONTENT[lang]` Pattern ကို သုံးရသည်။

---

## ၄။ Handover Tip & Verification

```bash
# Web Unit Tests (Landing Content, Layout, Components) & Typecheck Run ရန်
npm test --workspace=@knowledge/web
npm run typecheck --workspace=@knowledge/web
```
