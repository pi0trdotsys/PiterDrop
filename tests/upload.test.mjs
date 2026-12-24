/* Wysylanie przy zrywanej sieci: prawdziwy web/app.js w podstawionej przegladarce i serwer w pamieci,
 * ktory gubi odpowiedzi jak copyparty za slabym laczem. Uruchomienie: node --test tests/*.test.mjs */
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const SOURCES = ["i18n.js", "app.js"].map((f) => readFileSync(new URL("../web/" + f, import.meta.url), "utf8"));
const MIB = 1024 * 1024;
const networkError = () => Object.assign(new TypeError("Failed to fetch"), { network: true });

/* ---------- serwer: tyle z copyparty, ile uzywa aplikacja ---------- */
class Server {
  constructor(faults = {}) {
    this.files = new Map();
    this.faults = faults;    // { nrPUT: { keep: ile bajtow porcji dopisac, down: ile kolejnych zadan przepada, late: reszta dociera pozniej } }
    this.puts = 0; this.down = 0; this.late = null; this.moves = [];
  }

  append(name, bytes) { this.files.set(name, Buffer.concat([this.files.get(name) || Buffer.alloc(0), bytes])); }

  handle(method, url, body) {
    const u = new URL(url, "http://pa");
    const name = decodeURIComponent(u.pathname.replace(/^\/drop\//, ""));
    if (u.pathname.startsWith("/keep/")) return { status: 404 };
    if (u.searchParams.has("ls")) {
      const files = [...this.files].map(([n, b]) => ({ href: encodeURIComponent(n), sz: b.length, ts: 1 }));
      return { status: 200, body: JSON.stringify({ files, perms: ["read", "write", "move", "delete"], acct: "piotr" }) };
    }
    const aboutPart = name.endsWith(".pdpart");
    if (aboutPart && this.down > 0) { this.down--; throw networkError(); }

    if (method === "PUT") {
      if (!u.searchParams.has("apnd")) { this.files.set(name, body); return { status: 201 }; }
      const fault = this.faults[++this.puts];
      if (!fault) { this.append(name, body); return { status: 201 }; }
      if (fault.status) return { status: fault.status, body: "odmowa" };
      if (fault.twice) { this.append(name, body); this.append(name, body); return { status: 201 }; }
      const keep = fault.keep ?? body.length;
      this.append(name, body.subarray(0, keep));
      if (fault.late) this.late = [name, body.subarray(keep)];
      this.down = fault.down || 0;
      if (fault.silent) return { status: 201 };       // serwer zapisal mniej, niz potwierdzil
      throw networkError();
    }
    if (method === "HEAD") {
      const f = this.files.get(name);
      const reply = f ? { status: 200, headers: { "content-length": String(f.length) } } : { status: 404 };
      if (this.late) { this.append(...this.late); this.late = null; }   // resztka starego polaczenia dociera po odpowiedzi
      return reply;
    }
    if (u.searchParams.has("delete")) return { status: this.files.delete(name) ? 200 : 404 };
    if (u.searchParams.has("move")) {
      this.moves.push(name);
      this.files.set(u.searchParams.get("move").replace(/^\/drop\//, ""), this.files.get(name));
      this.files.delete(name);
      return { status: 201, body: "k" };
    }
    return { status: 200, body: "{}" };
  }
}

/* ---------- przegladarka: tyle, zeby app.js wystartowal ---------- */
class Element {
  style = {}; dataset = {}; handlers = {}; textContent = ""; hidden = false;
  classList = { add() {}, remove() {}, toggle() {} };
  get lastElementChild() { return (this.last ??= new Element()); }
  addEventListener(type, fn) { this.handlers[type] = fn; }
  append() {} appendChild() {} remove() {} replaceWith() {} setAttribute() {}
}

function openApp(server) {
  const byId = {};
  const $ = (id) => (byId[id] ??= new Element());
  class XMLHttpRequest {
    upload = {};
    open(method, url) { this.request = [method, url]; }
    async send(blob) {
      const body = Buffer.from(await blob.arrayBuffer());
      try {
        const r = server.handle(...this.request, body);
        this.status = r.status; this.responseText = r.body || "";
        this.upload.onprogress({ loaded: body.length }); this.onload();
      } catch (e) { if (!e.network) throw e; this.onerror(); }
    }
  }
  const window = {
    document: { getElementById: $, createElement: () => new Element(), querySelectorAll: () => [], addEventListener() {},
                documentElement: new Element(), hidden: false },
    navigator: { onLine: true, language: "en", userAgent: "" },
    localStorage: { getItem: () => null, setItem() {} },
    location: { origin: "http://pa", search: "" }, isSecureContext: false,
    PD_VIEW: { kindOf: () => null, isOpen: false }, addEventListener() {}, XMLHttpRequest,
    fetch: async (url, { method = "GET", body } = {}) => {
      const r = server.handle(method, url, Buffer.from(body || ""));
      return new Response(r.body, { status: r.status, headers: r.headers });
    },
    setTimeout: (fn, ms) => setTimeout(fn, ms / 1000).unref(), clearTimeout,   // 1000 razy szybszy zegar
    Blob, File, URL, URLSearchParams,
  };
  window.window = window;
  vm.createContext(window);
  for (const code of SOURCES) vm.runInContext(code, window);
  return $;
}

async function until(what, condition) {
  for (let i = 0; i < 1000; i++) { if (condition()) return; await new Promise((r) => setTimeout(r, 5)); }
  assert.fail("nie doczekalem sie: " + what);
}

async function upload(server, bytes) {
  const $ = openApp(server);
  await until("zalogowania", () => $("app").hidden === false && $("login").hidden === true);
  $("fAny").handlers.change({ target: { files: [new File([bytes], "film.mp4", { lastModified: 1 })] } });
  await until("konca wysylki", () => /^Sent/.test($("toast").textContent));
  return $("toast").textContent;
}

const partName = (server) => [...server.files.keys()].find((n) => n.endsWith(".pdpart"));
const data = randomBytes(10 * MIB + 123);     // trzy porcje: 4 + 4 + 2 MiB

/* ---------- pliki, ktore maja dojsc w calosci ---------- */
const survives = {
  "bez awarii": {},
  "odpowiedz zgubiona, siec wraca od razu": { 1: {} },
  "odpowiedz zgubiona i jeszcze przez chwile nie ma sieci": { 1: { down: 1 } },
  "to samo przy ostatniej porcji": { 3: { down: 2 } },
  "polaczenie urwane w polowie porcji": { 2: { keep: MIB, down: 1 } },
  "kilka awarii w jednym pliku": { 1: { down: 1 }, 2: { keep: 7, down: 3 }, 4: { down: 1 } },
  "resztka starego polaczenia dociera po wznowieniu": { 2: { keep: MIB, late: true } },
  "przegladarka sama powtorzyla porcje po zerwaniu polaczenia": { 2: { twice: true } },
  "serwer zapisal mniej, niz potwierdzil": { 2: { keep: MIB, silent: true } },
};
for (const [name, faults] of Object.entries(survives)) {
  test("caly plik: " + name, async () => {
    const server = new Server(faults);
    assert.equal(await upload(server, data), "Sent");
    assert.ok(server.files.get("film.mp4").equals(data), "plik na serwerze rozni sie od wyslanego");
    assert.equal(partName(server), undefined);
  });
}

test("pusty plik", async () => {
  const server = new Server();
  assert.equal(await upload(server, Buffer.alloc(0)), "Sent");
  assert.equal(server.files.get("film.mp4").length, 0);
});

test("wznowienie wczesniejszej wysylki, gdy pierwsze pytanie o rozmiar przepadlo", async () => {
  const first = new Server({ 2: { keep: MIB, down: 1000 } });      // siec znika na dobre
  assert.match(await upload(first, data), /errors: 1/);
  const part = partName(first);
  assert.equal(first.files.get(part).length, 5 * MIB);             // zaczety plik zostaje do wznowienia

  const second = new Server();
  second.files.set(part, first.files.get(part)); second.down = 1;
  assert.equal(await upload(second, data), "Sent");
  assert.ok(second.files.get("film.mp4").equals(data));
  assert.equal(second.puts, 2);                                    // dosylamy tylko brakujace 5 MiB
});

/* ---------- pliki, ktorych nie wolno oglosic jako wyslane ---------- */
test("plik, ktory stale sie nie zgadza, konczy sie bledem i nie trafia na liste", async () => {
  const always = Object.fromEntries(Array.from({ length: 50 }, (_, i) => [i + 1, { keep: 1000, silent: true }]));
  const server = new Server(always);
  assert.match(await upload(server, data), /errors: 1/);
  assert.deepEqual(server.moves, []);
  assert.deepEqual([...server.files.keys()], []);
});

test("odmowa serwera (brak miejsca) konczy wysylke bez ponawiania", async () => {
  const server = new Server({ 2: { status: 413 } });
  assert.match(await upload(server, data), /errors: 1/);
  assert.equal(server.puts, 2);
  assert.deepEqual([...server.files.keys()], []);
});

/* ---------- start ---------- */
test("start bez sieci pokazuje aplikacje ze stanem polaczenia, a po powrocie serwera sama sie laczy", async () => {
  const server = new Server();
  server.handle = () => { throw networkError(); };
  const $ = openApp(server);
  $("app").hidden = true; $("login").hidden = true;       // tak zaczyna index.html
  await until("ekranu aplikacji", () => $("app").hidden === false);
  assert.equal($("login").hidden, true);
  assert.equal($("chip").lastElementChild.textContent, "no connection");

  delete server.handle;                                   // serwer wraca, przegladarka nie zglasza zdarzenia "online"
  await until("polaczenia", () => $("chip").lastElementChild.textContent === "connected");
});
