<div align="center">

<img src="web/icon-192.png" width="96" alt="">

# PiterDrop

**Send photos and files between your own phone, tablet and laptop, without a cloud and without a cable.**

🇬🇧 English · [🇵🇱 Polski](README.pl.md)

[![CI](https://github.com/pi0trdotsys/PiterDrop/actions/workflows/ci.yml/badge.svg)](https://github.com/pi0trdotsys/PiterDrop/actions/workflows/ci.yml)
![Raspberry Pi](https://img.shields.io/badge/Raspberry%20Pi-A22846?logo=raspberrypi&logoColor=white)
[![License](https://img.shields.io/github/license/pi0trdotsys/PiterDrop)](LICENSE)
[![OpenSSF Scorecard](https://img.shields.io/ossf-scorecard/github.com/pi0trdotsys/PiterDrop)](https://scorecard.dev/viewer/?uri=github.com/pi0trdotsys/PiterDrop)

[**Send from every device**](docs/share.md) · [Advanced features](docs/advanced.md) · [Report a problem](https://github.com/pi0trdotsys/PiterDrop/issues)

</div>

PiterDrop works like AirDrop, but for a mix of Android, iPhone, Windows, Linux and Mac: you open a page, tap *Send*, and the file waits in the inbox on your other devices.

It runs on a Raspberry Pi at home and is reachable only inside your private [Tailscale](https://tailscale.com) network, as its own device named `pa` (`http://pa`). Nothing is visible on the public internet. The files are kept by [copyparty](https://github.com/9001/copyparty), a file server running in Docker.

## Screenshots

| Inbox | File actions | Quick note | Sign in |
|---|---|---|---|
| ![Inbox on a phone: a big Send button, shortcuts for photos, camera and note, and a list of received files](docs/screenshots/mobile-en-inbox.png) | ![Panel of one file with the buttons Download, Preview, Share, Copy link, Keep and Delete](docs/screenshots/mobile-en-sheet.png) | ![Window for typing a note or a link](docs/screenshots/mobile-en-note.png) | ![Sign-in screen with a password field](docs/screenshots/mobile-en-login.png) |

![Four screens: inbox with a transfer in progress, full-screen photo preview, the Kept tab and a QR code for adding a device](docs/screenshots/piterdrop-features-en.png)

*From the left: a file arriving from another device, full-screen preview, the Kept tab, the QR code that adds a phone.*

## Features

- **Made for a phone.** A big send button and shortcuts for photos, camera and notes. The inbox refreshes by itself within seconds.
- **Sending from every system.** The Android share sheet, a Shortcut on iPhone and Mac, *Send to* in Windows, the command line and file managers on Linux and Mac. Setup: [docs/share.md](docs/share.md).
- **Resuming.** Files go up in 4 MiB pieces. After a dropped connection the upload continues from what the server already has, and a file appears only when the server's copy has the right size.
- **Full-screen preview.** Photos, video, audio, PDF and text open on the whole screen, right in the browser.
- **You see who sent it.** Every file shows the device it came from, and uploads from other devices are visible live.
- **Everything at once.** Download, share, copy or delete single files, or take the whole inbox as a zip.
- **Kept tab.** Optional: moves a file to the SD card before it expires.
- **Notifications.** Optional: a push message through [ntfy](https://ntfy.sh) when a file arrives.
- **Installs like an app.** With HTTPS turned on it goes to the home screen and appears in the Android share sheet.
- **Two languages.** English and Polish, chosen by the browser language or with the PL/EN button.

## Getting started

You need a Raspberry Pi (or another Linux computer) with Docker Compose and a [Tailscale](https://tailscale.com) account with your devices added.

### Install

1. Download the project and create a configuration with a random password:

   ```sh
   git clone https://github.com/pi0trdotsys/PiterDrop.git
   cd PiterDrop
   cp cfg/copyparty.conf.example cfg/copyparty.conf
   sed -i "s/CHANGE-ME/$(openssl rand -base64 18 | tr -d '/+=')/" cfg/copyparty.conf
   ```

2. In the Tailscale panel (Settings → Keys) create an auth key. It is needed only on the first start:

   ```sh
   export TS_AUTHKEY=tskey-auth-...
   docker compose up -d
   ```

3. Open `http://pa` on any of your devices and sign in with the password from `cfg/copyparty.conf`.

To install PiterDrop as an app on the phone, first turn on *Enable HTTPS* on the DNS page of the Tailscale panel, then start it with the second file:

```sh
docker compose -f docker-compose.yml -f docker-compose.https.yml up -d
```

The address is then `https://pa.<your-tailnet>.ts.net`. More notes are at the top of [`docker-compose.yml`](docker-compose.yml).

### Update

```sh
git pull
docker compose up -d
```

If you use HTTPS, repeat the longer command from the previous step. Your password, the ntfy address and the `data/` directory are not part of the repository, so `git pull` does not touch them.

`scripts/pi-update.sh`, run on the Pi in the project directory, brings an older configuration up to date: it turns on the ntfy hook and the Kept tab, leaves `*.bak` copies and restarts the server together with the HTTPS file.

## Configuration

Settings are in `cfg/copyparty.conf`:

| Setting | Default | Meaning |
|---|---|---|
| `[accounts]` | `piotr` | account name and password; after changing the name, change it in `rwmd:` too |
| `lifetime` | 36 hours | after this time a file disappears |
| `vmaxb` | 640 MiB | size of the whole inbox |
| `vmaxn` | 2048 | number of files |

The Kept tab, notifications, device names and the command-line clients are described in [docs/advanced.md](docs/advanced.md).

## How it works

- Two containers run on the Pi: Tailscale, which joins your network as `pa`, and copyparty, which shares its network connection. No port is opened on the Pi itself.
- The inbox and its index live in memory (tmpfs), so nothing is written to the SD card and the card does not wear out. After a restart the inbox is empty. This is intended.
- The page in `web/` is plain HTML and JavaScript that talks to copyparty.
- The original copyparty interface and WebDAV (Finder, Explorer, rclone) stay at `http://pa/drop/`.

## Privacy

- Files travel only between your devices and your Pi, inside Tailscale. Reading and sending files require a password, even within that network.
- The page loads nothing from outside servers and has no analytics.
- If you turn on ntfy, the name and size of the file and the name of the sending device go to the ntfy server you chose. On a server that is not yours, use a topic that is hard to guess and set `names=0`, which leaves the file name out.

## Tech stack

- Docker Compose, copyparty and Tailscale
- Interface: HTML, CSS and JavaScript without a build step, installable as a PWA
- Clients: POSIX shell and PowerShell
- Tests: pytest and the Node.js test runner

## Development

| Path | What is inside |
|---|---|
| `web/` | the PiterDrop page |
| `cfg/` | example configuration and the ntfy hook |
| `clients/` | sending from Windows, Linux and Mac |
| `docs/` | guides and screenshots |
| `tests/` | tests of the page, the configuration and the clients |

```sh
pip install pytest pyyaml
pytest
node --test tests/*.test.mjs
```

Security reports: see [SECURITY.md](SECURITY.md).

## Project status

Active. Known limits:

- One shared account. PiterDrop is meant for your own devices, not for a group of people.
- A single file cannot be larger than the inbox (640 MiB by default), because everything is kept in memory.
- Safari and iOS do not let web pages join the share sheet, so iPhone and Mac need the Shortcut from [docs/share.md](docs/share.md). It is not covered by automated tests.

## License

[MIT](LICENSE)

The server part is [copyparty](https://github.com/9001/copyparty). PiterDrop started as part of [Cyberdeck-RPi-4](https://github.com/pi0trdotsys/Cyberdeck-RPi-4).
