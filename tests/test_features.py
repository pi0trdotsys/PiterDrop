"""Podglad, opis nadawcy, Zachowane, ntfy, QR i wznawianie klientow."""
import importlib.util
import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
WEB = ROOT / "web"


def _load_hook():
    spec = importlib.util.spec_from_file_location("pd_ntfy", ROOT / "cfg" / "hooks" / "ntfy.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


# ---------- hook ntfy ----------
@pytest.fixture
def hook(tmp_path, monkeypatch):
    mod = _load_hook()
    sent = []

    class Resp:
        def read(self):
            return b"{}"

    def fake_urlopen(req, timeout=0):
        sent.append(req)
        return Resp()

    monkeypatch.setattr(mod.urllib.request, "urlopen", fake_urlopen)
    conf = tmp_path / "ntfy.url"
    conf.write_text("url=http://ntfy.test/topic\nclick=http://pa\ntoken=tk_1\n", encoding="utf-8")
    monkeypatch.setattr(mod, "CONF", str(conf))
    return mod, sent, tmp_path, conf


def _event(tmp, name="zdjęcie.jpg", src="xar.mv", frm="pd-1.pdpart", sz=2457600):
    return json.dumps({"ap": str(tmp / name), "ap_from": str(tmp / frm), "sz": sz, "src": src})


def test_hook_notifies_once_per_finished_file_with_device(hook):
    mod, sent, tmp, _ = hook
    (tmp / "zdjęcie.jpg.pdinfo").write_text('{"d": "Pixel Piotra"}', encoding="utf-8")
    monkeyargv = ["ntfy.py", _event(tmp)]
    import sys
    old, sys.argv = sys.argv, monkeyargv
    try:
        assert mod.main() == 0
    finally:
        sys.argv = old
    assert len(sent) == 1
    body = sent[0].data.decode("utf-8")
    assert "zdjęcie.jpg" in body and "2.3 MB" in body and "Pixel Piotra" in body
    headers = {k.lower(): v for k, v in sent[0].headers.items()}
    assert headers["click"] == "http://pa" and headers["authorization"] == "Bearer tk_1"
    assert all(ord(c) < 128 for c in "".join(headers.values()))      # naglowki bez polskich znakow


@pytest.mark.parametrize("kw", [
    {"frm": "plik.jpg"},                       # zwykle przeniesienie (np. do /keep), nie koniec wysylki
    {"name": "a.jpg.pdinfo"},                  # plik techniczny
    {"src": "xau.http"},                       # inne zdarzenie
])
def test_hook_ignores_other_events(hook, kw):
    mod, sent, tmp, _ = hook
    import sys
    old, sys.argv = sys.argv, ["ntfy.py", _event(tmp, **kw)]
    try:
        assert mod.main() == 0
    finally:
        sys.argv = old
    assert sent == []


def test_hook_is_silent_without_config_and_can_hide_names(hook):
    mod, sent, tmp, conf = hook
    import sys
    conf.write_text("names=0\n", encoding="utf-8")                  # brak url => nic nie wysyla
    old, sys.argv = sys.argv, ["ntfy.py", _event(tmp)]
    try:
        mod.main()
        assert sent == []
        conf.write_text("url=http://ntfy.test/t\nnames=0\n", encoding="utf-8")
        mod.main()
    finally:
        sys.argv = old
    assert len(sent) == 1 and "zdjęcie" not in sent[0].data.decode("utf-8")


def test_ntfy_config_is_git_ignored_and_example_enables_hook():
    assert "cfg/ntfy.url" in (ROOT / ".gitignore").read_text(encoding="utf-8")
    assert (ROOT / "cfg" / "ntfy.url.example").is_file()
    conf = (ROOT / "cfg" / "copyparty.conf.example").read_text(encoding="utf-8")
    assert re.search(r"^\s+xar: f,j,/cfg/hooks/ntfy\.py", conf, re.M)


# ---------- frontend ----------
def test_no_innerhtml_in_any_web_script():
    for p in WEB.glob("*.js"):
        text = p.read_text(encoding="utf-8")
        assert "innerHTML" not in text and "insertAdjacentHTML" not in text and "document.write" not in text, p.name


def test_viewer_covers_photos_video_audio_pdf_text_and_swipe():
    js = (WEB / "viewer.js").read_text(encoding="utf-8")
    for token in ('"image"', '"video"', '"audio"', '"pdf"', '"text"', "pointerup", "ArrowLeft", "ArrowRight", "popstate"):
        assert token in js, token


def test_app_uses_reserved_technical_files_and_hides_them():
    js = (WEB / "app.js").read_text(encoding="utf-8")
    assert "pdinfo" in js and "pdup" in js and "RESERVED" in js
    assert re.search(r"RESERVED\s*=\s*/\\\.\(pdpart\|pdinfo\|pdup\)\$/i", js)


def test_keep_tab_is_optional_and_detected_at_runtime():
    js = (WEB / "app.js").read_text(encoding="utf-8")
    assert 'const KEEP = "/keep/"' in js and "keepOn" in js
    html = (WEB / "index.html").read_text(encoding="utf-8")
    assert re.search(r'id="tabs"[^>]*hidden', html) and re.search(r'id="sKeep"[^>]*hidden', html)


def test_service_worker_caches_new_scripts_and_bumped_version():
    sw = (WEB / "sw.js").read_text(encoding="utf-8")
    for f in ("qr.js", "viewer.js"):
        assert f'"{f}"' in sw
        assert (WEB / f).is_file()
    assert int(re.search(r'VERSION = "pd-v(\d+)"', sw).group(1)) >= 3


def test_header_buttons_do_not_collide_with_language_switch():
    html = (WEB / "index.html").read_text(encoding="utf-8")
    assert 'id="bQr"' in html and 'class="pill qr"' in html     # .lang jest nadpisywane tekstem PL/EN


@pytest.mark.skipif(shutil.which("node") is None, reason="brak node")
def test_qr_generator_builds_valid_matrices(tmp_path):
    script = tmp_path / "q.js"
    script.write_text(
        "global.window = {}; require(%s);\n"
        "const out = ['http://pa', 'https://pa.tail761586.ts.net', 'x'.repeat(150)].map(t => window.PD_QR.matrix(t));\n"
        "const m = out[0];\n"
        "const finder = [0,1,2,3,4,5,6].every(i => m[0][i] && m[6][i] && m[i][0] && m[i][6]) && !m[1][1] && m[3][3];\n"
        "const timing = m[6].slice(8, 13).map(Boolean).join();\n"
        "console.log(JSON.stringify({sizes: out.map(x => x.length), finder, timing}));\n" % json.dumps(str(WEB / "qr.js")),
        encoding="utf-8")
    res = subprocess.run(["node", str(script)], capture_output=True, text=True, timeout=30)
    assert res.returncode == 0, res.stderr
    data = json.loads(res.stdout)
    assert data["sizes"] == [21, 29, 49]            # wersje 1, 3 i 8 (poziom korekcji M)
    assert data["finder"] is True
    assert data["timing"] == "true,false,true,false,true"   # linia taktujaca (x=8..12 w wierszu 6)


# ---------- klienci CLI ----------
def test_clients_resume_and_record_device():
    sh = (ROOT / "clients" / "piterdrop-send.sh").read_text(encoding="utf-8")
    ps = (ROOT / "clients" / "windows" / "piterdrop-send.ps1").read_text(encoding="utf-8")
    for text in (sh, ps):
        assert "apnd&ck" in text and ".pdpart" in text and ".pdinfo" in text and "move=" in text
        assert "resuming" in text
    assert "PD_DEVICE" in sh and "$device" in ps
    assert "${part}?" in ps and "$part?" not in ps.replace("${part}?", "")   # w PS 5.1 "$x?" zjada znak ?
