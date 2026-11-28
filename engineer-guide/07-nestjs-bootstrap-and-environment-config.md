# Post 07: NestJS API Bootstrap & Global Security Perimeter (`main.ts` & `app.module.ts`)

> **Level:** 🟢 Beginner | **Category:** Backend Core & Security Perimeter  
> **Primary Files:** `apps/api/src/main.ts`, `apps/api/src/app.module.ts`, `apps/api/src/common/config/cors.config.ts`, `apps/api/src/common/filters/http-exception.filter.ts`

---

## ၁။ ဘာလဲ & ဘယ်လိုစတင်တည်ဆောက်ထားလဲ (What & How It Was Built)

Backend API (`apps/api`) ၏ Entrypoint ဖြစ်သော `src/main.ts` နှင့် Root Module `src/app.module.ts` တို့တွင် Production Security Layer (၅) ထပ်ကို စတင်တည်ဆောက်ထားပါသည်-

1. **Deterministic `.env` Override Loading (`main.ts`)**:
   ```typescript
   dotenv.config({ path: path.resolve(process.cwd(), '.env'), override: true });
   dotenv.config({ path: path.resolve(__dirname, '../../../.env'), override: true });
   ```
   Shell ထဲတွင် ကျန်နေတတ်သော Stale Environment Variables များထက် Project `.env` ထဲရှိ Key များက အမြဲ ဦးစားပေး အလုပ်လုပ်စေရန် `override: true` သုံးထားသည်။
2. **Raw Body Capture (`rawBody: true`)**:
   Slack Events API ၏ HMAC-SHA256 Signature Verification (`SlackBotService`) အတွက် Exact HTTP Request Body Bytes များ လိုအပ်သောကြောင့် `NestFactory.create(AppModule, { rawBody: true })` ဖွင့်ထားသည်။
3. **Security Middlewares & Pipes**:
   - `app.use(helmet())`: XSS, Clickjacking, MIME-Sniffing ကာကွယ်သော HTTP Security Headers များ။
   - `createCorsOriginValidator`: `ALLOWED_ORIGINS` whitelist ဖြင့် Strict CORS (`credentials: true`, Production တွင် Wildcard `*` ပိတ်ပင်ထား)။
   - `GlobalExceptionsFilter`: Error Response Format ကို တစ်သမတ်တည်း ဖြစ်စေပြီး Stack Trace Leak မဖြစ်အောင် ထိန်းချုပ်သည်။
   - `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })`: DTO ထဲတွင် မသတ်မှတ်ထားသော Extra Fields များ ပါလာပါက Mass Assignment Attack ကာကွယ်ရန် `400 Bad Request` ဖြင့် ချက်ချင်း ပယ်ချသည်။
4. **Global Rate Limiting (`app.module.ts`)**:
   `ThrottlerModule.forRoot([{ ttl: 60000, limit: 100 }])` နှင့် `APP_GUARD: ThrottlerGuard` ဖြင့် Endpoint အားလုံးကို Default 100 req/min ကန့်သတ်ထားပြီး `/api/chat/stream` နှင့် `/api/search` ကဲ့သို့ AI-heavy Endpoints များတွင် ပိုမိုတင်းကျပ်သော `@Throttle` limits များ ထပ်ဆင့်တပ်ဆင်ထားသည်။

---

## ၂။ ဘာကြောင့် ဒီ Technology / Pattern ကို ရွေးချယ်သုံးထားတာလဲ (Why Chosen & Design Rationale)

1. **`whitelist: true` + `forbidNonWhitelisted: true`:**
   - Client မှ `{ "role": "ADMIN", "organizationId": "other-org" }` ကဲ့သို့ မလိုလားအပ်သော Fields များ ထိုးသွင်းလာပါက Silent Ignore လုပ်မည့်အစား ချက်ချင်း Reject လုပ်ခြင်းဖြင့် Security Audit များတွင် Mass Assignment Vulnerability ကင်းရှင်းစေသည်။
2. **NestJS Modular DI Architecture:**
   - Express Raw App ထက် NestJS ကို ရွေးချယ်ခြင်းဖြင့် Guards (`ClerkAuthGuard`, `RolesGuard`), Interceptors/Filters, Class-Validator DTOs နှင့် Dependency Injection (`@Optional()` fallbacks) တို့ကို Enterprise Standard အတိုင်း Unit Test ရေးရလွယ်ကူစေသည်။

---

## ၃။ အဓိက အားသာချက်များနှင့် Trade-offs (Key Advantages & Trade-offs)

- **အားသာချက်များ:**
  - `0.0.0.0` binding (`app.listen(port, '0.0.0.0')`) ကြောင့် Docker containers နှင့် Cloud PaaS (Render) များတွင် Networking Issue မရှိဘဲ Healthcheck ချိတ်ဆက်နိုင်သည်။
  - Endpoint တိုင်းအတွက် Default Rate Limit + Strict DTO Validation အလိုအလျောက် ရရှိသည်။
- **Trade-offs:**
  - `forbidNonWhitelisted: true` ကြောင့် Frontend မှ DTO တွင် မပါသော Extra Property တစ်ခု ပေးပို့မိလျှင် 400 Error တက်မည်။ ထို့ကြောင့် `@knowledge/shared` Contracts နှင့် Backend DTOs များကို အမြဲ Sync လုပ်ထားရမည်။

---

## ၄။ Handover Tip & Verification

```bash
# API Unit & Security Guards Tests များ Run ကြည့်ရန်
npm test --workspace=@knowledge/api -- src/common/
```
