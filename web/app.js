"use strict";
/* PiterDrop - interfejs w stylu AirDrop nad copyparty.
 * Dane leza w wolumenie /drop (RAM). Wysylanie: porcje 4 MiB przez PUT ?apnd do pliku
 * <id>.pdpart; po zerwaniu polaczenia wznawiamy od rozmiaru, ktory ma serwer, a na koncu
 * zmieniamy nazwe na wlasciwa (?move). Nazwy plikow trafiaja do DOM wylacznie jako tekst. */
(() => {
  const API = "/drop/";
  const KEEP = "/keep/";
  const RESERVED = /\.(pdpart|pdinfo|pdup)$/i;   // pliki techniczne aplikacji - nie pokazujemy ich na liscie
  const CHUNK = 4 * 1024 * 1024;
  const PART = ".pdpart";
  const $ = (id) => document.getElementById(id);
  const t = PD_I18N.t;

  let files = [];              // /drop (RAM)
  let kept = [];               // /keep (SD), gdy wolumen istnieje
  let keepOn = false, keepLifetime = 0, view = "inbox";
  let parts = new Map();       // id -> { sz, ts } zaczete wysylki (.pdpart)
  let upNames = [];            // nazwy plikow .pdup (wysylki z innych urzadzen)
  const infos = new Map();     // sciezka -> { d } (kto wyslal)
  const upInfo = new Map();    // id -> { n, s, d } (opis trwajacej wysylki)
  const myUps = new Set();     // id wysylek z tego urzadzenia
  let infoNames = new Set();   // nazwy .pdinfo istniejace w /drop i /keep
  let known = null;            // Set nazw widzianych w liscie (null = pierwsze ladowanie)
  let lifetime = 172800;
  let loggedIn = false;
  let working = false;
  const pending = [];
  let total = 0, sent = 0;     // postep calej kolejki, w bajtach

  /* ---------- narzedzia ---------- */
  const fmtSize = (n) => {
    if (n < 1024) return n + " B";
    const u = ["KB", "MB", "GB"]; let i = -1;
    do { n /= 1024; i++; } while (n >= 1024 && i < 2);
    return (n >= 100 ? n.toFixed(0) : n.toFixed(1)) + " " + u[i];
  };
  const fmtSpan = (s) => {
    s = Math.max(0, Math.round(s));
    if (s < 90) return t("moment");
    if (s < 5400) return Math.round(s / 60) + " min";
    if (s < 172800) return Math.round(s / 3600) + " h";
    return Math.round(s / 86400) + " d";
  };
  const enc = (name) => encodeURIComponent(name).replace(/[()']/g, escape);
  const urlOf = (name, base = API) => base + enc(name);
  const stamp = () => new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
  const isImg = (n) => /\.(jpe?g|png|gif|webp|bmp|avif)$/i.test(n);
  const isTxt = (n) => /\.txt$/i.test(n);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const extOf = (n) => { const m = /\.([A-Za-z0-9]{1,4})$/.exec(n); return m ? m[1].toUpperCase() : t("fileExt"); };

  let toastT;
  function toast(msg, ms = 2600) {
    const el = $("toast");
    el.textContent = msg; el.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, ms);
  }

  const safeName = (raw) => {
    let n = String(raw || t("fileName")).replace(/[<>:"|?*\\/\u0000-\u001f]/g, "_").trim();
    n = n.replace(/^\.+/, "_");
    if (n.length > 140) { const m = /(\.[A-Za-z0-9]{1,6})$/.exec(n); n = n.slice(0, 130) + (m ? m[1] : ""); }
    if (RESERVED.test(n)) n += "_";
    return n || t("fileName");
  };
  const uniqueName = (name, taken) => {
    if (!taken.has(name)) return name;
    const m = /^(.*?)(\.[^.]*)?$/.exec(name);
    for (let i = 2; i < 1000; i++) {
      const c = (m[1] || t("fileName")) + " (" + i + ")" + (m[2] || "");
      if (!taken.has(c)) return c;
    }
    return Date.now() + "-" + name;
  };
  const fileId = (f) => {  // krotki odcisk: ta sama nazwa+rozmiar+data => ten sam plik czesciowy
    const s = f.name + "|" + f.size + "|" + f.lastModified;
    let h1 = 0x811c9dc5, h2 = 0x1b873593;
    for (let i = 0; i < s.length; i++) {
      h1 = Math.imul(h1 ^ s.charCodeAt(i), 16777619) >>> 0;
      h2 = Math.imul(h2 + s.charCodeAt(i), 2654435761) >>> 0;
    }
    return "pd-" + h1.toString(36) + h2.toString(36) + "-" + f.size.toString(36);
  };

  /* ---------- polaczenie i logowanie ---------- */
  let chipState = ["", "connecting"];
  function setChip(state, key) {
    chipState = [state, key];
    const c = $("chip");
    c.className = "chip " + state;
    c.lastElementChild.textContent = t(key);
  }

  async function fetchList(base = API) {
    const r = await fetch(base + "?ls", { credentials: "same-origin", cache: "no-store" });
    if (!r.ok) { const e = new Error("http " + r.status); e.status = r.status; throw e; }
    return r.json();
  }
  const listOf = (d, base) => (d.files || []).map((f) => ({ name: decodeURIComponent(f.href), size: f.sz, ts: f.ts, base }));

  let keepProbed = false;
  async function refreshKeep() {
    if (!keepProbed) {
      keepProbed = true;
      try {
        const d = await fetchList(KEEP);
        keepOn = !!(d.perms && d.perms.includes("write"));
      } catch (e) { keepOn = false; if (!e.status) keepProbed = false; }
    }
    if (!keepOn) { kept = []; return; }
    try {
      const d = await fetchList(KEEP);
      keepLifetime = (d.cfg && d.cfg.lifetime) || 0;
      kept = [];
      for (const f of listOf(d, KEEP)) {
        if (f.name.endsWith(".pdinfo")) infoNames.add(KEEP + f.name);
        else if (!RESERVED.test(f.name)) kept.push(f);
      }
      kept.sort((a, b) => b.ts - a.ts);
    } catch (_) { /* zostaw poprzednia liste */ }
  }

  async function refresh() {
    let d;
    try { d = await fetchList(); }
    catch (e) {
      if (e.status === 401 || e.status === 403 || e.status === 404) return showLogin();
      setChip("bad", "noConn");
      if ($("login").hidden) $("app").hidden = false;   // start bez sieci: stan polaczenia zamiast pustej strony
      return;
    }
    if (!d.perms || !d.perms.includes("write")) {
      // Zalogowany, ale serwer nie pozwala zapisywac: to nie jest problem z haslem.
      if (d.acct && d.acct !== "*") return showLogin(t("noWrite", d.acct));
      return showLogin();
    }
    loggedIn = true;
    $("login").hidden = true; $("app").hidden = false;
    setChip("ok", "connected");
    if (d.cfg && d.cfg.lifetime) lifetime = d.cfg.lifetime;
    $("ttl").textContent = Math.round(lifetime / 3600) + " h";
    parts = new Map(); upNames = []; infoNames = new Set(); files = [];
    for (const f of listOf(d, API)) {
      if (f.name.endsWith(PART)) parts.set(f.name.slice(0, -PART.length), { sz: f.size, ts: f.ts });
      else if (f.name.endsWith(".pdup")) upNames.push(f);
      else if (f.name.endsWith(".pdinfo")) infoNames.add(API + f.name);
      else files.push(f);
    }
    files.sort((a, b) => b.ts - a.ts);
    await refreshKeep();
    renderMeter(d.srvinf);
    renderTabs();
    renderList();
    renderIncoming();
    loadInfos();
  }

  function showLogin(msg) {
    loggedIn = false; keepProbed = false;
    $("app").hidden = true; $("login").hidden = false;
    if (msg) $("loginErr").textContent = msg;
  }

  $("pwShow").addEventListener("change", (e) => { $("pw").type = e.target.checked ? "text" : "password"; });
  $("loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = $("loginErr"); err.textContent = "";
    const pw = $("pw").value;
    const fd = new FormData(); fd.append("act", "login"); fd.append("cppwd", pw);
    try {
      await fetch("/?login", { method: "POST", body: fd, credentials: "same-origin" });
      await refresh();
      if (!loggedIn && !err.textContent) {
        // Rozroznij zle haslo od logowania, ktorego przegladarka nie zapamietala (ciasteczka).
        let good = false;
        try {
          const r = await fetch(API + "?ls", { headers: { PW: pw }, credentials: "omit", cache: "no-store" });
          const d = r.ok ? await r.json() : null;
          good = !!(d && d.perms && d.perms.includes("write"));
        } catch (_) {}
        err.textContent = good
          ? t("pwNoCookie")
          : t("pwBad");
      }
      if (loggedIn) $("pw").value = "";
    } catch (_) { err.textContent = t("noServer"); }
  });

  /* ---------- urzadzenia i opisy plikow ---------- */
  const devKey = "pd-device";
  const autoDevice = () => {
    const ua = navigator.userAgent || "";
    if (/iPhone/.test(ua)) return t("devIphone");
    if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return t("devIpad");
    if (/Android/.test(ua)) return /Mobile/.test(ua) ? t("devAndroid") : t("devAndroidTab");
    if (/CrOS/.test(ua)) return t("devChromebook");
    if (/Windows/.test(ua)) return t("devWindows");
    if (/Macintosh/.test(ua)) return t("devMac");
    if (/Linux|X11/.test(ua)) return t("devLinux");
    return t("devOther");
  };
  const storedDevice = () => { try { return localStorage.getItem(devKey) || ""; } catch (_) { return ""; } };
  const deviceName = () => storedDevice() || autoDevice();
  const paintDevice = () => { $("bDevice").textContent = deviceName(); };
  $("bDevice").addEventListener("click", () => {
    const v = prompt(t("devicePrompt"), deviceName());
    if (v === null) return;
    try { localStorage.setItem(devKey, v.trim().slice(0, 40)); } catch (_) {}
    paintDevice();
  });

  const putText = (url, body) => fetch(url, { method: "PUT", body, credentials: "same-origin", headers: { "Content-Type": "application/json" } });
  const getJson = async (url) => { const r = await fetch(url, { credentials: "same-origin", cache: "no-store" }); if (!r.ok) throw new Error(); return r.json(); };

  async function loadInfos() {                       // opis "kto wyslal" - tylko dla plikow, ktore go maja
    let fresh = false;
    for (const f of (view === "kept" ? kept : files).slice(0, 60)) {
      const path = f.base + f.name + ".pdinfo";
      if (!infoNames.has(path) || infos.has(path)) continue;
      try { infos.set(path, await getJson(f.base + enc(f.name + ".pdinfo"))); fresh = true; } catch (_) { infos.set(path, {}); }
    }
    if (fresh) renderList();
  }

  /* ---------- wysylki z innych urzadzen ---------- */
  async function renderIncoming() {
    const box = $("incList"), now = Date.now() / 1000, rows = [];
    for (const f of upNames) {
      const id = f.name.slice(0, -".pdup".length);
      if (myUps.has(id)) continue;
      const part = parts.get(id);
      if (!part || now - part.ts > 300) continue;     // brak postepu od 5 min = wysylka porzucona
      if (!upInfo.has(id)) { try { upInfo.set(id, await getJson(API + enc(f.name))); } catch (_) { continue; } }
      rows.push({ id, info: upInfo.get(id), done: part.sz });
    }
    box.textContent = "";
    for (const r of rows) {
      const q = document.createElement("div"); q.className = "q";
      const n = document.createElement("span"); n.className = "n"; n.textContent = r.info.n || "…";
      const pct = r.info.s ? Math.min(99, Math.round((r.done / r.info.s) * 100)) : 0;
      const s = document.createElement("span"); s.className = "s"; s.textContent = t("incomingRow", r.info.d || "", pct);
      const bar = document.createElement("div"); bar.className = "bar";
      const i = document.createElement("i"); i.style.width = pct + "%"; bar.appendChild(i);
      q.append(n, s, bar); box.appendChild(q);
    }
    $("incoming").hidden = rows.length === 0;
    incomingActive = rows.length > 0;
  }
  let incomingActive = false;

  /* ---------- lista odebranych ---------- */
  let capacity = 0;     // limit wolumenu w bajtach (z serwera); 0 = nieznany
  function renderMeter(info) {
    const m = $("meter");
    const rx = /of\s*([\d.]+)\s*(KiB|MiB|GiB)/.exec(String(info || ""));
    if (!rx) { capacity = 0; m.hidden = true; return; }
    capacity = rx[1] * { KiB: 1024, MiB: 1048576, GiB: 1073741824 }[rx[2]];
    // Licznik copyparty zanizalby rozmiar przy doklejaniu porcji - liczymy z listy plikow.
    const used = files.reduce((n, f) => n + f.size, 0);
    const pct = Math.min(100, (used / capacity) * 100);
    m.hidden = false || view === "kept"; m.classList.toggle("full", pct > 90);
    $("meterBar").style.width = pct.toFixed(1) + "%";
    $("meterTxt").textContent = fmtSize(used) + " / " + fmtSize(capacity);
  }

  function renderTabs() {
    $("tabs").hidden = !keepOn;
    if (!keepOn && view === "kept") view = "inbox";
    $("tInbox").classList.toggle("on", view === "inbox");
    $("tKept").classList.toggle("on", view === "kept");
    $("viewTitle").dataset.i18n = view === "kept" ? "tabKept" : "received";
    $("viewTitle").textContent = t(view === "kept" ? "tabKept" : "received");
    $("footInbox").hidden = view === "kept"; $("footKept").hidden = view !== "kept";
    if (capacity) $("meter").hidden = view === "kept";
  }
  function setView(v) { view = v; known = new Set((v === "kept" ? kept : files).map((f) => f.name)); renderTabs(); renderList(); loadInfos(); }
  $("tInbox").addEventListener("click", () => setView("inbox"));
  $("tKept").addEventListener("click", () => setView("kept"));

  function thumbFor(f) {
    const th = document.createElement("div"); th.className = "thumb";
    if (isImg(f.name)) {
      const i = document.createElement("img");
      i.loading = "lazy"; i.alt = ""; i.src = urlOf(f.name, f.base) + "?th=w";
      i.onerror = () => { i.remove(); th.textContent = extOf(f.name); };
      th.appendChild(i);
    } else th.textContent = extOf(f.name);
    return th;
  }

  function metaFor(f) {
    const now = Date.now() / 1000;
    const ago = now - f.ts;
    const parts2 = [fmtSize(f.size), ago < 90 ? t("justNow") : t("ago", fmtSpan(ago))];
    const who = infos.get(f.base + f.name + ".pdinfo");
    if (who && who.d) parts2.push(who.d);
    const life = f.base === KEEP ? keepLifetime : lifetime;
    if (life) parts2.push(t("expiresIn", fmtSpan(f.ts + life - now)));
    return parts2.join(" · ");
  }

  const shown = () => (view === "kept" ? kept : files);

  function renderList() {
    const ul = $("files"), list = shown();
    const fresh = [];
    if (known && view === "inbox") for (const f of list) if (!known.has(f.name)) fresh.push(f.name);
    ul.textContent = "";
    const previewable = list.filter((f) => PD_VIEW.kindOf(f.name));
    for (const f of list) {
      const li = document.createElement("li"), row = document.createElement("div"); row.className = "row";
      const b = document.createElement("button");
      b.type = "button"; b.className = "file" + (fresh.includes(f.name) ? " new" : "");
      b.appendChild(thumbFor(f));
      const tx = document.createElement("div"); tx.className = "t";
      const n = document.createElement("b"); n.textContent = f.name;
      const s = document.createElement("small"); s.textContent = metaFor(f);
      tx.append(n, s); b.appendChild(tx);
      b.addEventListener("click", () => {
        if (PD_VIEW.kindOf(f.name)) openViewer(previewable, previewable.indexOf(f));
        else openSheet(f);
      });
      const more = document.createElement("button");
      more.type = "button"; more.className = "more"; more.textContent = "⋯"; more.setAttribute("aria-label", t("more"));
      more.addEventListener("click", () => openSheet(f));
      row.append(b, more); li.appendChild(row); ul.appendChild(li);
    }
    $("count").textContent = list.length ? "(" + list.length + ")" : "";
    const empty = $("empty");
    empty.textContent = t(view === "kept" ? "emptyKept" : "empty");
    empty.dataset.i18n = view === "kept" ? "emptyKept" : "empty";
    empty.hidden = list.length > 0;
    $("bZip").hidden = list.length < 2 || view === "kept";
    if (fresh.length) {
      toast(fresh.length === 1 ? t("newFile", fresh[0]) : t("newFiles", fresh.length));
      if (navigator.vibrate) navigator.vibrate(40);
    }
    if (view === "inbox") known = new Set(files.map((f) => f.name));
  }

  $("bZip").addEventListener("click", () => { location.href = API + "?zip"; });

  function openViewer(items, index) {
    PD_VIEW.open(items, index, { url: (it) => urlOf(it.name, it.base), onMore: (it) => openSheet(it) });
  }

  /* ---------- arkusz akcji dla pliku ---------- */
  let cur = null;
  function openSheet(f) {
    cur = f;
    const th = thumbFor(f); th.id = "sThumb";
    $("sThumb").replaceWith(th);
    $("sName").textContent = f.name;
    $("sMeta").textContent = metaFor(f);
    const a = $("sDown");
    a.href = urlOf(f.name, f.base) + "?dl"; a.download = f.name;
    $("sCopy").textContent = isTxt(f.name) ? t("copyText") : t("copyLink");
    $("sShare").hidden = !navigator.share;
    $("sOpen").hidden = !PD_VIEW.kindOf(f.name) || PD_VIEW.isOpen;
    $("sKeep").hidden = !(keepOn && f.base === API);
    $("sheetBg").hidden = false; $("sheet").hidden = false;
  }
  function closeSheets() {
    $("sheetBg").hidden = true; $("sheet").hidden = true; $("noteSheet").hidden = true; $("qrSheet").hidden = true;
  }
  $("sheetBg").addEventListener("click", closeSheets);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeSheets(); });

  $("sOpen").addEventListener("click", () => {
    if (!cur) return;
    const list = shown().filter((f) => PD_VIEW.kindOf(f.name));
    closeSheets(); openViewer(list, Math.max(0, list.findIndex((f) => f.name === cur.name && f.base === cur.base)));
  });

  $("sCopy").addEventListener("click", async () => {
    if (!cur) return;
    try {
      let text = location.origin + urlOf(cur.name, cur.base);
      if (isTxt(cur.name) && cur.size < 200000) text = await (await fetch(urlOf(cur.name, cur.base), { credentials: "same-origin" })).text();
      await navigator.clipboard.writeText(text);
      toast(t("copied"));
    } catch (_) { toast(t("copyFail")); }
    closeSheets();
  });

  $("sShare").addEventListener("click", async () => {
    if (!cur) return;
    const f = cur;
    try {
      const r = await fetch(urlOf(f.name, f.base), { credentials: "same-origin" });
      const blob = await r.blob();
      const file = new File([blob], f.name, { type: blob.type });
      if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file] });
      else await navigator.share({ title: f.name, url: location.origin + urlOf(f.name, f.base) });
    } catch (e) { if (e && e.name !== "AbortError") toast(t("shareFail")); }
    closeSheets();
  });

  const post = (url) => fetch(url, { method: "POST", credentials: "same-origin" });
  const dropViewer = () => { if (PD_VIEW.isOpen) PD_VIEW.close(); };

  $("sKeep").addEventListener("click", async () => {
    if (!cur || cur.base !== API) return;
    const f = cur; closeSheets();
    try {
      const taken = new Set(kept.map((k) => k.name));
      const name = uniqueName(f.name, taken);
      const r = await post(urlOf(f.name) + "?move=" + encodeURIComponent(KEEP + name));
      const reply = (await r.text().catch(() => "")).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
      if (!r.ok || !/^k($|\s)/.test(reply)) throw new Error(reply);
      if (infoNames.has(API + f.name + ".pdinfo")) {       // opis "kto wyslal" jedzie razem z plikiem
        await post(urlOf(f.name + ".pdinfo") + "?move=" + encodeURIComponent(KEEP + name + ".pdinfo")).catch(() => {});
      }
      dropViewer(); toast(t("keptOk")); refresh();
    } catch (_) { toast(t("keepFail")); }
  });

  $("sDel").addEventListener("click", async () => {
    if (!cur || !confirm(t("confirmDel", cur.name))) return;
    const f = cur; closeSheets();
    try {
      const r = await post(urlOf(f.name, f.base) + "?delete");
      if (!r.ok) throw new Error();
      if (infoNames.has(f.base + f.name + ".pdinfo")) post(urlOf(f.name + ".pdinfo", f.base) + "?delete").catch(() => {});
      dropViewer(); toast(t("deleted")); known && known.delete(f.name); refresh();
    } catch (_) { toast(t("deleteFail")); }
  });

  /* ---------- wysylanie ---------- */
  const orb = $("orb");
  function setProgress() {
    const p = total ? Math.min(1, sent / total) : 0;
    $("progArc").style.strokeDashoffset = String(352 * (1 - p));
    $("orbSub").textContent = t("progress", Math.round(p * 100), fmtSize(sent), fmtSize(total));
  }
  function busyUi(on) {
    orb.classList.toggle("busy", on);
    $("orbTitle").textContent = on ? t("sending") : t("send");
    if (!on) { $("orbSub").textContent = t("orbHint"); $("progArc").style.strokeDashoffset = "352"; }
  }

  function queueRow(file) {
    const q = document.createElement("div"); q.className = "q";
    const n = document.createElement("span"); n.className = "n"; n.textContent = file.name;
    const s = document.createElement("span"); s.className = "s"; s.textContent = t("queued");
    const bar = document.createElement("div"); bar.className = "bar";
    const i = document.createElement("i"); bar.appendChild(i);
    q.append(n, s, bar); $("queue").appendChild(q);
    return { q, s, i };
  }

  function putChunk(url, blob, onBytes) {
    return new Promise((resolve, reject) => {
      const x = new XMLHttpRequest();
      x.open("PUT", url); x.withCredentials = true;
      x.upload.onprogress = (e) => onBytes(e.loaded);
      x.onload = () => (x.status >= 200 && x.status < 300 ? resolve() : reject(Object.assign(new Error(x.responseText.slice(0, 160)), { status: x.status })));
      x.onerror = () => reject(Object.assign(new Error("network"), { status: 0 }));
      x.ontimeout = x.onerror; x.timeout = 120000;
      x.send(blob);
    });
  }

  async function partSize(url) {
    const r = await fetch(url, { method: "HEAD", credentials: "same-origin", cache: "no-store" });
    if (r.status === 404) return 0;
    const n = parseInt(r.headers.get("content-length"), 10);
    if (!r.ok || !(n >= 0)) throw Object.assign(new Error("http " + r.status), { status: r.ok ? 0 : r.status });
    return n;
  }

  let fileBase = 0;   // bajty kolejki wyslane przed biezacym plikiem

  function paint(ui, file, done) {
    const p = file.size ? done / file.size : 1;
    ui.i.style.width = (p * 100).toFixed(1) + "%";
    ui.s.textContent = Math.round(p * 100) + "%";
  }

  async function uploadOne(file, ui) {
    const id = fileId(file);
    myUps.add(id);
    // opis trwajacej wysylki: inne urzadzenia pokazuja z niego postep ("kto, co, ile")
    const up = putText(API + id + ".pdup", JSON.stringify({ n: file.name, s: file.size, d: deviceName(), t: Math.floor(Date.now() / 1000) })).catch(() => {});
    try { return await uploadCore(file, ui, id); }
    finally { myUps.delete(id); await up; post(API + id + ".pdup?delete").catch(() => {}); }
  }

  async function uploadCore(file, ui, id) {
    const part = API + id + PART;
    const show = (done) => { sent = fileBase + done; paint(ui, file, done); setProgress(); };
    let fails = 0, restarts = 0;
    const retryLater = async (e) => {
      if (e.status >= 400 && e.status < 500 && e.status !== 408 && e.status !== 429) {
        await post(part + "?delete").catch(() => {});
        throw new Error(e.status === 403 || e.status === 413 ? t("rejectedFull") : (e.message || t("rejected")));
      }
      if (++fails > 8) throw new Error(t("noNet"));
      ui.s.textContent = navigator.onLine ? t("retrying") : t("waitNet");
      if (!navigator.onLine) await new Promise((r) => addEventListener("online", r, { once: true }));
      await wait(Math.min(8000, 800 * fails));
    };

    if (file.size === 0) await putChunk(part + "?apnd&ck", new Blob([]), () => {});
    // Porcja bez odpowiedzi mogla dojsc w calosci, w czesci albo wcale, a przegladarka po zerwaniu polaczenia
    // potrafi sama, bez zadnego bledu, wyslac ja drugi raz. Dlatego przed kazda porcja i na koncu pytamy serwer,
    // ile ma, i bez tej liczby nic nie dopisujemy. Poprawny rozmiar lezy miedzy min a max.
    let min = 0, max = file.size;
    for (;;) {
      let off;
      try { off = await partSize(part); } catch (e) { await retryLater(e); continue; }
      if (off < min || off > max) {            // cos dopisalo sie dwa razy albo zginelo: od nowa
        await post(part + "?delete").catch(() => {});
        if (++restarts > 3) throw new Error(t("damaged"));
        min = max = 0; continue;
      }
      show(off);
      if (off === file.size) break;
      min = off; max = Math.min(file.size, off + CHUNK);
      try {
        await putChunk(part + "?apnd&ck", file.slice(min, max), (loaded) => show(off + loaded));
        min = max; fails = 0;
      } catch (e) { await retryLater(e); }
    }

    const taken = new Set(files.map((f) => f.name));
    try { (await fetchList()).files.forEach((f) => taken.add(decodeURIComponent(f.href))); } catch (_) {}
    for (const n of [...taken]) if (n.endsWith(".pdinfo")) taken.add(n.slice(0, -7));
    const finalName = uniqueName(safeName(file.name), taken);
    // opis "kto wyslal" zapisujemy PRZED zmiana nazwy - hook powiadomien (ntfy) tez z niego korzysta
    const infoUrl = API + enc(finalName + ".pdinfo");
    await post(infoUrl + "?delete").catch(() => {});          // ewentualny stary opis po pliku o tej samej nazwie
    await putText(infoUrl, JSON.stringify({ d: deviceName(), t: Math.floor(Date.now() / 1000) })).catch(() => {});
    const r = await post(part + "?move=" + encodeURIComponent(API + finalName));
    const reply = (await r.text().catch(() => "")).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    if (!r.ok || !/^k($|\s)/.test(reply)) {
      await post(part + "?delete").catch(() => {});
      post(infoUrl + "?delete").catch(() => {});
      throw new Error(/dup/i.test(reply) ? t("dupe") : t("serverRejected", reply.slice(0, 80)));
    }
    if (known) known.add(finalName);
    return finalName;
  }

  async function pump() {
    if (working) return;
    working = true; busyUi(true);
    let wl = null;
    try { if (navigator.wakeLock) wl = await navigator.wakeLock.request("screen"); } catch (_) {}
    let ok = 0, bad = 0;
    while (pending.length) {
      const { file, ui } = pending.shift();
      fileBase = sent;
      ui.s.textContent = t("uploading");
      try {
        await uploadOne(file, ui);
        sent = fileBase + file.size; paint(ui, file, file.size); setProgress();
        ui.q.classList.add("done"); ui.s.textContent = t("done"); ok++;
      } catch (e) {
        ui.q.classList.add("err"); ui.s.textContent = e.message || t("error"); bad++;
        total -= file.size; sent = fileBase; if (sent > total) sent = total;
      }
      setTimeout(() => ui.q.remove(), bad ? 6000 : 2200);
    }
    if (wl) wl.release().catch(() => {});
    working = false; total = 0; sent = 0; busyUi(false);
    toast(bad ? t("sentErr", ok, bad) : ok === 1 ? t("sentOne") : t("sentMany", ok));
    refresh();
  }

  function enqueue(list) {
    const arr = Array.from(list || []).filter((f) => f && typeof f.size === "number");
    if (!arr.length) return;
    if (!loggedIn) return toast(t(chipState[0] === "bad" ? "noConn" : "loginFirst"));
    if (capacity) {
      const used = files.reduce((n, f) => n + f.size, 0);
      const incoming = arr.reduce((n, f) => n + f.size, 0) + pending.reduce((n, p) => n + p.file.size, 0);
      if (used + incoming > capacity) {
        return toast(t("noSpace", fmtSize(Math.max(0, capacity - used)), fmtSize(incoming)), 5000);
      }
    }
    for (const file of arr) {
      total += file.size;
      pending.push({ file, ui: queueRow(file) });
    }
    pump();
  }

  /* ---------- zrodla plikow ---------- */
  const pick = (input) => { input.value = ""; input.click(); };
  orb.addEventListener("click", () => pick($("fAny")));
  $("bPhotos").addEventListener("click", () => pick($("fPhotos")));
  $("bCamera").addEventListener("click", () => pick($("fCamera")));
  for (const id of ["fAny", "fPhotos", "fCamera"]) $(id).addEventListener("change", (e) => enqueue(e.target.files));

  $("bNote").addEventListener("click", () => {
    $("sheetBg").hidden = false; $("noteSheet").hidden = false; $("noteText").value = "";
    setTimeout(() => $("noteText").focus(), 50);
  });
  $("noteCancel").addEventListener("click", closeSheets);
  $("noteSend").addEventListener("click", () => {
    const text = $("noteText").value.trim();
    if (!text) return;
    closeSheets();
    enqueue([new File([text], t("notePrefix") + "-" + stamp() + ".txt", { type: "text/plain" })]);
  });

  let dragDepth = 0;
  const hasFiles = (e) => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes("Files");
  addEventListener("dragenter", (e) => { if (hasFiles(e)) { dragDepth++; $("veil").hidden = false; orb.classList.add("over"); } });
  addEventListener("dragleave", (e) => { if (hasFiles(e) && --dragDepth <= 0) { dragDepth = 0; $("veil").hidden = true; orb.classList.remove("over"); } });
  addEventListener("dragover", (e) => { if (hasFiles(e)) e.preventDefault(); });
  addEventListener("drop", (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault(); dragDepth = 0; $("veil").hidden = true; orb.classList.remove("over");
    enqueue(e.dataTransfer.files);
  });
  addEventListener("paste", (e) => {
    const fl = e.clipboardData && e.clipboardData.files;
    if (fl && fl.length) enqueue(fl);
  });

  /* ---------- odbior z menu "Udostepnij" (PWA share_target) ---------- */
  async function takeShared() {
    const q = new URLSearchParams(location.search);
    const n = parseInt(q.get("shared") || "0", 10);
    if (!n || !("caches" in window)) return;
    history.replaceState(null, "", "/");
    const cache = await caches.open("pd-share");
    const got = [];
    for (let i = 0; i < n; i++) {
      const r = await cache.match("/_shared/" + i);
      if (!r) continue;
      const name = decodeURIComponent(r.headers.get("X-Name") || t("fileName"));
      got.push(new File([await r.blob()], name, {
        type: r.headers.get("Content-Type") || "",
        lastModified: parseInt(r.headers.get("X-Modified") || String(Date.now()), 10) }));
      await cache.delete("/_shared/" + i);
    }
    enqueue(got);
  }

  /* ---------- start ---------- */
  let pollT;
  function schedule() {          // gesciej (2 s), gdy ktos wysyla plik; inaczej co 5 s
    clearTimeout(pollT);
    pollT = setTimeout(async () => {
      if (!document.hidden && (loggedIn || $("login").hidden)) await refresh().catch(() => {});   // takze po starcie bez sieci
      schedule();
    }, incomingActive ? 2000 : 5000);
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
  addEventListener("online", refresh);
  addEventListener("offline", () => setChip("bad", "offline"));

  for (const b of document.querySelectorAll(".lang")) b.addEventListener("click", () => {
    PD_I18N.toggle();
    setChip(chipState[0], chipState[1]);
    $("loginErr").textContent = "";
    busyUi(working); if (working) setProgress();
    paintDevice();
    if (loggedIn) { renderTabs(); renderList(); renderIncoming(); }
  });

  $("bQr").addEventListener("click", () => {
    const box = $("qrBox"); box.textContent = "";
    const url = location.origin + "/";
    try { box.appendChild(PD_QR.svg(url)); } catch (_) {}
    $("qrUrl").textContent = url;
    $("sheetBg").hidden = false; $("qrSheet").hidden = false;
  });
  $("qrClose").addEventListener("click", closeSheets);
  paintDevice();

  if ("serviceWorker" in navigator && isSecureContext) {
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
  }
  refresh().then(takeShared);
  schedule();
})();
