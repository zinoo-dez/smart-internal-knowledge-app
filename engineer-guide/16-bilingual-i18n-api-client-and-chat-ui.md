# Post 16: Bilingual EN/MY i18n, Resilient `api-client.ts` & Chat UI Architecture

> **Level:** 🟡 Intermediate | **Category:** Frontend State, i18n & API Client  
> **Primary Files:** `apps/web/src/context/language-context.tsx`, `apps/web/src/i18n/server.ts`, `apps/web/src/i18n/translations.ts`, `apps/web/src/lib/api-client.ts`, `apps/web/src/components/auth/clerk-auth-bridge.tsx`, `apps/web/src/app/(app)/chat/page.tsx`

---

## ၁။ ဘာလဲ & ဘယ်လိုစတင်တည်ဆောက်ထားလဲ (What & How It Was Built)

Frontend ၏ User Experience ကို ချောမွေ့စေရန် Core Patterns (၃) ခုကို တည်ဆောက်ထားပါသည်-

1. **Zero-Flash Bilingual EN/MY Localization (`LanguageProvider` + Server Cookie)**:
   - `LanguageSwitcher` ကို နှိပ်သည့်အခါ `localStorage` နှင့် `document.cookie` (`LANG_COOKIE_NAME`) နှစ်ခုလုံးတွင် သိမ်းဆည်းပြီး `router.refresh()` ခေါ်ပေးသည်။
   - Server Components များက `getServerLanguage()` မှ ထို Cookie ကို ဖတ်ပြီး Initial HTML ကို ဘာသာစကားမှန်ကန်စွာ Render ပေးသဖြင့် Page Reload လုပ်ချိန်တွင် ဘာသာစကား Flicker (EN $\rightarrow$ MY ခုန်သွားခြင်း) မဖြစ်တော့ပါ။
2. **Resilient Auth & Session Deduplication (`api-client.ts` & `ClerkAuthBridge`)**:
   - `ClerkAuthBridge` Component က Signed-in Clerk User ၏ `getToken()` Function ကို `registerAuthTokenProvider()` မှတစ်ဆင့် `api-client.ts` ထံ Inject လုပ်ပေးသည်။
   - Clerk Session မရှိသေးပါက `fetchDemoSessionToken()` သည် `sessionStorage` Cache (Expiry မတိုင်မီ 60s ကြို Refresh) နှင့် **In-flight Promise Deduplication (`inflightSessionPromise`)** ကို သုံး၍ `POST /api/auth/demo-session` ကို တစ်ပြိုင်နက် Page Load တွင် ၁ ကြိမ်သာ ခေါ်ပေးသည်။
   - `isMixedContentBlocked()` check ဖြင့် HTTPS Page မှ `http://` Backend ခေါ်မိခြင်းကို ကြိုတင်ကာကွယ်ပြီး, API Offline ဖြစ်နေပါက `markOfflineDemoMode(true)` ဖြင့် Graceful Banner ပြသပေးသည်။
3. **Modular Chat UI Components (`components/chat/*`)**:
   - `ChatPage` ကို Single Monolith မဖြစ်စေဘဲ `ChatSidebar` (Conversation History), `ChatHeader` (Model/Mode/Thinking Switchers), `ChatMessageList` (Markdown + Citations + Feedback), `ChatOmnibox` (Chat/Tools/Research Modes), `CitationDrawer` (Source Inspection) နှင့် `SupportTicketModal` ဟူ၍ ခွဲထုတ်ထားသည်။

---

## ၂။ ဘာကြောင့် ဒီ Technology / Pattern ကို ရွေးချယ်သုံးထားတာလဲ (Why Chosen & Design Rationale)

1. **In-flight Promise Deduplication (`inflightSessionPromise`):**
   - `/chat` သို့မဟုတ် `/admin/analytics` ကို ဖွင့်လိုက်သည့်အခါ API Requests (၃-၄) ခု (`fetchConversations`, `fetchAnalytics`, `fetchDocuments`) တစ်ပြိုင်နက် ထွက်သွားတတ်သည်။ Deduplication မရှိပါက `/api/auth/demo-session` ကို ၄ ကြိမ် ထပ်ခေါ်မိပြီး Rate Limit ထိနိုင်သည်။
2. **Custom Lightweight i18n (`translations.ts`) vs Heavy i18n Libraries:**
   - EN နှင့် MY နှစ်ဘာသာတည်းသာ ဖြစ်ပြီး Type-safe Autocomplete (`t.chat.placeholder`) လိုအပ်သဖြင့် Extra Routing Prefix (`/en/chat`, `/my/chat`) မလိုသော Cookie + Context Pattern က URL Structure ကို သန့်ရှင်းစေပြီး Simple ဖြစ်စေသည်။

---

## ၃။ အဓိက အားသာချက်များနှင့် Trade-offs (Key Advantages & Trade-offs)

- **အားသာချက်များ:**
  - Backend Offline ဖြစ်နေသည့်အချိန်တွင်ပင် Frontend UI နှင့် Demo Flows များ Crash မဖြစ်ဘဲ Offline Mode Notice ဖြင့် ကြည့်ရှုစမ်းသပ်နိုင်ခြင်း။
  - `chat-message-list.spec.tsx`, `chat-omnibox.spec.tsx`, `citation-drawer.spec.tsx`, `api-client.spec.tsx` တို့ဖြင့် UI Components များကို Unit Test အပြည့်အဝ ရေးသားထားခြင်း။
- **Trade-offs:**
  - `translations.ts` ထဲတွင် Key အသစ်တစ်ခု ထည့်တိုင်း `en` နှင့် `my` နှစ်ခုစလုံးတွင် တူညီအောင် ထည့်ပေးရန် TypeScript Type Check (`Translations`) က Enforce လုပ်ထားသည်။

---

## ၄။ Handover Tip & Verification

```bash
# API Client, Language Switcher & Chat UI Component Tests Run ရန်
npm test --workspace=@knowledge/web -- src/lib/api-client.spec.tsx src/components/
```
