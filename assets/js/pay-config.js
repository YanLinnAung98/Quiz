// ရွှေဉာဏ်စမ်း — ငွေပေးချေမှု ဆက်တင် (Step 4)
// ============================================================
// Yan အတွက်: အောက်က KBZPay / WavePay နံပါတ်နဲ့ အမည်ကို
// Yan ရဲ့ တကယ့်နံပါတ်ဖြင့် အစားထိုးပါ။ "Yan ထည့်ရန်" လို့
// ပေါ်နေသေးရင် game ထဲမှာ သတိပေးစာ ပြထားပါမယ် —
// နံပါတ် မထည့်ရသေးခင် ကစားသူတွေ ငွေမလွှဲမိစေရန်ပါ။
//
// Coin ထုပ် ဈေးနှုန်းက server (worker/src/account.js PAY_PACKS) က
// အမှန်ဖြစ်ပြီး ဒီမှာက ပြသရန်သာ ဖြစ်သည် — ပြောင်းရင် နှစ်နေရာလုံး
// ပြောင်းပါ။ Coin ကို ငွေအဖြစ် ပြန်ထုတ်ခြင်း / လွှဲပြောင်းခြင်း မရပါ။
// ============================================================
// Yan (2026-12-19): pay ကို ခဏ ပိတ်ထားသည် — မသုံးသေးပါ။
// ပြန်ဖွင့်ရန် PAY_ENABLED ကို true ပြောင်းပြီး KBZPay/WavePay နံပါတ် ထည့်ပါ။
window.PAY_ENABLED = false;
window.SQ_PAY = {
  enabled: window.PAY_ENABLED,
  kbzpay: { label: "KBZPay", number: "Yan ထည့်ရန်", name: "Yan ထည့်ရန်" },
  wavepay: { label: "WavePay", number: "Yan ထည့်ရန်", name: "Yan ထည့်ရန်" },
  packs: [
    { id: "pack-500", amt: 500, label: "အစမ်းထုပ်", priceKyat: 1000, hot: false },
    { id: "pack-3000", amt: 3000, label: "အရောင်းရဆုံး", priceKyat: 5000, hot: true },
    { id: "pack-8000", amt: 8000, label: "အပို ၂၀% ပါ", priceKyat: 10000, hot: false },
    { id: "pack-20000", amt: 20000, label: "အပို ၅၀% ပါ", priceKyat: 20000, hot: false }
  ]
};
