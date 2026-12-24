# PiterDrop

[![OpenSSF Scorecard](https://img.shields.io/ossf-scorecard/github.com/pi0trdotsys/PiterDrop)](https://scorecard.dev/viewer/?uri=github.com/pi0trdotsys/PiterDrop)

AirDrop-style file drop for your own devices, served from a Raspberry Pi over [Tailscale](https://tailscale.com).
Send photos and files between phone and laptop - no cloud, nothing on the public internet.
Built on [copyparty](https://github.com/9001/copyparty) (Docker). Polish version: [README.pl.md](README.pl.md).

It joins your tailnet as its own node, `pa` (`http://pa`).

![PiterDrop on a phone: login, inbox, file actions, note](docs/screenshots/piterdrop-mobile-en.png)

*Login, inbox, file actions and a quick note. The UI is available in English and Polish (follows the browser language; switch with the PL/EN button).*

![PiterDrop: preview, devices, Keep, QR](docs/screenshots/piterdrop-features-en.png)

*Inbox with a live incoming transfer, full-screen preview, the Kept tab and the pairing QR code.*

- **Phone first:** big send button, photos / camera / note shortcuts, live inbox (new files from
  other devices show up in seconds), thumbnails, download / share / copy / delete, zip of everything.
- **Share from every platform:** Android share sheet (PWA), iOS/macOS Shortcut, Windows *Send to*, Linux/macOS shell and file managers - see [docs/share.md](docs/share.md).
- **Preview, who sent it, live transfers, Keep, ntfy, QR:** full-screen photo/video/PDF preview, the sending device shown per file, other devices' uploads visible live, an optional *Kept* tab on the SD card, ntfy push and a pairing QR code - see [docs/advanced.md](docs/advanced.md).
- **Two languages:** English and Polish UI; follows the browser language, switch with the PL/EN button (remembered per device).
- **Resumable:** files go up in 4 MiB chunks; after a dropped connection the upload continues from
  what the server already has. A file shows up only when the server's copy has the same size.
- **PWA:** with HTTPS (`docker-compose.https.yml`, needs *Enable HTTPS* on the Tailscale DNS page)
  it installs to the home screen and appears in the Android share sheet.
- **Gentle on SD card and RAM:** the drop folder and index are **tmpfs** (no SD writes), files expire
  after 36 h, the volume is capped at 640 MiB, login is required. After a reboot the drop is empty
  by design. The raw copyparty UI and WebDAV stay at `http://pa/drop/`.

## Run

```sh
cp cfg/copyparty.conf.example cfg/copyparty.conf
sed -i "s/CHANGE-ME/$(openssl rand -base64 18 | tr -d '/+=')/" cfg/copyparty.conf
export TS_AUTHKEY=tskey-auth-...          # Tailscale admin -> Settings -> Keys; only needed on first start
docker compose up -d                       # http://pa
# optional PWA (HTTPS + port 80):
docker compose -f docker-compose.yml -f docker-compose.https.yml up -d
```

More notes are in the header of [docker-compose.yml](docker-compose.yml). The account is `piotr`;
change it in `cfg/copyparty.conf`. Tune size and lifetime there too (`vmaxb`, `lifetime`).

## Tests

```sh
pip install pytest pyyaml pillow
pytest
```

## Related

Originally part of [Cyberdeck-RPi-4](https://github.com/pi0trdotsys/Cyberdeck-RPi-4).

## License

MIT - see [LICENSE](LICENSE).
