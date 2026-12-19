"use strict";
/* ============================================================
   v28 — User profile photo + result share card
   Guest: photo local only (localStorage via S.avatar.dataUrl).
   Account: 256x256 JPEG (<=30KB target) stored server-side in the
   account DO; public payloads carry only avatarVersion and the
   photo is served cacheable from /avatar/<name>?v=<version>.
   Canvas re-encode strips EXIF. Chibi character = fallback/badge.
   ============================================================ */
(function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const S = () => window.SQ.state;
  const toast = (m, k) => window.SQ.toast(m, k);
  const session = () => (window.SQ_ACCOUNT && SQ_ACCOUNT.session) || null;
  const apiBase = () => (window.SQ_ACCOUNT && SQ_ACCOUNT.apiBase()) || "";
  const MAX_INPUT_BYTES = 8 * 1024 * 1024;
  const TARGET_BYTES = 30 * 1024;

  function ensureState() {
    const s = S();
    if (!s.avatar || typeof s.avatar !== "object")
      s.avatar = { dataUrl: null, version: 0, owner: null, updatedAt: 0 };
    return s.avatar;
  }
  function charImg(id) {
    const c = (window.SQ.CHARACTERS || []).find(x => x.id === id) ||
      (window.SQ.CHARACTERS || [])[0];
    return c ? c.img : "";
  }
  function myCharImg() { return charImg(S().character); }

  /* ---------- URL / identity helpers (used across screens) ---------- */
  function urlFor(name, version) {
    if (!name || !version) return null;
    return apiBase() + "/avatar/" + encodeURIComponent(name) + "?v=" + version;
  }
  function myPhotoSrc() {
    const a = ensureState(), ses = session();
    if (a.dataUrl && (!ses || a.owner === ses.name || !a.owner)) return a.dataUrl;
    if (ses && a.version && a.owner === ses.name) return urlFor(ses.name, a.version);
    if (!ses && a.dataUrl) return a.dataUrl;
    return null;
  }
  function hasPhoto() { return !!myPhotoSrc(); }
  /* identity sent on live join: account name + version only (no image bytes) */
  function joinIdentity() {
    const a = ensureState(), ses = session();
    if (ses && a.version && a.owner === ses.name)
      return { name: ses.name, v: a.version };
    return null;
  }
  /* round thumb html with chibi fallback; opts: {name, version, char, cls, hide} */
  function thumbHtml(opts) {
    opts = opts || {};
    const cls = "sq-photo " + (opts.cls || "");
    const fallback = charImg(opts.char);
    let src = null;
    if (!opts.hide) {
      if (opts.me) src = myPhotoSrc();
      else if (opts.version && opts.name) src = urlFor(opts.name, opts.version);
    }
    if (src)
      return `<span class="${cls}"><img src="${esc(src)}" alt="" loading="lazy"
        onerror="this.onerror=null;this.src='${fallback}';this.parentNode.classList.add('is-char')"></span>`;
    return `<span class="${cls} is-char"><img src="${fallback}" alt="" loading="lazy"></span>`;
  }
  /* photo with small character badge (lobby / duel) */
  function badgeHtml(opts) {
    opts = opts || {};
    const has = !opts.hide && (opts.me ? hasPhoto() : !!(opts.version && opts.name));
    if (!has) return thumbHtml(opts);
    return `<span class="sq-photo-wrap ${opts.cls || ""}">${thumbHtml(opts)}
      <img class="sq-char-badge" src="${charImg(opts.char)}" alt=""></span>`;
  }

  /* ---------- account sync hooks ---------- */
  function applyServerMeta(profile) {
    if (!profile) return;
    const a = ensureState(), ses = session();
    const v = Number(profile.avatarVersion) || 0;
    if (ses) {
      if (a.owner !== ses.name) { a.dataUrl = null; a.owner = ses.name; }
      if (v !== a.version) {
        a.version = v;
        /* cached bytes no longer match the server version */
        if (a.cachedVersion !== v) a.dataUrl = null;
      }
      a.updatedAt = Number(profile.avatarUpdatedAt) || a.updatedAt || 0;
    }
    refresh();
  }
  async function api(action, body) {
    const ses = session();
    const resp = await fetch(apiBase() + "/account/" + action, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.assign({ name: ses && ses.name, token: ses && ses.token }, body || {}))
    });
    let data = {};
    try { data = await resp.json(); } catch (e) { /* ignore */ }
    return { status: resp.status, data };
  }
  const ERR = {
    bad_avatar: "ပုံကို လက်မခံပါ — တခြားပုံ စမ်းကြည့်ပါ",
    avatar_rate_limit: "ခဏစောင့်ပြီးမှ ပုံထပ်ပြောင်းပါ (တစ်နာရီ ၅ ကြိမ်အထိ)",
    bad_token: "အကောင့် ပြန်ဝင်ပြီးမှ စမ်းပါ",
    avatar_not_found: "ဒီသူ့မှာ ပုံ မရှိတော့ပါ",
    you_blocked: "Block ထားတဲ့သူကို report လို့ မရပါ",
    blocked_by_target: "ဒီသူကို report လို့ မရပါ"
  };
  async function reportAvatar(targetName) {
    if (!session()) { toast("Report လုပ်ဖို့ အကောင့်ဝင်ပါ", "bad"); return false; }
    if (!confirm(targetName + " ရဲ့ profile ပုံကို report လုပ်မလား?")) return false;
    try {
      const r = await api("avatar-report", { target: targetName, reason: "profile photo report" });
      if (r.status === 200) { toast("Report ပို့ပြီးပါပြီ — ကျေးဇူးတင်ပါတယ်"); return true; }
      toast(ERR[r.data.error] || "Report မပို့နိုင်ပါ", "bad");
    } catch (e) { toast("အင်တာနက် ချိတ်ဆက်မှု စစ်ပါ", "bad"); }
    return false;
  }

  /* ---------- profile photo section ---------- */
  let fileInput = null;
  function mountProfile() {
    const scr = $("#s-profile");
    if (!scr || $("#sqPhotoBox")) return;
    const box = document.createElement("div");
    box.id = "sqPhotoBox";
    box.className = "sq-photo-box";
    const anchor = $("#charSelect");
    const sec = anchor && anchor.previousElementSibling;
    if (sec && sec.classList.contains("sec")) sec.before(box);
    else scr.appendChild(box);
    fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = "image/jpeg,image/png,image/webp,image/gif";
    fileInput.hidden = true;
    fileInput.id = "sqPhotoInput";
    document.body.appendChild(fileInput);
    fileInput.addEventListener("change", () => {
      const f = fileInput.files && fileInput.files[0];
      fileInput.value = "";
      if (f) openCrop(f);
    });
    renderProfileBox();
  }
  function renderProfileBox() {
    const box = $("#sqPhotoBox");
    if (!box) return;
    const ses = session(), has = hasPhoto();
    box.innerHTML = `
      <div class="sq-photo-row">
        ${badgeHtml({ me: true, char: S().character, cls: "sq-photo-lg" })}
        <div class="sq-photo-meta">
          <b>ကိုယ့်ပုံ (Profile photo)</b>
          <span>${has
            ? (ses ? "ပြိုင်ပွဲ၊ သူငယ်ချင်းစာရင်းနဲ့ Live မှာ ဒီပုံ ပြနေပါတယ်"
                   : "ဒီဖုန်းထဲမှာသာ သိမ်းထားပါတယ် · အကောင့်ဝင်ရင် server မှာ သိမ်းပြီး သူငယ်ချင်းတွေ မြင်ရပါမယ်")
            : "ပုံတင်ထားရင် ပြိုင်ပွဲဇယား၊ Live စင်မြင့်နဲ့ share card မှာ ကိုယ့်ပုံ ပါလာပါမယ်"}</span>
        </div>
      </div>
      <div class="sq-photo-actions">
        <button class="sq-photo-btn primary" id="sqPhotoPick">${has ? "ပုံပြောင်းမယ်" : "ပုံတင်မယ်"}</button>
        ${has ? `<button class="sq-photo-btn" id="sqPhotoRemove">ပုံဖျက်မယ်</button>` : ""}
      </div>
      <p class="sq-photo-note">ပုံကို ၂၅၆×၂၅၆ အရွယ် ချုံ့ပြီး သိမ်းပါတယ် · တည်နေရာ (EXIF) အချက်အလက် ဖယ်ရှားပြီးမှ သိမ်းပါတယ်${ses ? " · ပုံရှိသူတိုင်း မြင်နိုင်ပါတယ်" : ""}</p>`;
    $("#sqPhotoPick").onclick = () => fileInput.click();
    const rm = $("#sqPhotoRemove");
    if (rm) rm.onclick = removePhoto;
  }
  async function removePhoto() {
    if (!confirm("Profile ပုံကို ဖျက်မလား?")) return;
    const a = ensureState();
    if (session() && a.version) {
      try {
        const r = await api("avatar-remove", {});
        if (r.status !== 200) { toast(ERR[r.data.error] || "ပုံဖျက်လို့ မရပါ", "bad"); return; }
      } catch (e) { toast("အင်တာနက် ချိတ်ဆက်မှု စစ်ပါ", "bad"); return; }
    }
    a.dataUrl = null; a.version = 0; a.cachedVersion = 0; a.updatedAt = Date.now();
    window.SQ.save(); refresh();
    toast("ပုံ ဖျက်ပြီးပါပြီ");
  }

  /* ---------- crop UI (drag + zoom, square) ---------- */
  let crop = null;
  function openCrop(file) {
    if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type || "")) {
      toast("ပုံဖိုင် (JPG/PNG/WebP) သာ ရွေးပါ", "bad"); return;
    }
    if (file.size > MAX_INPUT_BYTES) {
      toast("ပုံ အရွယ်ကြီးလွန်းပါတယ် (၈ MB အောက် ရွေးပါ)", "bad"); return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth < 64 || img.naturalHeight < 64) {
        URL.revokeObjectURL(url);
        toast("ပုံ သေးလွန်းပါတယ် — ပိုကြီးတဲ့ပုံ ရွေးပါ", "bad"); return;
      }
      showCrop(img, url);
    };
    img.onerror = () => { URL.revokeObjectURL(url); toast("ဒီပုံကို ဖွင့်လို့ မရပါ", "bad"); };
    img.src = url;
  }
  function showCrop(img, url) {
    closeCrop();
    const wrap = document.createElement("div");
    wrap.id = "sqCrop";
    wrap.innerHTML = `
      <div class="sq-crop-card" role="dialog" aria-label="ပုံ ဖြတ်ရန်">
        <h3>ပုံ နေရာချိန်ပါ</h3>
        <p>လက်နဲ့ ရွှေ့ပြီး အောက်က slider နဲ့ အကြီးအသေး ချိန်ပါ</p>
        <div class="sq-crop-view" id="sqCropView">
          <img id="sqCropImg" alt="" draggable="false">
          <div class="sq-crop-ring"></div>
        </div>
        <input type="range" id="sqCropZoom" min="100" max="300" value="100" aria-label="အကြီးအသေး">
        <div class="sq-crop-preview-row">
          <img id="sqCropPreview" alt="">
          <span id="sqCropSize"></span>
        </div>
        <div class="sq-photo-actions">
          <button class="sq-photo-btn" id="sqCropCancel">မလုပ်တော့ပါ</button>
          <button class="sq-photo-btn primary" id="sqCropSave">ဒီပုံ သုံးမယ်</button>
        </div>
      </div>`;
    document.body.appendChild(wrap);
    const view = $("#sqCropView"), el = $("#sqCropImg");
    el.src = url;
    crop = { img, url, scale: 1, x: 0, y: 0, base: 1, viewSize: 0 };
    requestAnimationFrame(() => {
      crop.viewSize = view.clientWidth;
      crop.base = Math.max(crop.viewSize / img.naturalWidth,
                           crop.viewSize / img.naturalHeight);
      layoutCrop(); updatePreview();
    });
    let drag = null;
    view.addEventListener("pointerdown", e => {
      drag = { px: e.clientX, py: e.clientY, x: crop.x, y: crop.y };
      view.setPointerCapture(e.pointerId);
    });
    view.addEventListener("pointermove", e => {
      if (!drag) return;
      crop.x = drag.x + (e.clientX - drag.px);
      crop.y = drag.y + (e.clientY - drag.py);
      layoutCrop();
    });
    const end = () => { if (drag) { drag = null; updatePreview(); } };
    view.addEventListener("pointerup", end);
    view.addEventListener("pointercancel", end);
    $("#sqCropZoom").addEventListener("input", e => {
      const old = crop.scale;
      crop.scale = Number(e.target.value) / 100;
      const c = crop.viewSize / 2;
      crop.x = c - (c - crop.x) * (crop.scale / old);
      crop.y = c - (c - crop.y) * (crop.scale / old);
      layoutCrop(); updatePreview();
    });
    $("#sqCropCancel").onclick = closeCrop;
    $("#sqCropSave").onclick = saveCrop;
  }
  function layoutCrop() {
    if (!crop) return;
    const el = $("#sqCropImg");
    const w = crop.img.naturalWidth * crop.base * crop.scale;
    const h = crop.img.naturalHeight * crop.base * crop.scale;
    crop.x = Math.min(0, Math.max(crop.viewSize - w, crop.x));
    crop.y = Math.min(0, Math.max(crop.viewSize - h, crop.y));
    el.style.width = w + "px"; el.style.height = h + "px";
    el.style.transform = `translate(${crop.x}px, ${crop.y}px)`;
  }
  function renderSquare(size) {
    const cv = document.createElement("canvas");
    cv.width = size; cv.height = size;
    const ctx = cv.getContext("2d");
    const k = size / crop.viewSize;
    ctx.fillStyle = "#1b1748"; ctx.fillRect(0, 0, size, size);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(crop.img, crop.x * k, crop.y * k,
      crop.img.naturalWidth * crop.base * crop.scale * k,
      crop.img.naturalHeight * crop.base * crop.scale * k);
    return cv;
  }
  function encodeJpeg(cv) {
    for (let q = 0.85; q >= 0.35; q -= 0.1) {
      const dataUrl = cv.toDataURL("image/jpeg", q);
      const bytes = Math.floor((dataUrl.length - dataUrl.indexOf(",") - 1) * 3 / 4);
      if (bytes <= TARGET_BYTES || q <= 0.36) return { dataUrl, bytes };
    }
  }
  function updatePreview() {
    if (!crop || !crop.viewSize) return;
    const { dataUrl, bytes } = encodeJpeg(renderSquare(256));
    crop.dataUrl = dataUrl; crop.bytes = bytes;
    const pv = $("#sqCropPreview"), sz = $("#sqCropSize");
    if (pv) pv.src = dataUrl;
    if (sz) sz.textContent = "၂၅၆×၂၅၆ · " + Math.max(1, Math.round(bytes / 1024)) + " KB";
  }
  function closeCrop() {
    const w = $("#sqCrop");
    if (w) w.remove();
    if (crop && crop.url) URL.revokeObjectURL(crop.url);
    crop = null;
  }
  async function saveCrop() {
    if (!crop || !crop.dataUrl) return;
    const dataUrl = crop.dataUrl;
    const btn = $("#sqCropSave");
    btn.disabled = true; btn.textContent = "သိမ်းနေပါတယ်…";
    const a = ensureState(), ses = session();
    if (ses) {
      try {
        const r = await api("avatar-set", { jpegBase64: dataUrl.split(",")[1] });
        if (r.status !== 200) {
          toast(ERR[r.data.error] || "ပုံတင်လို့ မရပါ", "bad");
          btn.disabled = false; btn.textContent = "ဒီပုံ သုံးမယ်";
          return;
        }
        a.version = r.data.avatarVersion;
        a.cachedVersion = r.data.avatarVersion;
        a.owner = ses.name;
        a.dataUrl = dataUrl;
        a.updatedAt = r.data.avatarUpdatedAt || Date.now();
        if (r.data.profile && window.SQ_ACCOUNT) SQ_ACCOUNT.applyProfile(r.data.profile);
      } catch (e) {
        toast("အင်တာနက် ချိတ်ဆက်မှု စစ်ပါ", "bad");
        btn.disabled = false; btn.textContent = "ဒီပုံ သုံးမယ်";
        return;
      }
    } else {
      a.dataUrl = dataUrl; a.owner = null; a.version = 0; a.cachedVersion = 0;
      a.updatedAt = Date.now();
    }
    window.SQ.save();
    closeCrop(); refresh();
    toast(ses ? "ပုံ တင်ပြီးပါပြီ" : "ပုံ သိမ်းပြီးပါပြီ (ဒီဖုန်းထဲမှာ)");
  }
  /* after register: push a guest photo to the new account once */
  async function uploadPendingGuestPhoto() {
    const a = ensureState(), ses = session();
    if (!ses || !a.dataUrl || a.owner === ses.name || a.version) return;
    try {
      const r = await api("avatar-set", { jpegBase64: a.dataUrl.split(",")[1] });
      if (r.status === 200) {
        a.version = r.data.avatarVersion; a.cachedVersion = r.data.avatarVersion;
        a.owner = ses.name; window.SQ.save(); refresh();
      }
    } catch (e) { /* stays local; user can re-upload from profile */ }
  }

  /* ---------- home / profile / quiz header photo ---------- */
  function refresh() {
    mountProfile();
    renderProfileBox();
    const src = myPhotoSrc();
    ["#homeAvatar", "#quizAvatar", "#profileAvatar"].forEach(sel => {
      const img = $(sel);
      if (!img) return;
      const holder = img.closest(".avatar") || img.parentNode;
      if (src) {
        if (window.SQMotion && SQMotion.unmount) SQMotion.unmount(img);
        img.style.display = "";
        img.src = src;
        img.classList.add("sq-head-photo");
        if (holder) holder.classList.add("has-photo");
      } else {
        img.classList.remove("sq-head-photo");
        if (holder) holder.classList.remove("has-photo");
      }
    });
    /* result screen: photo badge over the celebrating character */
    const rc = $("#resultChar");
    if (rc && rc.parentNode) {
      let badge = $("#sqResultPhoto");
      if (src) {
        if (!badge) {
          badge = document.createElement("img");
          badge.id = "sqResultPhoto"; badge.alt = "";
          rc.parentNode.insertBefore(badge, rc.nextSibling);
        }
        badge.src = src;
      } else if (badge) badge.remove();
    }
    if (window.SQ.features && SQ.features.renderTour &&
        document.querySelector("#s-tour.on")) SQ.features.renderTour();
  }

  /* ============================================================
     Share card — 1080x1080 canvas, photo + name + result + brand
     ============================================================ */
  let lastResult = null;
  function setLastResult(r) { lastResult = r || null; }
  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  async function buildCard(opts) {
    opts = Object.assign({}, lastResult || {}, opts || {});
    const cv = document.createElement("canvas");
    cv.width = 1080; cv.height = 1080;
    const ctx = cv.getContext("2d");
    const bg = ctx.createRadialGradient(540, 240, 80, 540, 540, 900);
    bg.addColorStop(0, "#3b2d7a"); bg.addColorStop(0.55, "#1b1748");
    bg.addColorStop(1, "#0d0b2e");
    ctx.fillStyle = bg; ctx.fillRect(0, 0, 1080, 1080);
    /* gold frame + spotlights */
    ctx.strokeStyle = "rgba(246,196,83,.85)"; ctx.lineWidth = 6;
    roundRect(ctx, 36, 36, 1008, 1008, 44); ctx.stroke();
    ctx.fillStyle = "rgba(255,220,140,.10)";
    [[180, 1], [900, -1]].forEach(([x, dir]) => {
      ctx.beginPath(); ctx.moveTo(x, 0);
      ctx.lineTo(x + dir * 260, 760); ctx.lineTo(x - dir * 60, 760);
      ctx.closePath(); ctx.fill();
    });
    ctx.textAlign = "center";
    ctx.fillStyle = "#9fe8dd";
    ctx.font = "700 34px 'Noto Sans Myanmar', sans-serif";
    ctx.fillText("ရွှေဉာဏ်စမ်း · SHWEQUIZ", 540, 128);
    ctx.fillStyle = "#ffd982";
    ctx.font = "900 72px 'Noto Sans Myanmar', sans-serif";
    ctx.fillText(opts.title || "ရလဒ်", 540, 224);
    /* photo (or chibi) in gold ring */
    const cx = 540, cy = 470, r = 168;
    ctx.beginPath(); ctx.arc(cx, cy, r + 14, 0, Math.PI * 2);
    ctx.fillStyle = "#f6c453"; ctx.fill();
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = "#241b5e"; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    const src = myPhotoSrc();
    try {
      const img = await loadImage(src || myCharImg());
      if (src) ctx.drawImage(img, cx - r, cy - r, r * 2, r * 2);
      else {
        const h = r * 2, w = h * (img.naturalWidth / img.naturalHeight);
        ctx.drawImage(img, cx - w / 2, cy - r + 26, w, h);
      }
    } catch (e) { /* ring + name still render */ }
    ctx.restore();
    /* character badge when a real photo is used */
    if (src) {
      try {
        const ch = await loadImage(myCharImg());
        const br = 62, bx = cx + r - 30, by = cy + r - 30;
        ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fillStyle = "#1b1748"; ctx.fill();
        ctx.strokeStyle = "#ffe1a0"; ctx.lineWidth = 5; ctx.stroke();
        ctx.save();
        ctx.beginPath(); ctx.arc(bx, by, br - 4, 0, Math.PI * 2); ctx.clip();
        const h = br * 2, w = h * (ch.naturalWidth / ch.naturalHeight);
        ctx.drawImage(ch, bx - w / 2, by - br + 12, w, h);
        ctx.restore();
      } catch (e) { /* optional */ }
    }
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 62px 'Noto Sans Myanmar', sans-serif";
    ctx.fillText(String(S().name || "").slice(0, 24), 540, 758);
    if (opts.scoreLine) {
      ctx.fillStyle = "#ffd982";
      ctx.font = "900 84px 'Noto Sans Myanmar', sans-serif";
      ctx.fillText(opts.scoreLine, 540, 856);
    }
    if (opts.detailLine) {
      ctx.fillStyle = "#c9c3f2";
      ctx.font = "600 40px 'Noto Sans Myanmar', sans-serif";
      ctx.fillText(opts.detailLine, 540, 946);
    }
    ctx.fillStyle = "rgba(201,195,242,.85)";
    ctx.font = "600 32px 'Noto Sans Myanmar', sans-serif";
    ctx.fillText("yanlinnaung98.github.io/Quiz", 540, 1004);
    return cv;
  }
  async function shareCard(opts) {
    opts = Object.assign({}, lastResult || {}, opts || {});
    const text = opts.text ||
      "ရွှေဉာဏ်စမ်းမှာ ကစားကြည့်ပါ — https://yanlinnaung98.github.io/Quiz/";
    try {
      const cv = await buildCard(opts);
      const blob = await new Promise(res => cv.toBlob(res, "image/png"));
      if (!blob) throw new Error("no blob");
      const file = new File([blob], "shwequiz-result.png", { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: "ရွှေဉာဏ်စမ်း", text });
        return true;
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "shwequiz-result.png";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      if (navigator.share) {
        try { await navigator.share({ title: "ရွှေဉာဏ်စမ်း", text }); } catch (e) {}
      } else if (navigator.clipboard) {
        try { await navigator.clipboard.writeText(text); } catch (e) {}
      }
      toast("ရလဒ်ကတ် ပုံ သိမ်းပြီးပါပြီ — social media မှာ တင်နိုင်ပါပြီ");
      return true;
    } catch (e) {
      if (e && e.name === "AbortError") return false;
      /* last resort: text share */
      if (navigator.share) {
        try { await navigator.share({ title: "ရွှေဉာဏ်စမ်း", text }); return true; }
        catch (e2) { return false; }
      }
      toast("Share လို့ မရပါ", "bad");
      return false;
    }
  }

  window.SQ_AVATAR = {
    refresh, thumbHtml, badgeHtml, urlFor, myPhotoSrc, hasPhoto,
    joinIdentity, applyServerMeta, uploadPendingGuestPhoto,
    reportAvatar, shareCard, buildCard, setLastResult,
    get lastResult() { return lastResult; }
  };

  /* keep header photo after every renderAll (it resets img src to character) */
  const origRenderAll = window.SQ.renderAll;
  window.SQ.renderAll = function () { origRenderAll(); refresh(); };
  document.addEventListener("DOMContentLoaded", refresh);
  refresh();
})();
