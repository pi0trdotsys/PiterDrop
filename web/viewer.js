"use strict";
/* PiterDrop - podglad plikow na caly ekran: zdjecia (swipe), wideo, audio, PDF, tekst.
 * PD_VIEW.kindOf(nazwa) -> "image" | "video" | "audio" | "pdf" | "text" | null
 * PD_VIEW.open(lista, indeks, { url(item), onMore(item) })  -  item = { name, size, base }
 * Wszystko budowane przez DOM; nazwy plikow trafiaja tylko jako textContent. */
(() => {
  const t = PD_I18N.t;
  const $ = (id) => document.getElementById(id);
  const EXT = {
    image: /\.(jpe?g|png|gif|webp|bmp|avif|svg)$/i,
    video: /\.(mp4|m4v|mov|webm|ogv|mkv)$/i,
    audio: /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac)$/i,
    pdf: /\.pdf$/i,
    text: /\.(txt|md|log|json|csv|ini|conf|yml|yaml|xml|gpx)$/i,
  };
  const MAX_TEXT = 200000;
  const kindOf = (name) => { for (const k in EXT) if (EXT[k].test(name)) return k; return null; };

  let list = [], idx = 0, opts = null, pushed = false;
  const el = { v: $("viewer"), stage: $("vStage"), name: $("vName"), count: $("vCount") };

  function clear() {
    for (const m of el.stage.querySelectorAll("video,audio")) { m.pause(); m.removeAttribute("src"); m.load(); }
    el.stage.textContent = "";
  }

  function message(text, href) {
    const d = document.createElement("div"); d.className = "v-msg"; d.textContent = text;
    if (href) {
      const a = document.createElement("a"); a.href = href; a.target = "_blank"; a.rel = "noopener";
      a.textContent = " " + t("openTab"); d.appendChild(a);
    }
    return d;
  }

  async function show() {
    const item = list[idx], kind = kindOf(item.name), url = opts.url(item);
    clear();
    el.name.textContent = item.name;
    el.count.textContent = list.length > 1 ? t("itemOf", idx + 1, list.length) : "";
    $("vPrev").hidden = $("vNext").hidden = list.length < 2;
    const mine = idx;
    let node;
    if (kind === "image") {
      node = document.createElement("img"); node.alt = ""; node.src = url;
      node.onerror = () => { node.replaceWith(message(t("previewFail"), url)); };
      for (const d of [-1, 1]) { const o = list[idx + d]; if (o && kindOf(o.name) === "image") new Image().src = opts.url(o); }
    } else if (kind === "video") {
      node = document.createElement("video"); node.controls = true; node.playsInline = true; node.autoplay = true; node.src = url;
      node.onerror = () => { node.replaceWith(message(t("previewFail"), url)); };
    } else if (kind === "audio") {
      node = document.createElement("audio"); node.controls = true; node.autoplay = true; node.src = url;
    } else if (kind === "pdf") {
      node = document.createElement("iframe"); node.src = url; node.title = item.name;
      el.stage.appendChild(node);
      const wrap = message("", url); wrap.style.position = "absolute"; wrap.style.bottom = "8px"; wrap.style.left = "0"; wrap.style.right = "0";
      wrap.style.padding = "6px"; wrap.style.pointerEvents = "none"; wrap.firstElementChild.style.pointerEvents = "auto";
      wrap.firstElementChild.style.background = "rgba(11,19,32,.85)"; wrap.firstElementChild.style.padding = "6px 12px"; wrap.firstElementChild.style.borderRadius = "99px";
      el.stage.appendChild(wrap);
      return;
    } else if (kind === "text") {
      node = document.createElement("pre");
      if (item.size > MAX_TEXT) { node.textContent = ""; node = message(t("previewFail"), url); }
      else {
        node.textContent = "…";
        try {
          const text = await (await fetch(url, { credentials: "same-origin" })).text();
          if (mine === idx) node.textContent = text;
        } catch (_) { node.replaceWith(message(t("previewFail"), url)); }
      }
    } else {
      node = message(t("previewFail"), url);
    }
    el.stage.appendChild(node);
  }

  function go(d) {
    const n = idx + d;
    if (n < 0 || n >= list.length) return;
    idx = n; show();
  }

  function hide() {
    if (el.v.hidden) return;
    clear(); el.v.hidden = true; document.body.style.overflow = "";
  }

  function close() {
    if (pushed && history.state && history.state.pdv) history.back(); else hide();
    pushed = false;
  }

  function open(items, index, options) {
    list = items; idx = index; opts = options;
    el.v.hidden = false; document.body.style.overflow = "hidden";
    if (!pushed) { history.pushState({ pdv: 1 }, ""); pushed = true; }
    show();
  }

  window.addEventListener("popstate", () => { pushed = false; hide(); });
  $("vClose").addEventListener("click", close);
  $("vPrev").addEventListener("click", () => go(-1));
  $("vNext").addEventListener("click", () => go(1));
  $("vMore").addEventListener("click", () => { if (opts && list[idx]) opts.onMore(list[idx]); });
  document.addEventListener("keydown", (e) => {
    if (el.v.hidden) return;
    if (e.key === "ArrowLeft") go(-1);
    else if (e.key === "ArrowRight") go(1);
    else if (e.key === "Escape" && $("sheet").hidden) close();
  });

  // swipe: poziomy ruch palca > 50 px i wyraznie bardziej poziomy niz pionowy
  let sx = 0, sy = 0, tracking = false;
  el.stage.addEventListener("pointerdown", (e) => {
    if (e.target.closest("video,audio,iframe,pre,a")) return;
    sx = e.clientX; sy = e.clientY; tracking = true;
  });
  el.stage.addEventListener("pointerup", (e) => {
    if (!tracking) return; tracking = false;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
  });
  el.stage.addEventListener("pointercancel", () => { tracking = false; });

  window.PD_VIEW = { open, close, kindOf, hide, get isOpen() { return !el.v.hidden; } };
})();
