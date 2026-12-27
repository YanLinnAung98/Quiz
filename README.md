# ရွှေဉာဏ်စမ်း (ShweQuiz)

မြန်မာဘာသာ quiz show game — Solo၊ Live survival show၊ သူငယ်ချင်း၊
နေ့စဉ်/အပတ်စဉ်/ရာသီ ပြိုင်ပွဲ၊ ကိုယ်ပိုင်အခန်း၊ 1v1 duel။
Free plan ဖြင့် လည်ပတ်ရန် ဒီဇိုင်းဆွဲထားသည်။
Live: https://yanlinnaung98.github.io/Quiz/ · လက်ရှိ version **v36**

## အခြေအနေ (ရိုးသားစွာ)

- **Phase ၁ (Solo အခြေခံ) Yan ဖုန်းမှာ OK ပြီး။ BGM v3 အတည်ပြုပြီး။**
- Live Show stage/motion ကို အကြိမ်ကြိမ် ပြင်ဆင်ခဲ့သော်လည်း
  **Yan ဖုန်းမှာ နောက်ဆုံး အတည်ပြုချက် မရသေးပါ** — ယခင် version များမှာ
  motion ထစ်ခြင်း၊ blur၊ design နဲ့ မတူခြင်းတို့ကို Yan က ဖုန်းစမ်းပြီး
  ငြင်းခဲ့ဖူးသည်။ လက်ရှိ build ကို Yan ဖုန်းစစ်ဆေးမှု စောင့်ဆိုင်းဆဲ ဖြစ်သည်။
- **ဖုန်း ၂ လုံးဖြင့် တကယ့် online ပွဲ စမ်းကစားမှု မလုပ်ရသေးပါ။**
- **ငွေပေးချေမှု ဆောက်ထားပြီး ပိတ်ထားသည်** (`assets/js/pay-config.js` မှာ
  `PAY_ENABLED = false`၊ Yan: "pay ကို ခဏ ပိတ်ထားလိုက် မသုံးသေးဘူး")။
  Coin ထုပ် ဈေးနှုန်းများ Yan အတည်ပြုထားခြင်း မရှိသေးပါ။
- Host မှာ လူနာမည် လုံးဝ မပါပါ။ Live Show သည် TV studio သက်သက် —
  ဘုရားပုံ/စေတီ မပါပါ။
- Android wrapper (`android/`) — targetSdk 36 / compileSdk 36 / minSdk 26
  (Week 1). **Play Store မတင်ရသေးပါ။**
- **v36 (Professional Phase 2, Week 5 + Technical)** — အကောင့်ဖျက်ခြင်း
  (app အတွင်း PIN+DELETE + web `delete-account.html`)၊ chat report/block
  (admin စစ်ဆေးစာရင်းပါ)၊ privacy policy စာမျက်နှာ (`privacy.html`)၊
  PII မပါ analytics (စုစုပေါင်း ကိန်းဂဏန်းသာ)၊ မေးခွန်း report စစ်ဆေးမှု
  (admin က ဖယ်/ပြင် မှတ်နိုင်ပြီး ဖယ်ထားသော မေးခွန်း pool မှ ထွက်သည်)၊
  Live ဆု server credit၊ sync cap တင်းကျပ်မှု (အသေးစိတ်
  `docs/SERVER_AUTHORITY.md`)၊ Play Store asset မူကြမ်း
  (`docs/play-store/`)၊ signed AAB ပြင်ဆင်မှု (keystore က GitHub Secrets
  မှာသာ — Yan အဆင့်များ သီးခြား ပေးထားသည်)။ **Yan ဖုန်း အတည်ပြုချက်
  မရသေးပါ။**

## ပါဝင်မှုများ

- **Solo quiz** — အမျိုးအစားရွေး၊ ခက်ခဲမှုအဆင့်၊ မေးခွန်း ၅/၁၀ ခု၊
  အချိန်ကန့်သတ်၊ ရှင်းပြချက်၊ မေးခွန်းမှား report၊ ၅၀:၅၀ နှင့်
  အချိန်တိုး အကူအညီကတ် (Solo သာ)။ **Offline ကစားနိုင်သည်** (PWA cache)။
- **မေးခွန်း ၁,၀၀၀ ခု** — `data/questions.js` (အဖြေစစ်ပြီး၊ ရှင်းပြချက်ပါ)။
- **အကောင့်** — အမည် + PIN register/login၊ recovery code၊ guest အရင်
  ကစားပြီး နောက်မှ အကောင့်ဖွင့်ရင် တိုးတက်မှု တင်သွင်းပေးသည်။
  Coin/XP/ပစ္စည်းများ server မှာ သိမ်းသည် (Cloudflare Worker)။
- **Live survival show** — ကစားသူ ၁၀ ယောက် (လူမပြည့်ရင် bot ဖြည့်)၊
  က/ခ ဘက်ရွေး၊ မှားရင်ထွက်၊ revive၊ champion ဆု၊ ကြည့်သူ ခန့်မှန်း %၊
  chat (slow-mode)၊ reaction။ Server က referee — အဖြေမှန်ကို
  lock မတိုင်ခင် client ကို မပို့ပါ။ Server ချိတ်မရရင် ရှင်းရှင်းလင်းလင်း
  တပ်ထားသော "အစမ်းပွဲ (bot များ)" demo ကစားနိုင်သည် (online အတု မလုပ်ပါ)။
- **သူငယ်ချင်း** — အမည်ရှာ၊ friend request လက်ခံ/ငြင်း၊ block/unblock၊
  အချိန်မတူဘဲ စိန်ခေါ်ပြိုင် (async challenge၊ မေးခွန်း ၁၀ ခု အတူတူ၊
  server အမှတ်တွက်)၊ Live ဖိတ်ခေါ် code/link။
- **ကိုယ်ပိုင်အခန်း + 1v1 duel** — code/link ဖြင့် သီးခြားအခန်း၊ host က
  ပွဲစ ဆုံးဖြတ်၊ bot ဖြည့် toggle၊ ဝင်ကြေး/ဆု မရှိ။ Duel: မေးခွန်း ၁၀ ခု၊
  အဖြေ ၄ ခု၊ မြန်နှုန်း bonus။
- **ပြိုင်ပွဲ (server အစစ်၊ နမူနာ မပါ)** — နေ့စဉ် (Asia/Yangon ရက်အလိုက်
  လူတိုင်း မေးခွန်း ၁၀ ခု အတူတူ၊ တစ်ရက် တစ်ကြိမ်၊ ဆု အဖြေမှန် × ◉၂၀)၊
  အပတ်စဉ် (တနင်္လာ–တနင်္ဂနွေ စုပေါင်း)၊ ရာသီ (တစ်လတာ စုပေါင်း +
  season missions + badge tier)။ ဧည့်သည် အဆင့်ဇယား ကြည့်နိုင်ပြီး
  ကစားဖို့ အကောင့် လိုသည်။
- **Profile** — character ၆ ယောက် ရွေးချယ်မှု၊ **profile photo တင်နိုင်**
  (256×256 JPEG၊ report/admin ဖယ်ရှားစနစ်ပါ)၊ stats၊ achievement
  တံဆိပ်များ၊ ဆက်တင်များ (ဂီတ/အသံ/တုန်ခါမှု toggle — သိမ်းထားသည်)။
- **ဆိုင်** — အကူအညီကတ်၊ Live Show profile pose/frame/နောက်ခံ၊
  စင်တက် effect၊ character အလှဆင်ပစ္စည်း (အလှအပအတွက်သာ၊
  live ပွဲထဲမှာ မဝယ်ရ၊ အသာစီး မရပါ)။ Coin ထုပ်များ — ငွေပေးချေမှု
  ပိတ်ထားသောကြောင့် ဝယ်မရသေးပါ။
- **နေ့စဉ်ဆု + တာဝန်များ**၊ Web Push အကြောင်းကြားစာ (browser/PWA သာ၊
  Android WebView မှာ မရပါ — တကယ့် ဖုန်း push စမ်းသပ်မှု မလုပ်ရသေးပါ)။
- **v35 (Professional Phase 1, Weeks 2–4)** — ကစားသူသစ် လမ်းညွှန်
  (ကျော်နိုင်၊ ပြန်ကြည့်နိုင်) + "ချက်ချင်းကစား" အဓိကခလုတ် (ပထမပွဲ
  မေးခွန်းလွယ် ၅ ခု)၊ Home သပ်ရပ်မှု (install banner ထပ် ဖယ်ပြီး)၊
  offline bar + နေရာတိုင်း ထပ်ကြိုးစားခလုတ်၊ ဆက်တင် animation
  လျှော့မှု toggle (prefers-reduced-motion ပါ လေးစား)၊ design system
  (ရွှေ = ဆု/အဓိကသာ၊ အစိမ်း/အနီ = အမှန်/အမှားသာ ✓/✗ ပါ၊ ထိရမယ့်နေရာ
  ≥48px)၊ ဒီနေ့ စိန်ခေါ်ပွဲ ရှင်းလင်းချက် strip၊ Live Show နေ့တိုင်း
  ည ၈:၀၀ (Asia/Yangon) countdown + သတိပေးချက် opt-in (အချိန်ဇယားက
  အသိပေးရန်သာ — တန်းစီ အချိန်မရွေး ဖွင့်ထားသည်; သတိပေးချက်က
  app ဖွင့်ထားစဉ်သာ၊ server scheduled push မဟုတ်သေးပါ)၊ bot ကို
  lobby/arena/ရလဒ် အားလုံးမှာ BOT တပ်ထားသည်၊ share စာသားတိုင်း
  app link ပါသည်။ **Yan ဖုန်း အတည်ပြုချက် မရသေးပါ။**
- **PWA** — manifest + service worker (shell cache `shwequiz-v36`၊
  offline Solo) + icon။

## ဖွင့်ကြည့်ရန်

Static site ဖြစ်သည်၊ build မလိုပါ။

```bash
python3 -m http.server 8000
# browser မှာ http://localhost:8000 ဖွင့်ပါ
```

GitHub Pages တွင် root ကနေ တိုက်ရိုက် ထုတ်ဝေသည်။
Server: `worker/` — Cloudflare Worker + Durable Object
(deploy အဆင့်ဆင့်ကို `worker/README.md` တွင် ကြည့်ပါ)။
Worker test: `node --test worker/test/*.test.mjs` (73 tests)။

## ဖိုင်ဖွဲ့စည်းပုံ

- `index.html` — screen အားလုံး
- `assets/css/app.css` — indigo stage + gold design
- `assets/js/app.js` — Solo/profile/ဆိုင်/ပြိုင်ပွဲ client
- `assets/js/live.js` — Live show client (online + bot demo)
- `assets/js/account.js` / `friends.js` / `pay.js` / `avatar.js` —
  အကောင့် / သူငယ်ချင်း / ငွေပေးချေမှု (ပိတ်ထား) / profile photo
- `assets/js/config.js` — Live server URL · `assets/js/pay-config.js` — pay ဆက်တင်
- `data/questions.js` — မေးခွန်းဘဏ် ၁,၀၀၀
- `worker/` — Cloudflare Worker server + unit tests (`worker/test/`)
- `android/` — Android wrapper (targetSdk 36)
- `sw.js`, `manifest.webmanifest` — PWA
- `PLAN.md` — တည်ဆောက်ရေး အစီအစဉ်နှင့် version မှတ်တမ်း

## ကန့်သတ်ချက်များ (ရိုးသားစွာ)

- Coin အချို့ client-authoritative ဖြစ်နေသေးသည် (sync clamp + ledger
  cap ဖြင့် ကန့်သတ်ထားသော်လည်း အပြည့်အဝ server-authoritative မဟုတ်သေးပါ)။
- Live room state သည် Durable Object memory ထဲမှာ ရှိသည်။
- Solo coin က client-reported + server clamp သာ ဖြစ်သည် (အပြည့်အဝ server-scored မဟုတ်သေးပါ)။
- Motion သည် ဆွဲထားသော frame များ (movie-frame) ဖြစ်ပြီး
  ပုံဆွဲအရေအတွက် အကန့်အသတ် ရှိသည် — Yan ဖုန်း အတည်ပြုချက် စောင့်ဆဲ။
