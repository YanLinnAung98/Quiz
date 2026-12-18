"use strict";
/* ရွှေဉာဏ်စမ်း Live preview v2 — animation-movie sequence (real code, buildable only)
   Shot ၁ မှောင်စင် + ဆိုင်း/spotlight လင်း · Shot ၂ အလယ် spotlight host ပေါ် + wave
   Shot ၃ host close-up talk + speech · Shot ၄ ကစားသူများ podium သို့ တစ်ယောက်ချင်း ဝင်
   Shot ၅ ဆုကြေညာ + confetti · Shot ၆ countdown → waiting lobby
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
    root.className = "pv2";
    root.innerHTML = `
      <div class="pv2-beam l"></div><div class="pv2-beam r"></div><div class="pv2-beam c"></div>
      <div class="pv2-pool"></div>
      <div class="pv2-sign"><b>ရှင်သန်ဉာဏ်စမ်း</b><span>LIVE SHOW</span></div>
      <div class="pv2-host"><img alt=""></div>
      <div class="pv2-speech"></div>
      <div class="pv2-pods"></div>
      <div class="pv2-prize"><span>ဆုကြေး</span><b>◉ ${mmNum(prize)}</b><span>နောက်ဆုံးကျန်သူ အကုန်ရမယ်</span></div>
      <div class="pv2-confetti"></div>
      <div class="pv2-count"></div>
      <div class="pv2-floor"></div>
      <div class="pv2-caption"></div>
      <div class="pv2-progress"><i></i></div>
      <button class="pv2-skip" type="button">ကျော်သွားမယ် ›</button>`;
    container.appendChild(root);
    const q = s => root.querySelector(s);
    const hostImg = q(".pv2-host img");
    if (window.SQ_IMG) hostImg.src = SQ_IMG["host-wave"];
    let hostHandle = null;
    if (window.SQMotion) hostHandle = SQMotion.mount(hostImg, "host", "wave", { height: 210 });
    const timers = [];
    const later = (fn, ms) => timers.push(setTimeout(fn, ms * speed));
    let done = false;
    function finish() {
      if (done) return; done = true;
      timers.forEach(clearTimeout);
      root.classList.add("pv2-out");
      setTimeout(() => { root.remove(); onDone(); }, 420 * speed);
    }
    q(".pv2-skip").onclick = finish;
    const caption = t => { q(".pv2-caption").textContent = t; };
    const speech = t => { const s = q(".pv2-speech"); s.textContent = t; s.classList.add("on"); };
    const TOTAL = 15000;
    const bar = q(".pv2-progress i");
    bar.style.transition = `transform ${TOTAL * speed}ms linear`;
    requestAnimationFrame(() => { bar.style.transform = "scaleX(1)"; });

    /* Shot ၁ — မှောင်စင်၊ ဆိုင်းနဲ့ spotlight လင်း */
    caption("Shot ၁ · စင်မြင့် မီးလင်းလာပြီ");
    later(() => { q(".pv2-sign").classList.add("on"); q(".pv2-beam.l").classList.add("on"); q(".pv2-beam.r").classList.add("on"); }, 650);
    /* Shot ၂ — အလယ် spotlight ထဲ host ပေါ်၊ wave */
    later(() => {
      caption("Shot ၂ · Host စင်ပေါ် ရောက်လာပြီ");
      q(".pv2-beam.c").classList.add("on"); q(".pv2-pool").classList.add("on");
      q(".pv2-host").classList.add("on");
      if (window.SQMotion && hostHandle) SQMotion.setSeq(hostImg, "wave", { restart: true });
      if (window.SQ && SQ.beep) SQ.beep(784, 0.25);
    }, 2200);
    /* Shot ၃ — host close-up talk */
    later(() => {
      caption("Shot ၃ · Host ကြေညာနေပြီ");
      root.classList.add("pv2-closeup");
      if (window.SQMotion && hostHandle) SQMotion.setSeq(hostImg, "talk");
      else if (window.SQ_IMG) hostImg.src = SQ_IMG["host-talk"];
      speech("ရှင်သန်ဉာဏ်စမ်း Live Show မှ ကြိုဆိုပါတယ်။ ကစားသူ ၁၀ ယောက်၊ အဖြေမှန်တဲ့ဘက်မှာ ရပ်နိုင်မှ ရှင်သန်မယ်။");
    }, 4900);
    /* Shot ၄ — ကစားသူများ podium သို့ ဝင် */
    later(() => {
      caption("Shot ၄ · ကစားသူတွေ စင်ပေါ် တက်လာပြီ");
      root.classList.remove("pv2-closeup");
      root.classList.add("pv2-wide");
      q(".pv2-speech").classList.remove("on");
      if (window.SQMotion && hostHandle) SQMotion.setSeq(hostImg, "idle");
      const pods = q(".pv2-pods");
      const seats = [];
      for (let i = 0; i < 10; i++) seats.push(players[i] || null);
      const rowHtml = (list, off) => `<div class="pv2-row">${list.map((p, i) => p
        ? `<div class="pv2-pod" data-seat="${off + i}"><img alt="" data-char="${esc(p.char || "taikpon")}"><div class="pv2-desk"><span class="pv2-num">${mm(off + i + 1)}</span><span class="pv2-nm">${esc(p.name || "")}</span></div></div>`
        : `<div class="pv2-pod empty" data-seat="${off + i}"><div class="pv2-empty">?</div><div class="pv2-desk"><span class="pv2-num">${mm(off + i + 1)}</span><span class="pv2-nm">နေရာလွတ်</span></div></div>`).join("")}</div>`;
      pods.innerHTML = rowHtml(seats.slice(0, 5), 0) + rowHtml(seats.slice(5), 5);
      pods.querySelectorAll(".pv2-pod img").forEach(img => {
        const charId = img.dataset.char;
        if (window.SQ_IMG) img.src = SQ_IMG["char-" + charId] || SQ_IMG["char-taikpon"];
        img.dataset.motion = charId + ":idle";
        img.dataset.motionH = "66";
      });
      if (window.SQMotion) SQMotion.syncContainer(pods);
      seats.forEach((p, i) => {
        later(() => {
          const pod = pods.querySelector(`[data-seat="${i}"]`);
          if (pod) pod.classList.add("in");
        }, i * 300);
      });
    }, 7900);
    /* Shot ၅ — ဆုကြေညာ + confetti */
    later(() => {
      caption("Shot ၅ · ဆုကြေး ကြေညာပြီ");
      q(".pv2-prize").classList.add("on");
      if (window.SQMotion && hostHandle) SQMotion.setSeq(hostImg, "celebrate", { then: "idle" });
      const box = q(".pv2-confetti");
      const colors = ["#f6c453", "#e05a8a", "#2ee59d", "#9fe8dd", "#7b3fe4"];
      for (let i = 0; i < 40; i++) {
        const d = document.createElement("i");
        d.style.left = Math.random() * 100 + "%";
        d.style.background = colors[i % colors.length];
        d.style.animationDelay = (Math.random() * 0.8) + "s";
        box.appendChild(d);
      }
      if (window.SQ && SQ.beep) { SQ.beep(1046, 0.2); setTimeout(() => SQ.beep(1318, 0.3), 180); }
    }, 11700);
    /* Shot ၆ — countdown */
    later(() => {
      caption("Shot ၆ · ပွဲ စတော့မယ်");
      q(".pv2-prize").classList.remove("on");
      const c = q(".pv2-count");
      c.classList.add("on");
      [3, 2, 1].forEach((n, i) => later(() => {
        c.textContent = mm(n);
        c.classList.remove("pop"); void c.offsetWidth; c.classList.add("pop");
        if (window.SQ && SQ.beep) SQ.beep(n === 1 ? 1046 : 660, 0.15);
      }, i * 600));
    }, 13400);
    later(finish, TOTAL);
    return { skip: finish, root };
  }
  window.SQPreview = { play };
})();
