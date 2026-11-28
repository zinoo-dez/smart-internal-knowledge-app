# Post 26: Grounding Evaluation, LLM-as-a-Judge (NLI) & Knowledge Gap Triage

> **Level:** 🔴 Expert & Production Ops | **Category:** AI Quality & Evaluation Flywheel  
> **Primary Files:** `apps/api/src/modules/chat/services/grounding-evaluator.service.ts`, `apps/api/src/modules/chat/services/grounding-evaluator.service.spec.ts`, `apps/api/src/modules/feedback/feedback.service.ts`, `apps/api/src/modules/feedback/feedback.controller.ts`

---

## ၁။ ဘာလဲ & ဘယ်လိုစတင်တည်ဆောက်ထားလဲ (What & How It Was Built)

AI Assistant တစ်ခုသည် ဖြေချင်ရာ ဖြေနေသလား (Hallucination) သို့မဟုတ် Document များနှင့် အမှန်တကယ် ကိုက်ညီမှုရှိသလား (Faithfulness) ကို တိုင်းတာနိုင်ရန် Evaluation Layer (၂) ခု နှင့် Feedback Flywheel တို့ကို တည်ဆောက်ထားပါသည်-

### 1. Synchronous Deterministic Citation Grounding (`evaluateCitationGrounding`)
Completion တိုင်းအပေါ် Latency 0ms ဖြင့် စစ်ဆေးပေးသည်-
- **Safe Refusal Exemption**: "မတွေ့ရှိပါ" / "could not find information" ကဲ့သို့ ရိုးသားစွာ ငြင်းဆိုမှုများကို Score `1.0` ပေးသည်။
- **Uncited Answer Penalty**: Retrieved Chunks ရှိနေပါလျက် Citation `[1]` မပါဘဲ ဖြေပါက `0.35` ဟု ချက်ချင်း Score ချပစ်သည်။
- **Fabricated Citation Index Check**: Source 3 ခုသာ ရှိသော်လည်း `[9]` ဟု လုပ်ကြံ Reference ပေးပါက Score လျှော့ချသည်။
- **Cross-Lingual Myanmar Anchor Verification**: မြန်မာဘာသာဖြင့် ဖြေကြားထားသော ဝါကျများကို English Source Chunk နှင့် တိုက်ဆိုင်စစ်ဆေးရာတွင် English Words မပါသဖြင့် Penalize မလုပ်ဘဲ Numeric Anchors (`51820`, `15`, `48`) နှင့် Technical Terms (`WireGuard`, `Docker`, `Prisma`) တို့ဖြင့် မျှတစွာ တွက်ချက်သည်။

### 2. Asynchronous LLM-as-a-Judge (`evaluateWithLlmJudge`)
- `FAITHFULNESS_JUDGE_SAMPLE_RATE` (`0.25` default) အတိုင်း Background Sample လုပ်ပြီး Flash-Lite Helper Model + `FaithfulnessJudgeSchema` (Zod) ဖြင့် NLI (Natural Language Inference) Entailment စစ်ဆေးကာ `QueryLog.faithfulnessScore` ကို Update လုပ်ပေးသည်။
- `<user_query>`, `<retrieved_sources>`, `<assistant_answer>` များကို XML Escape လုပ်ထားသဖြင့် Judge Manipulation Injection ကို ကာကွယ်သည်။

### 3. Knowledge Gap Triage & Feedback Flywheel (`FeedbackService`)
- Citations မတွေ့သော မေးခွန်းများကို `isUnresolved: true` + `classifyGapCategory()` (`HR & Policies`, `IT & Infrastructure`, `Engineering Architecture`) အဖြစ် မှတ်သားပြီး `/admin/knowledge-gaps` တွင် Assign/Resolve Workflow ဖြင့် Admin များ Document အသစ် ထပ်ဖြည့်နိုင်အောင် ချိတ်ဆက်ပေးထားသည်။

---

## ၂။ ဘာကြောင့် ဒီ Technology / Pattern ကို ရွေးချယ်သုံးထားတာလဲ (Why Chosen & Design Rationale)

1. **Deterministic Scorer + Sampled NLI Judge Hybrid:**
   - Request တိုင်းကို LLM Judge ခေါ်ပါက Token Cost နှစ်ဆတက်မည်။ Synchronous Deterministic Scorer ဖြင့် 100% Real-time Baseline Score တွက်ပြီး, Non-blocking Sampled LLM-as-a-Judge ဖြင့် Deep Semantic Entailment ကို Audit လုပ်ခြင်းက Cost နှင့် Accuracy Balance အကောင်းဆုံး ဖြစ်သည်။

---

## ၃။ အဓိက အားသာချက်များနှင့် Trade-offs (Key Advantages & Trade-offs)

- **အားသာချက်များ:**
  - `/admin/analytics` တွင် `satisfactionRate` (Thumbs Up/Down) နှင့် `faithfulnessScore` (Grounding Index %) တို့ကို တွဲဖက်မြင်တွေ့နိုင်ခြင်း။
  - Cross-lingual Myanmar Synthesis များအတွက် False Penalty မဖြစ်စေဘဲ Number/Tech Anchor Verification ပါဝင်ခြင်း။
- **Trade-offs:**
  - Deterministic Scorer သည် Synonym Paraphrasing ကို အပြည့်အဝ နားမလည်နိုင်သော်လည်း Sampled LLM-as-a-Judge က ထို Gap ကို ဖြည့်စွမ်းပေးသည်။

---

## ၄။ Handover Tip & Verification

```bash
# Grounding Evaluator (Cross-lingual, Safe Refusal, NLI Judge) & Feedback Tests Run ရန်
npm test --workspace=@knowledge/api -- src/modules/chat/services/grounding-evaluator.service.spec.ts src/modules/feedback/feedback.service.spec.ts
```
