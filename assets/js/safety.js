"use strict";
/* ============================================================
   ရွှေဉာဏ်စမ်း v36 (Professional Phase 2, Week 5) — safety:
   - account deletion (PIN + typed confirm) + guest data wipe
   - live chat report / block (block hides chat locally at once;
     signed-in block also goes to the server friends block list,
     which stops friend requests and search visibility)
   - PII-free analytics (aggregate event+mode counters only)
   - admin-reviewed excluded questions removed from the pool
   Loaded after live.js; uses only public SQ / SQ_ACCOUNT APIs.
   ============================================================ */
(function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = s => String(s == null ? "" : s).replace(/[&<>\"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const SQ = window.SQ;
  const S = () => SQ.state;
  const F = () => { const s = S(); s.feat = s.feat || {}; return s.feat; };
  const nameKey = n => String(n || "").replace(/\s+/g, " ").trim().toLowerCase();
  const toast = (m, k) => SQ.toast(m, k);

  function apiBase() {
    if (window.SQ_ACCOUNT && SQ_ACCOUNT.apiBase) return SQ_ACCOUNT.apiBase();
    const cfg = window.SQ_CONFIG || {};
    return (cfg.LIVE_WS_URL || "").replace(/^ws/, "http").replace(/\/ws$/, "");
  }
  async function post(path, body) {
    const resp = await fetch(apiBase() + path, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body || {}), keepalive: true
    });
    let data = {};
    try { data = await resp.json(); } catch (e) {}
    data._status = resp.status;
    return data;
  }

  /* ---------- PII-free analytics ----------
     Only {event, mode} from fixed allowlists is sent. No name, no
     device id, no account token. Server stores per-day aggregate
     counters. Failures are silent — telemetry never breaks play. */
  const sentOnce = new Set();
  function track(event, mode) {
    try {
      const base = apiBase();
      if (!base || !navigator.onLine) return;
      fetch(base + "/account/analytics", {
        method: "POST", keepalive: true,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ event, mode })
      }).catch(() => {});
    } catch (e) {}
  }
  function trackOnce(key, event, mode) {
    if (sentOnce.has(key)) return;
    sentOnce.add(key);
    track(event, mode);
  }
  /* solo start/finish/drop-off via screen observation (no hooks into
     app.js internals): quiz screen = start, result = finish, leaving
     quiz to anywhere else unfinished = drop-off. */
  let lastScreen = "";
  setInterval(() => {
    const on = document.querySelector(".screen.on");
    const cur = on ? on.id.replace(/^s-/, "") : "";
    if (cur === lastScreen) return;
    const prev = lastScreen;
    lastScreen = cur;
    if (cur === "quiz") track("game_start", "solo");
    else if (prev === "quiz" && cur === "result") track("game_finish", "solo");
    else if (prev === "quiz" && cur) track("drop_off", "solo");
    if (cur === "lobby") track("game_start", "live");
    if (cur === "tour") trackOnce("tour-view", "game_start", "tour");
  }, 700);
  window.addEventListener("error", () => trackOnce("err", "error", "app"));

  /* ---------- excluded questions (admin review) ---------- */
  (async function loadExcluded() {
    try {
      const base = apiBase();
      if (!base || !window.SQ_QUESTIONS) return;
      const d = await post("/account/question-excluded", {});
      const ex = new Set((d && d.excluded) || []);
      if (!ex.size) return;
      for (let i = window.SQ_QUESTIONS.length - 1; i >= 0; i--)
        if (ex.has(window.SQ_QUESTIONS[i].id)) window.SQ_QUESTIONS.splice(i, 1);
    } catch (e) { /* offline: full pool, as before */ }
  })();

  /* ---------- chat block list (local, immediate) ---------- */
  function blockedList() {
    const f = F();
    if (!Array.isArray(f.blockedChat)) f.blockedChat = [];
    return f.blockedChat;
  }
  const isBlocked = name => blockedList().includes(nameKey(name));
  function blockLocal(name) {
    const k = nameKey(name);
    if (k && !blockedList().includes(k)) {
      blockedList().push(k);
      SQ.save();
    }
    renderChatActions();
  }
  function unblockLocal(name) {
    const f = F();
    f.blockedChat = blockedList().filter(k => k !== nameKey(name));
    SQ.save();
    renderChatActions();
  }

  /* ---------- chat report / block UI ----------
     Each chat line (not mine, not a bot, not system) gets small
     report/block buttons. Blocked senders' lines are hidden. */
  let chatSig = "";
  function renderChatActions() {
    const chatEl = $("#lvChat");
    if (!chatEl || !window.SQ_LIVE || !SQ_LIVE.view) return;
    let v;
    try { v = SQ_LIVE.view(); } catch (e) { return; }
    const msgs = (v && v.chat) || [];
    const sig = msgs.map(m => (m.ts || "") + m.from + m.text).join("|") +
      "#" + blockedList().join(",");
    if (sig === chatSig) return;
    chatSig = sig;
    const mine = nameKey(S().name);
    const visible = msgs.filter(m => !isBlocked(m.from));
    chatEl.innerHTML =
      '<div class="sys">Room chat · မသင့်တော်သော စာကို report / block လုပ်နိုင်ပါတယ်</div>' +
      visible.map(m => {
        const canAct = nameKey(m.from) !== mine && !m.bot &&
          m.from !== "စနစ်" && m.from !== "ကြည့်သူ";
        const acts = canAct
          ? ' <span class="chat-acts">' +
            '<button type="button" class="chat-act" data-chat-report="' + esc(m.from) +
            '" data-chat-text="' + esc(m.text) + '" aria-label="report လုပ်မယ်">⚑ report</button>' +
            '<button type="button" class="chat-act" data-chat-block="' + esc(m.from) +
            '" aria-label="block လုပ်မယ်">⊘ block</button></span>'
          : "";
        return "<div><b>" + esc(m.from) + "</b> · " + esc(m.text) + acts + "</div>";
      }).join("");
    chatEl.scrollTop = chatEl.scrollHeight;
    chatEl.querySelectorAll("[data-chat-block]").forEach(b => {
      b.onclick = () => blockUser(b.dataset.chatBlock);
    });
    chatEl.querySelectorAll("[data-chat-report]").forEach(b => {
      b.onclick = () => reportChat(b.dataset.chatReport, b.dataset.chatText);
    });
  }
  setInterval(renderChatActions, 900);

  async function blockUser(name) {
    if (!confirm(name + " ကို block မလား?\n\n• သူ့ chat စာတွေ ကိုယ့်မှာ မပေါ်တော့ပါ\n" +
      "• အကောင့်ဝင်ထားရင် သူက ကိုယ့်ကို ရှာမတွေ့၊ သူငယ်ချင်း တောင်းဆိုမှု ပို့မရတော့ပါ")) return;
    blockLocal(name);
    toast(name + " ကို block ပြီးပါပြီ — chat မှာ မပေါ်တော့ပါ");
    const sess = window.SQ_ACCOUNT && SQ_ACCOUNT.session;
    if (sess) {
      try {
        const d = await SQ_ACCOUNT.api("friend-block",
          { name: sess.name, token: sess.token, target: name });
        if (!d.ok && d.error !== "you_blocked")
          toast("Server block မအောင်မြင်ပါ — ဒီဖုန်းမှာတော့ block ထားပြီးပါပြီ", "bad");
      } catch (e) {
        toast("အင်တာနက် မရပါ — ဒီဖုန်းမှာတော့ block ထားပြီးပါပြီ", "bad");
      }
    }
    renderBlockedBox();
  }
  async function reportChat(name, text) {
    const sess = window.SQ_ACCOUNT && SQ_ACCOUNT.session;
    if (!sess) {
      toast("Report လုပ်ဖို့ အကောင့်ဝင်ပါ — block ကတော့ အကောင့်မလိုဘဲ လုပ်နိုင်ပါတယ်", "bad");
      return;
    }
    if (!confirm(name + " ရဲ့ ဒီစာကို report လုပ်မလား?\n\n\"" + text +
      "\"\n\nစီမံသူက စစ်ဆေးပါမယ်။")) return;
    try {
      const d = await SQ_ACCOUNT.api("chat-report",
        { name: sess.name, token: sess.token, target: name, text });
      if (d.ok) toast("Report ပို့ပြီးပါပြီ — ကျေးဇူးတင်ပါတယ်");
      else if (d.error === "you_blocked")
        toast("Block ထားတဲ့သူကို report လို့ မရပါ — အရင် unblock လုပ်ပါ", "bad");
      else toast("Report မပို့နိုင်ပါ — ခဏနေမှ ထပ်ကြိုးစားပါ", "bad");
    } catch (e) {
      toast("အင်တာနက် မရပါ — report မပို့နိုင်ပါ", "bad");
    }
  }

  /* ---------- blocked list manager (profile) ---------- */
  function renderBlockedBox() {
    const host = $("#sqBlockedBox");
    if (!host) return;
    const list = blockedList();
    host.innerHTML = list.length
      ? '<div class="sec">Block ထားသူများ (chat)</div>' + list.map(k =>
          '<div class="row"><span style="flex:1"><b>' + esc(k) + "</b>" +
          "<span>chat မှာ မပေါ်ပါ</span></span>" +
          '<button class="buybtn" type="button" data-sq-unblock="' + esc(k) +
          '">Unblock</button></div>').join("")
      : "";
    host.querySelectorAll("[data-sq-unblock]").forEach(b => {
      b.onclick = async () => {
        unblockLocal(b.dataset.sqUnblock);
        toast("Unblock ပြီးပါပြီ");
        const sess = window.SQ_ACCOUNT && SQ_ACCOUNT.session;
        if (sess) {
          try {
            await SQ_ACCOUNT.api("friend-unblock",
              { name: sess.name, token: sess.token, target: b.dataset.sqUnblock });
          } catch (e) {}
        }
        renderBlockedBox();
      };
    });
  }

  /* ---------- account deletion + guest wipe ---------- */
  function wipeLocalData() {
    try {
      ["shwequiz-v1", "shwequiz-account", "sq-live-token",
       "shwequiz-admin"].forEach(k => localStorage.removeItem(k));
      sessionStorage.removeItem("shwequiz-admin");
    } catch (e) {}
    location.reload();
  }
  function openDeleteDialog() {
    const sess = window.SQ_ACCOUNT && SQ_ACCOUNT.session;
    let box = $("#sqDeleteBox");
    if (!box) {
      box = document.createElement("div");
      box.id = "sqDeleteBox";
      box.className = "acct-recovery";
      document.body.appendChild(box);
    }
    if (!sess) {
      box.innerHTML =
        '<div class="acct-recovery-card">' +
        "<h3>ဒီဖုန်းထဲက data ဖျက်မယ်</h3>" +
        "<p>ဧည့်သည်အဖြစ် ကစားနေတာမို့ server မှာ အကောင့် မရှိပါ။ " +
        "ဒီဖုန်းထဲက coin၊ တိုးတက်မှု၊ ဆက်တင်အားလုံး <b>အပြီးဖျက်</b>ပြီး " +
        "အသစ်က ပြန်စပါမယ်။ ပြန်ယူလို့ မရပါ။</p>" +
        '<div class="field"><label for="sqWipeConfirm">အတည်ပြုရန် DELETE ဟု ရိုက်ပါ</label>' +
        '<input id="sqWipeConfirm" autocomplete="off" placeholder="DELETE"></div>' +
        '<button class="bigbtn danger" id="sqWipeBtn" type="button">data အားလုံး ဖျက်မယ်</button>' +
        '<button class="guestbtn" id="sqDeleteCancel" type="button">မဖျက်တော့ပါ</button>' +
        "</div>";
      box.style.display = "flex";
      $("#sqDeleteCancel").onclick = () => { box.style.display = "none"; };
      $("#sqWipeBtn").onclick = () => {
        if (($("#sqWipeConfirm").value || "").trim().toUpperCase() !== "DELETE") {
          toast("အတည်ပြုရန် DELETE ဟု အတိအကျ ရိုက်ပါ", "bad");
          return;
        }
        wipeLocalData();
      };
      return;
    }
    box.innerHTML =
      '<div class="acct-recovery-card">' +
      "<h3>အကောင့် အပြီးဖျက်မယ်</h3>" +
      "<p><b>" + esc(sess.name) + "</b> အကောင့်နှင့် server မှာရှိတဲ့ " +
      "coin၊ XP၊ ပစ္စည်းများ၊ profile ပုံ၊ သူငယ်ချင်းစာရင်း၊ " +
      "ပြိုင်ပွဲမှတ်တမ်းအားလုံး <b>အပြီးဖျက်</b>ပါမယ်။ " +
      "ပြန်ယူလို့ မရပါ။ ဒီဖုန်းထဲက data လည်း ဖျက်ပါမယ်။</p>" +
      '<div class="field"><label for="sqDeletePin">အကောင့် PIN ပြန်ရိုက်ပါ</label>' +
      '<input id="sqDeletePin" type="password" inputmode="numeric" ' +
      'autocomplete="current-password" maxlength="6" placeholder="••••"></div>' +
      '<div class="field"><label for="sqDeleteConfirm">အတည်ပြုရန် DELETE ဟု ရိုက်ပါ</label>' +
      '<input id="sqDeleteConfirm" autocomplete="off" placeholder="DELETE"></div>' +
      '<button class="bigbtn danger" id="sqDeleteBtn" type="button">အကောင့် အပြီးဖျက်မယ်</button>' +
      '<button class="guestbtn" id="sqDeleteCancel" type="button">မဖျက်တော့ပါ</button>' +
      "</div>";
    box.style.display = "flex";
    $("#sqDeleteCancel").onclick = () => { box.style.display = "none"; };
    $("#sqDeleteBtn").onclick = async () => {
      const pin = ($("#sqDeletePin").value || "").trim();
      const confirmText = ($("#sqDeleteConfirm").value || "").trim().toUpperCase();
      if (confirmText !== "DELETE") {
        toast("အတည်ပြုရန် DELETE ဟု အတိအကျ ရိုက်ပါ", "bad");
        return;
      }
      if (!/^[0-9၀-၉]{4,6}$/.test(pin)) {
        toast("PIN ကို ဂဏန်း ၄ လုံးမှ ၆ လုံးအတွင်း ရိုက်ပါ", "bad");
        return;
      }
      const btn = $("#sqDeleteBtn");
      btn.disabled = true;
      btn.textContent = "ဖျက်နေပါတယ်…";
      try {
        const d = await SQ_ACCOUNT.api("account-delete",
          { name: sess.name, token: sess.token, pin, confirm: "DELETE" });
        if (d.ok) {
          toast("အကောင့် ဖျက်ပြီးပါပြီ");
          wipeLocalData();
          return;
        }
        btn.disabled = false;
        btn.textContent = "အကောင့် အပြီးဖျက်မယ်";
        if (d.error === "wrong_pin") toast("PIN မှားနေပါတယ်", "bad");
        else if (d.error === "locked")
          toast("အကြိမ်များစွာ မှားထားလို့ ခဏပိတ်ထားပါတယ် — ၁၅ မိနစ်ခန့် စောင့်ပါ", "bad");
        else if (d.error === "no_account") { wipeLocalData(); }
        else toast("ဖျက်လို့ မရပါ — internet စစ်ပြီး ထပ်ကြိုးစားပါ", "bad");
      } catch (e) {
        btn.disabled = false;
        btn.textContent = "အကောင့် အပြီးဖျက်မယ်";
        toast("အင်တာနက် မရပါ — အကောင့် မဖျက်ရသေးပါ", "bad");
      }
    };
  }

  /* profile entry points (below account box / above logout) */
  function init() {
    const profile = $("#s-profile");
    if (profile && !$("#sqSafetyBox")) {
      const box = document.createElement("div");
      box.id = "sqSafetyBox";
      box.innerHTML =
        '<div id="sqBlockedBox"></div>' +
        '<div class="sec">ကိုယ်ရေးအချက်အလက်</div>' +
        '<button class="row" id="sqDeleteRow" type="button">' +
        '<span style="flex:1"><b>အကောင့် / data ဖျက်ရန်</b>' +
        "<span>အကောင့်ရှိရင် server ကပါ အပြီးဖျက်မည် · ဧည့်သည်ဆိုရင် ဒီဖုန်းထဲက data ဖျက်မည်</span></span>" +
        '<span class="sc">›</span></button>' +
        '<a class="row" href="delete-account.html" style="text-decoration:none">' +
        '<span style="flex:1"><b>အကောင့်ဖျက်နည်း (web စာမျက်နှာ)</b>' +
        "<span>App မရှိဘဲ ဖျက်နည်းကို ကြည့်ရန်</span></span>" +
        '<span class="sc">›</span></a>';
      const logout = $("#logoutBtn");
      if (logout) logout.before(box); else profile.appendChild(box);
      $("#sqDeleteRow").onclick = openDeleteDialog;
      renderBlockedBox();
    }
    /* low-end default: very low device memory -> reduce animation
       once, only if the player has never chosen. */
    try {
      const f = F();
      f.settings = f.settings || {};
      if (typeof f.settings.reduceMotion !== "boolean" &&
          navigator.deviceMemory && navigator.deviceMemory <= 2) {
        f.settings.reduceMotion = true;
        document.body.classList.add("sq-reduce-motion");
        SQ.save();
      }
    } catch (e) {}
  }
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", init);
  else init();

  window.SQ_SAFETY = { track, blockUser, reportChat, openDeleteDialog,
    isBlocked, renderChatActions };
})();
