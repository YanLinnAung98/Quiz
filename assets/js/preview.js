"use strict";
/* ရွှေဉာဏ်စမ်း Live preview v3 — Yan approved preview v5 sequence (real code)
   Lobby profile cards (ကိုယ်တစ်ပိုင်း pose + နာမည်) → မီးမှိတ် →
   stage spotlight + host close-up → zoom out (ပြိုင်ပွဲဝင် + ပရိသတ်) → ပွဲစ
   Host လူနာမည် မပါ။ ကျော်သွားနိုင်သည် (skip)။ */
(function () {
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const MM = "၀၁၂၃၄၅၆၇၈၉";
  const mm = n => String(n).replace(/\d/g, d => MM[d]);
  const mmNum = n => mm(Number(n).toLocaleString("en-US"));

  function play(container, opts) {
    opts = opts || {};
    const players = (opts.players || []).slice(0, 10);
    const prize = opts.prize || 5000;
    const speed = opts.speed || 1;
    const onDone = opts.onDone || function () {};
    const root = document.createElement("div");
    root.className = "pv3";
    const seats = [];
    for (let i = 0; i < 10; i++) seats.push(players[i] || null);
    const cards = seats.map((p, i) => {
      if (!p) return `<div class="lv-card empty pv3-card"><div class="ph">?</div><div class="nm">နေရာလွတ်</div></div>`;
      const st = window.SQ && SQ.parsePoseCode ? SQ.parsePoseCode(p.cosmetic)
        : { pose: { seq: "idle" }, frame: { id: "gold" }, bg: { id: "indigo" } };
      const img = (window.SQ_IMG && SQ_IMG["char-" + (p.char || "taikpon")]) || "";
      return `<div class="lv-card bg-${st.bg.id} f-${st.frame.id} pv3-card" data-i="${i}">
        <span class="ready">✓</span>
        <div class="ph"><img src="${img}" alt="" data-motion="${esc(p.char || "taikpon")}:${st.pose.seq}" data-motion-h="158"></div>
        <div class="nm">${esc(p.name || "")}</div></div>`;
    }).join("");
    const actors = seats.filter(Boolean).map((p, i) => {
      const img = (window.SQ_IMG && SQ_IMG["char-" + (p.char || "taikpon")]) || "";
      const x = 50 + ((i % 5) - 2) * 12, y = i < 5 ? 0 : 54;
      return `<div class="pv3-actor" style="left:${x}%;top:${y}px">
        <img src="${img}" alt="" data-motion="${esc(p.char || "taikpon")}:idle" data-motion-h="66">
        <span>${esc(p.name || "")}</span></div>`;
    }).join("");
    root.innerHTML = `
      <div class="lv-arch"><div class="lv-curtain l"></div><div class="lv-curtain r"></div>
        <div class="lv-pillar l"></div><div class="lv-pillar r"></div>
        <div class="lv-lantern" style="left:16px"><i></i><b></b></div>
        <div class="lv-lantern" style="right:16px"><i></i><b></b></div>
        <div class="lv-bulbs"></div></div>
      <div class="beam l"></div><div class="beam r"></div><div class="beam c pv3-beamc"></div>
      <div class="sign pv3-sign"><b>ရှင်သန်ဉာဏ်စမ်း</b><span>LIVE SHOW</span></div>
      <div class="pv3-lobby">
        <div class="lv-lobby-head"><h2>ပါဝင်သူများ</h2><p>ဆု ◉ ${mmNum(prize)} · နောက်ဆုံးကျန်သူ အကုန်ရမယ်</p></div>
        <div class="lv-cards pv3-cards">${cards}</div>
      </div>
      <div class="pv3-stage">
        <div class="pv3-host"><img alt=""></div>
        <div class="pv3-bubble">ရှင်သန်ဉာဏ်စမ်း Live Show မှ ကြိုဆိုပါတယ်။</div>
        <div class="lv-woodstage"><i></i></div>
      </div>
      <div class="pv3-wide">
        <div class="lv-pole l" style="top:0;left:26px"><span class="lv-badge">က</span><div class="lv-polehead"><i class="lv-lens red"></i><i class="lv-lens amber on"></i><i class="lv-lens green"></i></div><div class="lv-shaft"></div><div class="lv-polebase"></div></div>
        <div class="lv-pole r" style="top:0;right:26px"><span class="lv-badge">ခ</span><div class="lv-polehead"><i class="lv-lens red"></i><i class="lv-lens amber on"></i><i class="lv-lens green"></i></div><div class="lv-shaft"></div><div class="lv-polebase"></div></div>
        <div class="pv3-plot l"><span>က</span></div>
        <div class="pv3-plot r"><span>ခ</span></div>
        <div class="pv3-actors">${actors}</div>
      </div>
      <svg class="lv-audience pv3-aud" viewBox="0 0 430 118" preserveAspectRatio="none" aria-hidden="true">${
        [[8,58,17],[50,71,18],[92,68,19],[134,65,20],[176,62,21],[218,59,22],[260,72,17],[302,69,18],[344,66,19],[386,63,20],[428,60,21]]
        .map(([x,y,r],i)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="#0a0630"/><ellipse cx="${x}" cy="${y+44}" rx="${r+13}" ry="30" fill="#0a0630"/>`+
          (i%2===0?`<rect x="${x+14}" y="${y-44}" width="9" height="42" rx="4.5" fill="#0a0630" transform="rotate(14 ${x+16} ${y})"/>`
                  :`<rect x="${x-23}" y="${y-40}" width="9" height="38" rx="4.5" fill="#0a0630" transform="rotate(-14 ${x-18} ${y})"/>`)).join("")
      }</svg>
      <div class="pv3-dark"></div>
      <div class="pv3-progress"><i></i></div>
      <button class="pv3-skip" type="button">ကျော်သွားမယ် ›</button>`;
    container.appendChild(root);
    const q = s => root.querySelector(s);
    const hostImg = q(".pv3-host img");
    if (window.SQ_IMG) hostImg.src = SQ_IMG["host-wave"];
    let hostHandle = null;
    if (window.SQMotion) {
      hostHandle = SQMotion.mount(hostImg, "host", "wave", { height: 210 });
      SQMotion.syncContainer(root);
    }
    const timers = [];
    const later = (fn, ms) => timers.push(setTimeout(fn, ms * speed));
    let done = false;
    function finish() {
      if (done) return; done = true;
      timers.forEach(clearTimeout);
      root.classList.add("pv3-out");
      setTimeout(() => { root.remove(); onDone(); }, 420 * speed);
    }
    q(".pv3-skip").onclick = finish;
    const TOTAL = 12000;
    const bar = q(".pv3-progress i");
    bar.style.transition = `transform ${TOTAL * speed}ms linear`;
    requestAnimationFrame(() => { bar.style.transform = "scaleX(1)"; });

    /* ၁ — lobby profile cards တစ်ယောက်ချင်း ဝင် */
    seats.forEach((p, i) => later(() => {
      const card = root.querySelector(`.pv3-card[data-i="${i}"]`);
      if (card) card.classList.add("in");
    }, 250 + i * 260));
    /* ၂ — လူပြည့်၊ မီးမှိတ် */
    later(() => {
      q(".pv3-dark").classList.add("on");
      q(".pv3-lobby").classList.add("gone");
    }, 3400);
    /* ၃ — stage spotlight ပြန်ဖွင့်၊ host close-up */
    later(() => {
      q(".pv3-dark").classList.remove("on");
      q(".pv3-beamc").classList.add("on");
      q(".pv3-stage").classList.add("closeup");
      q(".pv3-bubble").classList.add("on");
      if (window.SQMotion && hostHandle) SQMotion.setSeq(hostImg, "wave", { restart: true });
    }, 4700);
    /* ၄ — zoom out: ပြိုင်ပွဲဝင်များ + ပရိသတ် + တိုင်/မြေကွက် */
    later(() => {
      q(".pv3-stage").classList.remove("closeup");
      q(".pv3-stage").classList.add("wide");
      q(".pv3-bubble").classList.remove("on");
      q(".pv3-wide").classList.add("on");
      q(".pv3-aud").classList.add("on");
      if (window.SQMotion && hostHandle) SQMotion.setSeq(hostImg, "talk");
      else if (window.SQ_IMG) hostImg.src = SQ_IMG["host-talk"];
    }, 7900);
    later(finish, TOTAL);
    return { skip: finish, root };
  }
  window.SQPreview = { play };
})();
