# Post 08: Authentication, RBAC & Server-Signed HMAC Demo Sessions

> **Level:** 🟡 Intermediate | **Category:** Identity, RBAC & Session Security  
> **Primary Files:** `apps/api/src/modules/auth/auth.service.ts`, `apps/api/src/modules/auth/guards/clerk-auth.guard.ts`, `apps/api/src/modules/auth/guards/roles.guard.ts`, `apps/api/src/modules/auth/decorators/roles.decorator.ts`

---

## ၁။ ဘာလဲ & ဘယ်လိုစတင်တည်ဆောက်ထားလဲ (What & How It Was Built)

VeriKnow ၏ Authentication Layer သည် B2B Enterprise Organizations များအတွက် **Clerk Auth** ကို အဓိကသုံးထားပြီး၊ Portfolio / Keyless Evaluation Environments များအတွက် **Server-Signed HMAC-SHA256 Demo Session** ကိုပါ လုံခြုံစွာ တွဲဖက်တည်ဆောက်ထားပါသည်။

`ClerkAuthGuard.canActivate()` တွင် Token စစ်ဆေးမှု အဆင့် (၃) ဆင့် ရှိပါသည်-
1. **Dev/Test Mock Header Guard (`NODE_ENV !== 'production'` ONLY)**:
   - `x-mock-user-id`, `x-mock-org-id`, `x-mock-role` headers များကို Non-Production (Vitest/Local Dev) တွင်သာ ခွင့်ပြုပြီး Production တွင် **Strictly Rejected** ဖြစ်သည်။
2. **Server-Issued Demo Bearer Token (`Bearer demo.<payload>.<signature>`)**:
   - `POST /api/auth/demo-session` မှ ထုတ်ပေးသော 24-hour TTL Token ကို `crypto.timingSafeEqual` HMAC-SHA256 ဖြင့် Verify လုပ်သည်။
   - `CLERK_SECRET_KEY` သည် `sk_live_` ဖြစ်နေပါက `DEMO_AUTH_ENABLED=true` Explicit Opt-In မရှိလျှင် Fail-Safe အနေဖြင့် အလိုအလျောက် ပိတ်သိမ်းသည်။
3. **Production Clerk JWT Verification (`@clerk/backend`)**:
   - `verifyToken(token, { secretKey })` ဖြင့် Verify လုပ်ပြီး `org_id` နှင့် `org_role === 'org:admin' ? UserRole.ADMIN : UserRole.MEMBER` ကို Extract လုပ်ကာ `AuthService.resolveTenantContext()` မှ DB ရှိ `Organization` / `User` နှင့် ချိတ်ဆက်ပေးသည်။

RBAC အတွက် `@Roles(UserRole.ADMIN)` Decorator နှင့် `RolesGuard` ကို တွဲသုံးပြီး Admin Routes (`/api/audit-logs`, `/api/mcp`, `/api/billing/upgrade`, `/api/documents` uploads) များကို ကာကွယ်ထားသည်။

---

## ၂။ ဘာကြောင့် ဒီ Technology / Pattern ကို ရွေးချယ်သုံးထားတာလဲ (Why Chosen & Design Rationale)

1. **Clerk Auth (Organizations + RBAC) vs Custom Password Auth:**
   - B2B SaaS တွင် Organization Switching, Invite Flows, SSO/SAML, MFA နှင့် JWT Rotation တို့ကို ကိုယ်တိုင်ရေးပါက Security Bug ဖြစ်နိုင်ခြေ မြင့်မားသည်။ Clerk သည် `org_id` နှင့် `org_role` ကို JWT Claim ထဲတွင် တိုက်ရိုက်ထည့်ပေးသဖြင့် Multi-Tenant Routing အတွက် အထူးအဆင်ပြေသည်။
2. **Server-Signed `demo.` Token vs Hardcoded Client Mock Headers:**
   - Client မှ `x-mock-role: ADMIN` ပေးပို့ခွင့်ပြုပါက Production တွင် Attacker က Admin Role Spoof လုပ်နိုင်သည်။
   - `AuthService.issueDemoSessionToken()` သည် Server Side Secret (`DEMO_SESSION_SECRET` / `ENCRYPTION_SECRET` / Ephemeral CSPRNG) ဖြင့် Sign လုပ်ထားသော Token ကိုသာ လက်ခံသဖြင့် Client ဘက်မှ Role/OrgId ပြောင်းလဲ၍ မရတော့ပါ။

---

## ၃။ အဓိက အားသာချက်များနှင့် Trade-offs (Key Advantages & Trade-offs)

- **အားသာချက်များ:**
  - `timingSafeEqual` Verification ကြောင့် Timing Attack မှ ကာကွယ်နိုင်ခြင်း။
  - Production Fail-Safe: `CLERK_SECRET_KEY=sk_live_...` ဖြစ်ပါက Demo Auth ကို Default ပိတ်ထားခြင်း။
- **Trade-offs:**
  - Horizontal Multi-Instance Production တွင် `DEMO_AUTH_ENABLED=true` သုံးလိုပါက Server Restart/Instance မတူချိန် Token Invalid မဖြစ်စေရန် `ENCRYPTION_SECRET` သို့မဟုတ် `DEMO_SESSION_SECRET` ကို Env ထဲတွင် မဖြစ်မနေ သတ်မှတ်ပေးရမည် (မရှိပါက In-memory `ephemeralSecret` ကို သုံးမည်)။

---

## ၄။ Handover Tip & Verification

```bash
# Auth Guard & Red-Team Security Spoofing Tests များ Run ရန်
npm test --workspace=@knowledge/api -- src/modules/auth/
```
