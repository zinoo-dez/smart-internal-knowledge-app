# Post 12: Data Sanitizer — Secret Redaction & Reversible HIPAA/Legal Vault

> **Level:** 🟡 Intermediate | **Category:** Data Privacy & Compliance  
> **Primary Files:** `apps/api/src/modules/documents/services/data-sanitizer.service.ts`, `apps/api/src/modules/documents/services/data-sanitizer.service.spec.ts`

---

## ၁။ ဘာလဲ & ဘယ်လိုစတင်တည်ဆောက်ထားလဲ (What & How It Was Built)

Enterprise Knowledge Base ထဲသို့ ဝန်ထမ်းများ Document Upload လုပ်ရာတွင် Secret Keys များ သို့မဟုတ် Sensitive PII များ မှားယွင်းပါဝင်လာပါက Vector Database နှင့် External LLM Providers များထံ မပေါက်ကြားစေရန် `DataSanitizerService` ကို Mode (၂) မျိုးဖြင့် တည်ဆောက်ထားပါသည်-

### Mode 1: Destructive Secret & PII Redaction (`sanitize()` / `sanitizeText()`)
Ingestion Pipeline (`IngestionProcessor`) နှင့် Context Formatting (`RagAgentService`) တို့တွင် ခေါ်ယူသုံးစွဲပြီး အောက်ပါ Patterns များကို `[REDACTED_...]` အဖြစ် အပြီးတိုင် ဖုံးအုပ်ပေးသည်-
- Private SSH/RSA/EC Keys (`-----BEGIN ... PRIVATE KEY-----`) $\rightarrow$ `[REDACTED_PRIVATE_KEY]`
- AWS Access Keys (`AKIA...`, `ASIA...`, `AROA...`, `AIDA...`) $\rightarrow$ `[REDACTED_AWS_KEY]`
- Bearer Tokens & Standalone JWTs (`eyJ...`) $\rightarrow$ `[REDACTED_JWT_TOKEN]`
- Social Security Numbers (`XXX-XX-XXXX`) & Credit Card Numbers (Visa/MC/Amex/Discover)
- Generic API Secrets (`api_key="..."`, `client_secret=...`, `password=...`)

### Mode 2: Reversible Safe Harbor Pseudonymization Vault (`pseudonymize()` & `rehydrate()`)
Healthcare (HIPAA) နှင့် Legal Use-Cases များအတွက် Raw PHI/PII များကို External LLM ထံ မပို့ဘဲ Reason လုပ်နိုင်ရန်:
1. `pseudonymize(text)` သည် SSN, Medical Record Number (`MRN`), Date of Birth (`DOB`), Named Entities (`Patient John Doe`), Email, Phone တို့ကို `<ENTITY_REF_1>`, `<MRN_REF_2>` စသည့် Token များအဖြစ် ပြောင်းလဲပြီး `vaultMap` ထဲတွင် မူရင်းတန်ဖိုးကို သိမ်းထားသည်။
2. External LLM မှ `<ENTITY_REF_1>` ဖြင့် ဖြေကြားလာသည့်အခါ Authorized Client Side တွင် `rehydrate(answer, vaultMap)` ဖြင့် မူရင်းအမည်/တန်ဖိုးများ ပြန်လည်အစားထိုးပေးသည်။

---

## ၂။ ဘာကြောင့် ဒီ Technology / Pattern ကို ရွေးချယ်သုံးထားတာလဲ (Why Chosen & Design Rationale)

1. **Pre-Embedding & Pre-Storage Sanitization:**
   - Vector Embedding တွက်ပြီးမှ Redact လုပ်ပါက Secret String ၏ Semantic/Vector Representation က DB ထဲ ကျန်နေနိုင်သည်။ Chunking & Embedding မလုပ်မီ ကြိုတင် Sanitize လုပ်ခြင်းဖြင့် DB ထဲသို့ Raw Secret လုံးဝ မရောက်တော့ပါ။
2. **Reversible Vault Pattern:**
   - Destructive Redaction (`[REDACTED]`) ချည်းသာ သုံးပါက "Patient A နှင့် Patient B နှိုင်းယှဉ်ပေးပါ" ကဲ့သို့ မေးခွန်းများတွင် LLM က လူနှစ်ဦးကို ခွဲခြားနိုင်တော့မည် မဟုတ်ပါ။ Reference Tokens (`<ENTITY_REF_1>`, `<ENTITY_REF_2>`) များဖြင့် Entity Identity ကို ထိန်းသိမ်းထားခြင်းဖြင့် Privacy နှင့် AI Reasoning Quality နှစ်ခုလုံးကို ရရှိသည်။

---

## ၃။ အဓိက အားသာချက်များနှင့် Trade-offs (Key Advantages & Trade-offs)

- **အားသာချက်များ:**
  - Zero External NLP/DLP API Latency — Pure Compiled Regex Engine ဖြစ်သဖြင့် Microseconds ပိုင်းအတွင်း စစ်ဆေးနိုင်သည်။
  - Redacted Findings များကို Audit Trail (`AuditLogService`) တွင် မှတ်တမ်းတင်နိုင်သည်။
- **Trade-offs:**
  - Regex-based ဖြစ်သောကြောင့် Unstructured Free-Text ထဲမှ Context-dependent Names (ဥပမာ "Patient/Client/Dr." Prefix မပါသော အမည်များ) ကို ဖမ်းယူရန် NER (Named Entity Recognition) Model လောက် Coverage မကျယ်ပြန့်သော်လည်း False Positive နည်းပါးပြီး Predictable ဖြစ်သည်။

---

## ၄။ Handover Tip & Verification

```bash
# Secret Redaction & Pseudonymization/Rehydration Tests များ စစ်ဆေးရန်
npm test --workspace=@knowledge/api -- src/modules/documents/services/data-sanitizer.service.spec.ts
```
