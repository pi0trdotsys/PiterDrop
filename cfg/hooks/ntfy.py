#!/usr/bin/env python3
"""Powiadomienie ntfy o nowym pliku w PiterDrop (hook copyparty `xar`, po zmianie nazwy).

Aplikacja wysyla plik jako <id>.pdpart i zmienia nazwe na wlasciwa dopiero po ostatniej porcji -
dlatego reagujemy na przeniesienie z .pdpart: jedno powiadomienie na plik, nie na porcje.

Konfiguracja: plik cfg/ntfy.url (poza gitem; bez niego hook nic nie robi):
    url=https://ntfy.example.net/piterdrop-<tajny-temat>
    click=http://pa              # (opcjonalnie) adres otwierany po dotknieciu powiadomienia
    token=tk_...                 # (opcjonalnie) token dostepu do ntfy
    names=1                      # 0 = bez nazwy pliku w tresci (gdy uzywasz cudzego serwera ntfy)
Nazwy plikow wychodza do serwera ntfy - na ntfy.sh uzyj trudnego do odgadniecia tematu i names=0.
"""
import json
import os
import sys
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
CONF = os.environ.get("PD_NTFY_CONF") or os.path.join(os.path.dirname(HERE), "ntfy.url")
RESERVED = (".pdpart", ".pdinfo", ".pdup")


def read_conf(path):
    cfg = {}
    try:
        with open(path, encoding="utf-8") as f:
            for line in f:
                line = line.split("#", 1)[0].strip()
                if "=" in line:
                    k, v = line.split("=", 1)
                    cfg[k.strip().lower()] = v.strip()
    except OSError:
        pass
    return cfg


def human(n):
    for unit in ("B", "KB", "MB", "GB"):
        if n < 1024 or unit == "GB":
            return f"{n:.0f} {unit}" if unit == "B" or n >= 100 else f"{n:.1f} {unit}"
        n /= 1024


def device_of(ap):
    try:
        with open(ap + ".pdinfo", encoding="utf-8") as f:
            return str(json.load(f).get("d", ""))[:40]
    except (OSError, ValueError):
        return ""


def main():
    ev = json.loads(sys.argv[1])
    src = os.path.basename(ev.get("ap_from", ""))
    name = os.path.basename(ev.get("ap", ""))
    if ev.get("src") != "xar.mv" or not src.endswith(".pdpart") or name.endswith(RESERVED):
        return 0                                    # inny ruch (np. do /keep) albo plik techniczny
    cfg = read_conf(CONF)
    url = cfg.get("url", "")
    if not url.startswith(("http://", "https://")):
        return 0
    dev = device_of(ev["ap"])
    size = human(ev.get("sz", 0))
    show = cfg.get("names", "1") != "0"
    body = (f"{name} ({size})" if show else size) + (f" - {dev}" if dev else "")
    headers = {"Title": "PiterDrop", "Tags": "inbox_tray", "Content-Type": "text/plain; charset=utf-8"}
    if cfg.get("click"):
        headers["Click"] = cfg["click"]
    if cfg.get("token"):
        headers["Authorization"] = "Bearer " + cfg["token"]
    req = urllib.request.Request(url, data=body.encode("utf-8"), headers=headers, method="POST")
    try:
        urllib.request.urlopen(req, timeout=5).read()
    except Exception as e:                           # powiadomienie nie moze psuc wysylania
        print("ntfy:", e, file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
