# ရွှေဉာဏ်စမ်း (ShweQuiz) — တည်ဆောက်ရေး Plan

> Repo: https://github.com/YanLinnAung98/Quiz
> အခြေအနေ: Phase ၁ Yan ဖုန်းမှာ OK ပြီး (2026-12-18)။ Phase ၂ online live ပြီး (Cloudflare deploy ပြီး)။ Cinematic motion v1 ကို Yan ဖုန်းမှာ "အကုန်လုံး ထစ်တယ်" ဟု ငြင်းခဲ့သည် (2026-12-18)။ Movie-frame motion: morph ကို Yan က blur/ခေါင်းမူးဟု ငြင်းပြီး demo v2 အနားသတ် အတည်ပြု၊ "24 frame သုံး" ညွှန်ကြားချက်ဖြင့် 24-frame timeline @24fps (Host wave/talk ပုံဆွဲ ၁၆+hold ၈၊ celebrate ပုံဆွဲ ၄–၈ on twos၊ idle/think pose hold) game ထဲ ထည့်ပြီး — Yan ဖုန်းစစ်ဆေးမှု စောင့်ဆိုင်းဆဲ။ Live Show v8 TV studio
staging Yan အတည်ပြုပြီး game ထဲ ထည့်ပြီး (2026-12-18): ဘုရားပုံ မပါ၊
lobby စောင့်ဆိုင်းခန်း + profile pose card၊ Host အဝိုင်း platform၊ ပြိုင်ပွဲဝင်
ကော်ဇောနီပေါ်၊ အဖြေကွက် က/ခ ကော်ဇောနီ ဘေးနှစ်ဖက်၊ world-camera preview —
Yan ဖုန်းစစ်ဆေးမှု စောင့်ဆိုင်းဆဲ။

## ၁။ Game အနှစ်ချုပ်

မြန်မာဘာသာ quiz show game — တစ်ယောက်တည်း (Solo)၊ သူငယ်ချင်းနဲ့၊
Live survival show (၁၀ ယောက်၊ အဖြေဘက်ရွေး၊ မှားရင်ထွက်၊ နောက်ဆုံးကျန်သူနိုင်)၊
ပြိုင်ပွဲ (tournament) ပါဝင်သည်။ Free plan ဖြင့်သာ လည်ပတ်ရန် ဒီဇိုင်းဆွဲထားသည်
(`docs/FREE_PLAN.md` ကြည့်ပါ)။

## ၂။ အတည်ပြုပြီးသား ဆုံးဖြတ်ချက်များ (Yan)

- သီးသန့် Quiz game အသစ် (MyanRena ထဲ မထည့်ပါ)၊ design အရင်ပြ
- Survival mode: server room တစ်ခု၊ ကစားသူ ~၁၀ ယောက်၊ lobby မှာ 2.5D character များ၊
  ၂ ခု ရွေးချယ်စရာ မေးခွန်း၊ မှန်တဲ့ဘက်ကို ရွှေ့၊ မှားတဲ့ဘက် ထွက်၊ နောက်ဆုံးကျန်သူ နိုင်
- အစမှာ room တစ်ခုတည်း၊ ကစားသူ များလာမှ room ထပ်တိုး
- မကစားသူများ Live ကြည့်နိုင်၊ room chat ပါ၊ ကြည့်သူက အဖြေ ခန့်မှန်းကစားနိုင်
- Host: ပုံစံ ခ (တက်ကြွတဲ့ အမျိုးသမီး host၊ အချိတ်ဝတ်စုံ၊ ပန်း၊ သနပ်ခါး၊ mic ကိုင်)
  — **လူနာမည် လုံးဝ မထည့်ပါ**
- Preview က show တစ်ခုလို ဖြစ်ရမည်၊ ဒါပေမယ့် တကယ့် game ထဲမှာ
  ဖန်တီးနိုင်တဲ့ design သာ ပြရမည် (AI mockup ကို ကတိအဖြစ် မပြပါ)
- Host ဝင်လာပုံ: Spotlight နဲ့ အလယ်မှာ ပေါ်လာမယ်
- Character graphic: **Chibi ချစ်စရာပုံစံ** (Host sheet Yan ကြိုက်ပြီး)
- နောက်ပိုင်း user တွေက ရွေးထားတဲ့ character ကို game ထဲက ပိုက်ဆံ (coin) နဲ့
  အလှဆင်နိုင်ရမည် (ဝတ်စုံ/ဆံပင်/မျက်မှန်/effect/podium/အောင်ပွဲခံ animation)
  — အလှအပအတွက်သာ၊ ကစားရာမှာ အသာစီး မပေးပါ
- တည်ဆောက်မယ့်နေရာ: ဒီ repo (YanLinnAung98/Quiz)

## ၃။ မဆုံးဖြတ်ရသေးတာများ (Yan ဆုံးဖြတ်ရန်)

1. Game နာမည် "ရွှေဉာဏ်စမ်း / ShweQuiz" နဲ့ indigo+gold အရောင် အတည်ပြုမလား
2. Survival mode နာမည် "ရှင်သန်ဉာဏ်စမ်း" နဲ့ tap-to-walk ထိန်းချုပ်ပုံ
3. Show အချိန် သတ်မှတ် (ည ၇/၈/၉) လား၊ အမြဲဖွင့်ထားမလား (အကြံပြု: အချိန်သတ်မှတ်)
4. ကစားသူ ၁၀ မပြည့်ရင် bot ဖြည့်မလား၊ နည်းနည်းနဲ့ စမလား (အကြံပြု: ၆ ယောက်ကစ)
5. ပွဲထဲ disconnect ဖြစ်ရင် entry fee ပြန်ပေးမလား (အကြံပြု: ပြန်ပေး)
6. ကစားသူ character ၆ ယောက် sheet သဘောကျလား
7. ~~Phase ၁ စဆောက်ဖို့ အတည်ပြုချက်~~ — Yan အတည်ပြုပြီး ("professional အဆင့် ဖန်တီးတော့")၊ Phase ၁ ဆောက်ပြီး

## ၄။ နည်းပညာ အစီအစဉ် (Free plan)

| အပိုင်း | နည်းလမ်း |
|---|---|
| Game client | Web/PWA အရင် (GitHub Pages) → နောက်မှ Android APK wrapper |
| အကောင့်/profile/coin/သူငယ်ချင်း | Firebase (Spark free) — Firestore အနည်းဆုံးသုံး |
| Live room/chat/ခန့်မှန်း/reaction | Cloudflare Durable Object တစ်ခု (room တစ်ခု)၊ WebSocket broadcast |
| အဖြေမှန် ဖုံးကွယ်ရေး | Server (Durable Object) က referee — အဖြေကို client ကို ကြိုမပို့ပါ |
| Solo မေးခွန်း | ဖုန်းထဲ cache၊ offline ကစားနိုင် |
| Leaderboard | Top-100 snapshot cache |

အသေးစိတ် ချွေတာနည်းများ `docs/FREE_PLAN.md` တွင်ရှိသည်။

## ၅။ အဆင့်လိုက် တည်ဆောက်ရေး (Phase များ)

> စည်းကမ်း: အဆင့်တစ်ခု Yan ဖုန်းမှာ OK မရသေးဘဲ နောက်အဆင့် မစပါ။
> Design ကို real code နဲ့ ဆွဲ၊ screen တစ်ခု အရင်ဆောက်၊ screenshot နဲ့ design
> ယှဉ်ပြပြီး အတည်ပြုမှ ကျန်တာ ဆက်ဆောက်မည်။

### Phase ၁ — အခြေခံ game (Solo + profile)
- Project scaffold (PWA)၊ design template အတိုင်း screen များ
- Guest အရင် ဝင်ကစား၊ နောက်မှ အကောင့်ချိတ်နိုင်
- Solo quiz (အမျိုးအစားရွေး၊ အဖြေရှင်းလင်းချက်၊ report ခလုတ်)
- Character ရွေးချယ်မှု (chibi ၆ ယောက်) + profile
- နေ့စဉ်ဆု/တာဝန်၊ coin စနစ် (local အရင်)
- မေးခွန်းဘဏ် အခြေခံ + admin ထည့်သွင်းပုံ
- **စစ်ဆေးချက်:** Yan ဖုန်းမှာ template နဲ့ တူညီမှု၊ Solo အပြည့်ကစားနိုင်

### Phase ၂ — Live survival show (ဆောက်ပြီး၊ Yan ဖုန်းစစ်ရန်)
- Cloudflare Worker + Durable Object room တစ်ခု (`worker/`) — referee + chat + ခန့်မှန်း + reaction၊
  အဖြေမှန် server မှာသာ၊ ကစားနေဆဲသူ chat/ခန့်မှန်း % lock ပြီးမှ မြင်ရ (anti-cheat)
- တန်းစီစနစ် (champion ၂ ပွဲ စောင့်)၊ ready check ၁၅ စက္ကန့် (၆–၁၀ ယောက်)၊
  lobby stage (spotlight host ဝင်လာပုံ)၊ ဝင်ကြေး ◉ ၁၀၀၊ ဆု ကစားသူ × ◉ ၅၀၀
- Survival ပွဲ: ၂ ရွေးချယ်စရာ၊ ၁၀ စက္ကန့် ဘက်ရွေး/ပြောင်း၊ မှားရင်ထွက်၊
  အားလုံးမှားရင် revive၊ အကျော့ ၁၁+ အချိန်လျော့ (၇/၅ စက္ကန့်)၊ disconnect ၂၀ စက္ကန့် grace + ဝင်ကြေး ပြန်ပေး
- ကြည့်သူ mode: ခန့်မှန်း %၊ chat (slow-mode)၊ reaction၊ ကြည့်သူ ၈၀ အထိ
- Server URL မထည့်ရသေးခင် "အစမ်းပွဲ (bot များ)" demo ပွဲအပြည့် ကစားနိုင်သည် (online အတု မလုပ်)
- **ကျန်စစ်ဆေးချက်:** Yan Cloudflare deploy + URL ထည့်၊ ဖုန်း ၂ လုံးဖြင့် တကယ့် online ပွဲ စမ်းကစား

### Phase ၃ — သူငယ်ချင်း + ပြိုင်ပွဲ + ဆိုင်
- သူငယ်ချင်း ရှာ/ထည့်၊ async challenge အရင်၊ နောက် live 1v1
- နေ့စဉ်/အပတ်စဉ် async ပြိုင်ပွဲ၊ ၁၆ ယောက် live knockout
- ဆိုင်: coin ထုပ် (KBZPay/WavePay + admin အတည်ပြု)၊ အကူအညီကတ် (Solo သာ)
- Character အလှဆင်ပစ္စည်းများ (စမ်းဝတ်ကြည့်၊ အိတ်ထဲသိမ်း၊ lobby/live/result မှာပေါ်)
- Leaderboard
- **စစ်ဆေးချက်:** Yan ဖုန်းစစ် + ငွေပေးချေမှု စမ်းသပ်

### Phase ၄ — ထုတ်ဝေရေး ပြင်ဆင်မှု
- မေးခွန်း ၁,၀၀၀+ စစ်ဆေးပြီး ဖြည့်တင်း
- Room ထပ်တိုးစနစ် (ကြည့်သူ ~၈၀ ကျော်/တန်းစီ ၅ မိနစ်ကျော်ရင်)
- Android APK wrapper၊ စွမ်းဆောင်ရည်/အပူ/ဘက်ထရီ စစ်

## ၆။ Character / Motion စံနှုန်း

- Chibi ပုံစံ၊ Host sheet နဲ့ ကစားသူ ၆ ယောက် sheet က အခြေခံ reference
- Real build မှာ frame-animation sprite သုံးမည် (CSS placeholder မဟုတ်)
- Motion: movie-frame (ဆွဲထားသော frame သာ၊ morph/warp လုံးဝ မသုံးပါ — blur/ခေါင်းမူး)
  24-frame timeline @24fps on ones; ပုံဆွဲမလုံလောက်ရင် hold/on-twos ဖြင့် ဖြည့်ပြီး
  ပုံဆွဲအရေအတွက်အမှန်ကို အမြဲ ဖော်ပြသည်; PNG-transform/slide လုံးဝ မသုံးပါ

## ၇။ လက်ရှိ ဖိုင်များ

- `design/template.html` — ၁၃ screen template (real code)
- `design/preview-sequence.html` — Live show preview sequence demo
- `docs/FREE_PLAN.md` — Free plan ချွေတာရေး အစီအစဉ်
- `questions/starter-questions.md` — စတင်မေးခွန်း ၃၆ ခု (draft၊ စစ်ဆေးရန်လို)
- `worker/` — Live server (Cloudflare Worker + Durable Object) + unit tests
- `assets/js/live.js` — Live client (online + bot demo) · `assets/js/config.js` — server URL ထည့်ရန်

## ၈။ အဆင့်ဆင့် ကျန်ရှိမှု (Yan: "အဆင့်ဆင့်လုပ်သွားပါ" — 2026-12-18)

1. **Step 1 — အကောင့် + server coin ledger (v19, ဆောက်ပြီး deploy စောင့်)**
   အမည်+PIN register/login၊ recovery code တစ်ကြိမ်သာ၊ account တစ်ခုချင်းစီ
   AccountStore Durable Object၊ PIN/token hash သာ သိမ်း၊ guest migration cap၊
   sync delta clamp + တစ်နာရီ ledger cap၊ server profile အမှန်။
2. **Step 2 — online သူငယ်ချင်း (v20, ဆောက်ပြီး deploy စောင့်)**
   အမည်ရှာ (exact+prefix)၊ friend request လက်ခံ/ငြင်း၊ server သိမ်း
   စာရင်း (level/character/last active)၊ remove/block၊ async online
   စိန်ခေါ်မှု (မေးခွန်း ၁၀ ခုအတူတူ၊ server အမှတ်တွက်၊ အနိုင်ဆု ◉၂၀၀
   server ledger၊ W/L tally)၊ Live ဖိတ်ခေါ် link/code၊ notification badge။
   Directory/challenge ကို "directory:main" AccountStore DO ထဲ သိမ်းသည်
   (binding အသစ် မလို)။
3. **Step 3 — မေးခွန်း ၁,၀၀၀ (v24 live)**
4. **Step 4 — ငွေပေးချေမှု + admin panel (v25, ဆောက်ပြီး push/deploy စောင့်)**
   Coin ထုပ် order (SQ-XXXXXX) → KBZPay/WavePay လွှဲ → slip နံပါတ် +
   ပို့သူအမည် တင် → admin (#admin panel) စစ်ဆေးအတည်ပြုမှ coin
   server ledger ဝင် (idempotent)၊ ပယ်ရင် အကြောင်းရင်း ပြသည်။
   Order များ directory DO ထဲ သိမ်းသည် (binding အသစ် မလို)။
   Admin: order approve/reject၊ ကစားသူရှာ + coin ညှိ (audit log)၊
   မေးခွန်း report စာရင်း၊ စာရင်းအင်း၊ key ပြောင်း။
   **Yan လုပ်ရန်:** `assets/js/pay-config.js` မှာ KBZPay/WavePay
   နံပါတ်+အမည် ထည့်ပါ ("Yan ထည့်ရန်" placeholder)။ Admin key
   အစမှာ server env `ADMIN_KEY_HASH` (SHA-256 hex) ထည့်မှ panel
   ဝင်ရမည် — မထည့်ရင် admin login ပိတ်ထားသည်။ ဝင်ပြီးရင်
   panel ထဲက key အသစ် ပြောင်းနိုင်သည်။
   Coin ပြန်ထုတ်/လွှဲ မရပါ (အလှအပအတွက်သာ၊ အနိုင်ဝယ်မရ)။
5. Step 5 — Android APK

## ၉။ v27 — Private room + Live 1v1 + performance (2026-12-19, push/deploy စောင့်)

- **ကိုယ်ပိုင်အခန်း:** code/link ဖြင့် သူငယ်ချင်းတွေ သီးခြား DO room
  (`/ws?room=CODE`) ထဲ ဝင်ကစား၊ host က ပွဲစ ဆုံးဖြတ် (အနည်းဆုံး ၂ ယောက်၊
  bot ဖြည့် toggle)၊ ကြည့်သူလင့်ခ် (`&watch=1`)၊ ဝင်ကြေး/ဆု မရှိ (coin farm ကာကွယ်)။
- **Live 1v1:** မေးခွန်း ၁၀ ခု၊ အဖြေ ၄ ခု၊ နှစ်ယောက် တစ်ပြိုင်နက် ဖြေ၊
  ပထမအဖြေ lock၊ မှန် ၁၀၀ + မြန်နှုန်း bonus ၅၀ အထိ၊ သူငယ်ချင်းစာမျက်နှာက
  "1v1 Live" ခလုတ် + link မျှဝေ။
- **Performance:** motion.js (1.3MB) boot က ဖယ်ပြီး first mount မှ lazy load၊
  SW precache က motion/audio/stage/intro ဖယ် (runtime cache)၊ loading
  screen (host logo + progress)။ First load ~1.76MB (gzip ~739KB)၊
  lazy စုစုပေါင်း ~2.78MB (gzip ~2.08MB) နောက်မှ လိုမှ ဆွဲသည်။
- UI: home hero အသစ် (မကြာမီ tag/ပုံသေအချိန် ဖယ်)၊ toast အမျိုးအစား၊
  correct/wrong haptic (vibrate setting လေးစား)။
- **Payment ဆက်ပိတ်ထားသည်** (Yan: မသုံးသေးဘူး)။

## ၁၀။ v30 — Real server tournament (2026-12-19, local ဆောက်ပြီး push/deploy စောင့်)

- **နေ့စဉ် ပြိုင်ပွဲ အစစ်:** နမူနာ ကစားသူ စာရင်း ဖယ်ရှားပြီး server-verified
  ပြိုင်ပွဲ ဖြစ်လာသည်။ Asia/Yangon ရက်အလိုက် လူတိုင်း မေးခွန်း ၁၀ ခု
  အတူတူ (မေးခွန်း ၁,၀၀၀ ဘဏ်မှ server က ရွေးသည်)၊ အကောင့်တစ်ခုလျှင်
  တစ်ရက် တစ်ကြိမ်သာ၊ attempt ကို server မှာ သိမ်းထားလို့ disconnect/
  reload ဖြစ်လည်း ဆက်ကစားနိုင်သည် (လက်ရှိမေးခွန်း အချိန်က ဆက်သွားသည်)။
- **Anti-cheat:** အဖြေမှန်/ရှင်းပြချက်ကို ဖြေပြီးမှ (သို့) အချိန်ကုန်မှ
  ပြသည်။ မေးခွန်းတစ်ခုချင်း server clock (လွယ် ၂၀/အလယ် ၁၅/ခက် ၁၀
  စက္ကန့် + network grace ၁.၅ စက္ကန့်)၊ အမှတ် ၁၀၀ + မြန်နှုန်း bonus
  ကို server က တွက်သည်။ ရွေးချယ်စရာ အစဉ်ကို ကစားသူအလိုက် shuffle။
  ရှင်းပြချက် ဖတ်နေချိန်မှာ နောက်မေးခွန်း clock မစပါ။
- **အဆင့်ဇယား အစစ်:** ယနေ့ top 50 (အဆင့်/အမည်/character/profile
  photo/အမှတ်/အဖြေမှန်) + ကိုယ့်အဆင့် + ပါဝင်သူဦးရေ။ အပတ်စဉ်က
  တနင်္လာ–တနင်္ဂနွေ နေ့စဉ်အမှတ် စုပေါင်း (Solo အမှတ် မပါ)။
  ဧည့်သည် ကြည့်နိုင်ပြီး ကစားဖို့ အကောင့် လိုသည်။
- **ဆု:** အဖြေမှန် ၁ ခုလျှင် ◉ ၂၀ (အများဆုံး ◉ ၂၀၀)၊ ပြီးတာနဲ့
  server ledger ထဲ တစ်ကြိမ်သာ ဝင်သည် (idempotent)။ **အဆင့် ၁
  အပိုဆု ◉ ၂၀၀ ကို ဖယ်လိုက်သည်** — အဆင့်က နေ့ကုန်မှ အတည်ဖြစ်လို့
  စောစော ပေးလို့ မရပါ။ Hero စာသား «ဆု ◉ ၂၀၀ အထိ» ဟု အမှန်အတိုင်း
  ပြင်ထားသည်။
- **သိမ်းဆည်းမှု:** attempt/board များကို directory DO
  (`directory:main`) ထဲ သိမ်းသည် — class/binding အတူတူပဲ၊
  **binding အသစ် မလိုပါ**။ ဒါပေမယ့် worker code အသစ် ပါလို့
  **Cloudflare worker redeploy လိုပါတယ်** (push နဲ့အတူ)။
- **ကန့်သတ်ချက် အမှန်အတိုင်း:** ကစားသူအချင်းချင်း အဖြေ မျှဝေတာကို
  လုံးဝ တားလို့ မရပါ (မေးခွန်း အတူတူ ဖြစ်လို့)။ အကောင့်အသစ်
  ထပ်ဖွင့်ပြီး ကစားတာကိုလည်း လုံးဝ မတားနိုင်ပါ။ အဆင့်က နေ့အတွင်း
  ပြောင်းနိုင်သည်။ အဆင့်ဇယား screen (#s-board) နမူနာစာရင်းက
  ဒီ version မှာ ကျန်သေးသည် (ပြိုင်ပွဲ/အပတ်စဉ်ကတော့ အစစ် ဖြစ်ပြီ)။
- **Payment ဆက်ပိတ်ထားသည်** (PAY_ENABLED=false၊ မထိပါ)။
  Host အမည် မပါ၊ Live show မှာ ဘုရားပုံ မပါ (မပြောင်းပါ)။
- **စစ်ဆေးချက်:** worker tournament test ၁၀ ခု + worker suite
  (v30-continue မပါ) ၅၇/၅၇၊ headless client test (stub server)
  ၂၄/၂၄၊ screenshot populated/empty 412×915 + 390×844။
  Yan ဖုန်းစစ်ဆေးမှု စောင့်ဆိုင်းဆဲ — push/deploy မလုပ်ရသေးပါ။

## ၁၁။ v30-continue — stats/rooms/season/push/performance (2026-12-19, local)

- **Duel/private stats (server-recorded):** ပွဲပြီးတိုင်း room DO က
  အကောင့်ဝင်ထားသော ကစားသူတစ်ဦးချင်းရဲ့ account DO ကို internal
  `int-match-result` ပို့သည် — session token စစ်ပြီး idempotent ref
  ဖြင့် duel W/L/D + private matches/wins မှတ်သည်။ Profile sync ဖြင့်
  အတု လုပ်၍ မရပါ။ Profile stats + achievement ၄ ခု
  (duel-first/duel-wins-10/private-champion/season-star) ပါဝင်သည်။
- **Room code reservation:** server (directory DO) က code ထုတ်/
  reserve လုပ်သည် (collision မရှိ၊ ၆ နာရီ သက်တမ်း၊ active ၅၀၀ cap)။
  Code ဖြင့် ဝင်လျှင် mode (survival/duel) + bots ကို server က
  auto-detect လုပ်သည်။ Reserve မလုပ်ထားသော code ကို WebSocket
  မှာ ငြင်းသည်။ Friends duel ကလည်း reserve လုပ်ပြီးမှ link ပို့သည်။
- **Performance:** `images.js` 719,256 B (gzip 544,962) ကို ခွဲလိုက်သည် —
  first load `images.js` (host-wave + loader) 81,561 B (gzip 61,463)
  သာ ကျန်ပြီး contestant ၆ ပုံ (`images-chars.js` 391,908 B) နဲ့
  host pose များ (`images-host.js` 247,927 B) ကို လိုမှ lazy load
  လုပ်သည်။ First-load image JS ~638 KB raw / ~484 KB gzip လျော့သည်။
- **Season:** တစ်လတာ season card တစ်ခုတည်း (tournament weekly
  board အောက်၊ banner ထပ် မရှိ) — season missions ၅ ခု (local
  counter + account sync, claim ဆု ◉၂၀၀–၄၀၀)၊ season badge tier
  (ကြေး/ငွေ/ရွှေ/စိန်၊ server season score အပေါ်)၊ season
  leaderboard က server အစစ် (လအတွင်း နေ့စဉ်ပြိုင်ပွဲ အမှတ် စုပေါင်း၊
  နမူနာ မဟုတ်ပါ)။ Profile မှာ season badge chip ပြသည်။
- **Web Push (opt-in):** VAPID keypair ကို server က ထုတ်ပြီး
  directory DO မှာ သိမ်းသည် (private key client ကို မပို့ပါ)။
  Settings မှာ ဖွင့်လျှင် subscribe လုပ်ပြီး friend request /
  challenge create / challenge result အတွက် RFC 8291 aes128gcm
  encrypted push ပို့သည်။ Browser/PWA မှာသာ ရသည် — Android
  WebView APK မှာ Web Push မရပါ (UI မှာ အမှန်အတိုင်း ပြောထားသည်)။
  တကယ့် ဖုန်း push စမ်းသပ်မှု မလုပ်ရသေးပါ။
- **Bug fix:** live join မှာ avatar identity မပို့မိတာကို ပြင်ပြီး
  account session ကိုပါ ပို့သည် (stats မှတ်ရန်)။ Lazy asset
  version stale (stage/audio-pack v29) များကို v30 ပြင်သည်။
- **စစ်ဆေးချက်:** worker suite ၆၃/၆၃ (tournament ၁၀ + v30-continue
  ၆ အပါ)၊ headless ၃၁/၃၁၊ season/profile screenshot 412×915 +
  390×844။ SW cache `shwequiz-v30`။ Payment ဆက်ပိတ်ထားသည်။
  Push/deploy မလုပ်ရသေးပါ — parent လုပ်မည်။ Worker redeploy လိုသည်။
