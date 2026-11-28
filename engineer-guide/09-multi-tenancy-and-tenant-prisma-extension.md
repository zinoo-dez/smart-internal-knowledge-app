# Post 09: Multi-Tenancy Isolation & `getTenantPrisma` Extension

> **Level:** 🟡 Intermediate | **Category:** Multi-Tenancy & IDOR Defense  
> **Primary Files:** `apps/api/src/modules/prisma/tenant-prisma.extension.ts`, `apps/api/src/modules/prisma/prisma.service.ts`, `apps/api/src/modules/auth/decorators/tenant-context.decorator.ts`, `packages/shared/src/contracts.ts`

---

## ၁။ ဘာလဲ & ဘယ်လိုစတင်တည်ဆောက်ထားလဲ (What & How It Was Built)

B2B AI SaaS တစ်ခုတွင် Company A ၏ Confidential စာရွက်စာတမ်းများ၊ Query Logs များနှင့် Audit Logs များသည် Company B ထံ လုံးဝ မပေါက်ကြားစေရန် **Logical Pooled Partitioning + Automated Query Extension** ကို တည်ဆောက်ထားပါသည်။

`apps/api/src/modules/prisma/tenant-prisma.extension.ts` တွင် `getTenantPrisma(client, organizationId)` ကို ရေးသားထားပြီး, `TENANT_SCOPED_MODELS` (၉) ခု (`Document`, `DocumentChunk`, `QueryLog`, `Feedback`, `SupportTicket`, `AuditLog`, `Conversation`, `User`, `McpServer`) အပေါ်တွင် Automatic Boundary Enforcement လုပ်ဆောင်ပါသည်-

- **Reads & Lookups** (`findMany`, `findFirst`, `findUnique`, `count`, `aggregate`, `groupBy`): `args.where` ထဲသို့ `{ organizationId }` ကို အလိုအလျောက် Merge လုပ်ပေးသည်။
- **Creates & Upserts** (`create`, `createMany`, `upsert`): `args.data` ထဲသို့ `organizationId` ကို Force Inject လုပ်ပေးသည်။
- **Updates & Deletes** (`update`, `updateMany`, `delete`, `deleteMany`): `args.where` ထဲတွင် `{ organizationId }` ကို မဖြစ်မနေ ထည့်သွင်းပေးသဖြင့် Cross-Tenant IDOR (`DELETE /api/documents/other-org-doc-id`) ကို DB Level တွင် တားဆီးပေးသည်။

Controller Layer တွင် `@CurrentTenant() tenant: TenantContext` Decorator ကို သုံး၍ `request.tenantContext` မှ Authenticated Tenant ကိုသာ ယူသုံးပြီး Request Body ထဲမှ `organizationId` ကို ဘယ်တော့မှ မယုံကြည်ပါ။

---

## ၂။ ဘာကြောင့် ဒီ Technology / Pattern ကို ရွေးချယ်သုံးထားတာလဲ (Why Chosen & Design Rationale)

1. **Prisma Client Extension (`$extends`) vs Manual `where: { organizationId }` Every Query:**
   - Developer တစ်ဦးက Query တစ်ကြောင်းတွင် `where: { organizationId }` ထည့်ရန် မေ့သွားရုံဖြင့် Data Breach ဖြစ်နိုင်သည်။
   - `prisma.forTenant(tenant.organizationId)` Extension ကို သုံးခြင်းဖြင့် Tenant Boundary သည် Centralized Infrastructure Layer တစ်ခုတည်းတွင် အမြဲ Enforced ဖြစ်နေသည်။
2. **Pooled Row-Level Partitioning vs Database-per-Tenant:**
   - SaaS Startup/Scale Phase တွင် Tenant တိုင်းအတွက် DB တစ်ခုစီ ဖွင့်ပါက Migration နှင့် Connection Pool Cost အဆမတန် မြင့်တက်သည်။ Pooled Model သည် Composite Indexes (`("organizationId", "status")`, `("organizationId", "department")`) ဖြင့် Scaling အကောင်းဆုံး ဖြစ်သည်။

---

## ၃။ အဓိက အားသာချက်များနှင့် Trade-offs (Key Advantages & Trade-offs)

- **အားသာချက်များ:**
  - IDOR (Insecure Direct Object Reference) Vulnerability များကို Architecture Level မှ ကာကွယ်ပေးခြင်း။
  - `ChatMessageRecord` ကဲ့သို့ `organizationId` Column တိုက်ရိုက်မရှိသော Child Table များကို Parent `Conversation` မှတစ်ဆင့် Transitively Scope လုပ်ထားခြင်း။
- **Trade-offs:**
  - `prisma.client.$queryRawUnsafe` (Hybrid Search SQL) နှင့် `prisma.client.$executeRawUnsafe` (Ingestion Insert) တို့သည် Prisma ORM Interceptor ကို ဖြတ်မသွားသဖြင့် Raw SQL Queries များတွင် `WHERE c."organizationId" = $2` ကို Explicit Parameterized Placeholder ဖြင့် မဖြစ်မနေ ထည့်သွင်းစစ်ဆေးရသည်။

---

## ၄။ Handover Tip & Verification

```bash
# Tenant Prisma Extension Unit & Cross-Tenant Isolation Tests များ Run ရန်
npm test --workspace=@knowledge/api -- src/modules/prisma/tenant-prisma.extension.spec.ts
```
