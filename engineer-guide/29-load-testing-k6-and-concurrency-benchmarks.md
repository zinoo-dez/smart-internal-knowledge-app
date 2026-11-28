# Post 29: Load Testing & Concurrency Benchmarks (`k6` & Node Worker Harness)

> **Level:** 🔴 Expert & Production Ops | **Category:** Performance & Capacity Planning  
> **Primary Files:** `scripts/benchmark-k6.js`, `scripts/benchmark-concurrency.js`

---

## ၁။ ဘာလဲ & ဘယ်လိုစတင်တည်ဆောက်ထားလဲ (What & How It Was Built)

Production Launch မလုပ်မီ API Gateway, PgBouncer Connection Pool နှင့် SSE Streaming Endpoints များသည် Concurrent Users များလာသည့်အခါ Latency နှင့် Error Rate မည်သို့ရှိသနည်းကို တိုင်းတာရန် Load Test Scripts (၂) ခု ထည့်သွင်းထားပါသည်-

### 1. Full RAG + SSE `k6` Load Test (`scripts/benchmark-k6.js`)
- **Ramp-Up Profile**:
  - `10s`: 0 $\rightarrow$ 25 Virtual Users (VUs)
  - `30s`: Peak Load **100 Concurrent Users**
  - `10s`: Ramp-down to 0
- **Real Authenticated Flow**: `setup()` တွင် `POST /api/auth/demo-session` မှ Server-signed Bearer Token ကို ရယူပြီး VU တိုင်းက `/health`, `POST /api/search` နှင့် 5 iterations လျှင် 1 ကြိမ် `POST /api/chat/stream` (SSE `"type":"done"` event check) တို့ကို Run သည်။
- **Strict SLO Thresholds (No 429 Masking)**:
  - `http_req_duration{endpoint:search}`: **p(95) < 250ms**
  - `http_req_duration{endpoint:chat_stream}`: **p(95) < 2500ms**
  - `http_req_failed`: **rate < 2%** (`429 Too Many Requests` Rate Limit ထိပါက Failure အဖြစ် တိကျစွာ မှတ်တမ်းတင်သည်)

### 2. Zero-Dependency Node Concurrency Tool (`scripts/benchmark-concurrency.js`)
- External `k6` Binary မသွင်းထားသော စက်များတွင်ပင် `node scripts/benchmark-concurrency.js [concurrency] [requests]` (Default: 50 workers, 200 requests) ဖြင့် `P50`, `P95`, `P99`, Average Latency နှင့် Throughput (QPS) များကို ချက်ချင်း တိုင်းတာနိုင်သည်။

---

## ၂။ ဘာကြောင့် ဒီ Technology / Pattern ကို ရွေးချယ်သုံးထားတာလဲ (Why Chosen & Design Rationale)

1. **`k6` Tagged Endpoint Thresholds + Honest Rate-Limit Tracking:**
   - Load Test Script အများစုသည် `429` status ကို Success ဟု မှားယွင်းသတ်မှတ်ပြီး Fake 100% Pass ပြတတ်ကြသည်။ `benchmark-k6.js` တွင် `status === 200` ကိုသာ Pass သတ်မှတ်ထားသဖြင့် Throttler Limits နှင့် DB Pool Bottlenecks များကို အမှန်အတိုင်း မြင်နိုင်သည်။
2. **Zero-Dependency Node Fallback (`benchmark-concurrency.js`):**
   - CI/VPS Server တိုင်းတွင် `k6` Install လုပ်စရာမလိုဘဲ Built-in Node `http` module ဖြင့် Health/Latency Baseline စစ်ဆေးနိုင်ရန် ဖြစ်သည်။

---

## ၃။ အဓိက အားသာချက်များနှင့် Trade-offs (Key Advantages & Trade-offs)

- **အားသာချက်များ:**
  - Semantic Cache Hit vs Cache Miss Latency နှင့် PgBouncer Pool Saturation တို့ကို Production မတင်မီ ကြိုတင် Benchmark လုပ်နိုင်ခြင်း။
- **Trade-offs:**
  - `k6` 100 VUs Load Test ကို Run ချိန်တွင် API ၏ `ThrottlerModule` (`100 req/min` default) နှင့် `SearchController` `@Throttle` များက Single IP Test Runner ကို 429 Block လုပ်နိုင်သဖြင့် Staging Load Testing ပြုလုပ်သည့်အခါ Test Environment ၏ Throttler Limit ကို ချိန်ညှိပေးရန် လိုအပ်သည်။

---

## ၄။ Handover Tip & Verification

```bash
# API Server (:4000) Run နေစဉ် Zero-dependency Concurrency Benchmark စမ်းသပ်ရန်
node scripts/benchmark-concurrency.js 25 100

# k6 installed ဖြစ်ပါက Full RAG & SSE Load Test Run ရန်
k6 run scripts/benchmark-k6.js
```
