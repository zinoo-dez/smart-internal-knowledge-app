# Post 27: SaaS Billing Quotas (O(1)-RAM Aggregation) & Compliance Audit Logs

> **Level:** 🔴 Expert & Production Ops | **Category:** SaaS Governance & Compliance  
> **Primary Files:** `apps/api/src/modules/billing/billing.service.ts`, `apps/api/src/modules/billing/billing.controller.ts`, `apps/api/src/modules/audit/audit-log.service.ts`, `apps/api/src/modules/audit/audit-log.controller.ts`

---

## ၁။ ဘာလဲ & ဘယ်လိုစတင်တည်ဆောက်ထားလဲ (What & How It Was Built)

B2B SaaS Platform တစ်ခုတွင် Tenant တစ်ခုချင်းစီ၏ Monthly Consumption ကို ကန့်သတ်ထိန်းချုပ်ရန် (`BillingService`) နှင့် Security/Compliance Operations အားလုံးကို ခြေရာခံရန် (`AuditLogService`) တို့ကို တည်ဆောက်ထားပါသည်-

### 1. `BillingService` (`/api/billing`)
- **Monthly Quota Metering (`getTenantUsage`)**:
  - `@knowledge/shared` မှ `SUBSCRIPTION_TIERS` (`FREE`: 100 queries / 250k tokens / 10 docs, `PRO`: 2,500 queries / 5M tokens / 100 docs, `ENTERPRISE`: 10,000 queries / 50M tokens / 10,000 docs) ကို ဖတ်ယူသည်။
  - **O(1)-RAM Database Aggregation**: Monthly Query Logs အားလုံးကို Node.js Memory ထဲသို့ `findMany` ဆွဲထုတ်မည့်အစား PostgreSQL `queryLog.aggregate({ _count: { _all: true }, _sum: { totalTokens: true } })` ဖြင့် DB Level တွင် တိုက်ရိုက် တွက်ချက်သည်။
  - **TTL Write-Through Cache**: `Organization.subscriptionTier` Lookup ကို `60,000ms` TTL Cache ဖြင့် ထိန်းထားပြီး Strict Production တွင် DB Offline ဖြစ်ပါက `ServiceUnavailableException` (Fail-Closed Quota Check) ပြန်ပေးသည်။

### 2. `AuditLogService` (`/api/audit-logs`, Admin Only)
- **Resilient Recording (`recordEvent`)**: Document Upload/Delete, PII Redaction, Knowledge Gap Resolution, MCP Tool Execution နှင့် Canary Leak Alerts များကို `AuditLog` Table ထဲသို့ မှတ်တမ်းတင်သည်။ `try/catch` ဖြင့် Error ဖြစ်လျှင်ပင် Primary User Request မပျက်စီးအောင် ထိန်းသိမ်းထားသည်။
- **Tenant-Scoped Paginated Query + Summary Counts (`getAuditLogs`)**: `prisma.forTenant(tenant.organizationId)` ကို သုံး၍ Pagination (`maxLimit = 100`), Date Range, Action/Resource Filters, Search နှင့် `groupBy(['action'])` Summary Counts (`piiRedactions`, `documentOperations`, `governanceActions`) များကို Parallel တွက်ချက်ပေးသည်။

---

## ၂။ ဘာကြောင့် ဒီ Technology / Pattern ကို ရွေးချယ်သုံးထားတာလဲ (Why Chosen & Design Rationale)

1. **`prisma.queryLog.aggregate()` vs `findMany().reduce()`:**
   - Enterprise Tenant တစ်ခုတွင် တစ်လလျှင် Query 100,000+ ရှိလာပါက `findMany` ဖြင့် Rows 100,000 ကို Node.js Heap ထဲ ဆွဲတင်လျှင် Out-Of-Memory (OOM) Crash ဖြစ်နိုင်သည်။ DB `aggregate()` သည် Constant O(1) RAM ဖြင့် Result Integer ၂ ခုသာ ပြန်ပေးသည်။
2. **Non-Disruptive Audit Logging:**
   - Audit DB Write ခဏ Glitch ဖြစ်ရုံဖြင့် Chat Stream ရပ်မသွားစေရန် `recordEvent` ကို Resilient Catch Wrapper ဖြင့် ရေးသားထားသည်။

---

## ၃။ အဓိက အားသာချက်များနှင့် Trade-offs (Key Advantages & Trade-offs)

- **အားသာချက်များ:**
  - `/admin/billing` နှင့် `/admin/audit-logs` Dashboards များတွင် Real-time Metered Progress Bars နှင့် Filterable Security Trails များကို ချက်ချင်း ကြည့်ရှုစစ်ဆေးနိုင်ခြင်း။
- **Trade-offs:**
  - လက်ရှိ Tier Upgrade (`BillingController`) သည် Portfolio/SaaS Ready API Contract ဖြစ်ပြီး, Real Card Payments ကောက်ခံမည်ဆိုပါက Stripe Checkout + Signed Webhook (`/api/billing/webhook`) ဖြင့် `setTenantTier()` ကို Trigger လုပ်ရန် ချိတ်ဆက်ပေးရုံသာ ဖြစ်သည်။

---

## ၄။ Handover Tip & Verification

```bash
# Billing Aggregation & Audit Log Service/Controller Tests Run ရန်
npm test --workspace=@knowledge/api -- src/modules/billing/ src/modules/audit/
```
