# ရွှေဉာဏ်စမ်း (ShweQuiz)

မြန်မာဘာသာ quiz show game — Solo၊ Live survival show၊ သူငယ်ချင်း၊ ပြိုင်ပွဲများ။
Free plan ဖြင့် လည်ပတ်ရန် ဒီဇိုင်းဆွဲထားသည်။

## အခြေအနေ

**Phase ၁ Yan ဖုန်းမှာ OK ပြီး။ Phase ၂ (Live survival show) online live ပြီး**
(Cloudflare Worker deploy ပြီး၊ `assets/js/config.js` တွင် wss URL ထည့်ပြီး)။
**Movie-frame motion (Yan အတည်ပြုပြီး၊ 2026-12-18)** — morph motion ကို Yan က
blur/ခေါင်းမူးသည်ဟု ငြင်းပြီး movie-frame demo v2 အနားသတ်ကို အတည်ပြုကာ
"24 frame သုံး" ဟု ညွှန်ကြားခဲ့သည်။ Morph/warp လုံးဝ မပါ၊ ဆွဲထားသော frame သာ။
24-frame timeline @24fps on ones: Host wave/talk = ပုံဆွဲ ၁၆ ပုံ + hold ၈;
တိုက်ပုံ celebrate = ပုံဆွဲ ၈ ပုံ on twos; ကျန် celebrate = ပုံဆွဲ ၄ ပုံ on twos
ping-pong x2; idle/think = ပုံဆွဲ ၁ ပုံ hold (မျက်တောင်/အသက်ရှူ မပါ);
မျက်မှန်ဦး celebrate = pose hold (sheet စောင့်ဆိုင်း)။ Generator:
`tools/make_motion_movie.py`။ Game ထဲ ထည့်ပြီး Yan ဖုန်းစစ်ဆေးမှု စောင့်ဆိုင်းဆဲ။
**Live Show v8 TV studio staging (Yan approved, 2026-12-18)** — ဘုရားပုံ မပါ၊
TV studio ခန်း သက်သက်: lobby စောင့်ဆိုင်းခန်း + မျက်နှာပြင်ကြီး + တံခါးမီးနီ +
ကိုယ်တစ်ပိုင်း profile pose card များ; studio စင် LED wall၊ Host စင်အလယ်
အဝိုင်း platform ပေါ်၊ ပြိုင်ပွဲဝင်များ ကော်ဇောနီပေါ်၊ အဖြေကွက် က/ခ ကော်ဇောနီ
ဘေးနှစ်ဖက် + signal တိုင် (မှန်စိမ်း/မှားနီ)၊ မှားသူ ထွက်၊ ကျန်သူ ကော်ဇောနီ
အလယ် ပြန်စု၊ champion platform ရှေ့ confetti။ Preview = world-camera
(wide → Host dolly-in → pull-back၊ စင်+လူ+ပတ်ဝန်းကျင် အတူကြီး/အတူဝေး)။
Backdrop များ `assets/js/stage.js` တွင် lazy load (live ဝင်မှသာ)။
Yan ဖုန်းစစ်ဆေးမှု စောင့်ဆိုင်းဆဲ။
**Live Show v6 (Yan approved preview v5 + BGM v3, 2026-12-18)** — TV stage
environment အဆင့်မြှင့် (ရွှေတိုင်၊ မီးပုံး၊ အချိတ်အနားသတ်၊ သစ်သားစင်၊ ကော်ဇောနီ၊
ပန်းအိုး၊ မြူ၊ ပရိသတ်)၊ lobby ကိုယ်တစ်ပိုင်း profile pose card များ၊ signal-light
တိုင် ၂ တိုင် + မြေကွက်လပ် ၂ ခု (မှန်စိမ်း/မှားနီ)၊ မှားသူ စင်အောက်ဆင်းထွက်၊
ကျန်သူ အလယ်ပြန်စု၊ profile pose/frame/နောက်ခံ ဆိုင်မှာ ဝယ်/တပ် (live ထဲ မဝယ်ရ)၊
TV show BGM cue များ WebAudio synthesis (`assets/js/bgm.js`၊ mute ခလုတ်ပါ)။
Yan ဖုန်းစစ်ဆေးမှု စောင့်ဆိုင်းဆဲ။
သူငယ်ချင်း / ပြိုင်ပွဲ / ငွေပေးချေမှုတို့သည် Phase ၃ အတွက် "မကြာမီ" ဖြစ်သည်။

## Phase ၁ ပါဝင်မှုများ

- Guest အရင် ဝင်ကစား၊ အမည်သိမ်း၊ တိုးတက်မှု localStorage တွင် သိမ်း
- Solo quiz: အမျိုးအစား ၆ မျိုး၊ ခက်ခဲမှုအဆင့်၊ မေးခွန်း ၅/၁၀ ခု၊ အချိန်ကန့်သတ်၊
  အဖြေရှင်းလင်းချက်၊ မေးခွန်းမှား report၊ ၅၀:၅၀ နှင့် အချိန်တိုး အကူအညီကတ် (Solo သာ)
- မေးခွန်း ၂၀၀ ခု (Batch ၁+၂+၃) (အဖြေစစ်ပြီး၊ ရှင်းပြချက်ပါ) — `data/questions.js`
- Chibi character ၆ ယောက် ရွေးချယ်မှု + Host ပုံများ (transparent WebP)
- နေ့စဉ်ဆု (Asia/Yangon ရက်စွဲ၊ ဆက်တိုက်ရက်) + နေ့စဉ်တာဝန်များ
- ဆိုင်: အကူအညီကတ် ဝယ်ယူ၊ character အလှဆင်ပစ္စည်း စမ်းဝတ်/ဝယ်/လဲဝတ်
  (အလှအပအတွက်သာ)၊ coin ထုပ်များ "မကြာမီ"
- အဆင့်ဇယား နမူနာစာရင်း + ကိုယ့်အကောင်းဆုံးမှတ်
- PWA: manifest + service worker (offline Solo) + icon

## Phase ၂ ပါဝင်မှုများ (Live survival show)

- Server: `worker/` — Cloudflare Worker + Durable Object room တစ်ခု၊
  တန်းစီ/ready/lobby/အကျော့/ထွက်/revive/champion၊ chat slow-mode၊
  ကြည့်သူ ခန့်မှန်း % နှင့် reaction၊ anti-cheat (အဖြေ/chat/guess lock မတိုင်ခင် ဝှက်)
- Client: lobby stage (spotlight host ဝင်လာပုံ၊ podium ၁၀ ခု)၊ arena ဘက်ရွေး၊
  ကြည့်သူ panel၊ champion + confetti၊ ဝင်ကြေး/ဆု coin စနစ်
- Server URL မရှိသေးရင် "အစမ်းပွဲ (bot များ)" demo — ရှင်းရှင်းလင်းလင်း တပ်ထားပြီး
  online အတု မလုပ်ပါ

## ဖွင့်ကြည့်ရန်

Static site ဖြစ်သည်၊ build မလိုပါ။

```bash
python3 -m http.server 8000
# browser မှာ http://localhost:8000 ဖွင့်ပါ
```

GitHub Pages တွင် root ကနေ တိုက်ရိုက် ထုတ်ဝေနိုင်သည်။

## ဖိုင်ဖွဲ့စည်းပုံ

- `index.html` — screen အားလုံး
- `assets/css/app.css` — indigo stage + gold/teal/purple/pink design
- `assets/js/app.js` — game logic (vanilla JS)
- `data/questions.js` — မေးခွန်းဘဏ်
- `assets/img/` — Host/character cutout များနှင့် icon
- `sw.js`, `manifest.webmanifest` — PWA
- `PLAN.md` — တည်ဆောက်ရေး အစီအစဉ် · `docs/FREE_PLAN.md` — free plan ချွေတာရေး
- `design/` — အတည်ပြု template နှင့် preview sequence demo

## ကန့်သတ်ချက်များ (ရိုးသားစွာ)

- တကယ့် online သည် Cloudflare deploy + URL ထည့်ပြီးမှ အလုပ်လုပ်မည် (မထည့်ရသေးခင် bot demo သာ)၊ friends/tournament/payment Phase ၃
- Character များသည် static pose ပုံများသာ — frame-animation sprite နောက်မှ
- အကောင့်စနစ် မပါသေး၊ တိုးတက်မှုသည် ဒီဖုန်း browser ထဲတွင်သာ သိမ်းသည်
