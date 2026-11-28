# Post 11: Markdown-Aware & Myanmar Unicode Text Chunking (`RecursiveTextChunker` & `pdf-parse`)

> **Level:** 🟡 Intermediate | **Category:** Document Processing & NLP  
> **Primary Files:** `apps/api/src/modules/documents/utils/text-chunker.ts`, `apps/api/src/modules/documents/utils/text-chunker.spec.ts`, `apps/api/src/modules/documents/utils/pdf-parser.ts`

---

## ၁။ ဘာလဲ & ဘယ်လိုစတင်တည်ဆောက်ထားလဲ (What & How It Was Built)

RAG စနစ်တစ်ခု၏ ဖြေကြားနိုင်စွမ်း (Answer Quality) သည် Document များကို မည်မျှ စမတ်ကျကျ Chunk ခွဲထားသနည်းဆိုသည့်အပေါ် များစွာမူတည်ပါသည်။ `RecursiveTextChunker` (`apps/api/src/modules/documents/utils/text-chunker.ts`) ကို ရိုးရိုး Character-count Splitter အဖြစ် မရေးဘဲ **Structure-Aware & Multilingual Chunker** အဖြစ် တည်ဆောက်ထားပါသည်-

1. **Markdown Block Parser (`parseMarkdownBlocks`)**:
   - `#`..`######` Heading Stack ကို Track လုပ်ပြီး Chunk တိုင်း၏ ထိပ်တွင် `[Document Title > Section > Subsection]` Contextual Breadcrumb Header (`applyContextHeader`) တပ်ပေးသည်။
   - **Code Fences (` ``` `)** နှင့် **Markdown Pipe Tables (`| ... |`)** များကို အလယ်မှ ဖြတ်တောက်မပစ်ဘဲ `1.5x chunkSize` Budget အထိ အပြည့်အစုံ ထိန်းသိမ်းပေးသည်။
   - Table သည် `1.5x` ထက် ပိုရှည်နေပါက `splitMarkdownTable()` ဖြင့် ခွဲထုတ်ရာတွင် Chunk အသစ်တိုင်း၏ ထိပ်၌ **Table Header + Separator Row ကို အလိုအလျောက် ပြန်ထည့်ပေး** သည်။
2. **Myanmar Unicode Boundary Splitting (`splitPlainText`)**:
   - Plain text ခွဲရာတွင် Cut Point မတိုင်မီ 100-char Lookback Window ထဲ၌ `\n` $\rightarrow$ မြန်မာ ပုဒ်မ (`။`) $\rightarrow$ မြန်မာ ပုဒ်ဖြတ် (`၊`) $\rightarrow$ Space (` `) အစဉ်အတိုင်း ဝါကျအဆုံးသတ်ကို ရှာပြီးမှ ဖြတ်တောက်သည်။
3. **PDF Text Extraction (`pdf-parser.ts`)**:
   - `pdf-parse` v2 (`PDFParse` class / legacy function fallback) ကို Wrap လုပ်ထားပြီး Binary PDF Upload များမှ Clean UTF-8 Text ထုတ်ယူပေးသည်။

---

## ၂။ ဘာကြောင့် ဒီ Technology / Pattern ကို ရွေးချယ်သုံးထားတာလဲ (Why Chosen & Design Rationale)

1. **Contextual Breadcrumb Header (`[DocTitle > H1 > H2]`):**
   - Policy Table တစ်ခုထဲမှ Row များကို Chunk ခွဲလိုက်သောအခါ "Engineering" သို့မဟုတ် "Enterprise Tier" ဟူသော ခေါင်းစဉ်သည် Chunk 2 တွင် မပါတော့ဘဲ ကျန်နေတတ်သည်။ Chunk တိုင်းထိပ်တွင် Breadcrumb Header ကပ်ပေးခြင်းဖြင့် Embedding Vector နှင့် Keyword `tsvector` နှစ်ခုလုံး၏ Semantic Context မပျောက်ပျက်တော့ပါ။
2. **Myanmar Sentence Delimiter (`။`, `၊`) Support:**
   - Default English Splitters များသည် `.` နှင့် ` ` (Space) ကိုသာ ရှာတတ်ကြသည်။ မြန်မာစာတွင် စကားလုံးများကြား Space မထားလေ့ရှိသဖြင့် Lookback ထဲတွင် `။` နှင့် `၊` မပါပါက မြန်မာစာလုံး (Grapheme Cluster/Syllable) များ အလယ်မှ ပြတ်တောက်သွားမည် ဖြစ်သည်။

---

## ၃။ အဓိက အားသာချက်များနှင့် Trade-offs (Key Advantages & Trade-offs)

- **အားသာချက်များ:**
  - Markdown Pricing Tables, SLA Tables နှင့် Code Snippets များ Chunk Boundary ကြောင့် ပျက်စီးသွားခြင်း မရှိတော့ပါ။
  - Plain Text နှင့် Markdown နှစ်မျိုးလုံးကို Zero External Heavy Dependencies ဖြင့် မြန်ဆန်စွာ Split လုပ်နိုင်သည်။
- **Trade-offs:**
  - Breadcrumb Header များ ထည့်သွင်းထားသဖြင့် Chunk တစ်ခုချင်းစီ၏ Character/Token အရေအတွက် အနည်းငယ် ပိုများလာနိုင်သော်လည်း Retrieval Precision တက်လာခြင်းက Token Cost အနည်းငယ်ထက် များစွာ ပိုအကျိုးရှိသည်။

---

## ၄။ Handover Tip & Verification

```bash
# Chunker Table preservation, Contextual Headers & Myanmar Boundary Tests Run ရန်
npm test --workspace=@knowledge/api -- src/modules/documents/utils/text-chunker.spec.ts
```
