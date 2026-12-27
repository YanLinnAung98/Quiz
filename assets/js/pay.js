"use strict";
/* ============================================================
   ရွှေဉာဏ်စမ်း Step 4 — ငွေပေးချေမှု order + Admin panel (v25)
   Coin ထုပ် ရွေး → order code (SQ-XXXXXX) → KBZPay/WavePay ဖြင့်
   Yan နံပါတ်သို့ လွှဲ → slip နံပါတ်နောက်ဆုံး ဂဏန်းများ + ပို့သူ
   အမည် တင် → admin စစ်ဆေးအတည်ပြုမှ coin server ledger ထဲ ဝင်သည်။
   Coin ပြန်ထုတ်/လွှဲ မရပါ။ အလှအပအတွက်သာ — အနိုင်ဝယ်လို့ မရပါ။
   Admin panel: game link နောက်မှာ #admin တပ်ဖွင့်ပါ (လျှို့ဝှက် route)။
   ============================================================ */
(function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g,
    c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const mm = n => window.SQ.mm(n);
  const mmNum = n => window.SQ.mmNum(n);
  const toast = m => window.SQ.toast(m);
  const session = () => window.SQ_ACCOUNT && SQ_ACCOUNT.session;
  const CFG = () => window.SQ_PAY || { packs: [] };
  const placeholder = v => !v || String(v).includes("ထည့်ရန်");

  async function post(path, body) {
    const base = SQ_ACCOUNT.apiBase();
    if (!base) throw new Error("offline_config");
    const resp = await fetch(base + path, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body || {})
    });
    let data = {};
    try { data = await resp.json(); } catch (e) {}
    data._status = resp.status;
    return data;
  }
  async function api(action, extra) {
    const s = session();
    const body = Object.assign({}, extra || {});
    if (s) { body.name = s.name; body.token = s.token; }
    else if (!body.name) body.name = window.SQ.state.name || "ဧည့်သည်";
    return post("/account/" + action, body);
  }
  const ERR = {
    bad_pack: "Coin ထုပ် မမှန်ပါ",
    bad_method: "ငွေလွှဲနည်းလမ်း ရွေးပါ",
    too_many_open_orders: "မပြီးသေးတဲ့ order ၃ ခု ရှိနေပါတယ် — အရင် ပြီးအောင် စောင့်ပါ",
    order_rate_limit: "Order အများကြီး ဖွင့်ထားပါတယ် — ခဏစောင့်ပါ",
    order_not_found: "Order မတွေ့ပါ",
    order_closed: "ဒီ order ပိတ်သွားပါပြီ",
    bad_slip_ref: "Slip နံပါတ် နောက်ဆုံး ဂဏန်း ၄ လုံးမှ ၂၄ လုံးအတွင်း ရိုက်ပါ",
    bad_sender_name: "ငွေပို့သူ အမည် ရိုက်ပါ",
    payment_not_deployed: "ငွေပေးချေမှုစနစ် server မှာ မတင်ရသေးပါ",
    bad_token: "Session ကုန်သွားပါပြီ — ပြန်ဝင်ပါ",
    no_account: "အကောင့် အရင်ဖွင့်ပါ",
    wrong_admin_key: "Admin key မှားနေပါတယ်",
    admin_not_configured: "Admin key server မှာ မသတ်မှတ်ရသေးပါ (ADMIN_KEY_HASH)",
    bad_admin_token: "Admin session ကုန်သွားပါပြီ — ပြန်ဝင်ပါ",
    locked: "အကြိမ်များစွာ မှားထားလို့ ၁၅ မိနစ် ပိတ်ထားပါတယ်",
    slip_missing: "Slip မတင်ရသေးတဲ့ order ပါ",
    reason_required: "အကြောင်းရင်း ရိုက်ပါ",
    admin_key_short: "Admin key အနည်းဆုံး ၁၀ လုံး ထားပါ",
    bad_delta: "Coin ပမာဏ မမှန်ပါ",
    query_short: "အမည် အနည်းဆုံး ၂ လုံး ရိုက်ရှာပါ"
  };
  const errText = d => ERR[d && d.error] || "ချိတ်ဆက်မှု မအောင်မြင်ပါ — internet စစ်ပြီး ထပ်ကြိုးစားပါ";

  const STATUS_MM = {
    awaiting_payment: "ငွေလွှဲရန် စောင့်နေသည်",
    pending: "စစ်ဆေးရန် စောင့်နေသည်",
    approved: "အတည်ပြုပြီး — coin ဝင်ပြီးပါပြီ",
    rejected: "ပယ်ချထားသည်",
    cancelled: "ပယ်ဖျက်ထားသည်"
  };
  const methodLabel = m => (CFG()[m] && CFG()[m].label) || m;
  const when = ts => ts ? new Date(ts).toLocaleString("my-MM",
    { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";

  /* ---------- order modal ---------- */
  let modal = null, curOrder = null, curPack = null, curMethod = "kbzpay", busy = false;
  function ensureModal() {
    if (modal) return modal;
    modal = document.createElement("div");
    modal.id = "payModal";
    modal.className = "pay-modal";
    modal.innerHTML = '<div class="pay-card" id="payCard"></div>';
    modal.addEventListener("click", e => { if (e.target === modal) closeModal(); });
    document.body.appendChild(modal);
    return modal;
  }
  function closeModal() { if (modal) modal.style.display = "none"; }
  function showModal(html) {
    ensureModal();
    $("#payCard").innerHTML = html;
    modal.style.display = "flex";
  }
  function copyBtn(text, label) {
    return '<button class="pay-copy" type="button" data-copy="' + esc(text) + '">' +
      (label || "ကူးယူမယ်") + "</button>";
  }
  function wireCopy(root) {
    $$("[data-copy]", root).forEach(b => b.onclick = async () => {
      try { await navigator.clipboard.writeText(b.dataset.copy); toast("ကူးယူပြီးပါပြီ"); }
      catch (e) { toast("ကိုယ်တိုင် ရေးမှတ်ထားပါ"); }
    });
  }

  function openPack(index) {
    if (!CFG().enabled) { toast("ငွေပေးချေမှု မကြာမီ — ခဏ ပိတ်ထားပါတယ်"); return; }
    const pack = (CFG().packs || [])[index];
    if (!pack) return;
    if (!session()) {
      toast("Coin ဝယ်ရန် အကောင့် အရင်ဖွင့်ပါ — coin က server မှာ သိမ်းပါမယ်");
      window.SQ.go("login");
      return;
    }
    curPack = pack; curOrder = null; curMethod = "kbzpay";
    renderOrderStep1();
  }
  function renderOrderStep1() {
    const p = curPack;
    showModal(
      "<h3>◉ " + mmNum(p.amt) + " Coin ထုပ်</h3>" +
      '<p class="pay-sub">' + esc(p.label) + " · " + mmNum(p.priceKyat) + " ကျပ်</p>" +
      '<div class="sec">ငွေလွှဲနည်းလမ်း ရွေးပါ</div>' +
      '<div class="chips pay-methods">' +
      ["kbzpay", "wavepay"].map(m =>
        '<button type="button" data-method="' + m + '"' +
        (m === curMethod ? ' class="sel"' : "") + ">" + esc(methodLabel(m)) + "</button>").join("") +
      "</div>" +
      '<p class="pay-note">Order ဖွင့်ပြီးရင် လွှဲရန် နံပါတ်နဲ့ order code ပြပေးပါမယ်။ ' +
      "ငွေလွှဲပြီးမှ slip နံပါတ် တင်ရပါမယ် — admin စစ်ဆေးအတည်ပြုမှ coin ဝင်ပါမယ်။ " +
      "Coin ကို ငွေအဖြစ် ပြန်ထုတ်/လွှဲ မရပါ။</p>" +
      '<button class="bigbtn gold" id="payCreateBtn" type="button">Order ဖွင့်မယ်</button>' +
      '<button class="guestbtn" id="payCloseBtn" type="button">ပိတ်မယ်</button>');
    $$("#payCard [data-method]").forEach(b => b.onclick = () => {
      curMethod = b.dataset.method; renderOrderStep1();
    });
    $("#payCloseBtn").onclick = closeModal;
    $("#payCreateBtn").onclick = async () => {
      if (busy) return; busy = true;
      try {
        const d = await api("order-create", { packId: curPack.id, method: curMethod });
        if (!d.ok) { toast(errText(d)); return; }
        curOrder = d.order;
        renderOrderStep2();
        refreshOrders();
      } catch (e) { toast("ချိတ်ဆက်မှု မအောင်မြင်ပါ — internet စစ်ပါ"); }
      finally { busy = false; }
    };
  }
  function renderOrderStep2() {
    const o = curOrder;
    const acct = CFG()[o.method] || {};
    const warn = (placeholder(acct.number) || placeholder(acct.name))
      ? '<div class="pay-warn">ငွေလွှဲရန် နံပါတ် မထည့်ရသေးပါ — admin ကို ဆက်သွယ်ပြီးမှ လွှဲပါ။ ' +
        "Order code ကို သိမ်းထားပါ။</div>" : "";
    showModal(
      "<h3>ငွေလွှဲပါ</h3>" +
      '<p class="pay-sub">Order code <b class="pay-code">' + esc(o.code) + "</b> " +
      copyBtn(o.code) + "</p>" + warn +
      '<div class="pay-rows">' +
      '<div class="row"><span><b>' + esc(methodLabel(o.method)) + " နံပါတ်</b><span>" +
        esc(acct.number || "") + '</span></span>' + copyBtn(acct.number || "") + "</div>" +
      '<div class="row"><span><b>အကောင့်အမည်</b><span>' + esc(acct.name || "") +
        "</span></span></div>" +
      '<div class="row"><span><b>လွှဲရမည့် ပမာဏ</b><span>' + mmNum(o.priceKyat) +
        " ကျပ် (◉ " + mmNum(o.coins) + ' coin)</span></span>' +
        copyBtn(String(o.priceKyat)) + "</div>" +
      "</div>" +
      '<p class="pay-note">၁။ အထက်ပါ နံပါတ်သို့ <b>' + mmNum(o.priceKyat) + " ကျပ်</b> လွှဲပါ" +
      " (note မှာ order code <b>" + esc(o.code) + "</b> ရေးပေးပါ)။<br>" +
      "၂။ လွှဲပြီးရင် slip / transaction နံပါတ် နောက်ဆုံး ဂဏန်းများနဲ့ ပို့သူ အမည်ကို အောက်မှာ တင်ပါ။<br>" +
      "၃။ Admin စစ်ဆေးအတည်ပြုမှ coin ဝင်ပါမယ်။</p>" +
      '<div class="sec">Slip အချက်အလက် တင်ရန်</div>' +
      '<div class="search pay-form"><input id="paySlipRef" inputmode="numeric" ' +
      'placeholder="Slip နံပါတ် နောက်ဆုံး ဂဏန်းများ" maxlength="24"></div>' +
      '<div class="search pay-form"><input id="paySender" ' +
      'placeholder="ငွေပို့သူ အမည်" maxlength="40"></div>' +
      '<button class="bigbtn gold" id="paySlipBtn" type="button">Slip တင်မယ်</button>' +
      '<button class="guestbtn" id="payLaterBtn" type="button">နောက်မှ တင်မယ် (order သိမ်းထားမည်)</button>');
    wireCopy($("#payCard"));
    $("#payLaterBtn").onclick = () => { closeModal(); refreshOrders(); };
    $("#paySlipBtn").onclick = async () => {
      if (busy) return;
      const slipRef = $("#paySlipRef").value.trim();
      const senderName = $("#paySender").value.trim();
      if (slipRef.length < 4) { toast(ERR.bad_slip_ref); return; }
      if (senderName.length < 2) { toast(ERR.bad_sender_name); return; }
      busy = true;
      try {
        const d = await api("order-submit-slip",
          { code: o.code, slipRef, senderName });
        if (!d.ok) { toast(errText(d)); return; }
        curOrder = d.order;
        showModal("<h3>Slip တင်ပြီးပါပြီ ✓</h3>" +
          '<p class="pay-note">Order <b class="pay-code">' + esc(o.code) + "</b> ကို " +
          "admin စစ်ဆေးနေပါတယ်။ အတည်ပြုပြီးရင် ◉ " + mmNum(o.coins) +
          " coin အကောင့်ထဲ အလိုအလျောက် ဝင်ပါမယ်။ ဆိုင်ထဲက order စာရင်းမှာ အခြေအနေ ကြည့်နိုင်ပါတယ်။</p>" +
          '<button class="bigbtn gold" id="payDoneBtn" type="button">ပြီးပါပြီ</button>');
        $("#payDoneBtn").onclick = closeModal;
        refreshOrders();
      } catch (e) { toast("ချိတ်ဆက်မှု မအောင်မြင်ပါ — internet စစ်ပါ"); }
      finally { busy = false; }
    };
  }
  function reopenOrder(order) {
    curOrder = order;
    curPack = (CFG().packs || []).find(p => p.id === order.packId) || null;
    curMethod = order.method;
    renderOrderStep2();
  }

  /* ---------- order history (shop + profile) ---------- */
  let lastApprovedCount = -1;
  function orderRow(o) {
    const stCls = o.status === "approved" ? "ok" : o.status === "rejected" ? "bad"
      : o.status === "pending" ? "wait" : "";
    let btns = "";
    if (o.status === "awaiting_payment")
      btns = '<span class="fr-btns"><button class="buybtn" data-pay-slip="' + esc(o.code) +
        '">Slip တင်မယ်</button><button class="buybtn owned" data-pay-cancel="' +
        esc(o.code) + '">ပယ်မယ်</button></span>';
    return '<div class="row pay-order"><span style="flex:1;min-width:0"><b>' + esc(o.code) +
      " · ◉ " + mmNum(o.coins) + "</b><span>" + esc(methodLabel(o.method)) + " · " +
      mmNum(o.priceKyat) + " ကျပ် · " + esc(when(o.createdAt)) +
      (o.rejectReason ? " · အကြောင်းရင်း: " + esc(o.rejectReason) : "") +
      '</span><br><span class="pay-status ' + stCls + '">' + esc(STATUS_MM[o.status] || o.status) +
      "</span></span>" + btns + "</div>";
  }
  function renderOrdersInto(host, orders) {
    if (!host) return;
    if (!session()) {
      host.innerHTML = '<div class="sec">ကျွန်တော့် order များ</div>' +
        '<p class="sub">Coin ဝယ်ရန် အကောင့် အရင်ဖွင့်ပါ — coin က server မှာ သိမ်းပါမယ်။</p>';
      return;
    }
    host.innerHTML = '<div class="sec">ကျွန်တော့် order များ' +
      '<button class="pay-refresh" type="button" data-pay-refresh>↻ ပြန်စစ်</button></div>' +
      (orders && orders.length ? orders.map(orderRow).join("")
        : '<p class="sub">Order မရှိသေးပါ — အထက်က coin ထုပ် ရွေးဝယ်နိုင်ပါတယ်။</p>');
    $$("[data-pay-refresh]", host).forEach(b => b.onclick = refreshOrders);
    $$("[data-pay-slip]", host).forEach(b => b.onclick = () => {
      const o = (orders || []).find(x => x.code === b.dataset.paySlip);
      if (o) reopenOrder(o);
    });
    $$("[data-pay-cancel]", host).forEach(b => b.onclick = async () => {
      try {
        const d = await api("order-cancel", { code: b.dataset.payCancel });
        toast(d.ok ? "Order ပယ်ဖျက်ပြီးပါပြီ" : errText(d));
        refreshOrders();
      } catch (e) { toast("ချိတ်ဆက်မှု မအောင်မြင်ပါ"); }
    });
  }
  async function refreshOrders() {
    const hosts = [$("#payOrdersShop"), $("#payOrdersProfile")];
    if (!session()) { hosts.forEach(h => renderOrdersInto(h, [])); return; }
    try {
      const d = await api("orders-mine", {});
      if (!d.ok) return;
      hosts.forEach(h => renderOrdersInto(h, d.orders));
      /* approve ဖြစ်ထားတဲ့ order အသစ်ရှိရင် server coin ပြန်ယူသည် */
      const approved = d.orders.filter(o => o.status === "approved").length;
      if (lastApprovedCount >= 0 && approved > lastApprovedCount) {
        const me = await api("me", {});
        if (me.ok && me.profile) {
          SQ_ACCOUNT.applyProfile(me.profile);
          toast("Coin ဝင်ပြီးပါပြီ — လက်ရှိ ◉ " + mmNum(me.profile.coins));
        }
      }
      lastApprovedCount = approved;
    } catch (e) { /* offline — နောက်မှ ပြန်စစ်မည် */ }
  }

  /* ---------- admin panel (#admin) ---------- */
  let adminToken = null;
  try { adminToken = sessionStorage.getItem("shwequiz-admin") || null; } catch (e) {}
  let adminTab = "orders", adminFilter = "pending";
  async function adminApi(action, extra) {
    const body = Object.assign({}, extra || {});
    if (adminToken) body.adminToken = adminToken;
    const d = await post("/admin/" + action, body);
    if (d.error === "bad_admin_token") {
      adminToken = null;
      try { sessionStorage.removeItem("shwequiz-admin"); } catch (e) {}
      renderAdmin();
    }
    return d;
  }
  function ensureAdminScreen() {
    let scr = $("#s-admin");
    if (scr) return scr;
    scr = document.createElement("section");
    scr.className = "screen";
    scr.id = "s-admin";
    scr.innerHTML = '<div class="top"><div><h1 class="pg">Admin Panel</h1>' +
      '<p class="sub" style="margin:0">ရွှေဉာဏ်စမ်း စီမံခန့်ခွဲမှု</p></div>' +
      '<button class="pay-copy" type="button" id="admExit">ထွက်မယ်</button></div>' +
      '<div id="admBody"></div>';
    const nav = $("#mainNav");
    if (nav) nav.before(scr); else document.body.appendChild(scr);
    $("#admExit").onclick = () => {
      if (location.hash === "#admin") history.replaceState(null, "", location.pathname + location.search);
      window.SQ.go(session() ? "home" : "login");
    };
    return scr;
  }
  function renderAdmin() {
    ensureAdminScreen();
    const body = $("#admBody");
    if (!adminToken) {
      body.innerHTML =
        '<div class="sec">Admin ဝင်ရန်</div>' +
        '<div class="search pay-form"><input id="admKey" type="password" ' +
        'placeholder="Admin key" autocomplete="current-password"></div>' +
        '<button class="bigbtn gold" id="admLoginBtn" type="button">ဝင်မယ်</button>' +
        '<p class="pay-note">Admin key ကို server env (ADMIN_KEY_HASH) မှာ hash အဖြစ် ' +
        "သတ်မှတ်ထားရပါမယ်။ ဝင်ပြီးရင် panel ထဲက key အသစ် ပြောင်းနိုင်ပါတယ်။</p>";
      $("#admLoginBtn").onclick = async () => {
        const key = $("#admKey").value;
        if (!key) { toast("Admin key ရိုက်ပါ"); return; }
        try {
          const d = await post("/admin/admin-login", { key });
          if (!d.ok) { toast(errText(d)); return; }
          adminToken = d.adminToken;
          try { sessionStorage.setItem("shwequiz-admin", adminToken); } catch (e) {}
          toast("Admin ဝင်ပြီးပါပြီ");
          renderAdmin();
        } catch (e) { toast("ချိတ်ဆက်မှု မအောင်မြင်ပါ — internet စစ်ပါ"); }
      };
      return;
    }
    const tabs = [["orders", "Order များ"], ["users", "ကစားသူများ"],
      ["reports", "မေးခွန်း report"], ["photos", "ပုံ report"],
      ["chat", "Chat report"], ["analytics", "Analytics"],
      ["stats", "စာရင်းအင်း"], ["audit", "Audit log"],
      ["errors", "Error မှတ်တမ်း"], ["backup", "Backup"],
      ["key", "Key ပြောင်း"]];
    body.innerHTML =
      '<div class="chips adm-tabs">' + tabs.map(([id, label]) =>
        '<button type="button" data-adm-tab="' + id + '"' +
        (adminTab === id ? ' class="sel"' : "") + ">" + label + "</button>").join("") +
      "</div>" +
      '<div id="admTabBody"><p class="sub">ဖွင့်နေသည်…</p></div>' +
      '<button class="guestbtn" id="admLogoutBtn" type="button">Admin က ထွက်မယ်</button>';
    $$("#admBody [data-adm-tab]").forEach(b => b.onclick = () => {
      adminTab = b.dataset.admTab; renderAdmin();
    });
    $("#admLogoutBtn").onclick = async () => {
      try { await adminApi("admin-logout", {}); } catch (e) {}
      adminToken = null;
      try { sessionStorage.removeItem("shwequiz-admin"); } catch (e) {}
      renderAdmin();
    };
    ({ orders: renderAdmOrders, users: renderAdmUsers, reports: renderAdmReports,
       photos: renderAdmPhotos, chat: renderAdmChat, analytics: renderAdmAnalytics,
       stats: renderAdmStats, audit: renderAdmAudit,
       errors: renderAdmErrors, backup: renderAdmBackup,
       key: renderAdmKey }[adminTab] ||
      renderAdmOrders)();
  }
  async function renderAdmOrders() {
    const host = $("#admTabBody"); if (!host) return;
    const filters = [["pending", "စစ်ရန်ကျန်"], ["awaiting_payment", "ငွေစောင့်"],
      ["approved", "အတည်ပြုပြီး"], ["rejected", "ပယ်ချပြီး"], ["all", "အားလုံး"]];
    host.innerHTML = '<div class="chips adm-tabs">' + filters.map(([id, label]) =>
      '<button type="button" data-adm-filter="' + id + '"' +
      (adminFilter === id ? ' class="sel"' : "") + ">" + label + "</button>").join("") +
      '</div><div id="admOrderList"><p class="sub">ဖွင့်နေသည်…</p></div>';
    $$("#admTabBody [data-adm-filter]").forEach(b => b.onclick = () => {
      adminFilter = b.dataset.admFilter; renderAdmOrders();
    });
    let d;
    try { d = await adminApi("admin-orders", { filter: adminFilter }); }
    catch (e) { $("#admOrderList").innerHTML = '<p class="sub">ချိတ်ဆက်မှု မအောင်မြင်ပါ</p>'; return; }
    if (!d.ok) { $("#admOrderList").innerHTML = '<p class="sub">' + esc(errText(d)) + "</p>"; return; }
    $("#admOrderList").innerHTML =
      '<p class="sub">စစ်ရန်ကျန် order: ' + mmNum(d.pendingCount) + " ခု</p>" +
      (d.orders.length ? d.orders.map(o =>
        '<div class="row pay-order"><span style="flex:1;min-width:0"><b>' + esc(o.code) +
        " · " + esc(o.name) + "</b><span>◉ " + mmNum(o.coins) + " · " + mmNum(o.priceKyat) +
        " ကျပ် · " + esc(methodLabel(o.method)) + " · " + esc(when(o.createdAt)) +
        (o.slipRef ? "<br>Slip: " + esc(o.slipRef) + " · ပို့သူ: " + esc(o.senderName || "") : "") +
        (o.duplicateSlip ? '<br><b class="pay-dup">⚠ Slip နံပါတ်တူ အခြား order ရှိသည်</b>' : "") +
        (o.rejectReason ? "<br>အကြောင်းရင်း: " + esc(o.rejectReason) : "") +
        '</span><br><span class="pay-status">' + esc(STATUS_MM[o.status] || o.status) + "</span></span>" +
        (o.status === "pending"
          ? '<span class="fr-btns"><button class="buybtn" data-adm-approve="' + esc(o.code) +
            '">အတည်ပြုမယ်</button><button class="buybtn owned" data-adm-reject="' +
            esc(o.code) + '">ပယ်မယ်</button></span>' : "") +
        "</div>").join("")
        : '<p class="sub">Order မရှိပါ</p>');
    $$("#admOrderList [data-adm-approve]").forEach(b => b.onclick = async () => {
      b.disabled = true;
      try {
        const r = await adminApi("admin-order-approve", { code: b.dataset.admApprove });
        toast(r.ok ? "အတည်ပြုပြီးပါပြီ — coin ဝင်သွားပါပြီ" : errText(r));
      } catch (e) { toast("ချိတ်ဆက်မှု မအောင်မြင်ပါ"); }
      renderAdmOrders();
    });
    $$("#admOrderList [data-adm-reject]").forEach(b => b.onclick = async () => {
      const reason = prompt("ပယ်ချရတဲ့ အကြောင်းရင်း ရိုက်ပါ (ကစားသူ မြင်ရပါမယ်)");
      if (!reason) return;
      try {
        const r = await adminApi("admin-order-reject",
          { code: b.dataset.admReject, reason });
        toast(r.ok ? "ပယ်ချပြီးပါပြီ" : errText(r));
      } catch (e) { toast("ချိတ်ဆက်မှု မအောင်မြင်ပါ"); }
      renderAdmOrders();
    });
  }
  function renderAdmUsers() {
    const host = $("#admTabBody"); if (!host) return;
    host.innerHTML =
      '<div class="search"><input id="admUserQ" placeholder="ကစားသူ အမည် ရှာပါ" maxlength="24">' +
      '<button id="admUserSearchBtn" type="button">ရှာမယ်</button></div>' +
      '<div id="admUserList"></div>';
    $("#admUserSearchBtn").onclick = async () => {
      const q = $("#admUserQ").value.trim();
      if (q.length < 2) { toast(ERR.query_short); return; }
      let d;
      try { d = await adminApi("admin-user-search", { query: q }); }
      catch (e) { toast("ချိတ်ဆက်မှု မအောင်မြင်ပါ"); return; }
      if (!d.ok) { toast(errText(d)); return; }
      $("#admUserList").innerHTML = d.users.length ? d.users.map(u =>
        '<div class="row pay-order"><span style="flex:1;min-width:0"><b>' + esc(u.name) +
        "</b><span>အဆင့် " + mm(u.level || 1) + " · ◉ " +
        (u.coins == null ? "?" : mmNum(u.coins)) + " · ပွဲ " + mmNum(u.games || 0) +
        " · နောက်ဆုံး active " + esc(when(u.lastActive)) + "</span></span>" +
        '<span class="fr-btns"><button class="buybtn" data-adm-adjust="' + esc(u.name) +
        '">Coin ညှိမယ်</button></span></div>').join("")
        : '<p class="sub">မတွေ့ပါ</p>';
      $$("#admUserList [data-adm-adjust]").forEach(b => b.onclick = async () => {
        if (b.disabled) return; /* v31: double-click double-adjust guard */
        const deltaStr = prompt(b.dataset.admAdjust + " — coin အတိုး/အလျှော့ ပမာဏ " +
          "(ဥပမာ 1000 သို့မဟုတ် -500)");
        if (!deltaStr) return;
        const delta = Math.floor(Number(String(deltaStr).replace(/[၀-၉]/g,
          c => "၀၁၂၃၄၅၆၇၈၉".indexOf(c))));
        if (!delta) { toast(ERR.bad_delta); return; }
        const reason = prompt("အကြောင်းရင်း ရိုက်ပါ (audit log မှာ သိမ်းပါမယ်)");
        if (!reason) return;
        b.disabled = true;
        try {
          const r = await adminApi("admin-coin-adjust", {
            target: b.dataset.admAdjust, delta, reason,
            ref: "ui-" + Date.now() + "-" + Math.floor(Math.random() * 1e6)
          });
          toast(r.ok ? "ညှိပြီးပါပြီ — လက်ရှိ ◉ " + mmNum(r.coins) : errText(r));
          $("#admUserSearchBtn").click();
        } catch (e) { toast("ချိတ်ဆက်မှု မအောင်မြင်ပါ"); }
        finally { b.disabled = false; }
      });
    };
  }
  async function renderAdmReports() {
    const host = $("#admTabBody"); if (!host) return;
    let d;
    try { d = await adminApi("admin-reports", {}); }
    catch (e) { host.innerHTML = '<p class="sub">ချိတ်ဆက်မှု မအောင်မြင်ပါ</p>'; return; }
    if (!d.ok) { host.innerHTML = '<p class="sub">' + esc(errText(d)) + "</p>"; return; }
    const reviewMM = { open: "မစစ်ရသေး", exclude: "ဖယ်ထားသည်", fixed: "ပြင်ပြီး/မှန်သည်" };
    host.innerHTML = '<p class="sub">Report ရှိတဲ့ မေးခွန်း ' + mmNum(d.reports.length) +
      " ခု · ဖယ်ထားတဲ့ မေးခွန်း " + mmNum(d.excludedCount || 0) +
      " ခု (ဖယ်ထားရင် ကစားသူများ မေးခွန်းစာရင်းထဲ မပါတော့ပါ)</p>" +
      (d.reports.length ? d.reports.map(r =>
      '<div class="row pay-order"><span style="flex:1;min-width:0"><b>မေးခွန်း #' +
      mm(r.id) + " · report " + mmNum(r.count) + " ခု · " +
      esc(reviewMM[r.review] || r.review || "မစစ်ရသေး") + "</b><span>" +
      esc(r.question || "(မေးခွန်း မတွေ့ပါ)") +
      (r.correct ? "<br>အဖြေမှန်: " + esc(r.correct) : "") +
      "<br>Report လုပ်သူများ: " + esc(r.reporters.join(", ")) +
      '</span></span><span class="fr-btns">' +
      '<button class="buybtn" data-adm-q-exclude="' + r.id + '">ဖယ်မယ်</button>' +
      '<button class="buybtn owned" data-adm-q-fixed="' + r.id + '">မှန်သည်</button>' +
      (r.review && r.review !== "open"
        ? '<button class="buybtn owned" data-adm-q-clear="' + r.id + '">ပြန်ဖွင့်</button>' : "") +
      "</span></div>").join("")
      : '<p class="sub">Report မရှိသေးပါ</p>');
    const qAct = (sel, action, label) =>
      $$("#admTabBody [" + sel + "]").forEach(b => b.onclick = async () => {
        b.disabled = true;
        try {
          const r = await adminApi("admin-question-review",
            { id: Number(b.getAttribute(sel)), action });
          toast(r.ok ? label : errText(r));
        } catch (e) { toast("ချိတ်ဆက်မှု မအောင်မြင်ပါ"); }
        renderAdmReports();
      });
    qAct("data-adm-q-exclude", "exclude", "မေးခွန်းကို ဖယ်ထားပါပြီ");
    qAct("data-adm-q-fixed", "fixed", "စစ်ပြီး မှန်သည်ဟု မှတ်ထားပါပြီ");
    qAct("data-adm-q-clear", "clear", "ပြန်ဖွင့်ထားပါပြီ");
  }
  async function renderAdmChat() {
    const host = $("#admTabBody"); if (!host) return;
    let d;
    try { d = await adminApi("admin-chat-reports", {}); }
    catch (e) { host.innerHTML = '<p class="sub">ချိတ်ဆက်မှု မအောင်မြင်ပါ</p>'; return; }
    if (!d.ok) { host.innerHTML = '<p class="sub">' + esc(errText(d)) + "</p>"; return; }
    const statusMM = { open: "မစစ်ရသေး", reviewed: "စစ်ပြီး", dismissed: "ပယ်ထားသည်" };
    host.innerHTML = '<p class="sub">Chat report စုစုပေါင်း ' + mmNum(d.reports.length) +
      " ခု · မစစ်ရသေး " + mmNum(d.openCount || 0) + " ခု</p>" +
      (d.reports.length ? d.reports.map(r =>
        '<div class="row pay-order"><span style="flex:1;min-width:0"><b>' +
        esc(r.name) + " · report " + mmNum(r.count) + " ခု · " +
        esc(statusMM[r.status] || r.status) + "</b><span>\"" + esc(r.text) + "\"" +
        "<br>Report လုပ်သူများ: " + esc((r.reporters || []).join(", ")) +
        ((r.reasons || []).filter(x => x.reason).length
          ? "<br>" + r.reasons.filter(x => x.reason)
              .map(x => esc(x.by) + ": " + esc(x.reason)).join("<br>") : "") +
        '</span></span><span class="fr-btns">' +
        '<button class="buybtn" data-adm-chat-reviewed="' + esc(r.id) + '">စစ်ပြီး</button>' +
        '<button class="buybtn owned" data-adm-chat-dismiss="' + esc(r.id) + '">ပယ်မယ်</button>' +
        "</span></div>").join("")
        : '<p class="sub">Chat report မရှိသေးပါ</p>');
    const cAct = (sel, action, label) =>
      $$("#admTabBody [" + sel + "]").forEach(b => b.onclick = async () => {
        b.disabled = true;
        try {
          const r = await adminApi("admin-chat-report-review",
            { id: b.getAttribute(sel), action });
          toast(r.ok ? label : errText(r));
        } catch (e) { toast("ချိတ်ဆက်မှု မအောင်မြင်ပါ"); }
        renderAdmChat();
      });
    cAct("data-adm-chat-reviewed", "reviewed", "စစ်ပြီး မှတ်ထားပါပြီ");
    cAct("data-adm-chat-dismiss", "dismiss", "ပယ်ထားပါပြီ");
  }
  async function renderAdmAnalytics() {
    const host = $("#admTabBody"); if (!host) return;
    let d;
    try { d = await adminApi("admin-analytics", {}); }
    catch (e) { host.innerHTML = '<p class="sub">ချိတ်ဆက်မှု မအောင်မြင်ပါ</p>'; return; }
    if (!d.ok) { host.innerHTML = '<p class="sub">' + esc(errText(d)) + "</p>"; return; }
    const label = k => ({
      "game_start:solo": "Solo စတင်", "game_finish:solo": "Solo ပြီး",
      "drop_off:solo": "Solo ထွက်သွား", "game_start:live": "Live ဝင်",
      "game_finish:live": "Live ချန်ပီယံ", "game_start:tour": "ပြိုင်ပွဲ ကြည့်",
      "error:app": "Error"
    }[k] || k);
    host.innerHTML = '<p class="sub">ကိုယ်ရေးအချက်အလက် မပါတဲ့ စုစုပေါင်း ကိန်းဂဏန်းများသာ ' +
      "(အမည်/ဖုန်း ID မမှတ်ပါ) · ရက် ၃၁ ရက်အထိ ပြသည်</p>" +
      (d.days.length ? d.days.map(day =>
        '<div class="row pay-order"><span style="flex:1;min-width:0"><b>' +
        esc(day.date) + " · စုစုပေါင်း " + mmNum(day.total) + "</b><span>" +
        Object.entries(day.events || {}).sort((a, b) => b[1] - a[1])
          .map(([k, v]) => esc(label(k)) + " " + mmNum(v)).join(" · ") +
        "</span></span></div>").join("")
        : '<p class="sub">Analytics မှတ်တမ်း မရှိသေးပါ</p>');
  }
  async function renderAdmPhotos() {
    const host = $("#admTabBody"); if (!host) return;
    let d;
    try { d = await adminApi("admin-avatar-reports", {}); }
    catch (e) { host.innerHTML = '<p class="sub">ချိတ်ဆက်မှု မအောင်မြင်ပါ</p>'; return; }
    if (!d.ok) { host.innerHTML = '<p class="sub">' + esc(errText(d)) + "</p>"; return; }
    const base = SQ_ACCOUNT.apiBase();
    host.innerHTML = d.reports.length ? d.reports.map(r =>
      '<div class="row pay-order adm-photo-row">' +
      '<img class="adm-photo" src="' + base + esc(r.avatarUrl || "") + '" alt="">' +
      '<span style="flex:1;min-width:0"><b>' + esc(r.name) + " · report " +
      mmNum(r.count) + " ခု</b><span>Report လုပ်သူများ: " +
      esc((r.reporters || []).join(", ")) +
      ((r.reasons || []).length ? "<br>" + r.reasons.map(x =>
        esc(x.by) + ": " + esc(x.reason)).join("<br>") : "") +
      "</span></span>" +
      '<button class="buybtn" data-adm-remove-photo="' + esc(r.name) +
      '">ပုံ ဖျက်မယ်</button></div>').join("")
      : '<p class="sub">Profile ပုံ report မရှိသေးပါ</p>';
    $$("#admTabBody [data-adm-remove-photo]").forEach(b => b.onclick = async () => {
      if (!confirm(b.dataset.admRemovePhoto + " ရဲ့ profile ပုံကို ဖျက်မလား?")) return;
      try {
        const r = await adminApi("admin-avatar-remove",
          { target: b.dataset.admRemovePhoto });
        if (!r.ok) { toast(errText(r)); return; }
        toast("ပုံ ဖျက်ပြီးပါပြီ");
        renderAdmPhotos();
      } catch (e) { toast("ချိတ်ဆက်မှု မအောင်မြင်ပါ"); }
    });
  }
  async function renderAdmStats() {
    const host = $("#admTabBody"); if (!host) return;
    let d;
    try { d = await adminApi("admin-stats", {}); }
    catch (e) { host.innerHTML = '<p class="sub">ချိတ်ဆက်မှု မအောင်မြင်ပါ</p>'; return; }
    if (!d.ok) { host.innerHTML = '<p class="sub">' + esc(errText(d)) + "</p>"; return; }
    const s = d.stats;
    const row = (label, val) => '<div class="row"><span><b>' + label +
      '</b></span><span class="sc">' + val + "</span></div>";
    host.innerHTML =
      row("အကောင့် စုစုပေါင်း", mmNum(s.accounts)) +
      row("Order စုစုပေါင်း", mmNum(s.ordersTotal)) +
      row("စစ်ရန်ကျန်", mmNum((s.byStatus || {}).pending || 0)) +
      row("အတည်ပြုပြီး", mmNum((s.byStatus || {}).approved || 0)) +
      row("ပယ်ချပြီး", mmNum((s.byStatus || {}).rejected || 0)) +
      row("ဝင်ငွေ (အတည်ပြုပြီး)", mmNum(s.approvedKyat) + " ကျပ်") +
      row("ပေးပြီး coin", "◉ " + mmNum(s.approvedCoins)) +
      row("Report ရှိတဲ့ မေးခွန်း", mmNum(s.reportedQuestions)) +
      row("Profile ပုံ တင်ထားသူ", mmNum(s.avatars || 0)) +
      row("ပုံ report", mmNum(s.avatarReports || 0)) +
      row("Challenge စုစုပေါင်း", mmNum(s.challenges)) +
      row("Chat report (မစစ်ရသေး)", mmNum(s.chatReports || 0)) +
      row("ဖယ်ထားတဲ့ မေးခွန်း", mmNum(s.excludedQuestions || 0));
  }
  async function renderAdmAudit() {
    const host = $("#admTabBody"); if (!host) return;
    let d;
    try { d = await adminApi("admin-audit", {}); }
    catch (e) { host.innerHTML = '<p class="sub">ချိတ်ဆက်မှု မအောင်မြင်ပါ</p>'; return; }
    if (!d.ok) { host.innerHTML = '<p class="sub">' + esc(errText(d)) + "</p>"; return; }
    host.innerHTML = d.audit.length ? d.audit.map(a =>
      '<div class="row pay-order"><span style="flex:1;min-width:0"><b>' + esc(a.action) +
      "</b><span>" + esc(when(a.at)) +
      (a.code ? " · " + esc(a.code) : "") +
      (a.name ? " · " + esc(a.name) : "") +
      (a.target ? " · " + esc(a.target) : "") +
      (a.coins ? " · ◉ " + mmNum(a.coins) : "") +
      (a.delta ? " · Δ " + mmNum(a.delta) : "") +
      (a.reason ? " · " + esc(a.reason) : "") +
      "</span></span></div>").join("")
      : '<p class="sub">Audit log မရှိသေးပါ</p>';
  }
  async function renderAdmErrors() {
    const host = $("#admTabBody"); if (!host) return;
    let d;
    try { d = await adminApi("admin-errors", {}); }
    catch (e) { host.innerHTML = '<p class="sub">ချိတ်ဆက်မှု မအောင်မြင်ပါ</p>'; return; }
    if (!d.ok) { host.innerHTML = '<p class="sub">' + esc(errText(d)) + "</p>"; return; }
    host.innerHTML = d.errors.length ? d.errors.map(e =>
      '<div class="row pay-order"><span style="flex:1;min-width:0"><b>' +
      esc(e.message) + "</b><span>" + esc(e.source || "-") +
      (e.line ? ":" + e.line : "") + " · " + esc(e.version || "-") +
      " · " + esc(e.ua || "-") + " · " + mmNum(e.count) + " ကြိမ် · " +
      esc(when(e.lastAt)) + "</span></span></div>").join("")
      : '<p class="sub">Client error မှတ်တမ်း မရှိသေးပါ</p>';
  }
  function renderAdmBackup() {
    const host = $("#admTabBody"); if (!host) return;
    host.innerHTML =
      '<div class="sec">Data backup (JSON)</div>' +
      '<p class="pay-note">Directory data (ကစားသူစာရင်း၊ order၊ report၊ ' +
      'ပြိုင်ပွဲမှတ်တမ်း၊ audit) ကို JSON ဖိုင်အဖြစ် download လုပ်နိုင်ပါတယ်။ ' +
      'Admin key/session နှင့် လျှို့ဝှက်များ မပါဝင်ပါ။ ' +
      'အကောင့်တစ်ခုချင်းစီ၏ coin/profile မှတ်တမ်းသည် သီးခြား သိမ်းထားပြီး ' +
      'restore နည်းလမ်းကို worker/README.md တွင် ကြည့်ပါ။</p>' +
      '<button class="bigbtn gold" id="admExportBtn" type="button">Backup JSON download</button>';
    $("#admExportBtn").onclick = async () => {
      try {
        const d = await adminApi("admin-export", {});
        if (!d.ok) { toast(errText(d)); return; }
        const blob = new Blob([JSON.stringify(d, null, 2)],
          { type: "application/json" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "shwequiz-backup-" +
          new Date(d.exportedAt).toISOString().slice(0, 10) + ".json";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        toast("Backup download စပါပြီ");
      } catch (e) { toast("ချိတ်ဆက်မှု မအောင်မြင်ပါ"); }
    };
  }
  function renderAdmKey() {
    const host = $("#admTabBody"); if (!host) return;
    host.innerHTML =
      '<div class="sec">Admin key အသစ် ပြောင်းရန်</div>' +
      '<div class="search pay-form"><input id="admNewKey" type="password" ' +
      'placeholder="Key အသစ် (အနည်းဆုံး ၁၀ လုံး)" autocomplete="new-password"></div>' +
      '<button class="bigbtn gold" id="admChangeKeyBtn" type="button">Key ပြောင်းမယ်</button>' +
      '<p class="pay-note">ပြောင်းပြီးရင် admin session အားလုံး ပယ်ဖျက်ပြီး key အသစ်ဖြင့် ' +
      "ပြန်ဝင်ရပါမယ်။ Key ကို ဘယ်သူ့ကိုမှ မပြောပါနဲ့။</p>";
    $("#admChangeKeyBtn").onclick = async () => {
      const newKey = $("#admNewKey").value;
      if (newKey.length < 10) { toast(ERR.admin_key_short); return; }
      try {
        const d = await adminApi("admin-change-key", { newKey });
        if (!d.ok) { toast(errText(d)); return; }
        adminToken = null;
        try { sessionStorage.removeItem("shwequiz-admin"); } catch (e) {}
        toast("Key ပြောင်းပြီးပါပြီ — key အသစ်ဖြင့် ပြန်ဝင်ပါ");
        renderAdmin();
      } catch (e) { toast("ချိတ်ဆက်မှု မအောင်မြင်ပါ"); }
    };
  }

  /* ---------- wire up ---------- */
  function init() {
    const shop = $("#s-shop");
    if (shop && !$("#payOrdersShop")) {
      const box = document.createElement("div");
      box.id = "payOrdersShop";
      const packs = $("#coinPacks");
      const note = packs && packs.nextElementSibling;
      if (note) note.after(box); else shop.appendChild(box);
    }
    const profile = $("#s-profile");
    if (profile && !$("#payOrdersProfile")) {
      const box = document.createElement("div");
      box.id = "payOrdersProfile";
      const acct = $("#acctBox");
      if (acct) acct.after(box); else profile.appendChild(box);
    }
    ensureAdminScreen();
    const checkHash = () => {
      if (location.hash === "#admin") { window.SQ.go("admin"); renderAdmin(); }
    };
    window.addEventListener("hashchange", checkHash);
    refreshOrders();
    checkHash();
    /* ဆိုင်/ပရိုဖိုင် ဖွင့်တိုင်း order အခြေအနေ ပြန်စစ်သည် */
    document.addEventListener("click", e => {
      const g = e.target.closest("[data-go],[data-nav]");
      if (g) setTimeout(refreshOrders, 300);
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  window.SQ_PAY_UI = { openPack, refreshOrders, renderAdmin };
})();
