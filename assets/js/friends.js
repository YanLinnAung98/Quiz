"use strict";
/* ============================================================
   ရွှေဉာဏ်စမ်း Step 2 — Online သူငယ်ချင်းများ (v20)
   အမည်ရှာ · friend request လက်ခံ/ငြင်း · server သိမ်း စာရင်း ·
   async online စိန်ခေါ်မှု (မေးခွန်း ၁၀ ခုအတူတူ၊ server အမှတ်တွက်၊
   အနိုင်ဆု ◉၂၀၀ server ledger) · Live ဖိတ်ခေါ် link/code ·
   notification badge (app ဖွင့်ချိန် + သူငယ်ချင်း screen တွင် poll)။
   ဧည့်သည်ဆိုရင် အကောင့်ဖွင့်ရန် တိုက်တွန်းပြီး အောက်က ကုဒ်စနစ်
   (local) ကို ဆက်သုံးနိုင်သည်။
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

  async function api(action, extra) {
    const base = SQ_ACCOUNT.apiBase();
    if (!base) throw new Error("offline_config");
    const s = session();
    const body = Object.assign({}, extra || {});
    if (s) { body.name = s.name; body.token = s.token; }
    else if (!body.name) body.name = window.SQ.state.name || "ဧည့်သည်";
    const resp = await fetch(base + "/account/" + action, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    let data = {};
    try { data = await resp.json(); } catch (e) {}
    data._status = resp.status;
    return data;
  }
  const ERR = {
    query_short: "အမည် အနည်းဆုံး ၂ လုံး ရိုက်ရှာပါ",
    target_not_found: "ဒီအမည်ဖြင့် အကောင့် မတွေ့ပါ",
    already_friends: "သူငယ်ချင်း ဖြစ်ပြီးသားပါ",
    already_sent: "တောင်းဆိုမှု ပို့ထားပြီးပါပြီ",
    already_incoming: "သူက တောင်းဆိုထားပါတယ် — အောက်မှာ လက်ခံပါ",
    blocked_by_target: "ဒီသူကို ဆက်သွယ်လို့ မရပါ",
    you_blocked: "ကိုယ် block ထားသူပါ — အရင် unblock လုပ်ပါ",
    not_friends: "သူငယ်ချင်း ဖြစ်မှ စိန်ခေါ်နိုင်ပါတယ်",
    too_many_challenges: "စိန်ခေါ်မှု အများကြီး ကျန်နေပါတယ် — အရင် ပြီးအောင် ကစားပါ",
    challenge_not_found: "စိန်ခေါ်မှု မတွေ့ပါ",
    challenge_closed: "ဒီစိန်ခေါ်မှု ပိတ်သွားပါပြီ",
    challenge_expired: "စိန်ခေါ်မှု သက်တမ်း ကုန်သွားပါပြီ",
    already_played: "ဒီစိန်ခေါ်မှုကို ကစားပြီးပါပြီ",
    invite_expired: "ဖိတ်ခေါ်ကုဒ် သက်တမ်း ကုန်သွားပါပြီ — အသစ် တောင်းပါ",
    bad_token: "Session သက်တမ်းကုန်သွားပါပြီ — ပြန်ဝင်ပါ",
    friends_not_deployed: "Online သူငယ်ချင်းစနစ် server မှာ မတင်ရသေးပါ"
  };
  const errText = d => ERR[d && d.error] || "ချိတ်ဆက်မှု မအောင်မြင်ပါ — internet စစ်ပြီး ထပ်ကြိုးစားပါ";

  function ago(ts) {
    if (!ts) return "ကြာပြီ";
    const diff = Date.now() - ts;
    if (diff < 5 * 60 * 1000) return "အခုလေးတင် active";
    if (diff < 3600 * 1000) return mm(Math.floor(diff / 60000)) + " မိနစ်ခန့်က active";
    if (diff < 24 * 3600 * 1000) return mm(Math.floor(diff / 3600000)) + " နာရီခန့်က active";
    return mm(Math.floor(diff / 86400000)) + " ရက်ခန့်က active";
  }
  function charImg(id) {
    const c = (window.SQ.CHARACTERS || []).find(x => x.id === id);
    return c ? c.img : "";
  }
  function personRow(p, sub, buttons) {
    const photo = window.SQ_AVATAR
      ? SQ_AVATAR.thumbHtml({ name: p.name, version: p.avatarVersion,
          char: p.character, cls: "sq-photo-md", hide: !!p.avatarHidden })
      : `<img class="fr-ava" src="${charImg(p.character)}" alt="">`;
    const report = (p.avatarVersion && !p.avatarHidden)
      ? `<button class="fx-del" data-fr-report-photo="${esc(p.name)}" aria-label="ပုံ report လုပ်မယ်" title="ပုံ report">⚑</button>` : "";
    return `<div class="row fr-row">${photo}
      <span style="flex:1;min-width:0"><b>${esc(p.name)}</b>
      <span>အဆင့် ${mm(p.level || 1)} · ${ago(p.lastActive)}${sub ? " · " + sub : ""}</span></span>
      <span class="fr-btns">${buttons || ""}${report}</span></div>`;
  }
  function bindReportPhoto(root) {
    $$("[data-fr-report-photo]", root || box).forEach(b => b.onclick = () => {
      if (window.SQ_AVATAR) SQ_AVATAR.reportAvatar(b.dataset.frReportPhoto);
    });
  }

  /* ---------- UI တည်ဆောက်ခြင်း (friends screen ထိပ်ဆုံး) ---------- */
  const scr = $("#s-friends");
  if (!scr) return;
  const box = document.createElement("div");
  box.id = "frOnline";
  const h1 = scr.querySelector("h1.pg");
  if (h1) h1.after(box); else scr.prepend(box);

  let state = null;        /* နောက်ဆုံး friends-state */
  let loading = false;

  function renderGuest() {
    box.innerHTML = `
      <div class="banner"><div><b>Online သူငယ်ချင်းများ</b>
      <span>အမည်ရှာပြီး သူငယ်ချင်းထည့်၊ အချိန်မတူဘဲ စိန်ခေါ်ပြိုင်ဖို့ အကောင့် လိုပါတယ်။ အကောင့်ဖွင့်ရင် သူငယ်ချင်းစာရင်းနဲ့ coin တွေ server မှာ သိမ်းပြီး ဖုန်းပြောင်းလည်း ပါလာမည်။</span></div></div>
      <button class="bigbtn gold" id="frGoLogin" type="button" style="margin-top:12px">အကောင့် ဖွင့် / ဝင် မယ်</button>
      <div class="sec">Live ဖိတ်ခေါ်ကုဒ် ရှိရင်</div>
      <div class="fx-form"><div class="fx-form2">
        <input id="frInviteCode" placeholder="ဖိတ်ခေါ်ကုဒ် (ဥပမာ LV-AB12CD)" maxlength="16" autocapitalize="characters">
        <button class="fx-btn gold" id="frInviteJoin" type="button">Live ဝင်မယ်</button>
      </div></div>
      <p class="sub">အောက်က ကုဒ်စနစ်က ဧည့်သည်အဖြစ် ဒီဖုန်းထဲမှာသာ သိမ်းထားတဲ့ စနစ်ဟောင်းပါ။</p>`;
    $("#frGoLogin").onclick = () => window.SQ.go("login");
    bindInviteJoin();
  }

  function bindInviteJoin() {
    const btn = $("#frInviteJoin");
    if (btn) btn.onclick = () => joinByInvite(($("#frInviteCode") || {}).value);
  }
  async function joinByInvite(rawCode) {
    const code = String(rawCode || "").trim().toUpperCase();
    if (!/^LV-[A-Z0-9]{6}$/.test(code)) { toast("ဖိတ်ခေါ်ကုဒ် ပုံစံ မမှန်ပါ — ဥပမာ LV-AB12CD"); return; }
    try {
      const d = await api("live-invite-redeem", { code });
      if (!d.ok) { toast(errText(d)); return; }
      toast(d.hostName + " ရဲ့ ဖိတ်ခေါ်မှုဖြင့် Live တန်းစီဝင်နေပါတယ်");
      if (window.SQ_LIVE && SQ_LIVE.enter) SQ_LIVE.enter("play");
      else window.SQ.go("livehome");
    } catch (e) { toast("ချိတ်ဆက်မှု မအောင်မြင်ပါ — internet စစ်ပါ"); }
  }

  function challengeRow(c) {
    const opp = esc(c.opponent.name);
    let sub, btns = "";
    if (c.status === "open" && !c.myPlayed) {
      sub = c.fromMe ? "ကိုယ် စိန်ခေါ်ထားသည် · ကစားရန် ကျန်သည်"
                     : "စိန်ခေါ်ခံထားရသည် · ကစားရန် ကျန်သည်";
      btns = `<button class="buybtn" data-fr-play="${esc(c.id)}">ကစားမယ်</button>
              <button class="fx-del" data-fr-decline="${esc(c.id)}" aria-label="ငြင်းမယ်">✕</button>`;
    } else if (c.status === "open" && c.myPlayed) {
      sub = "ကျွန်တော် " + mmNum(c.myScore) + " မှတ် · " + opp + " ကစားရန် စောင့်နေဆဲ";
    } else if (c.status === "settled") {
      sub = "ကျွန်တော် " + mmNum(c.myScore) + " · " + opp + " " + mmNum(c.oppScore) + " မှတ် · " +
        (c.result === "win" ? "အနိုင် ◉" + mmNum(c.reward)
         : c.result === "draw" ? "သရေ ◉၅၀" : "အရှုံး");
    } else {
      sub = c.status === "expired" ? "သက်တမ်းကုန်"
          : c.status === "declined" ? "ငြင်းပယ်ခံရသည်" : "ဖျက်သိမ်းထားသည်";
    }
    const oppPhoto = window.SQ_AVATAR
      ? SQ_AVATAR.thumbHtml({ name: c.opponent.name, version: c.opponent.avatarVersion,
          char: c.opponent.character, cls: "sq-photo-md" }) : "";
    return `<div class="row">${oppPhoto}<span style="flex:1;min-width:0"><b>${opp} နှင့် စိန်ခေါ်မှု</b>
      <span>${sub}</span></span><span class="fr-btns">${btns}</span></div>`;
  }

  function render() {
    if (!session()) { renderGuest(); return; }
    const s = state;
    const incoming = s ? s.incoming : [];
    const friends = s ? s.friends : [];
    const outgoing = s ? s.outgoing : [];
    const blocked = s ? s.blocked : [];
    const challenges = s ? s.challenges : [];
    box.innerHTML = `
      <p class="sub" style="margin-top:0">အမည်ဖြင့် ရှာပြီး သူငယ်ချင်းထည့်ပါ။ စာရင်းကို server မှာ သိမ်းထားလို့ ဖုန်းပြောင်းလည်း ဆက်ရှိမည်။ အခြားသူများ မြင်ရတာက အမည် · အဆင့် · character · profile ပုံ (တင်ထားရင်) ဖြစ်ပါတယ်။</p>
      <div class="sec">သူငယ်ချင်း ရှာမယ်</div>
      <div class="fx-form"><div class="fx-form2">
        <input id="frSearchInput" placeholder="အကောင့်အမည် ရိုက်ရှာပါ" maxlength="24">
        <button class="fx-btn gold" id="frSearchBtn" type="button">ရှာမယ်</button>
      </div><div id="frSearchResults"></div></div>
      ${incoming.length ? `<div class="sec">သူငယ်ချင်း တောင်းဆိုမှုများ (${mm(incoming.length)})</div>` +
        incoming.map(p => personRow(p, "သူငယ်ချင်း ဖြစ်ချင်ပါတယ်",
          `<button class="buybtn" data-fr-accept="${esc(p.name)}">လက်ခံမယ်</button>
           <button class="fx-del" data-fr-decline-req="${esc(p.name)}" aria-label="ငြင်းမယ်">✕</button>`)).join("") : ""}
      <div class="sec">ကျွန်တော့် သူငယ်ချင်းများ (${mm(friends.length)})</div>
      ${friends.length ? friends.map(p => personRow(p,
          "အနိုင် " + mm(p.tally ? p.tally.w : 0) + " · အရှုံး " + mm(p.tally ? p.tally.l : 0) +
          " · သရေ " + mm(p.tally ? p.tally.d : 0),
          `<button class="buybtn" data-fr-challenge="${esc(p.name)}">စိန်ခေါ်မယ်</button>
           <button class="buybtn" data-fr-duel="${esc(p.name)}">1v1 Live</button>
           <button class="buybtn" data-fr-invite="${esc(p.name)}">Live ဖိတ်မယ်</button>
           <button class="fx-del" data-fr-remove="${esc(p.name)}" aria-label="ဖယ်ရှားမယ်">✕</button>
           <button class="fx-del" data-fr-block="${esc(p.name)}" aria-label="block မယ်" title="Block">⊘</button>`)).join("")
        : `<div class="count">${loading ? "ဖတ်နေပါတယ်…" : "သူငယ်ချင်း မရှိသေးပါ။ အပေါ်မှာ အမည်ရှာပြီး တောင်းဆိုမှု ပို့ပါ။"}</div>`}
      ${outgoing.length ? `<div class="sec">ပို့ထားသော တောင်းဆိုမှုများ</div>` +
        outgoing.map(p => personRow(p, "လက်ခံရန် စောင့်နေဆဲ",
          `<button class="fx-del" data-fr-remove="${esc(p.name)}" aria-label="ဖျက်မယ်">✕</button>`)).join("") : ""}
      <div class="sec">Online စိန်ခေါ်မှုများ</div>
      <p class="sub" style="margin-top:0">မေးခွန်း ၁၀ ခုအတူတူ၊ အချိန်မတူဘဲ ကစားနိုင်ပါတယ်။ အနိုင်ရသူ ◉၂၀၀၊ သရေ တစ်ယောက် ◉၅၀ စီ server က ပေးပါမယ်။ သက်တမ်း ၇ ရက်။</p>
      ${challenges.length ? challenges.map(challengeRow).join("")
        : `<div class="count">စိန်ခေါ်မှု မရှိသေးပါ။ သူငယ်ချင်းဘေးက «စိန်ခေါ်မယ်» ကို နှိပ်ပါ။</div>`}
      <div class="sec">Live Show ဖိတ်ခေါ်မယ်</div>
      <div class="fx-btnrow">
        <button class="fx-btn gold" id="frInviteCreate" type="button">ဖိတ်ခေါ် link/code ဖန်တီးမယ်</button>
      </div>
      <div class="fx-form"><div class="fx-form2">
        <input id="frInviteCode" placeholder="သူငယ်ချင်းပို့တဲ့ ကုဒ် (LV-…)" maxlength="16" autocapitalize="characters">
        <button class="fx-btn" id="frInviteJoin" type="button">ကုဒ်ဖြင့် Live ဝင်မယ်</button>
      </div></div>
      ${blocked.length ? `<div class="sec">Block ထားသူများ</div>` +
        blocked.map(p => personRow(p, "block ထားသည်",
          `<button class="buybtn" data-fr-unblock="${esc(p.name)}">Unblock</button>`)).join("") : ""}
      <p class="sub">အောက်က ကုဒ်စနစ်က စနစ်ဟောင်း (ဒီဖုန်းထဲမှာသာ) ဖြစ်ပါတယ်။</p>`;
    bind();
  }

  async function act(action, extra, okMsg) {
    try {
      const d = await api(action, extra);
      if (!d.ok) { toast(errText(d)); return null; }
      if (okMsg) toast(okMsg);
      await refresh(true);
      return d;
    } catch (e) { toast("ချိတ်ဆက်မှု မအောင်မြင်ပါ — internet စစ်ပါ"); return null; }
  }

  function bind() {
    const searchBtn = $("#frSearchBtn");
    if (searchBtn) searchBtn.onclick = doSearch;
    const searchInput = $("#frSearchInput");
    if (searchInput) searchInput.addEventListener("keydown", e => {
      if (e.key === "Enter") doSearch();
    });
    bindReportPhoto(box);
    $$("[data-fr-accept]", box).forEach(b => b.onclick = () =>
      act("friend-respond", { from: b.dataset.frAccept, accept: true },
          b.dataset.frAccept + " နှင့် သူငယ်ချင်း ဖြစ်ပါပြီ"));
    $$("[data-fr-decline-req]", box).forEach(b => b.onclick = () =>
      act("friend-respond", { from: b.dataset.frDeclineReq, accept: false }, "တောင်းဆိုမှု ငြင်းပြီးပါပြီ"));
    $$("[data-fr-remove]", box).forEach(b => b.onclick = () => {
      if (!confirm(b.dataset.frRemove + " ကို သူငယ်ချင်းစာရင်းက ဖယ်ရှားမလား။")) return;
      act("friend-remove", { target: b.dataset.frRemove }, "ဖယ်ရှားပြီးပါပြီ");
    });
    $$("[data-fr-block]", box).forEach(b => b.onclick = () => {
      if (!confirm(b.dataset.frBlock + " ကို block မလား။ သူက ကိုယ့်ကို ရှာမတွေ့၊ တောင်းဆိုမှု ပို့မရတော့ပါ။")) return;
      act("friend-block", { target: b.dataset.frBlock }, "Block ပြီးပါပြီ");
    });
    $$("[data-fr-unblock]", box).forEach(b => b.onclick = () =>
      act("friend-unblock", { target: b.dataset.frUnblock }, "Unblock ပြီးပါပြီ"));
    $$("[data-fr-challenge]", box).forEach(b => b.onclick = async () => {
      const d = await act("challenge-create", { target: b.dataset.frChallenge },
        b.dataset.frChallenge + " ကို စိန်ခေါ်မှု ပို့ပြီးပါပြီ — အခု ကိုယ်တိုင် ကစားနိုင်ပါတယ်");
      if (d && d.challenge) playChallenge(d.challenge.id);
    });
    $$("[data-fr-play]", box).forEach(b => b.onclick = () => playChallenge(b.dataset.frPlay));
    $$("[data-fr-decline]", box).forEach(b => b.onclick = () => {
      if (!confirm("ဒီစိန်ခေါ်မှုကို ငြင်း/ဖျက် မလား။")) return;
      act("challenge-decline", { id: b.dataset.frDecline }, "စိန်ခေါ်မှု ပိတ်ပြီးပါပြီ");
    });
    $$("[data-fr-invite]", box).forEach(b => b.onclick = () => createInvite(b.dataset.frInvite));
    $$("[data-fr-duel]", box).forEach(b => b.onclick = () => startDuel(b.dataset.frDuel));
    const invBtn = $("#frInviteCreate");
    if (invBtn) invBtn.onclick = () => createInvite(null);
    bindInviteJoin();
  }

  async function doSearch() {
    const q = (($("#frSearchInput") || {}).value || "").trim();
    const host = $("#frSearchResults");
    if (q.length < 2) { toast(ERR.query_short); return; }
    host.innerHTML = `<div class="count">ရှာနေပါတယ်…</div>`;
    try {
      const d = await api("friends-search", { query: q });
      if (!d.ok) { host.innerHTML = `<div class="count">${esc(errText(d))}</div>`; return; }
      if (!d.results.length) {
        host.innerHTML = `<div class="count">«${esc(q)}» ဖြင့် အကောင့် မတွေ့ပါ။ အမည်အတိအကျ သို့မဟုတ် အစပိုင်းကို ရိုက်ရှာပါ။</div>`;
        return;
      }
      const btnFor = r =>
        r.status === "friend" ? `<span class="sc">သူငယ်ချင်း</span>`
        : r.status === "outgoing" ? `<span class="sc">ပို့ထားပြီး</span>`
        : r.status === "incoming" ? `<button class="buybtn" data-fr-accept="${esc(r.name)}">လက်ခံမယ်</button>`
        : r.status === "blocked" ? `<button class="buybtn" data-fr-unblock="${esc(r.name)}">Unblock</button>`
        : `<button class="buybtn" data-fr-request="${esc(r.name)}">သူငယ်ချင်း တောင်းမယ်</button>`;
      host.innerHTML = d.results.map(r => personRow(r, "", btnFor(r))).join("");
      bindReportPhoto(host);
      $$("[data-fr-request]", host).forEach(b => b.onclick = () =>
        act("friend-request", { target: b.dataset.frRequest },
            b.dataset.frRequest + " ဆီ တောင်းဆိုမှု ပို့ပြီးပါပြီ"));
      $$("[data-fr-accept]", host).forEach(b => b.onclick = () =>
        act("friend-respond", { from: b.dataset.frAccept, accept: true }, "သူငယ်ချင်း ဖြစ်ပါပြီ"));
      $$("[data-fr-unblock]", host).forEach(b => b.onclick = () =>
        act("friend-unblock", { target: b.dataset.frUnblock }, "Unblock ပြီးပါပြီ"));
    } catch (e) { host.innerHTML = `<div class="count">ချိတ်ဆက်မှု မအောင်မြင်ပါ — internet စစ်ပါ</div>`; }
  }

  async function playChallenge(id) {
    try {
      const d = await api("challenge-play", { id });
      if (!d.ok) { toast(errText(d)); refresh(true); return; }
      window.SQ.features.startOnlineChallenge(d.questionIds, d.seed,
        { challengeId: d.id, opponentName: d.opponent.name });
    } catch (e) { toast("ချိတ်ဆက်မှု မအောင်မြင်ပါ — internet စစ်ပါ"); }
  }

  /* app.js finishSolo hook က ခေါ်သည် — အမှတ်ကို server က ပြန်တွက်သည် */
  async function onChallengeFinish(meta, answers) {
    const verdict = $("#fxOnlineVerdict");
    try {
      const d = await api("challenge-submit", { id: meta.challengeId, answers });
      if (!d.ok) {
        if (verdict) verdict.textContent = errText(d);
        return;
      }
      const c = d.challenge;
      let text;
      if (d.settled) {
        text = c.result === "win"
          ? "အနိုင်ရပါတယ်။ ကျွန်တော် " + mmNum(c.myScore) + " မှတ် · " + c.opponent.name +
            " " + mmNum(c.oppScore) + " မှတ် · ဆု ◉" + mmNum(d.reward || c.reward) + " server coin ထဲ ဝင်ပြီးပါပြီ"
          : c.result === "draw"
          ? "သရေကျပါတယ်။ နှစ်ယောက်လုံး " + mmNum(c.myScore) + " မှတ် · ဆု ◉၅၀ ရပါပြီ"
          : "ရှုံးပါတယ်။ ကျွန်တော် " + mmNum(c.myScore) + " မှတ် · " + c.opponent.name +
            " " + mmNum(c.oppScore) + " မှတ်";
        if (d.profile && window.SQ_ACCOUNT) SQ_ACCOUNT.applyProfile(d.profile);
      } else {
        text = "အမှတ် " + mmNum(c.myScore) + " ကို server မှာ မှတ်ပြီးပါပြီ။ " +
               c.opponent.name + " ကစားပြီးရင် အနိုင်/အရှုံး ပေါ်လာပါမယ်။";
      }
      if (verdict) verdict.textContent = text;
      toast(d.settled ? "စိန်ခေါ်မှု ရလဒ် ထွက်ပါပြီ" : "အမှတ် server သို့ ပို့ပြီးပါပြီ");
      refresh(false);
    } catch (e) {
      if (verdict) verdict.textContent = "အမှတ် ပို့လို့ မရပါ — internet စစ်ပြီး သူငယ်ချင်းစာမျက်နှာမှာ ပြန်စစ်ပါ";
    }
  }

  /* v27 live 1v1: create a duel room, share its link, enter as host */
  async function startDuel(friendName) {
    if (!window.SQ_LIVE || !SQ_LIVE.createRoom) { toast("Live မရသေးပါ"); return; }
    let code;
    try { code = (await SQ_LIVE.reserveRoom("duel", true)).code; }
    catch (e) { toast("အခန်း ဖွင့်လို့ မရပါ — internet စစ်ပါ"); return; }
    const link = location.origin + location.pathname + "?room=" + code + "&mode=duel";
    const text = "ရွှေဉာဏ်စမ်း 1v1 ပြိုင်ပွဲ ကစားရအောင်" +
      (friendName ? " " + friendName + " ရေ" : "") +
      "။ ဒီ link ကို နှိပ်ရင် ပြိုင်ပွဲအခန်းထဲ တန်းဝင်ပါမယ်:\n" + link + "\nအခန်းကုဒ်: " + code;
    try {
      if (navigator.share) await navigator.share({ title: "ရွှေဉာဏ်စမ်း 1v1", text, url: link });
      else if (navigator.clipboard) { await navigator.clipboard.writeText(text); toast("1v1 link ကူးယူပြီးပါပြီ — သူငယ်ချင်းကို ပို့ပါ"); }
    } catch (e) { /* share cancelled — still enter the room */ }
    SQ_LIVE.enter("play", { room: code, mode: "duel", bots: true, create: true });
  }

  async function createInvite(friendName) {
    try {
      const d = await api("live-invite-create", {});
      if (!d.ok) { toast(errText(d)); return; }
      const link = location.origin + location.pathname + "?invite=" + d.code;
      const text = "ရွှေဉာဏ်စမ်း Live Show မှာ အတူကစားရအောင်။\n" +
        (friendName ? friendName + " ရေ၊ " : "") +
        "ဒီ link ကို နှိပ်ရင် Live တန်းစီထဲ တန်းဝင်ပါမယ် (၂ နာရီ သက်တမ်း):\n" + link +
        "\nဖိတ်ခေါ်ကုဒ်: " + d.code;
      if (window.SQ.features && SQ.features.shareText) await SQ.features.shareText(text);
      else { try { await navigator.clipboard.writeText(text); toast("ဖိတ်ခေါ် link ကူးယူပြီးပါပြီ"); } catch (e) {} }
    } catch (e) { toast("ချိတ်ဆက်မှု မအောင်မြင်ပါ — internet စစ်ပါ"); }
  }

  /* ---------- notification badge ---------- */
  function setBadge(total) {
    $$("#mainNav [data-nav='friends']").forEach(b => {
      let badge = b.querySelector(".fr-badge");
      if (!total) { if (badge) badge.remove(); return; }
      if (!badge) {
        badge = document.createElement("span");
        badge.className = "fr-badge";
        b.appendChild(badge);
      }
      badge.textContent = mm(Math.min(total, 99));
    });
  }
  async function pollBadge() {
    if (!session()) { setBadge(0); return; }
    try {
      const d = await api("notifications", {});
      if (d.ok) setBadge(d.total);
      /* server ဆု coin (challenge အနိုင်) ဝင်လာရင် local သို့ ယူသည် —
         မဟုတ်ရင် နောက် sync က ဆုကို အသုံးစရိတ်လို ဖျက်ပစ်နိုင်သည် */
      const me = await api("me", {});
      if (me.ok && me.profile && me.profile.coins > window.SQ.state.coins)
        SQ_ACCOUNT.applyProfile(me.profile);
    } catch (e) { /* offline — badge အဟောင်း ထား */ }
  }

  async function refresh(markSeen) {
    if (!session()) { render(); setBadge(0); return; }
    loading = true;
    if (!state) render();
    try {
      const d = await api("friends-state", { markSeen: !!markSeen });
      if (d.ok) state = d;
      else if (d.error === "bad_token") state = null;
    } catch (e) { /* offline — နောက်ဆုံး state ပြထား */ }
    loading = false;
    render();
    pollBadge();
  }

  /* screen ပြောင်းတိုင်း friends ဆိုရင် refresh (markSeen = badge ရှင်း) */
  const _go = window.SQ.go;
  window.SQ.go = function (name) {
    _go(name);
    if (name === "friends") refresh(true);
  };

  /* app ဖွင့်ချိန် badge poll + ၆၀ စက္ကန့်တစ်ကြိမ် (screen မြင်နေချိန်သာ) */
  pollBadge();
  setInterval(() => { if (!document.hidden) pollBadge(); }, 60000);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") pollBadge();
  });

  /* ?invite=LV-XXXXXX link ဖြင့် ဝင်လာရင် Live တန်းစီထဲ တန်းဝင် */
  try {
    const invite = new URLSearchParams(location.search).get("invite");
    if (invite) {
      history.replaceState(null, "", location.pathname + location.hash);
      setTimeout(() => joinByInvite(invite), 600);
    }
  } catch (e) {}

  render();
  window.SQ_FRIENDS = { refresh, pollBadge, onChallengeFinish, joinByInvite,
                        get state() { return state; } };
})();
