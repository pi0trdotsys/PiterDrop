"""PiterDrop: tlumaczenia PL/EN (web/i18n.js) - spojnosc kluczy i brak twardych tekstow w app.js."""
import re
from pathlib import Path

WEB = Path(__file__).resolve().parent.parent / "web"


def _block_keys(block):
    """Klucze najwyzszego poziomu bloku slownika (pomija wnetrza stringow i nawiasow)."""
    keys, i, depth, quote = set(), 0, 0, None
    while i < len(block):
        ch = block[i]
        if quote:
            if ch == "\\":
                i += 1
            elif ch == quote:
                quote = None
        elif ch in "\"'":
            quote = ch
        elif ch in "([{":
            depth += 1
        elif ch in ")]}":
            depth -= 1
        elif depth == 0 and (ch.isalpha() or ch == "_"):
            m = re.match(r"([A-Za-z_]\w*):\s", block[i:])
            if m:
                keys.add(m.group(1))
            while i + 1 < len(block) and (block[i + 1].isalnum() or block[i + 1] == "_"):
                i += 1
        i += 1
    return keys


def _i18n_keys():
    src = (WEB / "i18n.js").read_text(encoding="utf-8")
    pl0 = src.index("\n    pl: {") + len("\n    pl: {")
    en0 = src.index("\n    en: {")
    end = src.index("\n  };\n\n  const store")
    return {"pl": _block_keys(src[pl0:en0]), "en": _block_keys(src[en0 + len("\n    en: {"):end])}


def test_pl_and_en_have_the_same_keys():
    keys = _i18n_keys()
    assert len(keys["pl"]) > 40
    assert keys["pl"] == keys["en"], keys["pl"] ^ keys["en"]


def test_every_used_key_exists():
    keys = _i18n_keys()["en"]
    html = (WEB / "index.html").read_text(encoding="utf-8")
    js = (WEB / "app.js").read_text(encoding="utf-8")
    used = set(re.findall(r'data-i18n="([A-Za-z]+)"', html))
    for attrs in re.findall(r'data-i18n-attr="([^"]+)"', html):
        used |= {pair.split(":")[1] for pair in attrs.split(",")}
    used |= set(re.findall(r'\bt\("([A-Za-z]+)"', js))
    assert used and used <= keys, used - keys


def test_i18n_loaded_before_app_and_cached_by_sw():
    html = (WEB / "index.html").read_text(encoding="utf-8")
    assert html.index("i18n.js") < html.index("app.js")
    assert '"i18n.js"' in (WEB / "sw.js").read_text(encoding="utf-8")


def test_language_switch_buttons_exist():
    html = (WEB / "index.html").read_text(encoding="utf-8")
    assert html.count('class="lang"') >= 2        # w naglowku i na ekranie logowania


def test_no_hardcoded_polish_text_in_app_js():
    code = re.sub(r"/\*.*?\*/", "", (WEB / "app.js").read_text(encoding="utf-8"), flags=re.S)
    code = re.sub(r"//.*", "", code)
    assert not re.search("[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]", code)
