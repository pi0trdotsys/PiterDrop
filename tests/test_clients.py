"""Klienty wysylania (Windows / Linux / macOS) i dokumentacja udostepniania."""
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
CL = ROOT / "clients"


def test_client_files_exist():
    for rel in ("piterdrop-send.sh", "windows/piterdrop-send.ps1", "windows/Install-PiterDrop.ps1",
                "linux/piterdrop-send.desktop"):
        assert (CL / rel).is_file(), rel
    for rel in ("docs/share.md", "docs/share.pl.md"):
        assert (ROOT / rel).is_file(), rel


@pytest.mark.skipif(shutil.which("sh") is None, reason="brak sh")
def test_shell_client_has_valid_syntax():
    assert subprocess.run(["sh", "-n", str(CL / "piterdrop-send.sh")]).returncode == 0


def test_clients_never_embed_a_password_or_overwrite():
    for p in [CL / "piterdrop-send.sh", CL / "windows" / "piterdrop-send.ps1", CL / "windows" / "Install-PiterDrop.ps1"]:
        text = p.read_text(encoding="utf-8")
        assert "demo-pass" not in text and "tskey-" not in text, p.name
    sh = (CL / "piterdrop-send.sh").read_text(encoding="utf-8")
    assert "-I" in sh                          # sprawdza, czy nazwa jest zajeta
    assert "chmod 600" in (ROOT / "docs" / "share.md").read_text(encoding="utf-8")


def test_windows_password_is_dpapi_protected():
    inst = (CL / "windows" / "Install-PiterDrop.ps1").read_text(encoding="utf-8")
    assert "ConvertFrom-SecureString" in inst and "AsSecureString" in inst


def test_readmes_link_to_share_docs():
    assert "docs/share.md" in (ROOT / "README.md").read_text(encoding="utf-8")
    assert "docs/share.pl.md" in (ROOT / "README.pl.md").read_text(encoding="utf-8")
