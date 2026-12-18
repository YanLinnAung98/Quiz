# ရွှေဉာဏ်စမ်း (ShweQuiz)

မြန်မာဘာသာ quiz show game — Solo၊ Live survival show၊ သူငယ်ချင်း၊ ပြိုင်ပွဲများ။
Free plan ဖြင့် လည်ပတ်ရန် ဒီဇိုင်းဆွဲထားသည်။

## အခြေအနေ

**Phase ၁ ဆောက်ပြီး (local)** — Yan ဖုန်းစစ်ဆေးမှု စောင့်ဆိုင်းဆဲ။
Live show / သူငယ်ချင်း / ပြိုင်ပွဲ / ငွေပေးချေမှုတို့သည် Phase ၂/၃ အတွက်
"မကြာမီ" အစမ်းပုံစံသာ ဖြစ်သည် (အတု အလုပ်မလုပ်ပါ)။

## Phase ၁ ပါဝင်မှုများ

- Guest အရင် ဝင်ကစား၊ အမည်သိမ်း၊ တိုးတက်မှု localStorage တွင် သိမ်း
- Solo quiz: အမျိုးအစား ၆ မျိုး၊ ခက်ခဲမှုအဆင့်၊ မေးခွန်း ၅/၁၀ ခု၊ အချိန်ကန့်သတ်၊
  အဖြေရှင်းလင်းချက်၊ မေးခွန်းမှား report၊ ၅၀:၅၀ နှင့် အချိန်တိုး အကူအညီကတ် (Solo သာ)
- မေးခွန်း ၃၆ ခု (အဖြေစစ်ပြီး၊ ရှင်းပြချက်ပါ) — `data/questions.js`
- Chibi character ၆ ယောက် ရွေးချယ်မှု + Host ပုံများ (transparent WebP)
- နေ့စဉ်ဆု (Asia/Yangon ရက်စွဲ၊ ဆက်တိုက်ရက်) + နေ့စဉ်တာဝန်များ
- ဆိုင်: အကူအညီကတ် ဝယ်ယူ၊ character အလှဆင်ပစ္စည်း စမ်းဝတ်/ဝယ်/လဲဝတ်
  (အလှအပအတွက်သာ)၊ coin ထုပ်များ "မကြာမီ"
- အဆင့်ဇယား နမူနာစာရင်း + ကိုယ့်အကောင်းဆုံးမှတ်
- PWA: manifest + service worker (offline Solo) + icon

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

- Online/live/friends/tournament/payment မပါသေး (Phase ၂/၃)
- Character များသည် static pose ပုံများသာ — frame-animation sprite နောက်မှ
- အကောင့်စနစ် မပါသေး၊ တိုးတက်မှုသည် ဒီဖုန်း browser ထဲတွင်သာ သိမ်းသည်
