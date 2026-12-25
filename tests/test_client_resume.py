"""Wysylanie z wiersza polecen przy zrywanej sieci: prawdziwe skrypty, serwer udajacy copyparty."""
import json
import os
import shutil
import subprocess
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

import pytest

CLIENTS = Path(__file__).resolve().parent.parent / "clients"
DATA = bytes(range(250)) * 12          # 3000 B, trzy porcje po 1000 B


class Drop:
    """Pliki w pamieci. `lose` = ktore zapytania (HEAD albo PUT porcji, liczone od 1) zostaja bez odpowiedzi."""

    def __init__(self):
        self.files, self.lose, self.seen, self.head_status = {}, {"HEAD": (), "PUT": ()}, {"HEAD": 0, "PUT": 0}, None
        self.lose_next_head = False         # zerwij pierwsze pytanie o rozmiar po porcji bez odpowiedzi
        self.put_lost = False
        drop = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def reply(self, status, body=b"", length=None):
                self.send_response(status)
                self.send_header("Content-Length", str(len(body) if length is None else length))
                self.end_headers()
                self.wfile.write(body)

            def lost(self):
                drop.seen[self.command] += 1
                if self.command == "HEAD" and drop.put_lost and drop.lose_next_head:
                    drop.put_lost, self.close_connection = False, True
                    return True
                if drop.seen[self.command] not in drop.lose[self.command]:
                    return False
                drop.put_lost |= self.command == "PUT"
                self.close_connection = True      # polaczenie zerwane, klient nie dostaje nic
                return True

            def do_HEAD(self):
                name = unquote(urlsplit(self.path).path)
                if name.endswith(".pdpart"):
                    if self.lost():
                        return
                    if drop.head_status:
                        return self.reply(drop.head_status)
                self.reply(200, length=len(drop.files[name])) if name in drop.files else self.reply(404)

            def do_PUT(self):
                url = urlsplit(self.path)
                name, data = unquote(url.path), self.rfile.read(int(self.headers["Content-Length"]))
                append = "apnd" in url.query
                drop.files[name] = (drop.files.get(name, b"") if append else b"") + data
                if append and self.lost():
                    return
                self.reply(200, b"k")

            def do_POST(self):
                url = urlsplit(self.path)
                name, query = unquote(url.path), parse_qs(url.query, keep_blank_values=True)
                if "delete" in query:
                    drop.files.pop(name, None)
                elif "move" in query:
                    drop.files[query["move"][0]] = drop.files.pop(name)
                self.reply(200, b"k")

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.url = "http://127.0.0.1:%d" % self.server.server_port


@pytest.fixture
def drop():
    d = Drop()
    yield d
    d.server.shutdown()
    d.server.server_close()


def tool(folder, name, body):
    path = folder / name
    path.write_text("#!/bin/sh\n" + body + "\n", encoding="utf-8")
    path.chmod(0o755)


@pytest.fixture(params=[
    pytest.param("sh", marks=pytest.mark.skipif(os.name == "nt" or not shutil.which("curl"), reason="brak sh albo curl")),
    pytest.param("pwsh", marks=pytest.mark.skipif(os.name == "nt" or not shutil.which("pwsh"), reason="brak pwsh")),
])
def send(request, tmp_path, drop):
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    source = tmp_path / "film.bin"
    source.write_bytes(DATA)
    env = dict(os.environ, PATH=f"{bin_dir}{os.pathsep}{os.environ['PATH']}", PD_CHUNK="1000",
               PITERDROP_CONFIG=str(tmp_path / "conf"))
    if request.param == "sh":
        tool(bin_dir, "sleep", "exit 0")          # przerwy miedzy probami niczego tu nie sprawdzaja
        (tmp_path / "conf").write_text(f'PD_URL={drop.url}\nPD_PASSWORD=x\nPD_DEVICE=test\n', encoding="utf-8")
        command = ["sh", str(CLIENTS / "piterdrop-send.sh"), str(source)]
    else:
        tool(bin_dir, "curl.exe", f'exec "{shutil.which("curl")}" "$@"')
        (tmp_path / "conf").write_text(json.dumps({"url": drop.url, "password": "plain:x", "device": "test"}), encoding="utf-8")
        command = ["pwsh", "-NoProfile", "-File", str(CLIENTS / "windows" / "piterdrop-send.ps1"), str(source)]
    return lambda: subprocess.run(command, env=env, cwd=tmp_path, capture_output=True, text=True, timeout=120)


def test_plain_upload(drop, send):
    result = send()
    assert result.returncode == 0, result.stdout + result.stderr
    assert drop.files["/drop/film.bin"] == DATA


def test_lost_reply_and_unknown_size_do_not_corrupt_the_file(drop, send):
    drop.lose["PUT"], drop.lose_next_head = (2,), True   # porcja 2 doszla bez potwierdzenia, a pytanie o rozmiar przepadlo
    result = send()
    assert result.returncode == 0, result.stdout + result.stderr
    assert drop.files["/drop/film.bin"] == DATA


def test_resume_waits_until_the_size_is_known(drop, send):
    drop.lose = {"PUT": tuple(range(2, 40)), "HEAD": tuple(range(4, 40))}
    assert send().returncode != 0                 # siec padla na dobre; na serwerze zostaje poczatek pliku
    drop.lose, drop.seen = {"PUT": (), "HEAD": (1,)}, {"HEAD": 0, "PUT": 0}
    result = send()
    assert result.returncode == 0 and "resuming" in result.stdout, result.stdout + result.stderr
    assert drop.files["/drop/film.bin"] == DATA


def test_refused_password_stops_at_once(drop, send):
    drop.head_status = 403
    result = send()
    assert result.returncode != 0 and "server refused" in result.stdout + result.stderr
    assert drop.seen["PUT"] == 0 and "/drop/film.bin" not in drop.files
