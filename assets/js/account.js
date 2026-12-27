"use strict";
/* ============================================================
   ရွှေဉာဏ်စမ်း Step 1 — အကောင့် + server coin ledger (v19)
   အမည် + PIN ဖြင့် register/login၊ recovery code တစ်ကြိမ်သာ ပြသည်။
   Server profile က အမှန် (server wins) — login ဝင်ရင် server က
   profile ကို ယူသုံးပြီး၊ ကစားရင်း ပြောင်းလဲမှုများကို debounce sync
   ဖြင့် server သို့ ပို့သည် (solo/live/shop/daily အားလုံး အကျုံးဝင်)။
   ဧည့်သည် mode ဆက်ရှိပြီး register လုပ်ရင် local တိုးတက်မှုကို
   ပထမဆုံး အကောင့်ထဲ တင်သွင်းပေးသည်။
   ============================================================ */
(function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const S = () => window.SQ.state;
  const SESSION_KEY = "shwequiz-account";

  function apiBase() {
    if (window.__SQ_ACCOUNT_API) return window.__SQ_ACCOUNT_API;
    const cfg = window.SQ_CONFIG || {};
    if (cfg.ACCOUNT_API) return cfg.ACCOUNT_API;
    const ws = cfg.LIVE_WS_URL || "";
    if (ws) return ws.replace(/^ws/, "http").replace(/\/ws$/, "");
    return "";
  }

  let session = null;         /* { name, token } */
  try { session = JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); } catch (e) {}
  if (!session || !session.name || !session.token) session = null;

  let lastSyncedJson = "";
  let syncTimer = null, syncing = false, syncQueued = false;
  let lastSyncOkAt = 0, lastError = "";

  /* ---------- profile snapshot / apply ---------- */
  function snapshot() {
    const s = S();
    return {
      name: s.name, character: s.character, coins: s.coins, xp: s.xp,
      games: s.games, correctTotal: s.correctTotal, answeredTotal: s.answeredTotal,
      bestScore: s.bestScore, lifelines: s.lifelines,
      ownedCosmetics: s.ownedCosmetics, equippedCosmetic: s.equippedCosmetic,
      ownedPoses: s.ownedPoses, equippedPose: s.equippedPose,
      ownedFrames: s.ownedFrames, equippedFrame: s.equippedFrame,
      ownedBgs: s.ownedBgs, equippedBg: s.equippedBg,
      daily: s.daily, missions: s.missions, reported: s.reported,
      avatarVersion: (s.avatar && s.avatar.version) || 0,
      roomCode: s.roomCode, feat: s.feat, v18: s.v18,
      serverStats: s.serverStats || null
    };
  }
  /* server profile ကို local state ထဲ ထည့်သည် — feat/v18 object ကို
     အစားမထိုးဘဲ အတွင်းသာ assign လုပ်သည် (closure များ ကိုင်ထားလို့) */
  function applyProfile(p) {
    if (!p) return;
    const s = S();
    ["name", "character", "coins", "xp", "games", "correctTotal", "answeredTotal",
     "bestScore", "lifelines", "ownedCosmetics", "equippedCosmetic", "serverStats",
     "ownedPoses", "equippedPose", "ownedFrames", "equippedFrame",
     "ownedBgs", "equippedBg", "daily", "missions", "reported", "roomCode"]
      .forEach(k => { if (p[k] !== undefined) s[k] = p[k]; });
    if (p.feat) {
      s.feat = s.feat || {};
      const localSettings = s.feat.settings || {};
      Object.assign(s.feat, p.feat);
      /* v36: never let a sync wipe local-only setting choices */
      s.feat.settings = Object.assign({}, localSettings, p.feat.settings || {});
      if (typeof localSettings.reduceMotion === "boolean" &&
          typeof (p.feat.settings || {}).reduceMotion !== "boolean")
        s.feat.settings.reduceMotion = localSettings.reduceMotion;
    }
    if (p.v18) { s.v18 = s.v18 || {}; Object.assign(s.v18, p.v18); }
    s.guest = false;
    if (window.SQ_AVATAR) SQ_AVATAR.applyServerMeta(p);
    window.SQ.save();
    lastSyncedJson = JSON.stringify(snapshot());
    window.SQ.renderAll();
    renderAccountBox();
  }

  /* ---------- API ---------- */
  async function api(action, body) {
    const base = apiBase();
    if (!base) throw new Error("offline_config");
    const resp = await fetch(base + "/account/" + action, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body || {})
    });
    let data = {};
    try { data = await resp.json(); } catch (e) {}
    data._status = resp.status;
    return data;
  }
  const ERR_MM = {
    bad_name: "အမည် ၂ လုံးမှ ၂၄ လုံးအတွင်း ရိုက်ပါ",
    bad_pin: "PIN ကို ဂဏန်း ၄ လုံးမှ ၆ လုံးအတွင်း ရိုက်ပါ",
    name_taken: "ဒီအမည်ဖြင့် အကောင့် ရှိပြီးသားပါ — PIN ဖြင့် ဝင်ပါ",
    no_account: "ဒီအမည်ဖြင့် အကောင့် မရှိသေးပါ — အကောင့်အသစ် ဖွင့်ပါ",
    wrong_pin: "PIN မှားနေပါတယ်",
    wrong_recovery: "Recovery code မှားနေပါတယ်",
    locked: "အကြိမ်များစွာ မှားထားလို့ ခဏပိတ်ထားပါတယ် — ၁၅ မိနစ်ခန့် စောင့်ပါ",
    bad_token: "Session သက်တမ်းကုန်သွားပါပြီ — ပြန်ဝင်ပါ",
    account_not_deployed: "အကောင့်စနစ် server မှာ မတင်ရသေးပါ"
  };
  const errText = d => ERR_MM[d && d.error] || "ချိတ်ဆက်မှု မအောင်မြင်ပါ — internet စစ်ပြီး ထပ်ကြိုးစားပါ";

  function setSession(name, token) {
    session = { name, token };
    try { localStorage.setItem(SESSION_KEY, JSON.stringify(session)); } catch (e) {}
  }
  function clearSession() {
    session = null;
    try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
  }

  /* ---------- sync engine (debounced, change-detected) ---------- */
  function scheduleSync(why) {
    if (!session) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => syncNow(why), 1200);
  }
  async function syncNow(why) {
    if (!session) return false;
    if (syncing) { syncQueued = true; return false; }
    const snap = snapshot();
    const json = JSON.stringify(snap);
    if (json === lastSyncedJson) return true;
    syncing = true;
    try {
      const d = await api("sync", { name: session.name, token: session.token, profile: snap, why: why || "sync" });
      if (d.ok) {
        lastSyncOkAt = Date.now(); lastError = "";
        /* server clamp လုပ်ခဲ့ရင် server profile အတိုင်း ပြန်ညှိသည် */
        if (JSON.stringify(d.profile) !== json) applyProfile(d.profile);
        else lastSyncedJson = json;
        renderAccountBox();
        return true;
      }
      lastError = d.error || "sync_failed";
      if (d.error === "bad_token") { clearSession(); renderAccountBox(); }
      return false;
    } catch (e) {
      lastError = "network";
      return false;
    } finally {
      syncing = false;
      if (syncQueued) { syncQueued = false; scheduleSync(why); }
    }
  }
  /* state ပြောင်းလဲမှု စောင့်ကြည့်ခြင်း — solo/live/shop/daily ဘယ်ကပြောင်းပြောင်း */
  setInterval(() => {
    if (!session || document.hidden) return;
    if (JSON.stringify(snapshot()) !== lastSyncedJson) scheduleSync("auto");
  }, 3000);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden" && session) syncNow("hide");
  });
  window.addEventListener("beforeunload", () => {
    if (!session) return;
    const json = JSON.stringify(snapshot());
    if (json === lastSyncedJson) return;
    try {
      navigator.sendBeacon(apiBase() + "/account/sync", new Blob(
        [JSON.stringify({ name: session.name, token: session.token, profile: snapshot(), why: "unload" })],
        { type: "application/json" }));
    } catch (e) {}
  });

  /* ---------- recovery code ပြသမှု (တစ်ကြိမ်သာ) ---------- */
  function showRecovery(code) {
    let box = $("#acctRecoveryBox");
    if (!box) {
      box = document.createElement("div");
      box.id = "acctRecoveryBox";
      box.className = "acct-recovery";
      document.body.appendChild(box);
    }
    box.innerHTML =
      '<div class="acct-recovery-card">' +
      "<h3>Recovery Code သိမ်းထားပါ</h3>" +
      "<p>PIN မေ့သွားရင် ဒီ code ဖြင့် အကောင့် ပြန်ဝင်နိုင်ပါတယ်။ " +
      "<b>ဒီ code ကို တစ်ကြိမ်သာ ပြပါမယ်</b> — ဓာတ်ပုံရိုက် သို့မဟုတ် ရေးမှတ်ထားပါ။</p>" +
      '<div class="acct-recovery-code">' + code + "</div>" +
      '<button class="bigbtn gold" id="acctCopyCode" type="button">Code ကူးယူမယ်</button>' +
      '<button class="guestbtn" id="acctRecoveryDone" type="button">သိမ်းထားပြီးပါပြီ</button>' +
      "</div>";
    box.style.display = "flex";
    $("#acctCopyCode").onclick = async () => {
      try { await navigator.clipboard.writeText(code); window.SQ.toast("Recovery code ကူးယူပြီးပါပြီ"); }
      catch (e) { window.SQ.toast("Code ကို ကိုယ်တိုင် ရေးမှတ်ထားပါ"); }
    };
    $("#acctRecoveryDone").onclick = () => { box.style.display = "none"; };
  }

  /* ---------- login screen UI ---------- */
  let busy = false;
  function setBusy(b) {
    busy = b;
    ["#loginBtn", "#registerBtn", "#recoverBtn", "#guestBtn"].forEach(sel => {
      const el = $(sel); if (el) el.disabled = b;
    });
  }
  function pinValue() { return ($("#loginPin") || {}).value || ""; }
  function nameValue() { return (($("#loginName") || {}).value || "").trim(); }

  async function doRegister() {
    if (busy) return;
    const name = nameValue(), pin = pinValue();
    if (name.length < 2) { window.SQ.toast(ERR_MM.bad_name); return; }
    if (!/^[0-9၀-၉]{4,6}$/.test(pin.trim())) { window.SQ.toast(ERR_MM.bad_pin); return; }
    setBusy(true);
    try {
      /* guest တိုးတက်မှု တင်သွင်းသည် (server က cap လုပ်ပေးသည်) */
      const snap = snapshot(); snap.name = name;
      const d = await api("register", { name, pin, profile: snap });
      if (!d.ok) { window.SQ.toast(errText(d)); return; }
      setSession(d.profile.name, d.token);
      applyProfile(d.profile);
      if (window.SQ_AVATAR) SQ_AVATAR.uploadPendingGuestPhoto();
      window.SQ.go("home");
      window.SQ.toast("အကောင့် ဖွင့်ပြီးပါပြီ — တိုးတက်မှု server မှာ သိမ်းပါမယ်");
      if (d.recoveryCode) showRecovery(d.recoveryCode);
    } catch (e) {
      window.SQ.toast("ချိတ်ဆက်မှု မအောင်မြင်ပါ — internet စစ်ပါ (ဧည့်သည်အဖြစ် ကစားနိုင်ပါတယ်)");
    } finally { setBusy(false); }
  }
  async function doLogin() {
    if (busy) return;
    const name = nameValue(), pin = pinValue();
    if (name.length < 2) { window.SQ.toast(ERR_MM.bad_name); return; }
    if (!pin.trim()) { window.SQ.toast(ERR_MM.bad_pin); return; }
    setBusy(true);
    try {
      const d = await api("login", { name, pin });
      if (!d.ok) { window.SQ.toast(errText(d)); return; }
      setSession(d.profile.name, d.token);
      applyProfile(d.profile);   /* server profile အမှန် */
      window.SQ.go("home");
      window.SQ.toast("ကြိုဆိုပါတယ် " + d.profile.name + " — coin နဲ့ တိုးတက်မှု server က ပြန်ယူပြီးပါပြီ");
    } catch (e) {
      window.SQ.toast("ချိတ်ဆက်မှု မအောင်မြင်ပါ — internet စစ်ပါ");
    } finally { setBusy(false); }
  }
  async function doRecover() {
    if (busy) return;
    const name = nameValue();
    const code = (($("#recoverCode") || {}).value || "").trim();
    const newPin = (($("#recoverPin") || {}).value || "").trim();
    if (name.length < 2) { window.SQ.toast(ERR_MM.bad_name); return; }
    if (!code) { window.SQ.toast("Recovery code ရိုက်ထည့်ပါ"); return; }
    if (!/^[0-9၀-၉]{4,6}$/.test(newPin)) { window.SQ.toast(ERR_MM.bad_pin); return; }
    setBusy(true);
    try {
      const d = await api("recover", { name, recoveryCode: code, newPin });
      if (!d.ok) { window.SQ.toast(errText(d)); return; }
      setSession(d.profile.name, d.token);
      applyProfile(d.profile);
      window.SQ.go("home");
      window.SQ.toast("PIN အသစ် သတ်မှတ်ပြီးပါပြီ");
      if (d.recoveryCode) showRecovery(d.recoveryCode);
    } catch (e) {
      window.SQ.toast("ချိတ်ဆက်မှု မအောင်မြင်ပါ — internet စစ်ပါ");
    } finally { setBusy(false); }
  }

  /* ---------- profile account box ---------- */
  function renderAccountBox() {
    const host = $("#acctBox");
    if (!host) return;
    if (session) {
      const when = lastSyncOkAt
        ? "နောက်ဆုံး sync " + new Date(lastSyncOkAt).toLocaleTimeString("my-MM", { hour: "2-digit", minute: "2-digit" })
        : "sync စောင့်နေသည်";
      host.innerHTML =
        '<div class="sec">အကောင့် (server သိမ်းဆည်းမှု)</div>' +
        '<div class="row me"><span><b>' + session.name + "</b>" +
        "<span>coin · XP · ပစ္စည်းများ server မှာ သိမ်းထားသည် · " + when + "</span></span>" +
        '<span class="sc">ဝင်ထားသည်</span></div>' +
        '<div class="hbtns"><button class="watchb" id="acctSyncBtn" type="button">အခု sync လုပ်မယ်</button>' +
        '<button class="watchb" id="acctLogoutBtn" type="button">အကောင့်က ထွက်မယ်</button></div>';
      $("#acctSyncBtn").onclick = async () => {
        const ok = await syncNow("manual");
        window.SQ.toast(ok ? "Server နှင့် sync ပြီးပါပြီ" : "Sync မအောင်မြင်ပါ — internet စစ်ပါ");
      };
      $("#acctLogoutBtn").onclick = doLogout;
    } else {
      host.innerHTML =
        '<div class="sec">အကောင့် (server သိမ်းဆည်းမှု)</div>' +
        '<div class="row"><span><b>ဧည့်သည်အဖြစ် ကစားနေသည်</b>' +
        "<span>တိုးတက်မှုက ဒီဖုန်းထဲမှာသာ ရှိသည် — အကောင့်ဖွင့်ရင် ဖုန်းပြောင်းလည်း coin နဲ့ ပစ္စည်းများ ပါလာမည်</span></span>" +
        '<span class="sc">ဧည့်သည်</span></div>' +
        '<button class="guestbtn" id="acctGoLogin" type="button">အကောင့် ဖွင့် / ဝင် မယ်</button>';
      $("#acctGoLogin").onclick = () => window.SQ.go("login");
    }
  }
  async function doLogout() {
    await syncNow("logout");
    const s = session;
    clearSession();
    if (s) { try { await api("logout", { name: s.name, token: s.token }); } catch (e) {} }
    S().guest = true;
    /* v28: account photo cache must not leak to the next user on this phone */
    if (S().avatar && s && S().avatar.owner === s.name)
      S().avatar = { dataUrl: null, version: 0, owner: null, updatedAt: 0 };
    window.SQ.save(); window.SQ.renderAll(); renderAccountBox();
    window.SQ.go("login");
    window.SQ.toast("အကောင့်က ထွက်ပြီးပါပြီ — server မှာ သိမ်းထားပါတယ်");
  }

  /* ---------- wire up ---------- */
  function init() {
    const loginBtn = $("#loginBtn"), registerBtn = $("#registerBtn");
    if (loginBtn) loginBtn.onclick = doLogin;
    if (registerBtn) registerBtn.onclick = doRegister;
    const recoverToggle = $("#recoverToggle"), recoverBox = $("#recoverBox");
    if (recoverToggle && recoverBox) recoverToggle.onclick = () => {
      recoverBox.style.display = recoverBox.style.display === "none" ? "block" : "none";
    };
    const recoverBtn = $("#recoverBtn");
    if (recoverBtn) recoverBtn.onclick = doRecover;
    /* profile ထဲ account box ထည့်သည် (logout ခလုတ် အပေါ်) */
    const profile = $("#s-profile");
    if (profile && !$("#acctBox")) {
      const box = document.createElement("div");
      box.id = "acctBox";
      const logout = $("#logoutBtn");
      if (logout) logout.before(box); else profile.appendChild(box);
    }
    renderAccountBox();
    /* session ရှိရင် server profile ပြန်ယူသည် (server wins) */
    if (session) {
      api("me", { name: session.name, token: session.token }).then(d => {
        if (d.ok) { applyProfile(d.profile); lastSyncOkAt = Date.now(); renderAccountBox(); }
        else if (d.error === "bad_token" || d.error === "no_account") {
          clearSession(); renderAccountBox();
        }
      }).catch(() => { /* offline — local profile ဖြင့် ဆက်ကစား၊ နောက် sync မှာ ညှိမည် */ });
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  window.SQ_ACCOUNT = {
    get session() { return session; },
    syncNow, scheduleSync, snapshot, applyProfile, renderAccountBox,
    apiBase, api
  };
})();
