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


## Step 4 — Payment + Admin (v25)

- Order စနစ်: client က `/account/order-create|order-submit-slip|order-cancel|orders-mine`
  ခေါ်ပြီး order များကို directory DO ထဲ သိမ်းသည် (binding အသစ် မလို)။
- Admin panel: game link နောက်မှာ `#admin` တပ်ဖွင့်ပါ။ Server route `/admin/*`။
- **Admin key သတ်မှတ်ရန် (တစ်ကြိမ်သာ):** Yan ရွေးထားတဲ့ key ရဲ့ SHA-256 hex ကို
  env `ADMIN_KEY_HASH` အဖြစ် ထည့်ပါ။ ဥပမာ key က `my-secret-key` ဆိုရင် —
  `printf %s "my-secret-key" | sha256sum` က ရတဲ့ hex ကို
  `npx wrangler secret put ADMIN_KEY_HASH` ဖြင့် ထည့်ပါ (raw key ကို code/repo
  ထဲ လုံးဝ မထည့်ပါနဲ့)။ မထည့်ထားရင် admin login က
  `admin_not_configured` ဖြင့် ပိတ်ထားပါမယ်။
- Panel ဝင်ပြီးရင် "Key ပြောင်း" tab က key အသစ် ပြောင်းနိုင်သည်
  (hash ကို directory DO ထဲ သိမ်းပြီး env hash ထက် ဦးစားပေးသည်)။
- KBZPay/WavePay နံပါတ်များကို `assets/js/pay-config.js` မှာ ထည့်ပါ။

## Backup / Restore (v31 launch)

Data နေရာများ:
- **Account တစ်ခုချင်းစီ**: သီးခြား Durable Object (`acct:<nameKey>`) ထဲတွင်
  profile/coin ledger/PIN hash/recovery hash/session/avatar သိမ်းသည်။
- **Directory** (`directory:main` DO, key `directory`): ကစားသူစာရင်း (index)၊
  challenge/invite၊ order များ၊ မေးခွန်း/ပုံ report၊ နေ့စဉ် ပြိုင်ပွဲမှတ်တမ်း၊
  private room မှတ်တမ်း၊ audit log၊ client error log သိမ်းသည်။
- **Live room** (`main` / `room:<CODE>` DO): ပွဲအတွင်း အခြေအနေသာ၊
  ပွဲပြီးလျှင် ရလဒ်ကို account DO များသို့ ပို့သည်။

Backup လုပ်နည်း:
1. Game ထဲက Admin panel ဝင်ပါ (admin key လိုသည်)။
2. **Backup** tab → "Backup JSON download" နှိပ်ပါ။ Directory data ကို
   JSON ဖိုင်အဖြစ် ရပါမည် (admin key/session လျှို့ဝှက်များ မပါဝင်ပါ)။
3. ဖိုင်ကို လုံခြုံသောနေရာတွင် သိမ်းပါ။ တစ်ပတ်တစ်ခါ လုပ်ရန် အကြံပြုသည်။

Restore မှတ်ချက်:
- Directory JSON သည် စစ်ဆေးရန်/ပြန်တည်ဆောက်ရန် အထောက်အထားဖြစ်ပြီး
  တစ်ချက်နှိပ် restore မဟုတ်ပါ။ DO storage ပျက်စီးမှုဖြစ်လျှင်
  Cloudflare dashboard မှ Durable Object data ကို စစ်ပြီး၊ လိုအပ်ပါက
  backup JSON မှ directory record ကို script ဖြင့် ပြန်ထည့်ရပါမည်။
- Account တစ်ခုချင်းစီ၏ coin/profile သည် သီးခြား DO များတွင် ရှိသောကြောင့်
  directory backup တစ်ခုတည်းဖြင့် account အားလုံး ပြန်မရနိုင်ပါ။
  အရေးကြီးသော ကာကွယ်မှုမှာ Cloudflare account ကိုယ်တိုင် လုံခြုံအောင်
  ထားခြင်းနှင့် admin key ကို မမျှဝေခြင်း ဖြစ်သည်။

## Client error log (v31)

Client မှ error ဖြစ်လျှင် အမည်/ကိုယ်ရေးအချက်အလက် မပါဘဲ
error အမည်/ဖိုင်/line/version ကိုသာ `/account/client-error` သို့ ပို့သည်။
Directory DO တွင် အများဆုံး ၁၀၀ ခု၊ dedupe + counter ဖြင့် သိမ်းပြီး
Admin panel → **Error မှတ်တမ်း** tab တွင် ကြည့်နိုင်သည်။
