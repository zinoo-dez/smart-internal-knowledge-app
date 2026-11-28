# Post 14: Enterprise Knowledge Connectors & Sync Scheduler

> **Level:** 🟡 Intermediate | **Category:** Omnichannel Sync & Integrations  
> **Primary Files:** `apps/api/src/modules/documents/connectors/connectors.controller.ts`, `apps/api/src/modules/documents/connectors/notion.connector.ts`, `apps/api/src/modules/documents/connectors/confluence.connector.ts`, `apps/api/src/modules/documents/connectors/slack.connector.ts`, `apps/api/src/modules/documents/services/sync-scheduler.service.ts`

---

## ၁။ ဘာလဲ & ဘယ်လိုစတင်တည်ဆောက်ထားလဲ (What & How It Was Built)

ကုမ္ပဏီတွင်း Knowledge များသည် PDF ဖိုင်များထဲတွင်သာ ရှိနေသည်မဟုတ်ဘဲ Notion, Confluence နှင့် Slack Channels များတွင် ပြန့်ကျဲနေတတ်ပါသည်။ ၎င်းတို့ကို VeriKnow Knowledge Base ထဲသို့ တစ်စုတစ်စည်းတည်း စုစည်းနိုင်ရန် `DocumentsModule` အတွင်း Connectors Layer ကို တည်ဆောက်ထားပါသည်-

1. **`ConnectorsController` (`/api/connectors`)**:
   - `ClerkAuthGuard` နှင့် `RolesGuard` (`@Roles(UserRole.ADMIN)`) ဖြင့် Admin များသာ Sync Trigger လုပ်နိုင်အောင် ကာကွယ်ထားသည်။
   - `POST /api/connectors/notion/sync` $\rightarrow$ `NotionConnector.syncPage()`
   - `POST /api/connectors/confluence/sync` $\rightarrow$ `ConfluenceConnector.syncSpace()`
   - `POST /api/connectors/slack/sync` $\rightarrow$ `SlackConnector`
   - `POST /api/connectors/schedule/run` & `GET /api/connectors/status` $\rightarrow$ `SyncSchedulerService`
2. **Normalized Ingestion Pipeline**:
   - Connector တိုင်းသည် External Data (`spaceKey`, `databaseId`, `channel`, `sourceUrl`) ကို `DocumentsService.createDocument()` ထံ ပေးပို့သောကြောင့် Chunking, PII Redaction, Embedding နှင့် `pgvector` Indexing တို့ကို တူညီသော Pipeline တစ်ခုတည်းမှ အလိုအလျောက် ဖြတ်သန်းသွားသည်။
3. **`SyncSchedulerService` (Stale Document Detection & Nightly Cron)**:
   - `0 2 * * *` (Nightly 2:00 AM UTC) Schedule ဖြင့် Notion & Google Drive Documents များကို Re-sync လုပ်ပေးပြီး, ရက်ပေါင်း ၁၈၀ (`180 days`) ထက်ကျော်၍ Update မဖြစ်သေးသော Document များကို `staleDocumentsCount` အဖြစ် တွက်ချက်ပြသပေးသည်။

---

## ၂။ ဘာကြောင့် ဒီ Technology / Pattern ကို ရွေးချယ်သုံးထားတာလဲ (Why Chosen & Design Rationale)

1. **Unified Ingestion Funnel (`DocumentsService.createDocument`):**
   - Notion Connector က Vector DB ထဲ တိုက်ရိုက်ထည့်၊ Confluence Connector က သီးခြား Chunk လုပ်ပါက Bug နှင့် Duplication များ ဖြစ်လာမည်။ Connector အားလုံးကို `DocumentsService` Adapter တစ်ခုတည်းသို့ စုစည်းခြင်းဖြင့် `DataSanitizerService` နှင့် `SemanticCacheService.invalidate()` တို့ပါ တစ်ပြိုင်နက် အလုပ်လုပ်သည်။
2. **Staleness Tracking (180-Day Threshold):**
   - Internal Wiki များတွင် Outdated Policy များ ကျန်နေတတ်ခြင်းသည် Enterprise AI ၏ အကြီးမားဆုံး ပြဿနာဖြစ်သည်။ Stale Document Count ကို Dashboard တွင် မြင်သာအောင် ပြသခြင်းဖြင့် Admin များက Knowledge Base ကို Fresh ဖြစ်နေအောင် ထိန်းသိမ်းနိုင်သည်။

---

## ၃။ အဓိက အားသာချက်များနှင့် Trade-offs (Key Advantages & Trade-offs)

- **အားသာချက်များ:**
  - New Connector (ဥပမာ GitHub Wiki သို့မဟုတ် SharePoint) အသစ်တစ်ခု ထပ်ထည့်လိုပါက `DocumentSource` Enum တိုးပြီး Connector Class တစ်ခု ရေးရုံဖြင့် Pipeline တစ်ခုလုံးကို ချက်ချင်း Reuse လုပ်နိုင်သည်။
  - Source URL (`https://notion.so/...`, `https://company.atlassian.net/wiki/...`) များကို Metadata ထဲ သိမ်းထားသဖြင့် Citation Drawer မှ မူရင်း Page သို့ တိုက်ရိုက် Link ဖွင့်ကြည့်နိုင်သည်။
- **Trade-offs:**
  - လက်ရှိ Connectors များသည် Sync Payload/Demo Content နှင့် Webhook Trigger Pattern ကို အခြေခံထားပြီး၊ Real Enterprise Production OAuth App နှင့် ချိတ်ဆက်သည့်အခါ Connector တစ်ခုချင်းစီတွင် Refresh Token Vault နှင့် Pagination Cursor များ ထပ်မံဖြည့်စွက်ရန် လိုအပ်သည်။

---

## ၄။ Handover Tip & Verification

```bash
# Connectors Integration Tests Run ရန်
npm test --workspace=@knowledge/api -- src/modules/documents/connectors/connectors.spec.ts
```
