# Post 24: MCP Tool Ecosystem, AES-256-GCM Secret Vault & SSRF Armor

> **Level:** 🟠 Advanced | **Category:** Agentic Tool Calling & Infrastructure Security  
> **Primary Files:** `apps/api/src/modules/mcp/mcp.controller.ts`, `apps/api/src/modules/mcp/services/mcp.service.ts`, `apps/api/src/modules/mcp/services/mcp-client-manager.service.ts`, `apps/api/src/modules/chat/services/mcp-tool-loop.service.ts`

---

## ၁။ ဘာလဲ & ဘယ်လိုစတင်တည်ဆောက်ထားလဲ (What & How It Was Built)

VeriKnow သည် Static Company Docs များကိုသာမက External Live Systems (Jira, PostgreSQL Read-only Analytics, GitHub, Slack) များကို **Model Context Protocol (`@modelcontextprotocol/sdk`)** မှတစ်ဆင့် Live Tool Calling လုပ်နိုင်အောင် တည်ဆောက်ထားပါသည်-

1. **Admin MCP Hub (`/admin/mcp` & `/api/mcp`)**:
   - `SSE` (Remote HTTP/HTTPS) နှင့် `STDIO` (Local Subprocess) Transports နှစ်မျိုးလုံးကို Support လုပ်ပြီး `testConnection` ဖြင့် Tools Discovery + Latency Check ပြုလုပ်နိုင်သည်။
   - Tool တစ်ခုချင်းစီတွင် `isEnabled` နှင့် **`requireApproval` (Human-in-the-Loop Gate)** Toggle များ ထားရှိနိုင်သည်။
2. **AES-256-GCM Encrypted Secret Vault (`McpService`)**:
   - MCP Server များ၏ API Keys / Auth Headers (`envSecrets`) များကို `aes-256-gcm` + Random 16-byte IV + Auth Tag (`iv:tag:ciphertext`) ဖြင့် Encrypt လုပ်ပြီးမှ DB ထဲ သိမ်းဆည်းသည်။
   - Production တွင် `ENCRYPTION_SECRET` မပါပါက `onModuleInit()` တွင် ချက်ချင်း Error တက်ပြီး Fail-Closed ဖြစ်သည်။
3. **DNS-Rebinding-Resistant SSRF Armor (`validateRemoteUrl` & `validateRemoteUrlWithDns`)**:
   - Cloud Instance Metadata Endpoints (`169.254.0.0/16`, `metadata.google.internal`, `.internal`, `.local`) ကို Environment အားလုံးတွင် ပိတ်ပင်ထားသည်။
   - IPv4-mapped IPv6 Bypass (`::ffff:7f00:0001` hex/dot notation) များကို Normalize လုပ်စစ်ဆေးပြီး Production တွင် `dns.lookup(host, { all: true })` ဖြင့် Private/Loopback/CGNAT (`127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `100.64.0.0/10`, `fe80::`) Ranges များသို့ Resolve ဖြစ်ခြင်းကို တားဆီးသည်။
4. **Native `bindTools()` Loop & Schema Validation (`McpToolLoopService`)**:
   - Tools Mode တွင် Active MCP Tools များကို LLM ထံ `chatModel.bindTools()` ဖြင့် Bind လုပ်ပြီး Model မှ ပြန်လာသော Arguments များကို JSON Schema (`required`, `enum`, type) နှင့် Validate လုပ်ကာ `requireApproval === true` ဖြစ်ပါက `tool_approval_required` SSE Event ထုတ်၍ User Confirmation တောင်းခံသည်။

---

## ၂။ ဘာကြောင့် ဒီ Technology / Pattern ကို ရွေးချယ်သုံးထားတာလဲ (Why Chosen & Design Rationale)

1. **Model Context Protocol (MCP) Standard vs Hardcoded Custom Integrations:**
   - Custom Webhook/Tool Adapter တစ်ခုချင်းစီ ရေးသားနေမည့်အစား Open Standard MCP Protocol ကို သုံးခြင်းဖြင့် Admin များက UI (`/admin/mcp`) မှတစ်ဆင့် မည်သည့် MCP Server ကိုမဆို Plug-and-Play ချိတ်ဆက်နိုင်သည်။
2. **DNS Lookup Validation + IPv6 Normalization:**
   - Attacker များက `evil.com` Domain ကို DNS A Record `127.0.0.1` သို့ Point လုပ်ပြီး SSRF Attack (Internal DB/Metadata ခိုးယူခြင်း) လုပ်တတ်ကြသည်။ Lexical URL Check တစ်ခုတည်းဖြင့် မလုံလောက်သဖြင့် `dns.lookup` နှင့် IPv4-mapped IPv6 Normalization ကိုပါ ထည့်သွင်းထားခြင်း ဖြစ်သည်။

---

## ၃။ အဓိက အားသာချက်များနှင့် Trade-offs (Key Advantages & Trade-offs)

- **အားသာချက်များ:**
  - Human-in-the-Loop (`requireApproval`) ကြောင့် Mutating/Sensitive Tools များကို AI က User ခွင့်ပြုချက်မရှိဘဲ မ Run နိုင်ခြင်း။
  - `McpController.executeTool` တွင် `@Throttle({ default: { limit: 20, ttl: 60000 } })` နှင့် Tenant Ownership Check ပါဝင်ခြင်း။
- **Trade-offs:**
  - `STDIO` Transport သည် Local Subprocess Spawn လုပ်ရသဖြင့် Multi-Tenant Public Cloud SaaS တွင် Trusted Admin Environments ၌သာ ခွင့်ပြုသင့်ပြီး Untrusted Tenants များအတွက် `SSE` Remote Transport + SSRF Armor ကိုသာ ဖွင့်ပေးသင့်သည်။

---

## ၄။ Handover Tip & Verification

```bash
# MCP Service (AES-256, SSRF), MCP Controller Security & MCP Tool Loop Tests Run ရန်
npm test --workspace=@knowledge/api -- src/modules/mcp/ src/modules/chat/services/mcp-tool-loop.service.spec.ts
```
