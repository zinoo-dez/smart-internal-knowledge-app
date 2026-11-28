# Post 23: Real-Time SSE Streaming (`RagAgentService`), `FollowUpStreamFilter` & Parser

> **Level:** 🟠 Advanced | **Category:** Real-Time AI Streaming & UX  
> **Primary Files:** `apps/api/src/modules/chat/rag-agent.service.ts`, `apps/api/src/modules/chat/utils/follow-up-stream-filter.ts`, `apps/web/src/lib/sse-parser.ts`, `apps/web/src/components/chat/citation-drawer.tsx`

---

## ၁။ ဘာလဲ & ဘယ်လိုစတင်တည်ဆောက်ထားလဲ (What & How It Was Built)

Chat Response များကို Word-by-Word Real-Time Streaming ပြသနိုင်ရန် `POST /api/chat/stream` တွင် **Server-Sent Events (SSE)** Protocol (`text/event-stream`) ကို Frontend နှင့် Backend နှစ်ဖက်စလုံးတွင် ချိတ်ဆက်တည်ဆောက်ထားပါသည်-

### SSE Event Protocol Lifecycle
1. `conversation`: `{ type: 'conversation', conversationId, routingReason }` — Thread ID နှင့် Auto-routed Model Info
2. `citations`: `{ type: 'citations', citations }` — Retrieved & Reranked `[Source N]` Citations (Token မလာမီ Frontend တွင် ကြိုပြနိုင်)
3. `tool_start` / `tool_result` / `tool_approval_required`: MCP Tools Mode တွင် Live Tool Execution Status
4. `token`: `{ type: 'token', content }` — Streaming Markdown Text Chunks
5. `followUps`: `{ type: 'followUps', questions }` — Extracted Dynamic Follow-Up Questions
6. `done`: `{ type: 'done', queryLogId, faithfulnessScore, providerUsed, modelUsed, cacheHit }`

### Two Critical Engineering Stream Solvers
- **Backend `FollowUpStreamFilter` (`follow-up-stream-filter.ts`)**:
  - LLM သည် Answer အဆုံးတွင် `<follow_up_suggestions>...</follow_up_suggestions>` Tag ကို ထုတ်ပေးသည်။ ထို Raw XML Tag များ User Chat Bubble ထဲသို့ Token-by-Token ပေါ်မလာစေရန် Stateful Stream Filter ဖြင့် Tag Boundary Buffer လုပ်ပြီး Clean Answer Tokens များကိုသာ Emit လုပ်ကာ Follow-up Chips များကို `followUps` Event အဖြစ် သီးသန့်ခွဲပို့ပေးသည်။
- **Frontend `createSseLineParser` (`apps/web/src/lib/sse-parser.ts`)**:
  - `ReadableStream` Chunk များသည် TCP Packet Boundary ကြောင့် JSON Event တစ်ကြောင်း၏ အလယ်မှ ပြတ်တောက်လာတတ်သည်။ Stateful Line-Buffered Parser ဖြင့် Partial Fragment ကို `buffer` ထဲတွင် ထိန်းသိမ်းထားပြီး `\n` ပြည့်မှ `JSON.parse()` လုပ်သဖြင့် Token/Citation Drop ဖြစ်ခြင်း လုံးဝ မရှိပါ။

---

## ၂။ ဘာကြောင့် ဒီ Technology / Pattern ကို ရွေးချယ်သုံးထားတာလဲ (Why Chosen & Design Rationale)

1. **SSE (`POST /api/chat/stream` + `fetch ReadableStream`) vs WebSockets (Socket.IO):**
   - AI Chat Completion သည် Client မှ Request ၁ ခါပို့ပြီး Server မှ Token Stream ပြန်ပို့သည့် Unidirectional Flow ဖြစ်သည်။ SSE သည် Standard HTTP/HTTPS နှင့် Nginx Reverse Proxy (`proxy_buffering off`) တို့အပေါ်တွင် Stateful WebSocket Connection Overhead မရှိဘဲ ပိုမို Lightweight ဖြစ်စွာ အလုပ်လုပ်သည်။
2. **`FollowUpStreamFilter` Rolling Holdback:**
   - Tag အစ `<follow_up_suggestions>` သည် `<` တစ်လုံးတည်း၊ ထို့နောက် `follow_up` စသဖြင့် Chunk အမျိုးမျိုး ကွဲလာနိုင်သောကြောင့် Partial Tag Prefix Match ဖြစ်နေချိန်တွင် Holdback Buffer လုပ်ထားနိုင်မှသာ UI ထဲသို့ Raw XML Leak မဖြစ်မည် ဖြစ်သည်။

---

## ၃။ အဓိက အားသာချက်များနှင့် Trade-offs (Key Advantages & Trade-offs)

- **အားသာချက်များ:**
  - Zero-garbled Markdown & Zero-broken JSON events across arbitrary network chunk splits။
  - Citation `[1]`, `[2]` များကို နှိပ်လိုက်သည်နှင့် `CitationDrawer` တွင် Highlighted Source Quote နှင့် Metadata ကို ချက်ချင်း ကြည့်ရှုနိုင်ခြင်း။
- **Trade-offs:**
  - Reverse Proxy (Nginx/Cloudflare) တွင် Buffering ပိတ်မထားပါက SSE Tokens များ စုပြုံပြီးမှ တစ်ပြိုင်နက် ထွက်လာတတ်သည် (`nginx/nginx.conf` တွင် `proxy_buffering off` နှင့် `proxy_read_timeout 300s` ထည့်သွင်းဖြေရှင်းထားပြီး ဖြစ်သည်)။

---

## ၄။ Handover Tip & Verification

```bash
# Backend Stream Filter & Frontend SSE Line Parser Tests Run ရန်
npm test --workspace=@knowledge/api -- src/modules/chat/utils/follow-up-stream-filter.spec.ts
npm test --workspace=@knowledge/web -- src/lib/sse-parser.spec.ts
```
