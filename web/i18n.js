"use strict";
/* PiterDrop - tlumaczenia PL / EN. Jezyk: wybor zapisany w localStorage, inaczej jezyk
 * przegladarki (pl* => polski, reszta => angielski). Teksty trafiaja do DOM jako textContent. */
(() => {
  const plural = (n, one, few, many) => (n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many);

  const D = {
    pl: {
      chipTitle: "Stan połączenia", connecting: "łączenie…", connected: "połączono",
      noConn: "brak połączenia", offline: "offline",
      orbAria: "Wyślij pliki", send: "Wyślij", sending: "Wysyłam…", orbHint: "dotknij lub upuść pliki",
      photos: "Zdjęcia", camera: "Aparat", note: "Notatka",
      received: "Odebrane", zipAll: "Pobierz wszystko (zip)",
      empty: "Pusto. Wyślij coś z jednego urządzenia,\na pojawi się na wszystkich pozostałych.",
      footA: "Pliki same znikają po ", footB: ". Dane zostają w pamięci RAM małego serwera - nic nie trafia do chmury.",
      loginSub: "Prywatna wymiana plików w Twoim Tailscale.", pwPlaceholder: "Hasło",
      showPw: "Pokaż hasło", enter: "Wejdź",
      download: "Pobierz", share: "Udostępnij", copyLink: "Kopiuj link", copyText: "Kopiuj tekst", del: "Usuń",
      noteTitle: "Notatka lub link", noteSub: "trafi do Odebranych jako plik .txt",
      notePlaceholder: "Wklej link albo wpisz tekst…", noteSend: "Wyślij", cancel: "Anuluj",
      dropHere: "Upuść, aby wysłać",
      preview: "Podgląd", close: "Zamknij", prev: "Poprzednie", next: "Następne", more: "Więcej",
      openTab: "Otwórz w nowej karcie", previewFail: "Nie można wyświetlić podglądu",
      itemOf: (i, n) => i + " / " + n,
      deviceLbl: "To urządzenie:", devicePrompt: "Nazwa tego urządzenia (widoczna przy wysyłanych plikach):",
      devIphone: "iPhone", devIpad: "iPad", devAndroid: "Telefon z Androidem", devAndroidTab: "Tablet z Androidem",
      devWindows: "Komputer z Windows", devMac: "Mac", devLinux: "Komputer z Linuksem", devChromebook: "Chromebook",
      devOther: "Urządzenie",
      incoming: "Wysyłane teraz", incomingRow: (dev, pct) => (dev ? dev + " · " : "") + pct + "%",
      tabKept: "Zachowane", keep: "Zachowaj", keptOk: "Zachowano", keepFail: "Nie udało się zachować",
      emptyKept: "Nic nie zachowano. Użyj „Zachowaj” przy pliku,\nżeby nie zniknął po 36 h.",
      keptFoot: "Zachowane pliki leżą na karcie SD, nie w pamięci RAM.",
      qrBtn: "Dodaj urządzenie", qrSub: "Zeskanuj aparatem telefonu (telefon musi być w tym samym Tailscale)",
      langSwitch: "EN", langTitle: "Switch to English",
      moment: "chwilę", justNow: "przed chwilą", ago: (s) => s + " temu", expiresIn: (s) => "znika za ~" + s,
      fileExt: "PLIK", fileName: "plik", notePrefix: "notatka",
      newFile: (n) => "Nowy plik: " + n, newFiles: (n) => "Nowe pliki: " + n,
      copied: "Skopiowano", copyFail: "Nie udało się skopiować", shareFail: "Nie udało się udostępnić",
      confirmDel: (n) => "Usunąć „" + n + "”?", deleted: "Usunięto", deleteFail: "Nie udało się usunąć",
      progress: (p, a, b) => p + "% · " + a + " z " + b,
      queued: "w kolejce", uploading: "wysyłam…", retrying: "ponawiam…", waitNet: "czekam na sieć…",
      done: "gotowe", error: "błąd",
      rejectedFull: "serwer odrzucił (limit miejsca?)", rejected: "odrzucone", noNet: "brak sieci",
      damaged: "plik uszkodził się po drodze, wyślij ponownie",
      dupe: "ten plik już tu jest", serverRejected: (r) => "serwer odrzucił: " + r,
      sentOne: "Wysłano", sentMany: (n) => "Wysłano " + n + " " + plural(n, "plik", "pliki", "plików"),
      sentErr: (ok, bad) => "Wysłano " + ok + ", błędy: " + bad,
      loginFirst: "Najpierw się zaloguj",
      noSpace: (free, inc) => "Za mało miejsca: wolne " + free + ", do wysłania " + inc,
      noWrite: (acct) => "Zalogowano jako " + acct + ", ale serwer nie pozwala zapisywać w katalogu wymiany (sprawdź uprawnienia /w/drop).",
      pwNoCookie: "Hasło jest poprawne, ale przeglądarka nie zapisała logowania (ciasteczka zablokowane lub tryb prywatny?).",
      pwBad: "Nieprawidłowe hasło.", noServer: "Brak połączenia z serwerem.",
    },
    en: {
      chipTitle: "Connection status", connecting: "connecting…", connected: "connected",
      noConn: "no connection", offline: "offline",
      orbAria: "Send files", send: "Send", sending: "Sending…", orbHint: "tap or drop files",
      photos: "Photos", camera: "Camera", note: "Note",
      received: "Inbox", zipAll: "Download all (zip)",
      empty: "Nothing here yet. Send something from one device\nand it shows up on all the others.",
      footA: "Files delete themselves after ", footB: ". Data stays in the small server's RAM - nothing goes to the cloud.",
      loginSub: "Private file exchange inside your Tailscale.", pwPlaceholder: "Password",
      showPw: "Show password", enter: "Sign in",
      download: "Download", share: "Share", copyLink: "Copy link", copyText: "Copy text", del: "Delete",
      noteTitle: "Note or link", noteSub: "lands in the Inbox as a .txt file",
      notePlaceholder: "Paste a link or type some text…", noteSend: "Send", cancel: "Cancel",
      dropHere: "Drop to send",
      preview: "Preview", close: "Close", prev: "Previous", next: "Next", more: "More",
      openTab: "Open in new tab", previewFail: "Cannot show a preview",
      itemOf: (i, n) => i + " / " + n,
      deviceLbl: "This device:", devicePrompt: "Name of this device (shown next to files you send):",
      devIphone: "iPhone", devIpad: "iPad", devAndroid: "Android phone", devAndroidTab: "Android tablet",
      devWindows: "Windows PC", devMac: "Mac", devLinux: "Linux PC", devChromebook: "Chromebook",
      devOther: "Device",
      incoming: "Incoming now", incomingRow: (dev, pct) => (dev ? dev + " · " : "") + pct + "%",
      tabKept: "Kept", keep: "Keep", keptOk: "Kept", keepFail: "Could not keep",
      emptyKept: "Nothing kept yet. Use \u201cKeep\u201d on a file\nso it does not vanish after 36 h.",
      keptFoot: "Kept files live on the SD card, not in RAM.",
      qrBtn: "Add a device", qrSub: "Scan with the phone camera (the phone must be on the same Tailscale)",
      langSwitch: "PL", langTitle: "Przełącz na polski",
      moment: "a moment", justNow: "just now", ago: (s) => s + " ago", expiresIn: (s) => "expires in ~" + s,
      fileExt: "FILE", fileName: "file", notePrefix: "note",
      newFile: (n) => "New file: " + n, newFiles: (n) => "New files: " + n,
      copied: "Copied", copyFail: "Could not copy", shareFail: "Could not share",
      confirmDel: (n) => "Delete “" + n + "”?", deleted: "Deleted", deleteFail: "Could not delete",
      progress: (p, a, b) => p + "% · " + a + " of " + b,
      queued: "queued", uploading: "sending…", retrying: "retrying…", waitNet: "waiting for network…",
      done: "done", error: "error",
      rejectedFull: "server refused (out of space?)", rejected: "rejected", noNet: "no network",
      damaged: "damaged on the way, send it again",
      dupe: "this file is already here", serverRejected: (r) => "server refused: " + r,
      sentOne: "Sent", sentMany: (n) => "Sent " + n + " files",
      sentErr: (ok, bad) => "Sent " + ok + ", errors: " + bad,
      loginFirst: "Sign in first",
      noSpace: (free, inc) => "Not enough space: " + free + " free, " + inc + " to send",
      noWrite: (acct) => "Signed in as " + acct + ", but the server does not allow writing to the exchange folder (check /w/drop permissions).",
      pwNoCookie: "The password is correct, but the browser did not keep the login (cookies blocked or private mode?).",
      pwBad: "Wrong password.", noServer: "Cannot reach the server.",
    },
  };

  const store = {
    get() { try { return localStorage.getItem("pd-lang"); } catch (_) { return null; } },
    set(v) { try { localStorage.setItem("pd-lang", v); } catch (_) {} },
  };
  let lang = store.get();
  if (!D[lang]) lang = /^pl(\b|-|_)/i.test(navigator.language || "") ? "pl" : "en";

  const t = (key, ...args) => {
    const v = D[lang][key] !== undefined ? D[lang][key] : (D.en[key] !== undefined ? D.en[key] : key);
    return typeof v === "function" ? v(...args) : v;
  };

  function apply() {
    document.documentElement.lang = lang;
    for (const el of document.querySelectorAll("[data-i18n]")) el.textContent = t(el.dataset.i18n);
    for (const el of document.querySelectorAll("[data-i18n-attr]")) {
      for (const pair of el.dataset.i18nAttr.split(",")) {
        const [attr, key] = pair.split(":");
        if (attr && key) el.setAttribute(attr.trim(), t(key.trim()));
      }
    }
    for (const el of document.querySelectorAll(".lang")) {
      el.textContent = t("langSwitch"); el.title = t("langTitle"); el.setAttribute("aria-label", t("langTitle"));
    }
  }

  window.PD_I18N = {
    t, apply,
    get lang() { return lang; },
    toggle() { lang = lang === "pl" ? "en" : "pl"; store.set(lang); apply(); return lang; },
  };
  apply();
})();
