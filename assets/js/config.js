// ရွှေဉာဏ်စမ်း — Live server ဆက်တင်
// ============================================================
// Yan အတွက်: Cloudflare Worker deploy ပြီးရင် ရလာတဲ့ URL ကို
// အောက်မှာ wss:// ပုံစံဖြင့် ထည့်ပါ။ ဥပမာ —
//   LIVE_WS_URL: "wss://shwequiz-live.your-account.workers.dev/ws"
// Deploy လုပ်ပုံ အဆင့်ဆင့်ကို worker/README.md တွင် ကြည့်ပါ။
//
// အလွတ်ထားရင် game သည် "အစမ်းပွဲ (bot များ)" mode ဖြင့်
// ပွဲအပြည့် ကစားစမ်းနိုင်ပြီး online အတု မလုပ်ပါ။
window.SQ_CONFIG = {
  LIVE_WS_URL: "wss://shwequiz-live.yanlinnaunginfo.workers.dev/ws"
};
