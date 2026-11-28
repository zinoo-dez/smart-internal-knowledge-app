# Post 25: Omnichannel Slack Bot — HMAC Replay Guard, 3s Async SLA & Block Kit

> **Level:** 🔴 Expert & Production Ops | **Category:** Omnichannel Integrations  
> **Primary Files:** `apps/api/src/modules/documents/connectors/slack-events.controller.ts`, `apps/api/src/modules/documents/connectors/slack-bot.service.ts`, `apps/api/src/modules/documents/connectors/slack-bot.spec.ts`

---

## ၁။ ဘာလဲ & ဘယ်လိုစတင်တည်ဆောက်ထားလဲ (What & How It Was Built)

ဝန်ထမ်းများသည် Web App ထဲသို့ ဝင်နေစရာမလိုဘဲ Slack Channel ထဲမှ `@VeriKnow` ဟု Mention ခေါ်မေးရုံဖြင့် AI Knowledge Assistant ထံမှ Cited Answer ရရှိနိုင်ရန် `SlackEventsController` (`/api/connectors/slack/events`) နှင့် `SlackBotService` ကို တည်ဆောက်ထားပါသည်-

1. **Cryptographic HMAC-SHA256 & Replay Attack Protection (`verifySlackSignature`)**:
   - `main.ts` တွင် `rawBody: true` ဖွင့်ထားသောကြောင့် Exact HTTP Raw Body Bytes များဖြင့် `v0:${timestamp}:${rawBody}` ကို Sign လုပ်ကာ `crypto.timingSafeEqual` ဖြင့် Slack `x-slack-signature` နှင့် တိုက်ဆိုင်စစ်ဆေးသည်။
   - **5-Minute Replay Defense**: `Math.abs(currentTime - requestTime) > 300` ဖြစ်ပါက ချက်ချင်း Reject လုပ်သည်။
   - **Fail-Closed in Production**: `NODE_ENV === 'production'` တွင် `SLACK_SIGNING_SECRET` မပါရှိပါက Webhook အားလုံးကို Unconditionally Reject လုပ်သည်။
2. **Slack 3-Second Timeout SLA (`handleSlackEvent`)**:
   - Slack Events API သည် 3 စက္ကန့်အတွင်း `HTTP 200 OK` ပြန်မရပါက Request ကို Timeout သတ်မှတ်ပြီး Retry ထပ်ပို့တတ်သည်။
   - ထို့ကြောင့် `url_verification` Challenge ကို ချက်ချင်း Return ပြန်ပေးပြီး `app_mention` Event များကို `setImmediate()` Async Worker ထံ Offload လုပ်ကာ HTTP 200 ကို Milliseconds အတွင်း ပြန်ပေးသည်။
3. **Bot Loop Prevention & Block Kit Threading (`processAppMention`)**:
   - `event.bot_id || event.subtype === 'bot_message'` များကို Ignore လုပ်ပြီး Infinite Bot Reply Loop ကို ကာကွယ်သည်။
   - `RagAgentService.generateAnswer()` မှ ရလာသော Answer နှင့် Citations များကို **Slack Block Kit** Format ဖြင့် မူလ Thread (`thread_ts || ts`) ထဲသို့ ပြန်လည် Post ပေးပြီး `AuditLogService` တွင် မှတ်တမ်းတင်သည်။

---

## ၂။ ဘာကြောင့် ဒီ Technology / Pattern ကို ရွေးချယ်သုံးထားတာလဲ (Why Chosen & Design Rationale)

1. **`rawBody: true` Signature Verification:**
   - Express `bodyParser.json()` ဖြင့် Parse ပြီးသား JSON Object ကို `JSON.stringify()` ပြန်လုပ်ပါက Whitespace/Key Order ကွဲလွဲမှုကြောင့် Slack HMAC Signature Check Fail ဖြစ်တတ်သည်။ NestJS `rawBody: true` သည် Exact Wire Bytes ကို ထိန်းသိမ်းပေးသည်။
2. **Immediate `200 OK` + Async Thread Reply:**
   - Hybrid Search + Re-ranking + LLM Generation သည် 1.5–4 စက္ကန့် ကြာတတ်သဖြင့် Synchronous Response ပေးပါက Slack က Duplicate Retry Events များ ထပ်ပို့လာမည်။ Async Offload Pattern သည် Duplicate Answers ဖြစ်ခြင်းကို တားဆီးပေးသည်။

---

## ၃။ အဓိက အားသာချက်များနှင့် Trade-offs (Key Advantages & Trade-offs)

- **အားသာချက်များ:**
  - Webhook Spoofing နှင့် Replay Attacks များကို Timing-Safe HMAC ဖြင့် ကာကွယ်နိုင်ခြင်း။
  - Slack Thread ထဲတွင် Answer + Source Citations များကို ချက်ချင်း မျှဝေနိုင်ခြင်း။
- **Trade-offs:**
  - Slack Team Workspace အများအပြား (Multi-Tenant Slack App Distribution) ကို Support လုပ်သည့်အခါ `SLACK_BOT_TOKEN` ကို Tenant Organization အလိုက် Encrypted DB Vault မှ Lookup လုပ်ရန် ထပ်မံချဲ့ထွင်နိုင်သည်။

---

## ၄။ Handover Tip & Verification

```bash
# Slack HMAC Signature, Replay Guard & App Mention Tests Run ရန်
npm test --workspace=@knowledge/api -- src/modules/documents/connectors/slack-bot.spec.ts
```
