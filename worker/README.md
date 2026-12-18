# ရွှေဉာဏ်စမ်း Live Server (Cloudflare Worker + Durable Object)

ရှင်သန်ဉာဏ်စမ်း Live ပွဲအတွက် server ဖြစ်သည်။ Room တစ်ခုတည်း ("main") ရှိပြီး
ကစားသူ ၁၀ ယောက် + ကြည့်ရှုသူ ၈၀ အထိ free plan ဖြင့် လည်ပတ်နိုင်ရန် ဒီဇိုင်းဆွဲထားသည်။
အဖြေမှန်ကို server မှာသာ ထားပြီး lock ချိန်မှ ဖွင့်ပြသည် (anti-cheat)။

## Yan လုပ်ရမည့် အဆင့် ၃ ဆင့် (real online ဖွင့်ရန်)

### အဆင့် ၁ — Cloudflare free account ဖွင့်ပါ
1. https://dash.cloudflare.com/sign-up မှာ အီးမေးလ်ဖြင့် free account ဖွင့်ပါ (ကတ်မလိုပါ)။
2. ကွန်ပျူတာမှာ Node.js ရှိရင် terminal ဖွင့်ပြီး ဒီ `worker/` folder ထဲ ဝင်ပါ။

### အဆင့် ၂ — Deploy လုပ်ပါ
```bash
cd worker
npx wrangler login     # browser ပွင့်လာရင် Cloudflare account ဖြင့် အတည်ပြုပါ
npx wrangler deploy
```
ပြီးရင် ဒီလို URL တစ်ခု ရပါမယ် —
`https://shwequiz-live.<သင့်အကောင့်အမည်>.workers.dev`

စစ်ဆေးရန်: အဲဒီ URL နောက်မှာ `/health` တပ်ပြီး browser မှာ ဖွင့်ကြည့်ပါ။
`{"ok":true,...}` ပေါ်ရင် server အလုပ်လုပ်နေပါပြီ။

### အဆင့် ၃ — URL ကို game ထဲ ထည့်ပါ
`assets/js/config.js` ဖိုင်ကို ဖွင့်ပြီး —
```js
window.SQ_CONFIG = { LIVE_WS_URL: "wss://shwequiz-live.<သင့်အကောင့်အမည်>.workers.dev/ws" };
```
`https://` ကို `wss://` ပြောင်းပြီး နောက်မှာ `/ws` တပ်ရပါမယ်။
ပြီးရင် repo ကို push လိုက်တာနဲ့ game က အစမ်းပွဲ (bot) အစား
**တကယ့် online ပွဲ** ဖြစ်သွားပါမယ်။

> URL မထည့်ရသေးခင် game မှာ "အစမ်းပွဲ (bot များ)" လို့ ရှင်းရှင်းလင်းလင်း
> တပ်ထားပြီး bot ၉ ကောင်နှင့် ပွဲအပြည့် ကစားစမ်းနိုင်ပါတယ်။

## ပွဲ စည်းမျဉ်းများ (server ထဲ ထည့်ထားပြီး)

- ကစားသူ ၆–၁၀ ယောက်၊ ready check ၁၅ စက္ကန့်၊ lobby countdown ၈ စက္ကန့်
- မေးခွန်း ၂ ရွေးချယ်စရာ၊ ဘက်ရွေးရန် ၁၀ စက္ကန့် (အကျော့ ၁၁+ မှာ ၇ စက္ကန့်၊ ၁၄+ မှာ ၅ စက္ကန့်)
- lock မတိုင်ခင် ဘက် ပြောင်းနိုင်သည်၊ မှားတဲ့ဘက် ထွက်ရသည်၊ အားလုံးမှားရင် revive round
- ဝင်ကြေး ◉ ၁၀၀၊ ဆု = ကစားသူ × ◉ ၅၀၀ (၁၀ ယောက်ဆိုလျှင် ◉ ၅,၀၀၀)
- Champion သည် နောက် ၂ ပွဲ စောင့်ရပြီး ကျန်သူများ queue နောက်ဆုံးသို့ သွားသည်
- ကြည့်ရှုသူ ၈၀ အထိ၊ chat ၃ စက္ကန့်တစ်စောင် (slow-mode)၊ စာလုံး ၁၂၀ အထိ
- ကစားနေဆဲသူများ chat နှင့် ခန့်မှန်း % ကို lock ပြီးမှသာ မြင်ရသည် (anti-cheat)
- Disconnect ဖြစ်ရင် ၂၀ စက္ကန့် ပြန်ဝင်ခွင့်၊ မဝင်နိုင်ရင် ထွက်ရပြီး ဝင်ကြေး ပြန်ပေးသည်

## ဖိုင်များ

- `src/index.js` — Worker + Durable Object ချိတ်ဆက်မှု
- `src/game.js` — ပွဲ logic အစစ် (unit test များဖြင့် စစ်ထားသည်)
- `src/questions.js` — server မေးခွန်း ၃၆ ခု (အဖြေမှန် server မှာသာ)
- `test/game.test.mjs` — `node --test "worker/test/*.test.mjs"` ဖြင့် စမ်းနိုင်သည်

## ကန့်သတ်ချက် (ရိုးသားစွာ)

- ပွဲအခြေအနေကို မှတ်ဉာဏ်ထဲမှာသာ ထားသည် — server ပြန်စရင် ပွဲပျက်နိုင်သည်
  (ဝင်ကြေး coin က client ဘက်မှာ သိမ်းထားသဖြင့် ဆုံးရှုံးမှု မရှိပါ)
- Coin စနစ်သည် client ဘက်မှာသာ ရှိသေးသည် (Phase ၃ မှာ account/server နှင့် ချိတ်မည်)
- မေးခွန်း ၃၆ ခုသာ ရှိသေးသည် — launch အတွက် ၁,၀၀၀+ လိုသည်

## Step 1 — အကောင့် + server coin ledger (v19)

- `src/account.js` — account logic (unit test ပါ) · `src/index.js` မှာ
  `AccountStore` Durable Object + `/account/register|login|recover|me|sync|logout`
  POST endpoint များ (CORS ပါ)။ Account တစ်ခုချင်းစီကို DO တစ်ခုစီ
  (`acct:` + အမည်) ထဲ သိမ်းသည်။
- Deploy helper မှာ ပြင်ရန်: modules ထဲ `account.js` ထည့်၊ bindings ထဲ
  `{"type":"durable_object_namespace","name":"ACCOUNT_STORE","class_name":"AccountStore"}`
  ထည့်၊ migrations ကို `{"old_tag":"v1","new_tag":"v2","steps":[{"new_sqlite_classes":["AccountStore"]}]}`
  ပြောင်း (ပထမအကြိမ်သာ; နောက်ပိုင်း old/new v2)။
- PIN/recovery/token hash သာ သိမ်းသည်။ Coin sync delta ကို clamp လုပ်ပြီး
  တစ်နာရီ ledger cap ရှိသည် — သို့သော် solo/live ရလဒ်ကို server က
  သီးခြား မစစ်သေးသဖြင့် tamper လုံးဝ မကာကွယ်နိုင်သေးပါ (cap အတွင်းသာ)။
